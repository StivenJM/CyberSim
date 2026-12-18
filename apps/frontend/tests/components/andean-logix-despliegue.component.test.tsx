// @vitest-environment happy-dom

import {
	AL_INITIAL_REVISION,
	type AlRevision,
	createAndeanLogixCaseState,
	emptyAndeanLogixWork,
} from '@cybersim/exercises'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

type Snapshot = {
	state: ReturnType<typeof createAndeanLogixCaseState>
	work: ReturnType<typeof emptyAndeanLogixWork>
	revision: number
	storageError: string | null
}

const runtime = vi.hoisted(() => ({
	snapshot: null as Snapshot | null,
	record: vi.fn(async (..._args: unknown[]) => undefined),
	failNext: false,
}))

vi.mock('../../src/visual/common/contexts', () => ({
	useEscenario: () => ({
		escenario: {
			id: 104,
			slug: 'andeanlogix-funciones-criticas',
			revision: 1,
			contentHash: 'hash',
			exercise: { caseId: 'cwe-306-andeanlogix' },
		},
	}),
}))

vi.mock(
	'../../src/visual/features/activity-registry/ActivityRegistryProvider',
	() => ({
		useOptionalActivityRegistry: () => ({
			canWrite: true,
			readOnly: false,
			record: runtime.record,
		}),
	}),
)

const store = {
	run: vi.fn(async (command: Record<string, unknown>) => {
		if (runtime.failNext) {
			runtime.failNext = false
			throw new Error('failed')
		}
		const current = runtime.snapshot
		if (!current) throw new Error('missing snapshot')
		const state = current.state
		if (command.kind === 'stop_service') {
			runtime.snapshot = {
				...current,
				state: { ...state, serviceStatus: 'stopped' },
			}
		} else if (
			command.kind === 'start_service' ||
			command.kind === 'restart_service'
		) {
			const saved = state.savedRevision
			if (saved) {
				const applied = { ...saved, appliedAt: '2026-03-02T09:07:00Z' }
				runtime.snapshot = {
					...current,
					state: {
						...state,
						serviceStatus: 'running',
						savedRevision: null,
						appliedRevision: applied,
					},
				}
			} else {
				runtime.snapshot = {
					...current,
					state: { ...state, serviceStatus: 'running' },
				}
			}
		}
		return runtime.snapshot?.state
	}),
	getSnapshot: () => runtime.snapshot,
}

vi.mock(
	'../../src/visual/features/andeanlogix/hooks/useAndeanLogixCase',
	() => ({
		useAndeanLogixCase: () => {
			if (!runtime.snapshot) throw new Error('missing snapshot')
			return { ...runtime.snapshot, store }
		},
	}),
)

import { AndeanLogixDespliegueWindow } from '../../src/visual/features/andeanlogix/components/AndeanLogixDespliegueWindow'

const SAVED: AlRevision = {
	...AL_INITIAL_REVISION,
	id: 'R1',
	number: 1,
	label: 'Sesión y política del servicio',
	savedAt: '2026-03-02T09:05:00Z',
	appliedAt: null,
}

function snapshot(overrides: Partial<Snapshot['state']> = {}): Snapshot {
	return {
		state: { ...createAndeanLogixCaseState(), ...overrides },
		work: emptyAndeanLogixWork(),
		revision: 1,
		storageError: null,
	}
}

afterEach(() => {
	cleanup()
	runtime.snapshot = null
	runtime.failNext = false
	runtime.record.mockClear()
	vi.clearAllMocks()
})

describe('AndeanLogixDespliegueWindow', () => {
	it('loads the saved change on restart and confirms only when it is applied', async () => {
		runtime.snapshot = snapshot({
			savedRevision: SAVED,
			revisions: [SAVED],
		})
		const user = userEvent.setup()
		render(<AndeanLogixDespliegueWindow />)
		expect(screen.getByText('Servicio web de AndeanLogix')).toBeTruthy()
		expect(screen.getByText('En ejecución')).toBeTruthy()
		expect(
			screen.getByText('Hay cambios guardados pendientes de cargar.'),
		).toBeTruthy()
		expect(screen.queryByText(/Versión/)).toBeNull()
		await user.click(screen.getByRole('button', { name: 'Reiniciar' }))
		await waitFor(() => {
			expect(
				screen.getByText('El servicio ya usa los cambios guardados.'),
			).toBeTruthy()
		})
		expect(store.run).toHaveBeenCalledWith({ kind: 'restart_service' })
		expect(runtime.snapshot?.state.appliedRevision.id).toBe('R1')
		expect(runtime.snapshot?.state.savedRevision).toBeNull()
	})

	it('starts a stopped service and loads a saved change, while a failed restart keeps the saving pending', async () => {
		runtime.snapshot = snapshot({
			serviceStatus: 'stopped',
			savedRevision: SAVED,
			revisions: [SAVED],
		})
		const user = userEvent.setup()
		render(<AndeanLogixDespliegueWindow />)
		expect(screen.getByText('Detenido')).toBeTruthy()
		await user.click(screen.getByRole('button', { name: 'Iniciar' }))
		await waitFor(() => {
			expect(
				screen.getByText('El servicio ya usa los cambios guardados.'),
			).toBeTruthy()
		})
		expect(runtime.snapshot?.state.appliedRevision.id).toBe('R1')

		cleanup()
		runtime.failNext = true
		runtime.snapshot = snapshot({
			savedRevision: SAVED,
			revisions: [SAVED],
		})
		render(<AndeanLogixDespliegueWindow />)
		await user.click(screen.getByRole('button', { name: 'Reiniciar' }))
		await waitFor(() => {
			expect(
				screen.getByText(
					'No se pudo reiniciar el servicio. Inténtalo de nuevo.',
				),
			).toBeTruthy()
		})
		expect(
			screen.getByText('Hay cambios guardados pendientes de cargar.'),
		).toBeTruthy()
		expect(
			screen.queryByText('El servicio ya usa los cambios guardados.'),
		).toBeNull()
	})
})
