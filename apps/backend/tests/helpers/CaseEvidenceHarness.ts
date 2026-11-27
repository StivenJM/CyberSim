import {
	AttemptService,
	InMemoryAttemptStore,
	type StoreSaveResult,
} from '@cybersim/attempt-ledger'
import {
	type AndinaPayCaseSnapshot,
	createAndinaPayState,
	emptyAndinaPayWork,
} from '@cybersim/exercises'
import type { AttemptRecord, CaseCheckpoint } from '@cybersim/scenario-contract'
import { submitCaseEvidence } from '../../src/attempt/infrastructure/CaseEvidenceController.js'

export const versions = {
	task: 'cybersim-2.0-andinapay',
	form: 'A',
	fixtures: 'andinapay-fixtures-1',
	engine: 'ecs-1',
	verifier: 'andinapay-verifier-1',
	rubric: 'andinapay-rubric-1',
	aids: 'A0-A3',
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
		state: createAndinaPayState(),
		work: emptyAndinaPayWork(),
		noticeRead: false,
		revision: 0,
		storageError: null,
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

export function technical(copy: AndinaPayCaseSnapshot): AndinaPayCaseSnapshot {
	return {
		...copy,
		state: { ...copy.state, checks: [{ checkId: 'B1', passed: true }] },
		work: {
			...copy.work,
			decision: 'Conservo esta configuración para contrastar sus límites.',
			interventionReady: true,
			interpretation:
				'La lectura legítima funciona; no he corregido todavía la exposición.',
			expected: { B1: 'La aplicación debería leer sus registros.' },
			testHistory: [
				{
					checkId: 'B1',
					expected: 'La aplicación debería leer sus registros.',
					passed: true,
					revision: 1,
					at: serverTime,
					state: copy.state,
				},
			],
		},
	}
}
