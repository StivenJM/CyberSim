import { AttemptService, InMemoryAttemptStore } from '@cybersim/attempt-ledger'
import {
	createTalentoAndinoCaseState,
	emptyTalentoAndinoCaseWork,
	runTalentoAndinoUpload,
	TA_VERSIONS,
	type TaExecution,
	type TalentoAndinoCaseSnapshot,
	type TaRevision,
} from '@cybersim/exercises'
import { describe, expect, it } from 'vitest'
import { submitCaseEvidence } from '../../../src/attempt/infrastructure/CaseEvidenceController.js'

const serverTime = '2026-12-10T12:00:00.000Z'

const REFERENCE: TaRevision = {
	id: 'R1',
	number: 1,
	policy: {
		validation: 'V2',
		size: 'L1',
		name: 'N1',
		storage: 'S1',
		delivery: 'D1',
		publication: 'P1',
	},
	inventory: ['quarantine:LG02', 'quarantine:LG03', 'migrate:LG01'],
	label: 'Contenido por campo · entrega por registro · inventario tratado',
	savedAt: serverTime,
	appliedAt: serverTime,
}

function uploadExecution(
	revision: TaRevision = REFERENCE,
	fixtureId = 'T01',
): TaExecution {
	const observed = runTalentoAndinoUpload({
		revision,
		fixtureId,
		origin: 'direct',
	})
	return {
		id: 'TA-TEST-001',
		at: serverTime,
		origin: 'student',
		operation: 'upload_direct',
		fixtureId,
		field: 'cv',
		actor: 'candidato-1',
		channel: null,
		revisionId: revision.id,
		revisionNumber: revision.number,
		inventoryVersion: revision.inventory.join('|'),
		expected: 'admit',
		expectedText: 'Espero que se admita.',
		observed,
		interpretation: 'La comprobación muestra el comportamiento de la revisión.',
		cannotInterpret: false,
	}
}

function draftSnapshot(
	revision: TaRevision = REFERENCE,
	inventory = REFERENCE.inventory,
): TalentoAndinoCaseSnapshot {
	const applied = { ...revision, inventory }
	const execution = uploadExecution(applied)
	const base = createTalentoAndinoCaseState()
	return {
		state: {
			...base,
			noticeRead: true,
			appliedRevision: applied,
			revisions: [applied],
			executions: [execution],
		},
		work: {
			...emptyTalentoAndinoCaseWork(),
			diagnosisDraft:
				'El receptor admite contenido por el filtro del navegador y guarda el nombre original en una carpeta pública.',
			decision:
				'Aplico validación por contenido y campo, límites, identificador interno, almacenamiento privado y entrega por registro.',
			interpretation:
				'La comprobación muestra que el documento legítimo se admite en la revisión aplicada.',
			interventionReady: true,
			selectedExecutionIds: [execution.id],
		},
		revision: 0,
		storageError: null,
	}
}

