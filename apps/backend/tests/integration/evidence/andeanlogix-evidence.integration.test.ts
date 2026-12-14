import { AttemptService, InMemoryAttemptStore } from '@cybersim/attempt-ledger'
import {
	AL_CASE_VERSIONS,
	type AlCaseSnapshot,
	createAndeanLogixCaseState,
	emptyAndeanLogixWork,
} from '@cybersim/exercises'
import { describe, expect, it } from 'vitest'
import { submitCaseEvidence } from '../../../src/attempt/infrastructure/CaseEvidenceController.js'

const serverTime = '2026-12-14T12:00:00.000Z'

async function harness(overrides: Partial<typeof AL_CASE_VERSIONS> = {}) {
	const store = new InMemoryAttemptStore()
	const service = new AttemptService(store, () => serverTime)
	const created = await service.create({
		attemptId: 'al-ledger',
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
			...overrides,
		},
	})
	expect(created.status).toBe('applied')
	let operation = 0
	return {
		submit: async (body: Record<string, unknown>, operationId?: string) =>
			submitCaseEvidence(
				service,
				'al-ledger',
				'actor-al',
				{
					operationId: operationId ?? `al-operation-${++operation}`,
					expectedCaseRevision: 0,
					...body,
				},
				serverTime,
			),
	}
}

describe('AndeanLogix case evidence', () => {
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

		const replay = await h.submit(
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
