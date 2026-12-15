import { describe, expect, it, vi } from 'vitest'
import { createAndeanLogixStore } from '../src/visual/features/andeanlogix/state/caseProgress'
import type { CaseSubmissionClient } from '../src/visual/features/andinapay/state/CaseSubmissionClient'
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
