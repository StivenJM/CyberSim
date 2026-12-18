import { AttemptService, InMemoryAttemptStore } from '@cybersim/attempt-ledger'
import {
	type BibliotecaVivaCaseSnapshot,
	BV_CODE_REFERENCE,
	BV_FLOW_VERSION,
	BV_REFERENCE_CONFIG,
	BV_REPORT_TITLE,
	BV_REVIEW_VERSION,
	BV_SIMPLIFIED_FIXTURES,
	BV_SIMPLIFIED_VERIFIER,
	type BvExecution,
	type BvReview,
	bvReviewConfigurationSignature,
	bvRevisionLabel,
	createBibliotecaVivaCaseState,
	emptyBibliotecaVivaWork,
	evaluateBibliotecaVivaReview,
	runBvSearch,
} from '@cybersim/exercises'
import { validateAttemptRecord } from '@cybersim/scenario-contract'
import { describe, expect, it } from 'vitest'
import { createBibliotecaVivaPort } from '../../../src/attempt/infrastructure/bibliotecavivaSqlite.js'
import { submitCaseEvidence } from '../../../src/attempt/infrastructure/CaseEvidenceController.js'

const versions = {
	task: 'cybersim-2.0-bibliotecaviva',
	form: 'A',
	fixtures: BV_SIMPLIFIED_FIXTURES,
	engine: 'ecs-1',
	verifier: BV_SIMPLIFIED_VERIFIER,
	rubric: 'bibliotecaviva-rubric-1',
	aids: 'A0-A3',
} as const

const serverTime = '2026-11-27T12:00:00.000Z'

function execution(id: string, title: string): BvExecution {
	const port = createBibliotecaVivaPort()
	try {
		const result = runBvSearch(port, {
			config: BV_REFERENCE_CONFIG,
			title,
			principal: 'S101',
		})
		return {
			id,
			at: serverTime,
			session: 'S101',
			title,
			revisionId: 'R1',
			revisionNumber: 1,
			origin: 'student',
			sql: result.sql,
			params: result.params,
			rows: result.rows,
			status: result.status,
			detail: result.detail,
		}
	} finally {
		port.close()
	}
}

function draft(): BibliotecaVivaCaseSnapshot {
	return {
		state: { ...createBibliotecaVivaCaseState(), noticeRead: true },
		work: emptyBibliotecaVivaWork(),
		revision: 0,
		storageError: null,
	}
}

async function harness(
	options: { readonly flow?: boolean; readonly attemptId?: string } = {},
) {
	const store = new InMemoryAttemptStore()
	const service = new AttemptService(store, () => serverTime)
	await service.create({
		attemptId: options.attemptId ?? 'ledger-bv',
		caseId: 'cwe-89-bibliotecaviva',
		actorPseudonym: 'actor-1',
		versions: options.flow ? { ...versions, flow: BV_FLOW_VERSION } : versions,
	})
	let operation = 0
	const attemptId = options.attemptId ?? 'ledger-bv'
	const submit = async (
		checkpoint: 'draft' | 'diagnosis' | 'technical' | 'report',
		snapshot: BibliotecaVivaCaseSnapshot,
		operationId = `bv-${++operation}`,
	) => {
		const record = await store.load(attemptId)
		return submitCaseEvidence(
			service,
			attemptId,
			'actor-1',
			{
				operationId,
				expectedCaseRevision: record?.caseEvidence?.revision ?? 0,
				checkpoint,
				snapshot,
			},
			serverTime,
		)
	}
	return { service, store, submit }
}

function referenceRevision() {
	return {
		id: 'R1',
		number: 1,
		config: BV_REFERENCE_CONFIG,
		code: BV_CODE_REFERENCE,
		label: 'Separar la consulta y sus valores',
		savedAt: serverTime,
		appliedAt: serverTime,
	} as const
}

