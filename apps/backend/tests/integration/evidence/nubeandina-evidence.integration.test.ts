import { AttemptService, InMemoryAttemptStore } from '@cybersim/attempt-ledger'
import {
	createNubeAndinaCaseState,
	emptyNubeAndinaWork,
	NUBEANDINA_CASE_VERSIONS,
	type NubeAndinaCaseSnapshot,
} from '@cybersim/exercises'
import { describe, expect, it } from 'vitest'
import { submitCaseEvidence } from '../../../src/attempt/infrastructure/CaseEvidenceController.js'

const serverTime = '2026-12-14T12:00:00.000Z'

async function harness(
	overrides: Partial<typeof NUBEANDINA_CASE_VERSIONS> = {},
) {
	const store = new InMemoryAttemptStore()
	const service = new AttemptService(store, () => serverTime)
	const created = await service.create({
		attemptId: 'nd-ledger',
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
			...overrides,
		},
	})
	expect(created.status).toBe('applied')
	let operation = 0
	return {
		submit: async (body: Record<string, unknown>, operationId?: string) =>
			submitCaseEvidence(
				service,
				'nd-ledger',
				'actor-nd',
				{
					operationId: operationId ?? `nd-operation-${++operation}`,
					expectedCaseRevision: 0,
					...body,
				},
				serverTime,
			),
	}
}

describe('NubeAndina case evidence', () => {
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

		const replay = await h.submit(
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
