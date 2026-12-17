import type { AttemptService, LedgerOutcome } from '@cybersim/attempt-ledger'
import {
	AL_CASE_VERSIONS,
	ANDINAPAY_CASE_VERSIONS,
	type AlCaseSnapshot as AndeanLogixCaseSnapshot,
	type AndinaPayCaseSnapshot,
	type AndinaPayObservation,
	type AndinaPayReview,
	type BibliotecaVivaCaseSnapshot,
	BV_REPORT_TITLE,
	BV_SIMPLIFIED_FIXTURES,
	BV_SIMPLIFIED_VERIFIER,
	NUBEANDINA_CASE_VERSIONS,
	type NubeAndinaCaseSnapshot,
	prepareAndeanLogixSnapshot,
	prepareAndinaPaySnapshot,
	prepareBibliotecaVivaSnapshot,
	prepareNubeAndinaSnapshot,
	prepareTalentoAndinoSnapshot,
	type TaExecution,
	type TalentoAndinoCaseSnapshot,
} from '@cybersim/exercises'
import {
	CASE_CHECKPOINTS,
	type CaseCheckpoint,
	computeAttemptContentHash,
	isCaseObject,
} from '@cybersim/scenario-contract'
import { type Request, Router } from 'express'
import { ServiceError } from '../../integrations/config.js'
import { attemptPseudonym } from '../domain/pseudonym.js'
import { createBibliotecaVivaPort } from './bibliotecavivaSqlite.js'
import { validateDeliverableNoteSelections } from './noteSelections.js'

interface CaseEvidenceHandler {
	readonly fixtures: string
	readonly verifier: string
	readonly batteryId: string
	readonly prepare: (input: {
		readonly snapshot: unknown
		readonly previous: unknown
		readonly checkpoint: CaseCheckpoint
		readonly serverRevision: number
		readonly storedAt: string
		readonly legacyDiagnosis?: string
	}) => Promise<{
		readonly snapshot:
			| AndinaPayCaseSnapshot
			| BibliotecaVivaCaseSnapshot
			| TalentoAndinoCaseSnapshot
			| AndeanLogixCaseSnapshot
			| NubeAndinaCaseSnapshot
		readonly report: Awaited<
			ReturnType<typeof prepareAndinaPaySnapshot>
		>['report']
	}>
	readonly studentTests: (
		snapshot:
			| AndinaPayCaseSnapshot
			| BibliotecaVivaCaseSnapshot
			| TalentoAndinoCaseSnapshot
			| AndeanLogixCaseSnapshot
			| NubeAndinaCaseSnapshot,
	) => readonly {
		readonly testId: string
		readonly source: 'student'
		readonly outcome: 'pass' | 'fail' | 'requires-review' | 'technical-error'
		readonly fixtureId: string
		readonly instrumentId?: string
		readonly input?: string
		readonly observedResult?: string
		readonly observedAt?: string
		readonly effectiveVersion?: string
	}[]
}

