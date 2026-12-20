import { AttemptService, InMemoryAttemptStore } from '@cybersim/attempt-ledger'
import {
	AL_CASE_VERSIONS,
	AL_FIXTURES_VERSION,
	AL_FLOW_VERSION,
	AL_INITIAL_REVISION,
	AL_REVIEW_VERSION,
	type AlCaseSnapshot,
	type AlExecution,
	type AlReview,
	type AlRevision,
	alReviewConfigurationSignature,
	createAndeanLogixCaseState,
	emptyAndeanLogixWork,
	evaluateAndeanLogixReview,
	runAndeanLogixExecution,
} from '@cybersim/exercises'
import { validateAttemptRecord } from '@cybersim/scenario-contract'
import { describe, expect, it } from 'vitest'
import { submitCaseEvidence } from '../../../src/attempt/infrastructure/CaseEvidenceController.js'

const serverTime = '2026-12-14T12:00:00.000Z'

const REFERENCE = {
	guard: 'server_roles',
	maintenanceBypass: false,
	adminIngress: 'ops_only',
	adminService: true,
	publicTracking: true,
} as const

const REVISION: AlRevision = {
	...AL_INITIAL_REVISION,
	id: 'R1',
	number: 1,
	config: REFERENCE,
	label: 'Sesión y política del servicio',
	savedAt: serverTime,
	appliedAt: serverTime,
}

function execution(revision: AlRevision = REVISION): AlExecution {
	return runAndeanLogixExecution({
		at: serverTime,
		id: 'AL-EX-001',
		origin: 'student',
		revision,
		request: {
			action: 'cancel',
			method: 'POST',
			network: 'ops',
			actor: 'dispatcher',
			target: 'SH-301',
			payload: { reason: 'Prueba autorizada' },
		},
		maintenance: false,
		precondition: 'clean',
		expectation: 'Espero que la operación autorizada se complete.',
		expectationRecordedAfterRun: false,
	})
}

function automaticReview(applied: AlRevision = REVISION): AlReview {
	const evaluation = evaluateAndeanLogixReview({
		config: applied.config,
		appliedRevisionId: applied.id,
		savedRevisionId: null,
		savedConfig: null,
		source: 'client',
	})
	return {
		reviewId: 'review-1',
		at: serverTime,
		verifierVersion: AL_REVIEW_VERSION,
		dataVersion: AL_FIXTURES_VERSION,
		appliedRevisionId: applied.id,
		appliedRevisionNumber: applied.number,
		savedRevisionId: null,
		configurationSignature: alReviewConfigurationSignature(applied, null),
		conditions: evaluation.conditions,
		incidents: evaluation.incidents,
		revision: 1,
	}
}

function snapshot(
	overrides: {
		readonly state?: Partial<ReturnType<typeof createAndeanLogixCaseState>>
		readonly work?: Partial<ReturnType<typeof emptyAndeanLogixWork>>
	} = {},
): AlCaseSnapshot {
	return {
		state: {
			...createAndeanLogixCaseState(),
			noticeRead: true,
			...(overrides.state ?? {}),
		},
		work: {
			...emptyAndeanLogixWork(),
			...(overrides.work ?? {}),
		},
		revision: 0,
		storageError: null,
	}
}

