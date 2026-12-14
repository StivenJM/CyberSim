import { AttemptService, InMemoryAttemptStore } from '@cybersim/attempt-ledger'
import {
	type BibliotecaVivaCaseSnapshot,
	BV_CODE_REFERENCE,
	BV_REFERENCE_CONFIG,
	BV_REPORT_TITLE,
	BV_SIMPLIFIED_FIXTURES,
	BV_SIMPLIFIED_VERIFIER,
	type BvExecution,
	createBibliotecaVivaCaseState,
	emptyBibliotecaVivaWork,
	runBvSearch,
} from '@cybersim/exercises'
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

async function harness() {
	const store = new InMemoryAttemptStore()
	const service = new AttemptService(store, () => serverTime)
	await service.create({
		attemptId: 'ledger-bv',
		caseId: 'cwe-89-bibliotecaviva',
		actorPseudonym: 'actor-1',
		versions,
	})
	let operation = 0
	const submit = async (
		checkpoint: 'diagnosis' | 'technical' | 'report',
		snapshot: BibliotecaVivaCaseSnapshot,
		operationId = `bv-${++operation}`,
	) => {
		const record = await store.load('ledger-bv')
		return submitCaseEvidence(
			service,
			'ledger-bv',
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

describe('BibliotecaViva case evidence', () => {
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
