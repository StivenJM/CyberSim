import { AttemptService, InMemoryAttemptStore } from '@cybersim/attempt-ledger'
import {
	createTalentoAndinoCaseState,
	emptyTalentoAndinoCaseWork,
	evaluateTalentoAndinoReview,
	runTalentoAndinoUpload,
	TA_FIXTURES_VERSION,
	TA_FLOW_VERSION,
	TA_LEGACY_FLOW_VERSION,
	TA_LEGACY_INITIAL_REVISION,
	TA_REVIEW_VERSION,
	TA_VERSIONS,
	type TaDocumentState,
	type TaExecution,
	type TalentoAndinoCaseSnapshot,
	type TaReview,
	type TaRevision,
	taInventoryVersion,
	taReviewConfigurationSignature,
} from '@cybersim/exercises'
import { validateAttemptRecord } from '@cybersim/scenario-contract'
import { describe, expect, it } from 'vitest'
import { submitCaseEvidence } from '../../../src/attempt/infrastructure/CaseEvidenceController.js'

const serverTime = '2026-12-10T12:00:00.000Z'

const LEGACY_TA_VERSIONS = {
	task: TA_VERSIONS.task,
	form: TA_VERSIONS.form,
	fixtures: TA_VERSIONS.fixtures,
	engine: TA_VERSIONS.engine,
	verifier: TA_VERSIONS.verifier,
	rubric: TA_VERSIONS.rubric,
	aids: TA_VERSIONS.aids,
} as const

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

const RECEPTION_REFERENCE: TaRevision = {
	id: 'R1',
	number: 1,
	reception: 'content_validation',
	label: 'Recepción: Comprobar contenido antes de admitir',
	savedAt: serverTime,
	appliedAt: serverTime,
}