async function harness(
	overrides: Partial<typeof AL_CASE_VERSIONS> = {},
	options: { readonly flow?: boolean; readonly attemptId?: string } = {},
) {
	const attemptId = options.attemptId ?? 'al-ledger'
	const store = new InMemoryAttemptStore()
	const service = new AttemptService(store, () => serverTime)
	const created = await service.create({
		attemptId,
		caseId: 'cwe-306-andeanlogix',
		actorPseudonym: 'actor-al',
		versions: {
			task: AL_CASE_VERSIONS.task,
			form: AL_CASE_VERSIONS.form,
			fixtures: AL_CASE_VERSIONS.fixtures,
			engine: AL_CASE_VERSIONS.engine,
			verifier: AL_CASE_VERSIONS.verifier,
			rubric: AL_CASE_VERSIONS.rubric,
			aids: AL_CASE_VERSIONS.aids,
			...(options.flow ? { flow: AL_FLOW_VERSION } : {}),
			...overrides,
		},
	})
	expect(created.status).toBe('applied')
	let operation = 0
	return {
		store,
		service,
		attemptId,
		submit: async (body: Record<string, unknown>, operationId?: string) => {
			const record = await store.load(attemptId)
			return submitCaseEvidence(
				service,
				attemptId,
				'actor-al',
				{
					operationId: operationId ?? `al-operation-${++operation}`,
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
				'actor-al',
				{
					operationId,
					expectedCaseRevision: 0,
					...body,
				},
				serverTime,
			),
	}
}

describe('AndeanLogix case evidence', () => {
	it('persists an automatic review when syncing a draft', async () => {
		const h = await harness({}, { flow: true, attemptId: 'al-review-draft' })
		const base = snapshot({
			state: { appliedRevision: REVISION, revisions: [REVISION] },
		})
		const initial = await h.submit({ checkpoint: 'draft', snapshot: base })
		if (initial.status === 'rejected')
			throw new Error(initial.errors.join(' | '))
		const review = automaticReview()
		const result = await h.submit({
			checkpoint: 'draft',
			snapshot: { ...base, state: { ...base.state, reviews: [review] } },
		})
		if (result.status === 'rejected') throw new Error(result.errors.join(' | '))
		const record = await h.store.load(h.attemptId)
		if (!record?.caseEvidence) throw new Error('Missing case evidence')
		expect(
			(record.caseEvidence.snapshot as unknown as AlCaseSnapshot).state.reviews,
		).toEqual([review])
	})
	it('closes a new attempt directly with the initial version and its teacher battery', async () => {
		expect(AL_FLOW_VERSION).toBe('andeanlogix-flow-3')
		const h = await harness({}, { flow: true, attemptId: 'al-new' })
		const request = {
			checkpoint: 'report',
			snapshot: snapshot({
				work: {
					reportDraft:
						'No alcancé a cambiar la configuración; queda pendiente.',
				},
			}),
		}
		const first = await h.submit(request, 'al-new-report')
		if (first.status === 'rejected') throw new Error(first.errors.join(' | '))
		expect(first.status).toBe('applied')
		const record = await h.store.load('al-new')
		expect(record?.status).toBe('delivered')
		expect(record?.diagnosis).toBeUndefined()
		expect(record?.delivery?.teacherBatteryId).toBe('andeanlogix-server-bqc-1')
		expect(
			record?.tests.filter((test) => test.source === 'teacher'),
		).toHaveLength(6)
		expect(record?.explanations.at(-1)?.promptId).toBe(
			'cwe-306-andeanlogix-report',
		)
		const closed = record?.caseEvidence?.snapshot as unknown as AlCaseSnapshot
		expect(closed.state.artifactSubmitted).toBe(true)
		expect(closed.state.reportSubmitted).toBe(true)
		expect(closed.work.closure?.appliedRevision.id).toBe('R0')
		expect(closed.work.closure?.report).toContain('queda pendiente')
		expect(validateAttemptRecord(record as never)).toEqual({
			ok: true,
			errors: [],
		})
		const replay = await submitCaseEvidence(
			h.service,
			'al-new',
			'actor-al',
			{
				operationId: 'al-new-report',
				expectedCaseRevision: 0,
				checkpoint: 'report',
				snapshot: request.snapshot,
			},
			serverTime,
		)
		expect(replay.status).toBe('replayed')
	})

	it('keeps the applied configuration, executions and automatic review in one closure', async () => {
		const h = await harness({}, { flow: true, attemptId: 'al-valid' })
		const run = execution()
		const review = automaticReview()
		const first = await h.submit({
			checkpoint: 'report',
			snapshot: snapshot({
				state: {
					...createAndeanLogixCaseState(),
					noticeRead: true,
					appliedRevision: REVISION,
					revisions: [REVISION],
					executions: [run],
					reviews: [review],
				},
				work: {
					diagnosisDraft:
						'El panel confía en la interfaz y no verifica el rol en el servidor.',
					decision:
						'Apliqué sesión y rol del servidor sin excepción de mantenimiento.',
					reportDraft:
						'El personal autorizado conservó sus operaciones y el seguimiento siguió disponible.',
				},
			}),
		})
		if (first.status === 'rejected') throw new Error(first.errors.join(' | '))
		expect(first.status).toBe('applied')
		const record = await h.store.load('al-valid')
		const studentTests =
			record?.tests.filter((test) => test.source === 'student') ?? []
		expect(studentTests).toHaveLength(2)
		expect(studentTests.map((test) => test.instrumentId)).toEqual([
			'andeanlogix_cancel',
			'automatic_intervention_review',
		])
		expect(studentTests[1]).toMatchObject({ input: 'R1', outcome: 'pass' })
		const closed = record?.caseEvidence?.snapshot as unknown as AlCaseSnapshot
		expect(closed.work.closure).toMatchObject({
			diagnosis:
				'El panel confía en la interfaz y no verifica el rol en el servidor.',
			decision:
				'Apliqué sesión y rol del servidor sin excepción de mantenimiento.',
			report:
				'El personal autorizado conservó sus operaciones y el seguimiento siguió disponible.',
			appliedRevision: REVISION,
		})
		expect(closed.work.closure?.reviews).toEqual([review])
		expect(closed.work.closure?.executions).toEqual([run])
		expect(
			record?.tests.filter((test) => test.source === 'teacher'),
		).toHaveLength(6)
		expect(validateAttemptRecord(record as never)).toEqual({
			ok: true,
			errors: [],
		})
	})

	it('rejects tampered reviews and executions from unknown revisions', async () => {
		const h = await harness({}, { flow: true, attemptId: 'al-bad' })
		const run = execution()
		const review = automaticReview()
		const tampered: AlReview = {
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
				...createAndeanLogixCaseState(),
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

	it('lets an old open attempt close directly without fabricating a diagnosis', async () => {
		const h = await harness({}, { attemptId: 'al-open' })
		const first = await h.submit({
			checkpoint: 'report',
			snapshot: snapshot({
				work: {
					diagnosisDraft: 'Diagnóstico tardío.',
					reportDraft: 'Informe de un intento anterior.',
				},
			}),
		})
		if (first.status === 'rejected') throw new Error(first.errors.join(' | '))
		expect(first.status).toBe('applied')
		const record = await h.store.load('al-open')
		expect(record?.diagnosis).toBeUndefined()
		const closed = record?.caseEvidence?.snapshot as unknown as AlCaseSnapshot
		expect(closed.work.closure?.diagnosis).toBe('Diagnóstico tardío.')
		expect(validateAttemptRecord(record as never)).toEqual({
			ok: true,
			errors: [],
		})
	})

	it('keeps a legacy flow-2 attempt closable and preserves its revision evidence', async () => {
		const h = await harness(
			{ flow: 'andeanlogix-flow-2' },
			{ attemptId: 'al-flow2' },
		)
		const run = execution()
		const first = await h.submit({
			checkpoint: 'report',
			snapshot: snapshot({
				state: {
					...createAndeanLogixCaseState(),
					noticeRead: true,
					appliedRevision: REVISION,
					revisions: [REVISION],
					executions: [run],
				},
				work: { reportDraft: 'Informe de un intento flow-2.' },
			}),
		})
		if (first.status === 'rejected') throw new Error(first.errors.join(' | '))
		expect(first.status).toBe('applied')
		const record = await h.store.load('al-flow2')
		const closed = record?.caseEvidence?.snapshot as unknown as AlCaseSnapshot
		expect(closed.work.closure?.versions.flow).toBe('andeanlogix-flow-2')
		expect(closed.work.closure?.executions).toEqual([run])
		expect(validateAttemptRecord(record as never)).toEqual({
			ok: true,
			errors: [],
		})
	})

	it('sella el diagnóstico, persiste el snapshot y reproduce la operación', async () => {
		const h = await harness()
		const diagnosis = 'El panel confía en el rol declarado y omite identidad.'
		const snapshot: AlCaseSnapshot = {
			state: {
				...createAndeanLogixCaseState(),
				noticeRead: true,
				sealedDiagnosis: null,
			},
			work: {
				...emptyAndeanLogixWork(),
				diagnosisDraft: diagnosis,
				deliverableDrafts: {
					...emptyAndeanLogixWork().deliverableDrafts,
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
			'al-operation-diagnosis',
		)
		expect(first.status).toBe('applied')
		if (first.status !== 'applied') throw new Error(first.errors.join(' '))
		expect(first.record.caseEvidence?.revision).toBe(1)
		const stored = first.record.caseEvidence
			?.snapshot as unknown as AlCaseSnapshot
		expect(stored.state.sealedDiagnosis).toBe(diagnosis)

		const replay = await h.replay(
			{ checkpoint: 'diagnosis', snapshot },
			'al-operation-diagnosis',
		)
		expect(replay.status).toBe('replayed')
	})

	it('rechaza un conjunto de versiones de otro caso', async () => {
		const h = await harness({ fixtures: 'nubeandina-fixtures-1' })
		await expect(
			h.submit({
				checkpoint: 'diagnosis',
				snapshot: {
					state: createAndeanLogixCaseState(),
					work: emptyAndeanLogixWork(),
					revision: 0,
					storageError: null,
				},
			}),
		).rejects.toMatchObject({ code: 'CASE_VERSION_MISMATCH' })
	})
})