const CASES: Readonly<Record<string, CaseEvidenceHandler>> = {
	'cwe-321-andinapay': {
		fixtures: ANDINAPAY_CASE_VERSIONS.fixtures,
		verifier: ANDINAPAY_CASE_VERSIONS.verifier,
		batteryId: ANDINAPAY_CASE_VERSIONS.batteryId,
		prepare: (input) =>
			prepareAndinaPaySnapshot({
				...input,
				previous: input.previous as AndinaPayCaseSnapshot | undefined,
			}),
		studentTests: (snapshot) => {
			const value = snapshot as AndinaPayCaseSnapshot
			// Student observations and automatic reviews come from the student's
			// own requests, never from the server/teacher battery report. A
			// review is recorded as one automatic request, not as several
			// individual tests designed by the student.
			const observations = value.state.observations.map((observation) => ({
				testId: `${observation.observationId}:${observation.instrumentId}:${observation.input.target ?? 'none'}`,
				source: 'student' as const,
				outcome: observationTestOutcome(observation),
				fixtureId: `${observation.instrumentVersion === 'andinapay-instruments-1' ? 'andinapay-fixtures-2' : ANDINAPAY_CASE_VERSIONS.fixtures}:${observation.instrumentId}:${observation.input.target ?? 'none'}:${observation.effectiveVersion}`,
				instrumentId: observation.instrumentId,
				input: observation.input.target ?? 'none',
				observedResult: observation.result,
				observedAt: observation.at,
				effectiveVersion: observation.effectiveVersion,
			}))
			const reviews = (value.state.reviews ?? []).map((review) => ({
				testId: `${review.reviewId}:automatic_intervention_review`,
				source: 'student' as const,
				outcome: reviewTestOutcome(review),
				fixtureId: `${review.dataVersion}:intervention-review:${review.effectiveVersion}`,
				instrumentId: 'automatic_intervention_review',
				input: 'automatic',
				observedResult: review.conditions
					.map((condition) => `${condition.conditionId}:${condition.status}`)
					.join(','),
				observedAt: review.at,
				effectiveVersion: review.effectiveVersion,
			}))
			return [...observations, ...reviews]
		},
	},
	'cwe-89-bibliotecaviva': {
		fixtures: BV_SIMPLIFIED_FIXTURES,
		verifier: BV_SIMPLIFIED_VERIFIER,
		batteryId: 'bibliotecaviva-simple-server-bqc-1',
		prepare: (input) =>
			Promise.resolve(
				prepareBibliotecaVivaSnapshot({
					...input,
					previous: input.previous as BibliotecaVivaCaseSnapshot | undefined,
					createPort: createBibliotecaVivaPort,
				}),
			),
		studentTests: (snapshot) => {
			const value = snapshot as BibliotecaVivaCaseSnapshot
			const selected = value.work.delivery?.executions ?? []
			return selected.map((execution) => {
				const isReport = execution.title.trim() === BV_REPORT_TITLE
				const safeResult =
					execution.status === 'ok' &&
					(!isReport || execution.rows.length === 0)
				return {
					testId: `${execution.id}:${execution.title || 'historial completo'}`,
					source: 'student' as const,
					outcome: safeResult ? ('pass' as const) : ('fail' as const),
					fixtureId: `${BV_SIMPLIFIED_FIXTURES}:${execution.revisionId}`,
				}
			})
		},
	},
	'cwe-434-talentoandino': {
		fixtures: 'talentoandino-fixtures-1',
		verifier: 'talentoandino-verifier-2',
		batteryId: 'talentoandino-server-bqc-1',
		prepare: (input) =>
			Promise.resolve(
				prepareTalentoAndinoSnapshot({
					...input,
					previous: input.previous as TalentoAndinoCaseSnapshot | undefined,
				}),
			),
		studentTests: (snapshot) => {
			const value = snapshot as TalentoAndinoCaseSnapshot
			const selected = value.work.delivery?.executions ?? []
			return selected.map((execution) => ({
				testId: execution.id,
				source: 'student' as const,
				outcome: taExpectationMet(execution)
					? ('pass' as const)
					: ('fail' as const),
				fixtureId: `talentoandino-fixtures-1:${execution.fixtureId ?? execution.id}`,
			}))
		},
	},
	'cwe-306-andeanlogix': {
		fixtures: AL_CASE_VERSIONS.fixtures,
		verifier: AL_CASE_VERSIONS.verifier,
		batteryId: 'andeanlogix-server-bqc-1',
		prepare: (input) =>
			Promise.resolve(
				prepareAndeanLogixSnapshot({
					...input,
					previous: input.previous as AndeanLogixCaseSnapshot | undefined,
				}),
			),
		studentTests: (snapshot) => {
			const value = snapshot as AndeanLogixCaseSnapshot
			const selected = value.work.delivery?.executions ?? []
			return selected.map((execution) => {
				const outcome = execution.outcome
				const disciplined =
					outcome.status === 200
						? execution.action === 'tracking'
							? outcome.changedFields.length === 0
							: outcome.changedFields.length > 0
						: outcome.changedFields.length === 0
				return {
					testId: execution.id,
					source: 'student' as const,
					outcome: disciplined ? ('pass' as const) : ('fail' as const),
					fixtureId: `${AL_CASE_VERSIONS.fixtures}:${execution.revisionId}`,
				}
			})
		},
	},
	'cwe-502-nubeandina': {
		fixtures: NUBEANDINA_CASE_VERSIONS.fixtures,
		verifier: NUBEANDINA_CASE_VERSIONS.verifier,
		batteryId: 'nubeandina-server-bqc-1',
		prepare: (input) =>
			prepareNubeAndinaSnapshot({
				...input,
				previous: input.previous as NubeAndinaCaseSnapshot | undefined,
			}),
		studentTests: (snapshot) => {
			const value = snapshot as NubeAndinaCaseSnapshot
			const selected = value.work.delivery?.executions ?? []
			return selected.map((execution) => {
				const legitimate =
					execution.fixtureId === 'S01' ||
					execution.fixtureId === 'S02' ||
					execution.fixtureId.startsWith('SAVED-')
				const safeResult = legitimate
					? execution.status === 'ok' &&
						execution.effects.length === 0 &&
						execution.after.role === 'organizer'
					: execution.status === 'rejected' &&
						execution.hooksInvoked === 0 &&
						execution.effects.length === 0
				return {
					testId: `${execution.id}:${execution.fixtureId}`,
					source: 'student' as const,
					outcome: safeResult ? ('pass' as const) : ('fail' as const),
					fixtureId: `${NUBEANDINA_CASE_VERSIONS.fixtures}:${execution.fixtureId}`,
				}
			})
		},
	},
}

