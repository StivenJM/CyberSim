// @vitest-environment happy-dom
import {
	createAndinaPayState,
	createBibliotecaVivaCaseState,
	emptyAndinaPayWork,
	emptyBibliotecaVivaWork,
} from '@cybersim/exercises'
import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
	andinaPay: {
		state: null as unknown,
		work: null as unknown,
		noticeRead: false,
		persistence: null as unknown,
	},
	bibliotecaViva: {
		state: null as unknown,
		work: null as unknown,
		persistence: null as unknown,
		storageError: null as string | null,
	},
	emptySnapshot: {
		state: {},
		work: {},
		persistence: { activityAttemptId: null },
		storageError: null,
	},
	registry: {
		attemptId: 'activity-1',
		activity: [],
		notes: [] as unknown[],
	},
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
		useBibliotecaVivaCase: () => mocks.bibliotecaViva,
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
	mocks.registry.attemptId = 'activity-1'
	mocks.registry.notes = []
	mocks.escenario = {
		id: 101,
		slug: 'andinapay-clave-expuesta',
		revision: 1,
		contentHash: 'hash',
		exercise: { caseId: 'cwe-321-andinapay' },
	} as never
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
	mocks.bibliotecaViva.state = createBibliotecaVivaCaseState()
	mocks.bibliotecaViva.work = emptyBibliotecaVivaWork()
	mocks.bibliotecaViva.storageError = null
	mocks.bibliotecaViva.persistence = {
		activityAttemptId: 'activity-1',
		attemptId: 'ledger-bv',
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

	it('announces the initial explanation when the first note is saved without opening the panel', async () => {
		mocks.andinaPay.noticeRead = true
		mocks.andinaPay.work = {
			...emptyAndinaPayWork(),
			briefingAcknowledged: true,
		}
		const { result, rerender } = renderHook(() =>
			useCaseNotifications('cwe-321-andinapay'),
		)
		await waitFor(() => {
			expect(result.current.records.map((record) => record.title)).toContain(
				'Materiales del caso',
			)
		})
		expect(result.current.records.map((record) => record.title)).not.toContain(
			'Explicación inicial',
		)
		act(() => {
			for (const record of result.current.announcements) {
				result.current.dismissAnnouncement(record.id)
			}
		})
		expect(result.current.announcements).toHaveLength(0)

		mocks.registry.notes = [{ id: 'note-1', state: 'active' }]
		rerender()

		await waitFor(() => {
			expect(result.current.announcements.map((record) => record.id)).toEqual([
				'ap:initial-explanation',
			])
		})
	})

	it('emits one library notice and its read confirmation without duplicating on reload or new searches', async () => {
		mocks.escenario = {
			id: 102,
			slug: 'bibliotecaviva-consultas-seguras',
			revision: 1,
			contentHash: 'hash',
			exercise: { caseId: 'cwe-89-bibliotecaviva' },
		} as never
		const { result, rerender, unmount } = renderHook(() =>
			useCaseNotifications('cwe-89-bibliotecaviva'),
		)

		await waitFor(() => {
			expect(result.current.announcements.map((record) => record.id)).toEqual([
				'bv:notice',
			])
		})
		expect(result.current.records.map((record) => record.title)).toEqual([
			'Nuevo mensaje de la biblioteca',
		])
		act(() => result.current.dismissAnnouncement('bv:notice'))

		mocks.bibliotecaViva.state = {
			...(mocks.bibliotecaViva.state as ReturnType<
				typeof createBibliotecaVivaCaseState
			>),
			noticeRead: true,
		}
		rerender()

		await waitFor(() => {
			expect(result.current.announcements.map((record) => record.id)).toEqual([
				'bv:mail-read',
			])
		})
		expect(result.current.records.map((record) => record.title)).toEqual([
			'Nuevo mensaje de la biblioteca',
			'Aviso consultado',
		])
		act(() => result.current.dismissAnnouncement('bv:mail-read'))
		expect(result.current.announcements).toHaveLength(0)

		const state = mocks.bibliotecaViva.state as ReturnType<
			typeof createBibliotecaVivaCaseState
		>
		mocks.bibliotecaViva.state = {
			...state,
			noticeRead: true,
			executions: [
				{
					id: 'BV-018',
					at: '2026-10-26T09:20:00-05:00',
					session: 'S101',
					title: 'redes',
					revisionId: 'R0',
					revisionNumber: 0,
					origin: 'student',
					sql: 'select 1',
					params: null,
					rows: [],
					status: 'ok',
				},
			],
			seedReady: true,
		}
		rerender()
		await waitFor(() => expect(result.current.records).toHaveLength(2))
		expect(result.current.announcements).toHaveLength(0)

		unmount()
		const remounted = renderHook(() =>
			useCaseNotifications('cwe-89-bibliotecaviva'),
		)
		await waitFor(() =>
			expect(remounted.result.current.records).toHaveLength(2),
		)
		expect(remounted.result.current.announcements).toHaveLength(0)
	})

	it('announces each BibliotecaViva confirmation once when its event happens live and keeps history per attempt', async () => {
		mocks.escenario = {
			id: 102,
			slug: 'bibliotecaviva-consultas-seguras',
			revision: 1,
			contentHash: 'hash-bv-live',
			exercise: { caseId: 'cwe-89-bibliotecaviva' },
		} as never
		const reportReceipt = {
			operationId: 'op-report',
			checkpoint: 'report',
			revision: 4,
			contentHash: 'sha256:a',
			requestHash: 'sha256:b',
			storedAt: '2026-10-26T10:00:00.000Z',
		}
		const review = {
			reviewId: 'review-1',
			at: '2026-10-26T10:00:00.000Z',
			verifierVersion: 'bibliotecaviva-review-2',
			dataVersion: 'bibliotecaviva-simple-fixtures-1',
			appliedRevisionId: 'R1',
			appliedRevisionNumber: 1,
			savedRevisionId: null,
			configurationSignature: 'signature',
			conditions: [],
			incidents: [],
			revision: 1,
		}
		const { result, rerender, unmount } = renderHook(() =>
			useCaseNotifications('cwe-89-bibliotecaviva'),
		)
		await waitFor(() => {
			expect(result.current.announcements.map((record) => record.id)).toEqual([
				'bv:notice',
			])
		})
		act(() => result.current.dismissAnnouncement('bv:notice'))

		mocks.bibliotecaViva.work = {
			...emptyBibliotecaVivaWork(),
			diagnosisDraft: 'La consulta concatena el título.',
		}
		rerender()
		await waitFor(() => {
			expect(result.current.announcements.map((record) => record.id)).toEqual([
				'bv:diagnosis-saved',
			])
		})
		expect(
			result.current.records.find(
				(record) => record.id === 'bv:diagnosis-saved',
			)?.text,
		).toBe(
			'Tu explicación quedó guardada en Partida. Puedes actualizarla mientras el intento siga abierto.',
		)
		act(() => result.current.dismissAnnouncement('bv:diagnosis-saved'))

		const state = mocks.bibliotecaViva.state as ReturnType<
			typeof createBibliotecaVivaCaseState
		>
		mocks.bibliotecaViva.state = {
			...state,
			appliedRevision: {
				...state.appliedRevision,
				id: 'R1',
				number: 1,
				appliedAt: '2026-10-26T10:00:00.000Z',
			},
		}
		rerender()
		await waitFor(() => {
			expect(result.current.announcements.map((record) => record.id)).toEqual([
				'bv:change-applied',
			])
		})
		act(() => result.current.dismissAnnouncement('bv:change-applied'))

		mocks.bibliotecaViva.state = {
			...(mocks.bibliotecaViva.state as ReturnType<
				typeof createBibliotecaVivaCaseState
			>),
			reviews: [review],
		} as never
		rerender()
		await waitFor(() => {
			expect(result.current.announcements.map((record) => record.id)).toEqual([
				'bv:review-registered',
			])
		})
		act(() => result.current.dismissAnnouncement('bv:review-registered'))

		mocks.bibliotecaViva.state = {
			...(mocks.bibliotecaViva.state as ReturnType<
				typeof createBibliotecaVivaCaseState
			>),
			reportSubmitted: true,
		}
		mocks.bibliotecaViva.persistence = {
			...(mocks.bibliotecaViva.persistence as Record<string, unknown>),
			receipts: [reportReceipt],
			finalReceipt: { id: 'delivery-1', contentHash: 'sha256:x' },
		}
		rerender()
		await waitFor(() => {
			expect(result.current.announcements.map((record) => record.id)).toEqual([
				'bv:delivery-received',
			])
		})
		expect(result.current.records.map((record) => record.title)).toEqual([
			'Nuevo mensaje de la biblioteca',
			'Diagnóstico guardado',
			'Cambio aplicado',
			'Comprobación registrada',
			'Entrega recibida',
		])
		act(() => result.current.dismissAnnouncement('bv:delivery-received'))

		unmount()
		const reloaded = renderHook(() =>
			useCaseNotifications('cwe-89-bibliotecaviva'),
		)
		await waitFor(() => expect(reloaded.result.current.records).toHaveLength(5))
		expect(reloaded.result.current.announcements).toHaveLength(0)
		reloaded.unmount()

		mocks.registry.attemptId = 'activity-2'
		mocks.bibliotecaViva.state = createBibliotecaVivaCaseState()
		mocks.bibliotecaViva.work = emptyBibliotecaVivaWork()
		mocks.bibliotecaViva.persistence = {
			activityAttemptId: 'activity-2',
			attemptId: 'ledger-bv-2',
			serverRevision: 0,
			contentHash: null,
			status: 'synchronized',
			message: null,
			receipts: [],
			pendingCheckpoint: null,
			finalReceipt: null,
		}
		const fresh = renderHook(() =>
			useCaseNotifications('cwe-89-bibliotecaviva'),
		)
		await waitFor(() => {
			expect(fresh.result.current.records.map((record) => record.id)).toEqual([
				'bv:notice',
			])
		})
		await waitFor(() => {
			expect(
				fresh.result.current.announcements.map((record) => record.id),
			).toEqual(['bv:notice'])
		})
	})

	it('shows BibliotecaViva milestone cards from a previous attempt without announcing them as new', async () => {
		mocks.escenario = {
			id: 102,
			slug: 'bibliotecaviva-consultas-seguras',
			revision: 1,
			contentHash: 'hash-bv-old',
			exercise: { caseId: 'cwe-89-bibliotecaviva' },
		} as never
		const state = createBibliotecaVivaCaseState()
		mocks.bibliotecaViva.state = {
			...state,
			noticeRead: true,
			appliedRevision: {
				...state.appliedRevision,
				id: 'R1',
				number: 1,
				appliedAt: '2026-10-26T10:00:00.000Z',
			},
			reviews: [
				{
					reviewId: 'review-1',
					at: '2026-10-26T10:00:00.000Z',
					verifierVersion: 'bibliotecaviva-review-2',
					dataVersion: 'bibliotecaviva-simple-fixtures-1',
					appliedRevisionId: 'R1',
					appliedRevisionNumber: 1,
					savedRevisionId: null,
					configurationSignature: 'signature',
					conditions: [],
					incidents: [],
					revision: 1,
				},
			],
			reportSubmitted: true,
		}
		mocks.bibliotecaViva.work = {
			...emptyBibliotecaVivaWork(),
			diagnosisDraft: 'La consulta concatena el título.',
		}
		mocks.bibliotecaViva.persistence = {
			activityAttemptId: 'activity-1',
			attemptId: 'ledger-bv',
			serverRevision: 4,
			contentHash: 'sha256:x',
			status: 'synchronized',
			message: null,
			receipts: [
				{
					operationId: 'op-report',
					checkpoint: 'report',
					revision: 4,
					contentHash: 'sha256:a',
					requestHash: 'sha256:b',
					storedAt: '2026-10-26T10:00:00.000Z',
				},
			],
			pendingCheckpoint: null,
			finalReceipt: { id: 'delivery-1', contentHash: 'sha256:x' },
		}
		const { result } = renderHook(() =>
			useCaseNotifications('cwe-89-bibliotecaviva'),
		)
		await waitFor(() =>
			expect(result.current.records.map((record) => record.id)).toEqual([
				'bv:mail-read',
				'bv:diagnosis-saved',
				'bv:change-applied',
				'bv:review-registered',
				'bv:delivery-received',
			]),
		)
		expect(
			result.current.announcements.some((record) =>
				record.id.startsWith('bv:diagnosis-saved'),
			),
		).toBe(false)
		expect(result.current.announcements.map((record) => record.id)).toEqual([
			'bv:mail-read',
		])
	})
})
