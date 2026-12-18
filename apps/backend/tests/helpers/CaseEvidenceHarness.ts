import {
	AttemptService,
	InMemoryAttemptStore,
	type StoreSaveResult,
} from '@cybersim/attempt-ledger'
import {
	ANDINAPAY_CASE_VERSIONS,
	type AndinaPayCaseSnapshot,
	type AndinaPayObservation,
	type AndinaPayReview,
	type AndinaPayState,
	andinaPayConfigSignature,
	andinaPayEffectiveState,
	applyAndinaPay,
	createAndinaPayState,
	emptyAndinaPayWork,
} from '@cybersim/exercises'
import type {
	AttemptRecord,
	AttemptVersionSet,
	CaseCheckpoint,
	InvestigatedCaseId,
} from '@cybersim/scenario-contract'
import { submitCaseEvidence } from '../../src/attempt/infrastructure/CaseEvidenceController.js'

export const versions = {
	task: ANDINAPAY_CASE_VERSIONS.task,
	form: ANDINAPAY_CASE_VERSIONS.form,
	fixtures: ANDINAPAY_CASE_VERSIONS.fixtures,
	engine: ANDINAPAY_CASE_VERSIONS.engine,
	verifier: ANDINAPAY_CASE_VERSIONS.verifier,
	rubric: ANDINAPAY_CASE_VERSIONS.rubric,
	aids: ANDINAPAY_CASE_VERSIONS.aids,
} as const
export const serverTime = '2026-11-27T12:00:00.000Z'

class FailingStore extends InMemoryAttemptStore {
	failSave = false
	async save(
		record: AttemptRecord,
		expectedSequence: number,
	): Promise<StoreSaveResult> {
		if (this.failSave)
			return {
				ok: false,
				code: 'persistence-failure',
				detail: 'Injected database outage',
			}
		return super.save(record, expectedSequence)
	}
}

export function draft(): AndinaPayCaseSnapshot {
	return {
		schemaVersion: 2,
		versions: { ...ANDINAPAY_CASE_VERSIONS },
		state: createAndinaPayState(),
		work: emptyAndinaPayWork(),
		noticeRead: false,
		revision: 0,
		storageError: null,
	}
}

export async function genericCaseHarness(input: {
	readonly caseId: InvestigatedCaseId
	readonly versions: AttemptVersionSet
	readonly attemptId?: string
	readonly actor?: string
}) {
	const store = new InMemoryAttemptStore()
	const service = new AttemptService(store, () => serverTime)
	const attemptId = input.attemptId ?? 'ledger-1'
	const actor = input.actor ?? 'actor-1'
	const created = await service.create({
		attemptId,
		caseId: input.caseId,
		actorPseudonym: actor,
		versions: input.versions,
	})
	if (created.status !== 'applied')
		throw new Error(
			created.status === 'rejected'
				? created.errors.join(' ')
				: 'attempt not created',
		)
	return {
		service,
		store,
		attemptId,
		actor,
		read: async () => {
			const result = await service.read(attemptId, actor)
			if (result.status !== 'ok') throw new Error('Record not found')
			return result.record
		},
	}
}

export async function caseHarness(actor = 'actor-1') {
	const store = new FailingStore()
	const service = new AttemptService(store, () => serverTime)
	await service.create({
		attemptId: 'ledger-1',
		caseId: 'cwe-321-andinapay',
		actorPseudonym: actor,
		versions,
	})
	let operation = 0
	return {
		service,
		store,
		actor,
		read: async () => {
			const result = await service.read('ledger-1', actor)
			if (result.status !== 'ok') throw new Error('Record not found')
			return result.record
		},
		submit: async (
			checkpoint: CaseCheckpoint,
			snapshot: AndinaPayCaseSnapshot,
			overrides: Record<string, unknown> = {},
		) => {
			const record = await store.load('ledger-1')
			return submitCaseEvidence(
				service,
				'ledger-1',
				actor,
				{
					operationId: `operation-${++operation}`,
					expectedCaseRevision: record?.caseEvidence?.revision ?? 0,
					checkpoint,
					snapshot,
					...overrides,
				},
				serverTime,
			)
		},
	}
}