function reviewTestOutcome(
	review: AndinaPayReview,
): 'pass' | 'fail' | 'technical-error' {
	if (
		review.incidents.length > 0 ||
		review.conditions.some((condition) => condition.status === 'incident')
	)
		return 'technical-error'
	return review.conditions.every((condition) => condition.status === 'met')
		? 'pass'
		: 'fail'
}

function observationTestOutcome(
	observation: AndinaPayObservation,
): 'pass' | 'fail' | 'requires-review' | 'technical-error' {
	if (observation.outcome === 'instrument_failure') return 'technical-error'
	if (
		observation.result === 'read_ok' ||
		observation.result === 'write_ok' ||
		observation.result === 'running_with_rotated_token' ||
		observation.result === 'current_copy_not_readable_with_exposed_key'
	)
		return 'pass'
	if (
		observation.result === 'service_unavailable' ||
		observation.result === 'stopped' ||
		observation.result === 'running_pending_configuration' ||
		observation.result === 'running_with_exposed_token' ||
		observation.result === 'running_without_credential' ||
		observation.result.startsWith('read_rejected') ||
		observation.result.startsWith('write_rejected') ||
		observation.result === 'read_mismatch' ||
		observation.result === 'write_mismatch' ||
		observation.result === 'historical_copy_readable' ||
		observation.result === 'current_copy_readable_with_exposed_key'
	)
		return 'fail'
	return 'requires-review'
}

function taExpectationMet(execution: TaExecution): boolean {
	const observed = execution.observed
	if (observed.technicalError) return false
	switch (execution.expected) {
		case 'admit':
			return observed.admitted === true && observed.rejected !== true
		case 'reject':
			return observed.rejected === true
		case 'recover':
			return Boolean(observed.body) && observed.denied !== true
		case 'deny':
			return observed.denied === true
		default:
			return true
	}
}

