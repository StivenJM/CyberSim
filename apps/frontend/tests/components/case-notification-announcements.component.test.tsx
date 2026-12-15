// @vitest-environment happy-dom
import { createAndinaPayState, emptyAndinaPayWork } from '@cybersim/exercises'
import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
	andinaPay: {
		state: null as unknown,
		work: null as unknown,
		noticeRead: false,
		persistence: null as unknown,
	},
	emptySnapshot: {
		state: {},
		work: {},
		persistence: { activityAttemptId: null },
		storageError: null,
	},
	registry: { attemptId: 'activity-1', activity: [] },
	escenario: {
		id: 101,
		slug: 'andinapay-clave-expuesta',
		revision: 1,
		contentHash: 'hash',
		exercise: { caseId: 'cwe-321-andinapay' },
	},
}))

vi.mock('../../src/visual/common/contexts', () => ({
	useEscenario: () => ({ escenario: mocks.escenario }),
}))

vi.mock(
	'../../src/visual/features/activity-registry/ActivityRegistryProvider',
	() => ({
		useOptionalActivityRegistry: () => mocks.registry,
	}),
)

vi.mock('../../src/visual/features/andinapay/hooks/useAndinaPayCase', () => ({
	useAndinaPayCase: () => ({ ...mocks.andinaPay }),
}))

vi.mock(
	'../../src/visual/features/bibliotecaviva/hooks/useBibliotecaVivaCase',
	() => ({
		useBibliotecaVivaCase: () => mocks.emptySnapshot,
	}),
)

vi.mock(
	'../../src/visual/features/talentoandino/hooks/useTalentoAndinoCase',
	() => ({
		useTalentoAndinoCase: () => mocks.emptySnapshot,
	}),
)

vi.mock(
	'../../src/visual/features/andeanlogix/hooks/useAndeanLogixCase',
	() => ({
		useAndeanLogixCase: () => mocks.emptySnapshot,
	}),
)

vi.mock('../../src/visual/features/nubeandina/hooks/useNubeAndinaCase', () => ({
	useNubeAndinaCase: () => mocks.emptySnapshot,
}))

import { useCaseNotifications } from '../../src/visual/features/case-notifications/useCaseNotifications'

beforeEach(() => {
	window.localStorage.clear()
	mocks.andinaPay.state = createAndinaPayState()
	mocks.andinaPay.work = emptyAndinaPayWork()
	mocks.andinaPay.noticeRead = false
	mocks.andinaPay.persistence = {
		activityAttemptId: 'activity-1',
		attemptId: 'ledger-1',
		serverRevision: 0,
		contentHash: null,
		status: 'synchronized',
		message: null,
		receipts: [],
		pendingCheckpoint: null,
		finalReceipt: null,
	}
})

afterEach(() => {
	window.localStorage.clear()
})

describe('useCaseNotifications announcements', () => {
	it('announces every new notification in order, not only the first one', async () => {
		const { result, rerender } = renderHook(() =>
			useCaseNotifications('cwe-321-andinapay'),
		)

		await waitFor(() => {
			expect(result.current.announcements.map((record) => record.id)).toEqual([
				'ap:notice',
			])
		})

		act(() => result.current.dismissAnnouncement('ap:notice'))
		expect(result.current.announcements).toHaveLength(0)

		mocks.andinaPay.noticeRead = true
		rerender()

		await waitFor(() => {
			expect(result.current.announcements.map((record) => record.id)).toEqual([
				'ap:mail-read',
				'ap:resources',
			])
		})

		act(() => result.current.dismissAnnouncement('ap:mail-read'))
		expect(result.current.announcements.map((record) => record.id)).toEqual([
			'ap:resources',
		])
	})
})