export async function diagnosed(h: Awaited<ReturnType<typeof caseHarness>>) {
	const copy = draft()
	const outcome = await h.submit('diagnosis', {
		...copy,
		noticeRead: true,
		state: { ...copy.state, evidence: ['AP-H2', 'keys/inventory.csv'] },
		work: {
			...copy.work,
			diagnosisDraft:
				'Una clave del historial permite recuperar registros concretos. El vector de salida no está determinado.',
		},
	})
	if (outcome.status === 'rejected') throw new Error(outcome.errors.join(' '))
	return outcome.record.caseEvidence
		?.snapshot as unknown as AndinaPayCaseSnapshot
}

export function observation(
	state: AndinaPayState,
	options: {
		readonly observationId?: string
		readonly instrumentId?:
			| 'service_state'
			| 'read_record'
			| 'create_operation'
			| 'read_historical_copy'
			| 'check_current_copy'
		readonly target?: string
		readonly result?: string
		readonly summary?: string
	} = {},
): AndinaPayObservation {
	const instrumentId = options.instrumentId ?? 'service_state'
	return {
		observationId: options.observationId ?? 'obs-1',
		instrumentId,
		instrumentVersion: ANDINAPAY_CASE_VERSIONS.instruments,
		input: options.target ? { target: options.target } : {},
		outcome: 'completed',
		result: options.result ?? 'running_with_exposed_token',
		summary:
			options.summary ??
			'El servicio está en ejecución y usa la credencial publicada en el aviso.',
		at: serverTime,
		revision: 1,
		effectiveVersion: andinaPayConfigSignature(state),
		effective: andinaPayEffectiveState(state),
		plan: {
			planId: 'plan-1',
			version: 1,
			question: '¿Qué estado tiene el servicio?',
			expectation: '',
			uncertainty: true,
		},
	}
}

export async function interventionReview(
	state: AndinaPayState,
	options: { readonly reviewId?: string } = {},
): Promise<AndinaPayReview> {
	const outcome = await applyAndinaPay(state, {
		kind: 'run_intervention_review',
		at: serverTime,
		reviewId: options.reviewId ?? 'review-1',
	})
	if (!outcome.ok) throw new Error(`${outcome.code}: ${outcome.detail}`)
	const review = outcome.state.reviews.at(-1)
	if (!review) throw new Error('missing review')
	return review
}

export function technical(copy: AndinaPayCaseSnapshot): AndinaPayCaseSnapshot {
	const observationEntry = observation(copy.state)
	return {
		...copy,
		state: {
			...copy.state,
			observations: [observationEntry],
		},
		work: {
			...copy.work,
			decision: 'Conservo esta configuración para contrastar sus límites.',
			currentConclusion:
				'La credencial efectiva sigue siendo la publicada; queda pendiente cambiarla.',
			interpretation:
				'La lectura legítima funciona; no he corregido todavía la exposición.',
			reportDraft:
				'Conseguí observar el estado inicial; queda pendiente aplicar la nueva credencial.',
			testPlan: {
				planId: 'plan-1',
				version: 1,
				question: '¿Qué estado tiene el servicio?',
				expectation: '',
				uncertainty: true,
				updatedAt: serverTime,
			},
			testHistory: [observationEntry],
		},
	}
}

export function finalCandidate(
	copy: AndinaPayCaseSnapshot,
	report = 'Informe final: persiste la exposición de la copia histórica.',
): AndinaPayCaseSnapshot {
	return {
		...copy,
		work: {
			...copy.work,
			reportDraft: report,
			currentConclusion:
				copy.work.currentConclusion ||
				'La copia histórica sigue expuesta; lo demás queda declarado.',
		},
	}
}