async function harness() {
	const store = new InMemoryAttemptStore()
	const service = new AttemptService(store, () => serverTime)
	await service.create({
		attemptId: 'ledger-ta',
		caseId: 'cwe-434-talentoandino',
		actorPseudonym: 'actor-1',
		versions: TA_VERSIONS,
	})
	let operation = 0
	const submit = async (
		checkpoint: 'diagnosis' | 'technical' | 'report',
		snapshot: TalentoAndinoCaseSnapshot,
		operationId = `ta-${++operation}`,
	) => {
		const record = await store.load('ledger-ta')
		return submitCaseEvidence(
			service,
			'ledger-ta',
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

describe('TalentoAndino case evidence', () => {
	it('seals the diagnosis, freezes the delivered revision and runs the teacher battery', async () => {
		const h = await harness()
		const base = draftSnapshot()
		const diagnosis = await h.submit('diagnosis', base)
		expect(diagnosis.status).toBe('applied')
		const sealed =
			diagnosis.status === 'rejected'
				? null
				: (diagnosis.record.caseEvidence
						?.snapshot as unknown as TalentoAndinoCaseSnapshot)
		expect(sealed?.state.sealedDiagnosis).toContain('receptor')
		if (!sealed) throw new Error('missing sealed snapshot')

		const technical = await h.submit('technical', {
			...sealed,
			work: {
				...sealed.work,
				decision:
					'Aplico validación por contenido y campo, límites, identificador interno, almacenamiento privado y entrega por registro.',
				interpretation:
					'La comprobación muestra que el documento legítimo se admite en la revisión aplicada.',
				interventionReady: true,
				selectedExecutionIds: ['TA-TEST-001'],
			},
		})
		expect(technical.status).toBe('applied')
		const delivered = technical.status === 'rejected' ? null : technical.record
		expect(delivered?.delivery?.teacherBatteryId).toBe(
			'talentoandino-server-bqc-1',
		)
		expect(
			delivered?.tests.filter((test) => test.source === 'teacher'),
		).toHaveLength(9)
		expect(
			delivered?.tests.filter((test) => test.source === 'student'),
		).toHaveLength(1)

		const frozen = delivered?.caseEvidence
			?.snapshot as TalentoAndinoCaseSnapshot
		expect(frozen.state.artifactSubmitted).toBe(true)
		expect(frozen.work.verification?.B).toBe(true)
		expect(frozen.work.verification?.Q).toBe(true)
		expect(frozen.work.verification?.C['TA-C1']).toBe(true)
		expect(frozen.work.delivery?.appliedRevision.id).toBe('R1')

		const report = await h.submit('report', {
			...frozen,
			work: {
				...frozen.work,
				reportDraft:
					'El servicio rechazó los archivos no admitidos y conservó las postulaciones legítimas.',
			},
		})
		expect(report.status).toBe('applied')
		const record = await h.store.load('ledger-ta')
		expect(record?.caseEvidence?.checkpoints).toHaveLength(3)
		expect(record?.explanations.at(-1)?.promptId).toBe(
			'cwe-434-talentoandino-report',
		)
	})

	it('lets the teacher battery fail TA-Q5 when the delivered inventory did not isolate both objects', async () => {
		const h = await harness()
		const base = draftSnapshot(REFERENCE, ['migrate:LG01', 'quarantine:LG02'])
		const diagnosis = await h.submit('diagnosis', base)
		const sealed =
			diagnosis.status === 'rejected'
				? null
				: (diagnosis.record.caseEvidence
						?.snapshot as unknown as TalentoAndinoCaseSnapshot)
		if (!sealed) throw new Error('missing sealed snapshot')
		const technical = await h.submit('technical', sealed)
		expect(technical.status).toBe('applied')
		const delivered = technical.status === 'rejected' ? null : technical.record
		const frozen = delivered?.caseEvidence
			?.snapshot as TalentoAndinoCaseSnapshot
		expect(frozen.work.verification?.Q).toBe(false)
		const q5 = delivered?.tests.find(
			(test) => test.source === 'teacher' && test.testId === 'TA-Q5',
		)
		expect(q5?.outcome).toBe('fail')
		// The battery did not add the missing quarantine action to the snapshot.
		expect(frozen.state.appliedRevision.inventory).not.toContain(
			'quarantine:LG03',
		)
	})

	it('replays an identical operation without duplicating receipts', async () => {
		const h = await harness()
		const snapshot = draftSnapshot()
		const first = await h.submit('diagnosis', snapshot, 'same-ta-operation')
		expect(first.status).toBe('applied')
		const second = await submitCaseEvidence(
			h.service,
			'ledger-ta',
			'actor-1',
			{
				operationId: 'same-ta-operation',
				expectedCaseRevision: 0,
				checkpoint: 'diagnosis',
				snapshot,
			},
			serverTime,
		)
		expect(second.status).toBe('replayed')
		const record = await h.store.load('ledger-ta')
		expect(record?.caseEvidence?.receipts).toHaveLength(1)
	})

	it('rejects an AndinaPay version set for a TalentoAndino attempt', async () => {
		const store = new InMemoryAttemptStore()
		const service = new AttemptService(store, () => serverTime)
		await service.create({
			attemptId: 'ledger-ta-version',
			caseId: 'cwe-434-talentoandino',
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
				'ledger-ta-version',
				'actor-1',
				{
					operationId: 'wrong-versions',
					expectedCaseRevision: 0,
					checkpoint: 'draft',
					snapshot: draftSnapshot(),
				},
				serverTime,
			),
		).rejects.toMatchObject({ code: 'CASE_VERSION_MISMATCH', status: 409 })
	})
})