const RECEPTION_DOCUMENTS: TaDocumentState = {
	isolated: ['LG02'],
	deleted: ['LG03'],
	migrated: [],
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
		inventoryVersion: taInventoryVersion(revision),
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

async function harness(
	options: {
		readonly flow?: boolean
		readonly legacyFlow?: boolean
		readonly attemptId?: string
	} = {},
) {
	const attemptId = options.attemptId ?? 'ledger-ta'
	const store = new InMemoryAttemptStore()
	const service = new AttemptService(store, () => serverTime)
	await service.create({
		attemptId,
		caseId: 'cwe-434-talentoandino',
		actorPseudonym: 'actor-1',
		versions: options.flow
			? TA_VERSIONS
			: options.legacyFlow
				? { ...LEGACY_TA_VERSIONS, flow: TA_LEGACY_FLOW_VERSION }
				: LEGACY_TA_VERSIONS,
	})
	let operation = 0
	const submit = async (
		checkpoint: 'diagnosis' | 'technical' | 'report',
		snapshot: TalentoAndinoCaseSnapshot,
		operationId = `ta-${++operation}`,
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
	return { service, store, submit, attemptId }
}

function automaticReview(
	applied: TaRevision,
	documents?: TaDocumentState,
): TaReview {
	const evaluation = evaluateTalentoAndinoReview(applied, null, {
		source: 'client',
		documents,
	})
	return {
		reviewId: 'review-1',
		at: serverTime,
		verifierVersion: TA_REVIEW_VERSION,
		dataVersion: TA_FIXTURES_VERSION,
		appliedRevisionId: applied.id,
		appliedRevisionNumber: applied.number,
		savedRevisionId: null,
		configurationSignature: taReviewConfigurationSignature(applied, null),
		conditions: evaluation.conditions,
		incidents: evaluation.incidents,
		...(documents ? { documentState: documents } : {}),
		revision: 1,
	}
}

function newFlowSnapshot(
	overrides: Partial<TalentoAndinoCaseSnapshot> = {},
): TalentoAndinoCaseSnapshot {
	return {
		state: {
			...createTalentoAndinoCaseState(),
			noticeRead: true,
			...(overrides.state ?? {}),
		},
		work: {
			...emptyTalentoAndinoCaseWork(),
			...(overrides.work ?? {}),
		},
		revision: overrides.revision ?? 0,
		storageError: null,
	}
}

describe('TalentoAndino case evidence', () => {
	it('closes a reception attempt directly with the initial version and its teacher battery', async () => {
		expect(TA_FLOW_VERSION).toBe('talentoandino-flow-3')
		const h = await harness({ flow: true, attemptId: 'ledger-ta-new' })
		const snapshot = newFlowSnapshot({
			work: {
				...emptyTalentoAndinoCaseWork(),
				reportDraft: 'No alcancé a cambiar las reglas; queda pendiente.',
				diagnosisDraft: 'El receptor parece aceptar todo.',
			},
		})
		const saved = await h.submit('report', snapshot, 'ta-new-report')
		if (saved.status === 'rejected') throw new Error(saved.errors.join(' | '))
		expect(saved.status).toBe('applied')
		const record = await h.store.load('ledger-ta-new')
		expect(record?.status).toBe('delivered')
		expect(record?.diagnosis).toBeUndefined()
		expect(record?.delivery?.teacherBatteryId).toBe(
			'talentoandino-server-bqc-1',
		)
		expect(
			record?.tests.filter((test) => test.source === 'teacher'),
		).toHaveLength(9)
		expect(record?.explanations.at(-1)?.promptId).toBe(
			'cwe-434-talentoandino-report',
		)
		const closed = record?.caseEvidence
			?.snapshot as unknown as TalentoAndinoCaseSnapshot
		expect(closed.state.artifactSubmitted).toBe(true)
		expect(closed.state.reportSubmitted).toBe(true)
		expect(closed.work.closure?.report).toContain('queda pendiente')
		expect(closed.work.closure?.appliedRevision.id).toBe('R0')
		expect(closed.work.closure?.appliedRevision.reception).toBe('declared_only')
		expect(closed.work.closure?.versions.flow).toBe(TA_FLOW_VERSION)
		expect(closed.work.closure?.verification?.Q).toBe(false)
		expect(validateAttemptRecord(record as never)).toEqual({
			ok: true,
			errors: [],
		})
		const replay = await submitCaseEvidence(
			h.service,
			'ledger-ta-new',
			'actor-1',
			{
				operationId: 'ta-new-report',
				expectedCaseRevision: 0,
				checkpoint: 'report',
				snapshot,
			},
			serverTime,
		)
		expect(replay.status).toBe('replayed')
	})

	it('keeps applied reception revision, operations and automatic review in one closure with separate provenance', async () => {
		const h = await harness({ flow: true, attemptId: 'ledger-ta-valid' })
		const run = uploadExecution(RECEPTION_REFERENCE)
		const review = automaticReview(RECEPTION_REFERENCE, RECEPTION_DOCUMENTS)
		const snapshot = newFlowSnapshot({
			state: {
				...createTalentoAndinoCaseState(),
				noticeRead: true,
				appliedRevision: RECEPTION_REFERENCE,
				revisions: [RECEPTION_REFERENCE],
				documentState: RECEPTION_DOCUMENTS,
				executions: [run],
				reviews: [review],
			},
			work: {
				...emptyTalentoAndinoCaseWork(),
				diagnosisDraft:
					'La recepción comprueba el tamaño y el tipo declarado, pero no el contenido.',
				decision:
					'Compruebo el contenido antes de admitir y trato los archivos sospechosos.',
				reportDraft:
					'Las postulaciones válidas se conservaron y los archivos ajenos se rechazaron.',
			},
		})
		const saved = await h.submit('report', snapshot)
		if (saved.status === 'rejected') throw new Error(saved.errors.join(' | '))
		expect(saved.status).toBe('applied')
		const record = await h.store.load('ledger-ta-valid')
		const studentTests =
			record?.tests.filter((test) => test.source === 'student') ?? []
		expect(studentTests).toHaveLength(2)
		expect(studentTests.map((test) => test.instrumentId)).toEqual([
			'talentoandino_upload_direct',
			'automatic_intervention_review',
		])
		expect(studentTests[1]).toMatchObject({
			input: 'R1',
			outcome: 'pass',
		})
		const closed = record?.caseEvidence
			?.snapshot as unknown as TalentoAndinoCaseSnapshot
		expect(closed.work.closure).toMatchObject({
			diagnosis:
				'La recepción comprueba el tamaño y el tipo declarado, pero no el contenido.',
			decision:
				'Compruebo el contenido antes de admitir y trato los archivos sospechosos.',
			report:
				'Las postulaciones válidas se conservaron y los archivos ajenos se rechazaron.',
			appliedRevision: RECEPTION_REFERENCE,
		})
		expect(closed.work.closure?.reviews).toEqual([review])
		expect(closed.work.closure?.executions).toEqual([run])
		expect(
			record?.tests.filter((test) => test.source === 'teacher'),
		).toHaveLength(9)
		expect(validateAttemptRecord(record as never)).toEqual({
			ok: true,
			errors: [],
		})
	})

	it('rejects tampered automatic reviews and executions from unknown revisions', async () => {
		const h = await harness({ flow: true, attemptId: 'ledger-ta-bad' })
		const run = uploadExecution(RECEPTION_REFERENCE)
		const review = automaticReview(RECEPTION_REFERENCE, RECEPTION_DOCUMENTS)
		const tampered: TaReview = {
			...review,
			conditions: review.conditions.map((condition, index) =>
				index === 1
					? {
							...condition,
							status: 'met' as const,
							summary: 'Resultado inventado.',
						}
					: condition,
			),
		}
		const base = newFlowSnapshot({
			state: {
				...createTalentoAndinoCaseState(),
				noticeRead: true,
				appliedRevision: RECEPTION_REFERENCE,
				revisions: [RECEPTION_REFERENCE],
				documentState: RECEPTION_DOCUMENTS,
				executions: [run],
				reviews: [tampered],
			},
			work: {
				...emptyTalentoAndinoCaseWork(),
				reportDraft: 'Informe.',
			},
		})
		await expect(h.submit('report', base)).rejects.toMatchObject({
			status: 422,
		})
		const foreign = { ...run, revisionId: 'R9', revisionNumber: 9 }
		await expect(
			h.submit('report', {
				...base,
				state: { ...base.state, executions: [foreign], reviews: [review] },
			}),
		).rejects.toMatchObject({ status: 422 })
	})

	it('lets an old open attempt complete with the direct closure without inventing a sealed diagnosis', async () => {
		const h = await harness({ attemptId: 'ledger-ta-open' })
		const snapshot = newFlowSnapshot({
			work: {
				...emptyTalentoAndinoCaseWork(),
				diagnosisDraft: 'Diagnóstico escrito tarde.',
				reportDraft: 'Informe de un intento abierto anterior.',
			},
		})
		const saved = await h.submit('report', snapshot)
		if (saved.status === 'rejected') throw new Error(saved.errors.join(' | '))
		expect(saved.status).toBe('applied')
		const record = await h.store.load('ledger-ta-open')
		expect(record?.diagnosis).toBeUndefined()
		const closed = record?.caseEvidence
			?.snapshot as unknown as TalentoAndinoCaseSnapshot
		expect(closed.work.closure?.diagnosis).toBe('Diagnóstico escrito tarde.')
		expect(validateAttemptRecord(record as never)).toEqual({
			ok: true,
			errors: [],
		})
	})

	it('keeps a legacy flow-2 attempt closable with its policy revision semantics', async () => {
		const h = await harness({
			legacyFlow: true,
			attemptId: 'ledger-ta-flow2',
		})
		const base = draftSnapshot()
		const snapshot: TalentoAndinoCaseSnapshot = {
			...base,
			state: {
				...base.state,
				executions: [
					{ ...uploadExecution(TA_LEGACY_INITIAL_REVISION), id: 'TA-TEST-000' },
					...base.state.executions,
				],
				reviews: [automaticReview(TA_LEGACY_INITIAL_REVISION)],
			},
			work: {
				...base.work,
				reportDraft:
					'Informe de un intento anterior con reglas e inventario guardados.',
			},
		}
		const saved = await h.submit('report', snapshot)
		if (saved.status === 'rejected') throw new Error(saved.errors.join(' | '))
		expect(saved.status).toBe('applied')
		const record = await h.store.load('ledger-ta-flow2')
		expect(record?.versions.flow).toBe(TA_LEGACY_FLOW_VERSION)
		const closed = record?.caseEvidence
			?.snapshot as unknown as TalentoAndinoCaseSnapshot
		expect(closed.state.appliedRevision).toMatchObject({
			policy: REFERENCE.policy,
			inventory: REFERENCE.inventory,
		})
		expect(closed.state.appliedRevision.reception).toBeUndefined()
		expect(closed.work.closure?.versions.flow).toBe(TA_LEGACY_FLOW_VERSION)
		expect(closed.work.closure?.reviews[0]?.appliedRevisionId).toBe('R0')
		expect(
			closed.work.closure?.executions.map((entry) => entry.revisionId),
		).toEqual(['R0', 'R1'])
		expect(closed.work.closure?.verification?.Q).toBe(true)
		expect(
			record?.tests.filter((test) => test.source === 'teacher'),
		).toHaveLength(9)
		expect(validateAttemptRecord(record as never)).toEqual({
			ok: true,
			errors: [],
		})
	})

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
