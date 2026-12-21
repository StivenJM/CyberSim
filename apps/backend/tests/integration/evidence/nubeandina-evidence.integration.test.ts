import { AttemptService, InMemoryAttemptStore } from '@cybersim/attempt-ledger'
import {
	base64,
	createNubeAndinaCaseState,
	createNubeAndinaState,
	documentById,
	emptyNubeAndinaWork,
	evaluateNubeAndinaReview,
	isNdProfileDiff,
	ND_FIXTURES_VERSION,
	ND_FLOW_VERSION,
	ND_INITIAL_REVISION,
	ND_LEGACY_FIXTURES_VERSION,
	ND_LEGACY_FLOW_VERSION,
	ND_LEGACY_REVIEW_VERSION,
	ND_LEGACY_VERIFIER_VERSION,
	ND_PROFILE_FIXTURES,
	ND_PROFILE_INITIAL_REVISION,
	ND_REVIEW_VERSION,
	ND_VERIFIER_VERSION,
	type NdExecution,
	type NdReview,
	type NdRevision,
	NUBEANDINA_CASE_VERSIONS,
	type NubeAndinaCaseSnapshot,
	ndReviewConfigurationSignature,
	restoreSession,
} from '@cybersim/exercises'
import { validateAttemptRecord } from '@cybersim/scenario-contract'
import { describe, expect, it } from 'vitest'
import { submitCaseEvidence } from '../../../src/attempt/infrastructure/CaseEvidenceController.js'

const serverTime = '2026-12-14T12:00:00.000Z'

const REVISION: NdRevision = {
	...ND_PROFILE_INITIAL_REVISION,
	id: 'R1',
	number: 1,
	diff: 'P4',
	commit: 'eager',
	dependency: '1.4.0',
	label: 'Opción 4',
	savedAt: serverTime,
	appliedAt: serverTime,
}

async function execution(
	id: string,
	fixtureId: string,
	revision: NdRevision = REVISION,
): Promise<NdExecution> {
	let payload: string
	let tag: string | null
	if (isNdProfileDiff(revision.diff)) {
		const fixture = Object.values(ND_PROFILE_FIXTURES).find(
			(entry) => entry.id === fixtureId,
		)
		if (!fixture) throw new Error(`missing ${fixtureId}`)
		payload = (fixture.jsonPayload ?? fixture.picklePayload ?? '') || ''
		tag = null
	} else {
		const document = documentById(fixtureId)
		if (!document) throw new Error(`missing ${fixtureId}`)
		payload = base64(document.json)
		tag = document.tag
	}
	const outcome = await restoreSession(
		createNubeAndinaState(revision.diff, revision.commit, revision.dependency),
		{ kind: 'blob', payload, tag },
	)
	return {
		id,
		at: serverTime,
		fixtureId,
		fixtureVersion: isNdProfileDiff(revision.diff)
			? ND_FIXTURES_VERSION
			: ND_LEGACY_FIXTURES_VERSION,
		protocol: 'blob',
		input: payload,
		tag,
		sessionRef: null,
		revisionId: revision.id,
		revisionNumber: revision.number,
		origin: 'student',
		status: outcome.status,
		reason: outcome.reason,
		trace: outcome.trace,
		before: outcome.before,
		after: outcome.after,
		effects: outcome.effects,
		partial: outcome.partial,
		hooksInvoked: outcome.hooksInvoked,
		interpretation: '',
		expected: '',
	}
}

async function automaticReview(
	applied: NdRevision = REVISION,
): Promise<NdReview> {
	const evaluation = await evaluateNubeAndinaReview(
		applied,
		applied.id,
		null,
		'client',
	)
	const profile3 = isNdProfileDiff(applied.diff)
	return {
		reviewId: 'review-1',
		at: serverTime,
		verifierVersion: profile3 ? ND_REVIEW_VERSION : ND_LEGACY_REVIEW_VERSION,
		dataVersion: profile3 ? ND_FIXTURES_VERSION : ND_LEGACY_FIXTURES_VERSION,
		appliedRevisionId: applied.id,
		appliedRevisionNumber: applied.number,
		savedRevisionId: null,
		configurationSignature: ndReviewConfigurationSignature(applied, null),
		conditions: evaluation.conditions,
		incidents: evaluation.incidents,
		revision: 1,
	}
}

function snapshot(
	overrides: {
		readonly state?: Partial<ReturnType<typeof createNubeAndinaCaseState>>
		readonly work?: Partial<ReturnType<typeof emptyNubeAndinaWork>>
	} = {},
): NubeAndinaCaseSnapshot {
	return {
		state: {
			...createNubeAndinaCaseState(),
			noticeRead: true,
			...(overrides.state ?? {}),
		},
		work: {
			...emptyNubeAndinaWork(),
			...(overrides.work ?? {}),
		},
		revision: 0,
		storageError: null,
	}
}

