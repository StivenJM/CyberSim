import { describe, expect, it, vi } from 'vitest'
import { createAndeanLogixStore } from '../src/visual/features/andeanlogix/state/caseProgress'
import {
	type CaseSubmissionClient,
	CaseSubmissionError,
} from '../src/visual/features/andinapay/state/CaseSubmissionClient'
import { createCaseStore as createAndinaPayStoreForTest } from '../src/visual/features/andinapay/state/caseProgress'
import { createBibliotecaVivaStore } from '../src/visual/features/bibliotecaviva/state/caseProgress'
import { createNubeAndinaStore } from '../src/visual/features/nubeandina/state/caseProgress'
import { createTalentoAndinoStore } from '../src/visual/features/talentoandino/state/caseProgress'

function memoryStorage() {
	const values = new Map<string, string>()
	return {
		values,
		getItem: (key: string) => values.get(key) ?? null,
		setItem: (key: string, value: string) => {
			values.set(key, value)
		},
	}
}

function serverClient(load = null) {
	return {
		attemptId: 'ledger-1',
		finalReceipt: null,
		load: async () => load,
		submit: vi.fn(),
	} as unknown as CaseSubmissionClient
}

const cases = [
	{
		name: 'AndinaPay',
		create: (key: string, storage: ReturnType<typeof memoryStorage>) =>
			createAndinaPayStoreForTest(key, storage, {
				requireServerConfirmation: true,
			}),
	},
	{
		name: 'BibliotecaViva',
		create: (key: string, storage: ReturnType<typeof memoryStorage>) =>
			createBibliotecaVivaStore(key, storage, {
				requireServerConfirmation: true,
			}),
	},
	{
		name: 'TalentoAndino',
		create: (key: string, storage: ReturnType<typeof memoryStorage>) =>
			createTalentoAndinoStore(key, storage, {
				requireServerConfirmation: true,
			}),
	},
	{
		name: 'AndeanLogix',
		create: (key: string, storage: ReturnType<typeof memoryStorage>) =>
			createAndeanLogixStore(key, storage, {
				requireServerConfirmation: true,
			}),
	},
	{
		name: 'NubeAndina',
		create: (key: string, storage: ReturnType<typeof memoryStorage>) =>
			createNubeAndinaStore(key, storage, {
				requireServerConfirmation: true,
			}),
	},
] as const