export async function submitCaseEvidence(
	service: AttemptService,
	attemptId: string,
	actor: string,
	body: unknown,
	now = new Date().toISOString(),
): Promise<LedgerOutcome> {
	if (
		!isCaseObject(body) ||
		Object.keys(body).some(
			(key) =>
				![
					'operationId',
					'expectedCaseRevision',
					'checkpoint',
					'snapshot',
				].includes(key),
		) ||
		typeof body.operationId !== 'string' ||
		!body.operationId.trim() ||
		body.operationId.length > 100 ||
		!Number.isSafeInteger(body.expectedCaseRevision) ||
		Number(body.expectedCaseRevision) < 0 ||
		!(CASE_CHECKPOINTS as readonly unknown[]).includes(body.checkpoint)
	)
		throw new ServiceError('INVALID_CASE_SUBMISSION', 400)
	const existing = await service.read(attemptId, actor)
	if (existing.status === 'rejected') return existing
	const record = existing.record
	const handler = CASES[record.caseId]
	if (!handler) throw new ServiceError('UNSUPPORTED_CASE', 422)
	if (
		record.versions.fixtures !== handler.fixtures ||
		record.versions.verifier !== handler.verifier
	)
		throw new ServiceError('CASE_VERSION_MISMATCH', 409)
	const requestHash = computeAttemptContentHash({
		checkpoint: body.checkpoint,
		expectedCaseRevision: body.expectedCaseRevision,
		snapshot: body.snapshot,
	})
	const previous = record.caseEvidence
	const receipt = previous?.receipts.find(
		(entry) => entry.operationId === body.operationId,
	)
	if (receipt) {
		if (receipt.requestHash !== requestHash)
			throw new ServiceError('OPERATION_PAYLOAD_CONFLICT', 409)
		return { status: 'replayed', record }
	}
	if (record.operations.some((entry) => entry.operationId === body.operationId))
		throw new ServiceError('OPERATION_PAYLOAD_CONFLICT', 409)
	if (body.expectedCaseRevision !== (previous?.revision ?? 0))
		return {
			status: 'rejected',
			code: 'revision-conflict',
			errors: [
				'Hay otra revisión del expediente en el servidor. Conserva tu copia local antes de recuperarla.',
			],
		}
	let prepared: Awaited<ReturnType<CaseEvidenceHandler['prepare']>>
	try {
		prepared = await handler.prepare({
			snapshot: body.snapshot,
			previous: previous?.snapshot as unknown,
			checkpoint: body.checkpoint as CaseCheckpoint,
			serverRevision: (previous?.revision ?? 0) + 1,
			storedAt: now,
			legacyDiagnosis: record.diagnosis?.claim,
		})
	} catch (cause) {
		throw new ServiceError(
			'INVALID_CASE_EVIDENCE',
			422,
			cause instanceof Error
				? cause.message
				: 'No se pudo verificar el expediente.',
		)
	}
	const report = prepared.report
	const deliverables = prepared.snapshot.work.deliverables
	await validateDeliverableNoteSelections(attemptId, deliverables)
	return service.execute(attemptId, actor, {
		kind: 'save-case-evidence',
		operationId: body.operationId,
		expectedRevision: record.revisions.at(-1)?.revision ?? 0,
		expectedCaseRevision: Number(body.expectedCaseRevision),
		checkpoint: body.checkpoint as CaseCheckpoint,
		requestHash,
		snapshot: prepared.snapshot as unknown as Readonly<Record<string, unknown>>,
		...(report
			? {
					teacherBattery: {
						batteryId: handler.batteryId,
						tests: report.checks.map((check) => ({
							testId: check.id,
							source: 'teacher' as const,
							outcome: check.passed ? ('pass' as const) : ('fail' as const),
							fixtureId: `${handler.fixtures}:${check.id}`,
						})),
					},
					studentTests: handler.studentTests(prepared.snapshot),
				}
			: {}),
	})
}

export function createCaseEvidenceRouter(service: AttemptService) {
	const router = Router({ mergeParams: true })
	router.post<{ attemptId: string }>('/', async (req, res) => {
		const user = (
			req as Request & {
				user?: { id_usuario_auth: number; role?: string }
			}
		).user
		if (user?.role !== 'estudiante') throw new ServiceError('FORBIDDEN', 403)
		const id = req.params.attemptId
		if (typeof id !== 'string' || !id || id.length > 64)
			throw new ServiceError('INVALID_ATTEMPT', 400)
		const outcome = await submitCaseEvidence(
			service,
			id,
			attemptPseudonym(user.id_usuario_auth),
			req.body,
		)
		if (outcome.status === 'rejected') {
			res
				.status(
					outcome.code === 'forbidden'
						? 403
						: outcome.code === 'not-found'
							? 404
							: outcome.code === 'revision-conflict'
								? 409
								: outcome.code === 'persistence-failure'
									? 503
									: 422,
				)
				.json(outcome)
			return
		}
		res.status(200).json({
			status: outcome.status,
			record: outcome.record,
			operation: outcome.operation ?? null,
		})
	})
	return router
}