async function harness(
	overrides: Partial<typeof NUBEANDINA_CASE_VERSIONS> = {},
	options: { readonly flow?: boolean; readonly attemptId?: string } = {},
) {
	const attemptId = options.attemptId ?? 'nd-ledger'
	const store = new InMemoryAttemptStore()
	const service = new AttemptService(store, () => serverTime)
	const created = await service.create({
		attemptId,
		caseId: 'cwe-502-nubeandina',
		actorPseudonym: 'actor-nd',
		versions: {
			task: NUBEANDINA_CASE_VERSIONS.task,
			form: NUBEANDINA_CASE_VERSIONS.form,
			fixtures: NUBEANDINA_CASE_VERSIONS.fixtures,
			engine: NUBEANDINA_CASE_VERSIONS.engine,
			verifier: NUBEANDINA_CASE_VERSIONS.verifier,
			rubric: NUBEANDINA_CASE_VERSIONS.rubric,
			aids: NUBEANDINA_CASE_VERSIONS.aids,
			...(options.flow ? { flow: ND_FLOW_VERSION } : {}),
			...overrides,
		},
	})
	expect(created.status).toBe('applied')
	let operation = 0
	return {
		store,
		service,
		submit: async (body: Record<string, unknown>, operationId?: string) => {
			const record = await store.load(attemptId)
			return submitCaseEvidence(
				service,
				attemptId,
				'actor-nd',
				{
					operationId: operationId ?? `nd-operation-${++operation}`,
					expectedCaseRevision: record?.caseEvidence?.revision ?? 0,
					...body,
				},
				serverTime,
			)
		},
		replay: async (body: Record<string, unknown>, operationId: string) =>
			submitCaseEvidence(
				service,
				attemptId,
				'actor-nd',
				{
					operationId,
					expectedCaseRevision: 0,
					...body,
				},
				serverTime,
			),
	}
}