describe('server-first case stores', () => {
	it('keeps newer local work when a conflicted draft was already received', async () => {
		const storage = memoryStorage()
		let remote: unknown = null
		const store = createAndeanLogixStore('race-review', storage, {
			requireServerConfirmation: true,
		})
		const client = {
			attemptId: 'ledger-1',
			finalReceipt: null,
			load: vi.fn(async () => remote),
			submit: vi.fn(
				async (pending: { operationId: string; snapshot: unknown }) => {
					remote = {
						revision: 1,
						snapshot: pending.snapshot,
						contentHash: 'hash',
						receipts: [{ operationId: pending.operationId }],
						checkpoints: [],
					}
					store.updateWork({ decision: 'Cambio posterior' })
					throw new CaseSubmissionError(409, 'CONFLICT', 'Conflicto')
				},
			),
		} as unknown as CaseSubmissionClient
		await store.connect(client, 'activity-1')
		await store.run({ kind: 'run_intervention_review' })
		await store.synchronize()
		expect(store.getSnapshot().state.reviews).toHaveLength(1)
		expect(store.getSnapshot().work.decision).toBe('Cambio posterior')
		expect(store.getSnapshot().persistence?.status).toBe('pending')
	})
	it('preserves an AndeanLogix review when the server rejects the draft and reconnects the same attempt', async () => {
		const storage = memoryStorage()
		const submit = vi
			.fn()
			.mockRejectedValue(
				new CaseSubmissionError(
					422,
					'INVALID',
					'El servidor rechazó la revisión.',
				),
			)
		const client = {
			attemptId: 'ledger-1',
			finalReceipt: null,
			load: vi.fn().mockResolvedValue(null),
			submit,
		} as unknown as CaseSubmissionClient
		const store = createAndeanLogixStore('case-review', storage, {
			requireServerConfirmation: true,
		})
		await store.connect(client, 'activity-1')
		await store.run({ kind: 'run_intervention_review' })
		await expect(store.synchronize()).rejects.toThrow(
			'El servidor rechazó la revisión.',
		)
		expect(store.getSnapshot().state.reviews).toHaveLength(1)
		expect(store.getSnapshot().persistence).toMatchObject({
			status: 'error',
			message: 'El servidor rechazó la revisión.',
		})
		await store.synchronize()
		expect(submit).toHaveBeenCalledTimes(1)
		const restored = createAndeanLogixStore('case-review', storage, {
			requireServerConfirmation: true,
		})
		await restored.connect(client, 'activity-1')
		expect(restored.getSnapshot().state.reviews).toHaveLength(1)
		expect(restored.getSnapshot().persistence?.status).toBe('error')
		submit.mockImplementationOnce(
			async (pending: { operationId: string; snapshot: unknown }) => ({
				snapshot: pending.snapshot,
				revision: 1,
				contentHash: 'hash',
				receipts: [{ operationId: pending.operationId }],
			}),
		)
		await restored.synchronize(true)
		expect(restored.getSnapshot().state.reviews).toHaveLength(1)
		expect(restored.getSnapshot().persistence?.status).toBe('synchronized')
		const different = createAndeanLogixStore('case-review', storage, {
			requireServerConfirmation: true,
		})
		await different.connect(client, 'activity-2')
		expect(different.getSnapshot().state.reviews).toHaveLength(0)
	})

	it('keeps local NubeAndina edits when the server rejects a draft', async () => {
		const storage = memoryStorage()
		const submit = vi
			.fn()
			.mockRejectedValue(
				new CaseSubmissionError(
					422,
					'INVALID_CASE_EVIDENCE',
					'Una ejecución conservada no coincide.',
				),
			)
		const client = {
			attemptId: 'ledger-1',
			finalReceipt: null,
			load: vi.fn().mockResolvedValue(null),
			submit,
		} as unknown as CaseSubmissionClient
		const store = createNubeAndinaStore('nd-rejected-draft', storage, {
			requireServerConfirmation: true,
		})
		await store.connect(client, 'activity-1')
		await store.run({
			kind: 'select_draft',
			diff: 'O4',
			commit: 'staged',
			dependency: '1.4.0',
		})
		await expect(store.synchronize()).rejects.toThrow(
			'Una ejecución conservada no coincide.',
		)
		expect(store.getSnapshot().state.draftRevision?.diff).toBe('O4')
		expect(store.getSnapshot().persistence?.status).toBe('error')
		await store.run({ kind: 'stop_service' })
		expect(store.getSnapshot().state.serviceStatus).toBe('stopped')
	})

	it('does not restore a rejected draft over a sealed server attempt', async () => {
		const storage = memoryStorage()
		const reject = vi
			.fn()
			.mockRejectedValue(
				new CaseSubmissionError(422, 'INVALID', 'Revisión rechazada.'),
			)
		const initialClient = {
			attemptId: 'ledger-1',
			finalReceipt: null,
			load: vi.fn().mockResolvedValue(null),
			submit: reject,
		} as unknown as CaseSubmissionClient
		const store = createAndeanLogixStore('sealed-case', storage, {
			requireServerConfirmation: true,
		})
		await store.connect(initialClient, 'activity-1')
		await store.run({ kind: 'run_intervention_review' })
		await expect(store.synchronize()).rejects.toThrow()
		const serverSnapshot = {
			...store.getSnapshot(),
			state: {
				...store.getSnapshot().state,
				artifactSubmitted: true,
				reviews: [],
			},
		}
		const sealedClient = {
			attemptId: 'ledger-1',
			finalReceipt: null,
			load: vi.fn().mockResolvedValue({
				revision: 0,
				snapshot: serverSnapshot,
				contentHash: 'sealed',
				receipts: [],
				checkpoints: [],
			}),
			submit: vi.fn(),
		} as unknown as CaseSubmissionClient
		const restored = createAndeanLogixStore('sealed-case', storage, {
			requireServerConfirmation: true,
		})
		await restored.connect(sealedClient, 'activity-1')
		expect(restored.getSnapshot().state.artifactSubmitted).toBe(true)
		expect(restored.getSnapshot().state.reviews).toHaveLength(0)
	})
	it.each(cases)(
		'$name starts empty and overwrites stale browser progress when the server has no evidence',
		async ({ create }) => {
			const storage = memoryStorage()
			const key = 'case-key'
			storage.setItem(
				key,
				JSON.stringify({
					state: { noticeRead: true, sealedDiagnosis: 'STALE_MARKER' },
					work: { diagnosisDraft: 'STALE_MARKER' },
					noticeRead: true,
					revision: 9,
				}),
			)
			storage.setItem(`${key}:pending:ledger-1`, 'old-pending-request')
			const store = create(key, storage) as {
				getSnapshot: () => Record<string, unknown>
				connect: (
					client: CaseSubmissionClient,
					activityId: string,
				) => Promise<void>
			}
			expect(JSON.stringify(store.getSnapshot())).not.toContain('STALE_MARKER')
			await store.connect(serverClient(), 'activity-1')
			expect(JSON.stringify(store.getSnapshot())).not.toContain('STALE_MARKER')
			expect(store.getSnapshot().persistence).toMatchObject({
				status: 'synchronized',
				activityAttemptId: 'activity-1',
				attemptId: 'ledger-1',
			})
			expect(storage.getItem(`${key}:pending:ledger-1`)).toBe('null')
			expect(JSON.parse(storage.getItem(key) ?? '{}')).not.toHaveProperty(
				'state.sealedDiagnosis',
				'STALE_MARKER',
			)
			expect(storage.getItem(key)).not.toContain('STALE_MARKER')
		},
	)
})
