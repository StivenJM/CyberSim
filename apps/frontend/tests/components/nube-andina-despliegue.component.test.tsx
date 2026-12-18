// @vitest-environment happy-dom

import {
	createNubeAndinaCaseState,
	emptyNubeAndinaWork,
	ND_INITIAL_REVISION,
	type NdRevision,
} from '@cybersim/exercises'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

type Snapshot = {
	state: ReturnType<typeof createNubeAndinaCaseState>
	work: ReturnType<typeof emptyNubeAndinaWork>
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
			id: 105,
			slug: 'nubeandina-sesiones-no-confiables',
			revision: 1,
			contentHash: 'hash',
			exercise: { caseId: 'cwe-502-nubeandina' },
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
				runtime.snapshot = {
					...current,
					state: {
						...state,
						serviceStatus: 'running',
						savedRevision: null,
						appliedRevision: { ...saved, appliedAt: '2026-10-20T10:05:00Z' },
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

vi.mock('../../src/visual/features/nubeandina/hooks/useNubeAndinaCase', () => ({
	useNubeAndinaCase: () => {
		if (!runtime.snapshot) throw new Error('missing snapshot')
		return { ...runtime.snapshot, store }
	},
}))

import { NubeAndinaDespliegueWindow } from '../../src/visual/features/nubeandina/components/NubeAndinaDespliegueWindow'

const SAVED: NdRevision = {
	...ND_INITIAL_REVISION,
	id: 'R1',
	number: 1,
	diff: 'N3',
	commit: 'staged',
	label: 'Restaurar campos de datos definidos',
	savedAt: '2026-10-20T10:00:00Z',
	appliedAt: null,
}

function snapshot(overrides: Partial<Snapshot['state']> = {}): Snapshot {
	return {
		state: { ...createNubeAndinaCaseState(), ...overrides },
		work: emptyNubeAndinaWork(),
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

describe('NubeAndinaDespliegueWindow', () => {
	it('loads a saved change on restart and confirms only after applying it', async () => {
		runtime.snapshot = snapshot({
			savedRevision: SAVED,
			revisions: [SAVED],
		})
		const user = userEvent.setup()
		render(<NubeAndinaDespliegueWindow />)
		expect(screen.getByText('Servicio de NubeAndina')).toBeTruthy()
		expect(screen.getByText('En ejecución')).toBeTruthy()
		expect(
			screen.getByText('Hay cambios guardados pendientes de cargar.'),
		).toBeTruthy()
		await user.click(screen.getByRole('button', { name: 'Reiniciar' }))
		await waitFor(() => {
			expect(
				screen.getByText('El servicio ya usa los cambios guardados.'),
			).toBeTruthy()
		})
		expect(runtime.snapshot?.state.appliedRevision.id).toBe('R1')
		expect(runtime.snapshot?.state.savedRevision).toBeNull()
	})

	it('starts a stopped service with a saved change and reports a failed restart without false success', async () => {
		runtime.snapshot = snapshot({
			serviceStatus: 'stopped',
			savedRevision: SAVED,
			revisions: [SAVED],
		})
		const user = userEvent.setup()
		render(<NubeAndinaDespliegueWindow />)
		expect(screen.getByText('Detenido')).toBeTruthy()
		await user.click(screen.getByRole('button', { name: 'Iniciar' }))
		await waitFor(() => {
			expect(
				screen.getByText('El servicio ya usa los cambios guardados.'),
			).toBeTruthy()
		})

		cleanup()
		runtime.failNext = true
		runtime.snapshot = snapshot({
			savedRevision: SAVED,
			revisions: [SAVED],
		})
		render(<NubeAndinaDespliegueWindow />)
		await user.click(screen.getByRole('button', { name: 'Reiniciar' }))
		await waitFor(() => {
			expect(
				screen.getByText(
					'No se pudo reiniciar el servicio. Inténtalo de nuevo.',
				),
			).toBeTruthy()
		})
		expect(
			screen.queryByText('El servicio ya usa los cambios guardados.'),
		).toBeNull()
		expect(
			screen.getByText('Hay cambios guardados pendientes de cargar.'),
		).toBeTruthy()
	})
})