describe('NubeAndina case evidence', () => {
	it('closes a new attempt directly with the initial version and its teacher battery', async () => {
		expect(ND_FLOW_VERSION).toBe('nubeandina-flow-3')
		const h = await harness({}, { flow: true, attemptId: 'nd-new' })
		const request = {
			checkpoint: 'report',
			snapshot: snapshot({
				work: {
					reportDraft: 'No alcancé a cambiar el restaurador; queda pendiente.',
				},
			}),
		}
		const first = await h.submit(request, 'nd-new-report')
		if (first.status === 'rejected') throw new Error(first.errors.join(' | '))
		expect(first.status).toBe('applied')
		const record = await h.store.load('nd-new')
		expect(record?.status).toBe('delivered')
		expect(record?.diagnosis).toBeUndefined()
		expect(record?.delivery?.teacherBatteryId).toBe('nubeandina-server-bqc-1')
		expect(
			record?.tests.filter((test) => test.source === 'teacher'),
		).toHaveLength(4)
		expect(record?.explanations.at(-1)?.promptId).toBe(
			'cwe-502-nubeandina-report',
		)
		const closed = record?.caseEvidence
			?.snapshot as unknown as NubeAndinaCaseSnapshot
		expect(closed.state.artifactSubmitted).toBe(true)
		expect(closed.state.reportSubmitted).toBe(true)
		expect(closed.work.closure?.appliedRevision.id).toBe('R0')
		expect(closed.work.closure?.versions).toEqual({
			flow: ND_FLOW_VERSION,
			review: ND_REVIEW_VERSION,
			fixtures: ND_FIXTURES_VERSION,
			verifier: ND_VERIFIER_VERSION,
		})
		expect(closed.work.closure?.report).toContain('queda pendiente')
		expect(validateAttemptRecord(record as never)).toEqual({
			ok: true,
			errors: [],
		})
		const replay = await submitCaseEvidence(
			h.service,
			'nd-new',
			'actor-nd',
			{
				operationId: 'nd-new-report',
				expectedCaseRevision: 0,
				checkpoint: 'report',
				snapshot: request.snapshot,
			},
			serverTime,
		)
		expect(replay.status).toBe('replayed')
	})

	it('keeps the applied revision, saved session operation and automatic review in one closure', async () => {
		const h = await harness({}, { flow: true, attemptId: 'nd-valid' })
		const run = await execution('NA-EX-001', 'ND-VISTA-VALIDA-A')
		const review = await automaticReview()
		const first = await h.submit({
			checkpoint: 'report',
			snapshot: snapshot({
				state: {
					...createNubeAndinaCaseState(),
					noticeRead: true,
					appliedRevision: REVISION,
					revisions: [REVISION],
					executions: [run],
					reviews: [review],
				},
				work: {
					diagnosisDraft:
						'La restauración reconstruye tipos desde datos del cliente antes de validar.',
					decision:
						'Usé campos definidos y publicación completa al terminar la restauración.',
					reportDraft:
						'La sesión legítima se retomó sin concesión de permisos.',
				},
			}),
		})
		if (first.status === 'rejected') throw new Error(first.errors.join(' | '))
		expect(first.status).toBe('applied')
		const record = await h.store.load('nd-valid')
		const studentTests =
			record?.tests.filter((test) => test.source === 'student') ?? []
		expect(studentTests).toHaveLength(2)
		expect(studentTests.map((test) => test.instrumentId)).toEqual([
			'nubeandina_restore_session',
			'automatic_intervention_review',
		])
		expect(studentTests[1]).toMatchObject({ input: 'R1', outcome: 'pass' })
		const closed = record?.caseEvidence
			?.snapshot as unknown as NubeAndinaCaseSnapshot
		expect(closed.work.closure).toMatchObject({
			diagnosis:
				'La restauración reconstruye tipos desde datos del cliente antes de validar.',
			decision:
				'Usé campos definidos y publicación completa al terminar la restauración.',
			report: 'La sesión legítima se retomó sin concesión de permisos.',
			appliedRevision: REVISION,
		})
		expect(closed.work.closure?.reviews).toEqual([review])
		expect(closed.work.closure?.executions).toEqual([run])
		expect(
			record?.tests.filter((test) => test.source === 'teacher'),
		).toHaveLength(4)
		expect(closed.work.closure?.versions).toEqual({
			flow: ND_FLOW_VERSION,
			review: ND_REVIEW_VERSION,
			fixtures: ND_FIXTURES_VERSION,
			verifier: ND_VERIFIER_VERSION,
		})
		expect(validateAttemptRecord(record as never)).toEqual({
			ok: true,
			errors: [],
		})
	})

	it('rejects tampered reviews and executions from unknown revisions', async () => {
		const h = await harness({}, { flow: true, attemptId: 'nd-bad' })
		const run = await execution('NA-EX-001', 'ND-VISTA-VALIDA-A')
		const review = await automaticReview()
		const tampered: NdReview = {
			...review,
			conditions: review.conditions.map((condition, index) =>
				index === 1
					? {
							...condition,
							status: 'not_met' as const,
							summary: 'Resultado inventado.',
						}
					: condition,
			),
		}
		const base = snapshot({
			state: {
				...createNubeAndinaCaseState(),
				noticeRead: true,
				appliedRevision: REVISION,
				revisions: [REVISION],
				executions: [run],
				reviews: [tampered],
			},
			work: { reportDraft: 'Informe.' },
		})
		await expect(
			h.submit({ checkpoint: 'report', snapshot: base }),
		).rejects.toMatchObject({ status: 422 })
		const foreign = { ...run, revisionId: 'R9', revisionNumber: 9 }
		await expect(
			h.submit({
				checkpoint: 'report',
				snapshot: {
					...base,
					state: { ...base.state, executions: [foreign], reviews: [review] },
				},
			}),
		).rejects.toMatchObject({ status: 422 })
	})

	it('lets an old open attempt close directly with its legacy profile and versions', async () => {
		const h = await harness(
			{
				flow: ND_LEGACY_FLOW_VERSION,
				fixtures: ND_LEGACY_FIXTURES_VERSION,
				verifier: ND_LEGACY_VERIFIER_VERSION,
			},
			{ attemptId: 'nd-open' },
		)
		const legacyRun = await execution('NA-EX-001', 'S01', ND_INITIAL_REVISION)
		const first = await h.submit({
			checkpoint: 'report',
			snapshot: snapshot({
				state: {
					appliedRevision: ND_INITIAL_REVISION,
					executions: [legacyRun],
				},
				work: {
					diagnosisDraft: 'Diagnóstico tardío.',
					reportDraft: 'Informe de un intento anterior.',
				},
			}),
		})
		if (first.status === 'rejected') throw new Error(first.errors.join(' | '))
		expect(first.status).toBe('applied')
		const record = await h.store.load('nd-open')
		expect(record?.diagnosis).toBeUndefined()
		const closed = record?.caseEvidence
			?.snapshot as unknown as NubeAndinaCaseSnapshot
		expect(closed.work.closure?.diagnosis).toBe('Diagnóstico tardío.')
		expect(closed.work.closure?.appliedRevision).toEqual(ND_INITIAL_REVISION)
		expect(closed.work.closure?.versions).toEqual({
			flow: ND_LEGACY_FLOW_VERSION,
			review: ND_LEGACY_REVIEW_VERSION,
			fixtures: ND_LEGACY_FIXTURES_VERSION,
			verifier: ND_LEGACY_VERIFIER_VERSION,
		})
		expect(record?.versions.fixtures).toBe(ND_LEGACY_FIXTURES_VERSION)
		expect(
			record?.tests.filter((test) => test.source === 'teacher'),
		).toHaveLength(10)
		expect(validateAttemptRecord(record as never)).toEqual({
			ok: true,
			errors: [],
		})
	})

	it('accepts both known profiles on the server and rejects mixed or unknown versions', async () => {
		const legacy = await harness(
			{
				flow: ND_LEGACY_FLOW_VERSION,
				fixtures: ND_LEGACY_FIXTURES_VERSION,
				verifier: ND_LEGACY_VERIFIER_VERSION,
			},
			{ attemptId: 'nd-legacy-ok' },
		)
		const okLegacy = await legacy.submit({
			checkpoint: 'report',
			snapshot: snapshot({
				state: { appliedRevision: ND_INITIAL_REVISION },
				work: { reportDraft: 'Cierre histórico.' },
			}),
		})
		expect(okLegacy.status).toBe('applied')

		const current = await harness({}, { flow: true, attemptId: 'nd-new-ok' })
		const okCurrent = await current.submit({
			checkpoint: 'report',
			snapshot: snapshot({ work: { reportDraft: 'Cierre nuevo.' } }),
		})
		expect(okCurrent.status).toBe('applied')

		const mixed = await harness(
			{
				fixtures: ND_FIXTURES_VERSION,
				verifier: ND_LEGACY_VERIFIER_VERSION,
			},
			{ flow: true, attemptId: 'nd-mixed' },
		)
		await expect(
			mixed.submit({
				checkpoint: 'report',
				snapshot: snapshot({ work: { reportDraft: 'Cierre mixto.' } }),
			}),
		).rejects.toMatchObject({ status: 409, code: 'CASE_VERSION_MISMATCH' })

		const unknown = await harness(
			{ fixtures: 'nubeandina-fixtures-9', verifier: 'nubeandina-verifier-9' },
			{ flow: true, attemptId: 'nd-unknown' },
		)
		await expect(
			unknown.submit({
				checkpoint: 'report',
				snapshot: snapshot({ work: { reportDraft: 'Cierre desconocido.' } }),
			}),
		).rejects.toMatchObject({ status: 409, code: 'CASE_VERSION_MISMATCH' })
	})

	it('sella el diagnóstico, persiste el snapshot y reproduce la operación', async () => {
		const h = await harness()
		const diagnosis =
			'La restauración reconstruye tipos desde datos del cliente antes de validar autoridad.'
		const snapshot: NubeAndinaCaseSnapshot = {
			state: {
				...createNubeAndinaCaseState(),
				noticeRead: true,
				sealedDiagnosis: null,
			},
			work: {
				...emptyNubeAndinaWork(),
				diagnosisDraft: diagnosis,
				deliverableDrafts: {
					...emptyNubeAndinaWork().deliverableDrafts,
					diagnosis: {
						notes: [],
						additionalText: diagnosis,
						omitNotes: true,
					},
				},
			},
			revision: 0,
			storageError: null,
		}
		const first = await h.submit(
			{ checkpoint: 'diagnosis', snapshot },
			'nd-operation-diagnosis',
		)
		expect(first.status).toBe('applied')
		if (first.status !== 'applied') throw new Error(first.errors.join(' '))
		expect(first.record.caseEvidence?.revision).toBe(1)
		const stored = first.record.caseEvidence
			?.snapshot as unknown as NubeAndinaCaseSnapshot
		expect(stored.state.sealedDiagnosis).toBe(diagnosis)

		const replay = await h.replay(
			{ checkpoint: 'diagnosis', snapshot },
			'nd-operation-diagnosis',
		)
		expect(replay.status).toBe('replayed')
	})

	it('rechaza un snapshot sin aviso consultado como evidencia inválida', async () => {
		const h = await harness()
		await expect(
			h.submit({
				checkpoint: 'diagnosis',
				snapshot: {
					state: createNubeAndinaCaseState(),
					work: emptyNubeAndinaWork(),
					revision: 0,
					storageError: null,
				},
			}),
		).rejects.toMatchObject({ code: 'INVALID_CASE_EVIDENCE' })
	})
})