function automaticReview(
	applied: ReturnType<typeof referenceRevision>,
): BvReview {
	const evaluation = evaluateBibliotecaVivaReview(
		applied.config,
		applied.id,
		null,
		createBibliotecaVivaPort,
		'client',
	)
	return {
		reviewId: 'review-1',
		at: serverTime,
		verifierVersion: BV_REVIEW_VERSION,
		dataVersion: BV_SIMPLIFIED_FIXTURES,
		appliedRevisionId: applied.id,
		appliedRevisionNumber: applied.number,
		savedRevisionId: null,
		configurationSignature: bvReviewConfigurationSignature(applied, null),
		conditions: evaluation.conditions,
		incidents: evaluation.incidents,
		revision: 1,
	}
}

describe('BibliotecaViva case evidence', () => {
	it('persists a stopped service and defaults older snapshots to running', async () => {
		const attemptId = 'ledger-bv-service'
		const h = await harness({ flow: true, attemptId })
		const snapshot = draft()
		const { serviceStatus, ...olderState } = snapshot.state
		const older = await h.submit('draft', {
			...snapshot,
			state: olderState as BibliotecaVivaCaseSnapshot['state'],
		})
		expect(older.status).toBe('applied')
		expect(
			(await h.store.load(attemptId))?.caseEvidence?.snapshot.state,
		).toMatchObject({ serviceStatus })

		const stopped = await h.submit('draft', {
			...snapshot,
			state: { ...snapshot.state, serviceStatus: 'stopped' },
		})
		expect(stopped.status).toBe('applied')
		expect(
			(await h.store.load(attemptId))?.caseEvidence?.snapshot.state,
		).toMatchObject({ serviceStatus: 'stopped' })
	})

	it('closes a new attempt directly with the initial version and its real teacher evaluation', async () => {
		const h = await harness({ flow: true, attemptId: 'ledger-bv-new' })
		const snapshot: BibliotecaVivaCaseSnapshot = {
			...draft(),
			work: {
				...emptyBibliotecaVivaWork(),
				reportDraft: 'No alcancé a cambiar la consulta; queda pendiente.',
			},
		}
		const saved = await h.submit('report', snapshot, 'new-report')
		if (saved.status === 'rejected') throw new Error(saved.errors.join(' | '))
		expect(saved.status).toBe('applied')
		const record = await h.store.load('ledger-bv-new')
		expect(record?.status).toBe('delivered')
		expect(record?.delivery?.teacherBatteryId).toBe(
			'bibliotecaviva-simple-server-bqc-1',
		)
		expect(
			record?.tests.filter((test) => test.source === 'teacher'),
		).toHaveLength(7)
		expect(record?.explanations.at(-1)?.promptId).toBe(
			'cwe-89-bibliotecaviva-report',
		)
		const closed = record?.caseEvidence
			?.snapshot as unknown as BibliotecaVivaCaseSnapshot
		expect(closed.state.reportSubmitted).toBe(true)
		expect(closed.state.artifactSubmitted).toBe(true)
		expect(closed.work.closure?.report).toContain('queda pendiente')
		expect(closed.work.closure?.appliedRevision.id).toBe('R0')
		expect(closed.work.closure?.verification?.Q).toBe(false)
		expect(validateAttemptRecord(record as never)).toEqual({
			ok: true,
			errors: [],
		})

		const replay = await submitCaseEvidence(
			h.service,
			'ledger-bv-new',
			'actor-1',
			{
				operationId: 'new-report',
				expectedCaseRevision: 0,
				checkpoint: 'report',
				snapshot,
			},
			serverTime,
		)
		expect(replay.status).toBe('replayed')
	})

	it('keeps the applied revision, texts, searches and automatic review in one closure', async () => {
		const h = await harness({ flow: true, attemptId: 'ledger-bv-valid' })
		const applied = referenceRevision()
		const routine = execution('BV-018', 'redes')
		const review = automaticReview(applied)
		const snapshot: BibliotecaVivaCaseSnapshot = {
			...draft(),
			state: {
				...draft().state,
				appliedRevision: applied,
				revisions: [applied],
				executions: [routine],
				reviews: [review],
			},
			work: {
				...emptyBibliotecaVivaWork(),
				diagnosisDraft: 'El título se inserta en la consulta.',
				decision: 'Separé los valores de la consulta.',
				reportDraft: 'El historial volvió a respetar cada sesión.',
			},
		}
		const saved = await h.submit('report', snapshot)
		if (saved.status === 'rejected') throw new Error(saved.errors.join(' | '))
		expect(saved.status).toBe('applied')
		const record = await h.store.load('ledger-bv-valid')
		const studentTests =
			record?.tests.filter((test) => test.source === 'student') ?? []
		expect(studentTests).toHaveLength(2)
		expect(studentTests.map((test) => test.instrumentId)).toEqual([
			'bibliotecaviva_search',
			'automatic_intervention_review',
		])
		expect(studentTests[0]).toMatchObject({
			input: 'redes',
			outcome: 'pass',
		})
		expect(studentTests[1]).toMatchObject({
			input: 'R1',
			outcome: 'pass',
		})
		const closed = record?.caseEvidence
			?.snapshot as unknown as BibliotecaVivaCaseSnapshot
		expect(closed.work.closure).toMatchObject({
			diagnosis: 'El título se inserta en la consulta.',
			decision: 'Separé los valores de la consulta.',
			report: 'El historial volvió a respetar cada sesión.',
			appliedRevision: applied,
		})
		expect(closed.work.closure?.reviews).toEqual([review])
		expect(closed.work.closure?.executions).toEqual([routine])
		expect(
			record?.tests.filter((test) => test.source === 'teacher'),
		).toHaveLength(7)
		expect(validateAttemptRecord(record as never)).toEqual({
			ok: true,
			errors: [],
		})
	})

	it('rejects tampered automatic reviews and searches from unknown revisions', async () => {
		const h = await harness({ flow: true, attemptId: 'ledger-bv-bad' })
		const applied = referenceRevision()
		const review = automaticReview(applied)
		const tampered: BvReview = {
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
		const base: BibliotecaVivaCaseSnapshot = {
			...draft(),
			state: {
				...draft().state,
				appliedRevision: applied,
				revisions: [applied],
				reviews: [tampered],
			},
			work: { ...emptyBibliotecaVivaWork(), reportDraft: 'Informe.' },
		}
		await expect(h.submit('report', base)).rejects.toMatchObject({
			status: 422,
		})
		const foreignExecution = {
			...execution('BV-019', 'redes'),
			revisionId: 'R9',
			revisionNumber: 9,
		}
		await expect(
			h.submit('report', {
				...base,
				state: {
					...base.state,
					executions: [foreignExecution],
					reviews: [review],
				},
			}),
		).rejects.toMatchObject({ status: 422 })
	})

	it('keeps a legacy open attempt able to complete with the new report closure', async () => {
		const h = await harness({ attemptId: 'ledger-bv-legacy-open' })
		const diagnosis = await h.submit('diagnosis', {
			...draft(),
			state: {
				...draft().state,
				sealedDiagnosis: 'El título se inserta dentro de la consulta.',
			},
			work: {
				...draft().work,
				diagnosisDraft: 'El título se inserta dentro de la consulta.',
			},
		})
		expect(diagnosis.status).toBe('applied')
		const copy = (diagnosis.status === 'rejected'
			? draft()
			: diagnosis.record.caseEvidence
					?.snapshot) as unknown as BibliotecaVivaCaseSnapshot
		const report = await h.submit('report', {
			...copy,
			work: {
				...copy.work,
				reportDraft: 'No alcancé a cambiar la consulta.',
			},
		})
		expect(report.status).toBe('applied')
		const record = await h.store.load('ledger-bv-legacy-open')
		expect(record?.status).toBe('delivered')
		const closed = record?.caseEvidence
			?.snapshot as unknown as BibliotecaVivaCaseSnapshot
		expect(closed.work.closure?.report).toBe(
			'No alcancé a cambiar la consulta.',
		)
		const closure = closed.work.closure
		if (!closure) throw new Error('missing closure')
		expect(bvRevisionLabel(closure.appliedRevision)).toBe('Versión inicial')
	})

	it('stores the diagnosis, replays the selected searches and freezes the report', async () => {
		const h = await harness()
		const diagnosed = await h.submit('diagnosis', {
			...draft(),
			state: {
				...draft().state,
				sealedDiagnosis: 'El título se inserta dentro de la consulta.',
			},
			work: {
				...draft().work,
				diagnosisDraft: 'El título se inserta dentro de la consulta.',
			},
		})
		expect(diagnosed.status).toBe('applied')
		const base = diagnosed.status === 'rejected' ? null : diagnosed.record
		const copy = base?.caseEvidence?.snapshot as BibliotecaVivaCaseSnapshot

		const routine = execution('BV-018', 'redes')
		const reported = execution('BV-019', BV_REPORT_TITLE)
		const technical = await h.submit('technical', {
			...copy,
			state: {
				...copy.state,
				executions: [routine, reported],
				appliedRevision: {
					id: 'R1',
					number: 1,
					config: BV_REFERENCE_CONFIG,
					code: BV_CODE_REFERENCE,
					label: 'Separar la consulta y sus valores',
					savedAt: serverTime,
					appliedAt: serverTime,
				},
			},
			work: {
				...copy.work,
				decision: 'Separé la consulta de sus valores.',
				interpretation: 'Las búsquedas mantienen su función.',
				interventionReady: true,
				selectedRoutineExecutionId: routine.id,
				selectedReportExecutionId: reported.id,
			},
		})
		expect(technical.status).toBe('applied')
		const delivered = technical.status === 'rejected' ? null : technical.record
		expect(delivered?.delivery?.teacherBatteryId).toBe(
			'bibliotecaviva-simple-server-bqc-1',
		)
		expect(
			delivered?.tests.filter((test) => test.source === 'teacher'),
		).toHaveLength(7)
		expect(
			delivered?.tests.filter((test) => test.source === 'student'),
		).toHaveLength(2)
		expect(
			delivered?.tests.find((test) => test.source === 'student')?.outcome,
		).toBe('pass')

		const frozen = delivered?.caseEvidence
			?.snapshot as BibliotecaVivaCaseSnapshot
		expect(frozen.state.artifactSubmitted).toBe(true)
		expect(frozen.work.verification?.Q).toBe(true)
		const report = await h.submit('report', {
			...frozen,
			work: {
				...frozen.work,
				reportDraft:
					'El historial volvió a mostrar únicamente los préstamos propios.',
			},
		})
		expect(report.status).toBe('applied')
		const record = await h.store.load('ledger-bv')
		expect(record?.explanations.at(-1)?.promptId).toBe(
			'cwe-89-bibliotecaviva-report',
		)
	})

	it('replays an identical operation without duplicating receipts', async () => {
		const h = await harness()
		const snapshot = {
			...draft(),
			state: { ...draft().state, sealedDiagnosis: 'Diagnóstico' },
			work: { ...draft().work, diagnosisDraft: 'Diagnóstico' },
		}
		const first = await h.submit('diagnosis', snapshot, 'same-operation')
		expect(first.status).toBe('applied')
		const second = await submitCaseEvidence(
			h.service,
			'ledger-bv',
			'actor-1',
			{
				operationId: 'same-operation',
				expectedCaseRevision: 0,
				checkpoint: 'diagnosis',
				snapshot,
			},
			serverTime,
		)
		expect(second.status).toBe('replayed')
		const record = await h.store.load('ledger-bv')
		expect(record?.caseEvidence?.receipts).toHaveLength(1)
	})

	it('rejects the AndinaPay version set for a BibliotecaViva attempt', async () => {
		const store = new InMemoryAttemptStore()
		const service = new AttemptService(store, () => serverTime)
		await service.create({
			attemptId: 'ledger-bv-version',
			caseId: 'cwe-89-bibliotecaviva',
			actorPseudonym: 'actor-1',
			versions: {
				task: 'cybersim-2.0-andinapay',
				form: 'A',
				fixtures: 'andinapay-fixtures-1',
				engine: 'ecs-1',
				verifier: 'andinapay-verifier-1',
				rubric: 'andinapay-rubric-1',
				aids: 'A0-A3',
			},
		})
		await expect(
			submitCaseEvidence(
				service,
				'ledger-bv-version',
				'actor-1',
				{
					operationId: 'wrong-versions',
					expectedCaseRevision: 0,
					checkpoint: 'draft',
					snapshot: draft(),
				},
				serverTime,
			),
		).rejects.toMatchObject({ code: 'CASE_VERSION_MISMATCH', status: 409 })
	})
})
