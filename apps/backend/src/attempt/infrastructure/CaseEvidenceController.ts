import type { AttemptService, LedgerOutcome } from '@cybersim/attempt-ledger'
import {
	type AndinaPayCaseSnapshot,
	prepareAndinaPaySnapshot,
} from '@cybersim/exercises'
import {
	CASE_CHECKPOINTS,
	type CaseCheckpoint,
	computeAttemptContentHash,
	isCaseObject,
} from '@cybersim/scenario-contract'
import { Router } from 'express'
import { ServiceError } from '../../integrations/config.js'
import { attemptPseudonym } from '../domain/pseudonym.js'
import { validateDeliverableNoteSelections } from './noteSelections.js'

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
	if (record.caseId !== 'cwe-321-andinapay')
		throw new ServiceError('UNSUPPORTED_CASE', 422)
	if (
		record.versions.fixtures !== 'andinapay-fixtures-1' ||
		record.versions.verifier !== 'andinapay-verifier-1'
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
	let prepared: Awaited<ReturnType<typeof prepareAndinaPaySnapshot>>
	try {
		prepared = await prepareAndinaPaySnapshot({
			snapshot: body.snapshot,
			previous: previous?.snapshot as unknown as
				| AndinaPayCaseSnapshot
				| undefined,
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
	await validateDeliverableNoteSelections(
		attemptId,
		prepared.snapshot.work.deliverables,
	)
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
						batteryId: 'andinapay-server-bqc-1',
						tests: report.checks.map((check) => ({
							testId: check.id,
							source: 'teacher' as const,
							outcome: check.passed ? ('pass' as const) : ('fail' as const),
							fixtureId: `andinapay-fixtures-1:${check.id}`,
						})),
					},
					studentTests: report.checks
						.filter((check) =>
							prepared.snapshot.state.checks.some(
								(selected) => selected.checkId === check.id,
							),
						)
						.map((check) => ({
							testId: check.id,
							source: 'student' as const,
							outcome: check.passed ? ('pass' as const) : ('fail' as const),
							fixtureId: `andinapay-fixtures-1:${check.id}`,
						})),
				}
			: {}),
	})
}

export function createCaseEvidenceRouter(service: AttemptService) {
	const router = Router({ mergeParams: true })
	router.post<{ attemptId: string }>('/', async (req, res) => {
		if (req.user?.role !== 'estudiante')
			throw new ServiceError('FORBIDDEN', 403)
		const id = req.params.attemptId
		if (typeof id !== 'string' || !id || id.length > 64)
			throw new ServiceError('INVALID_ATTEMPT', 400)
		const outcome = await submitCaseEvidence(
			service,
			id,
			attemptPseudonym(req.user.id_usuario_auth),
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
