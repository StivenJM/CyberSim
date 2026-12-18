// @vitest-environment happy-dom

import {
	createTalentoAndinoCaseState,
	emptyTalentoAndinoCaseWork,
	TA_RECEPTION_INITIAL,
	type TaReceptionStrategy,
	type TaRevision,
	taReceptionRevisionLabel,
} from '@cybersim/exercises'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

type Snapshot = {
	state: ReturnType<typeof createTalentoAndinoCaseState>
	work: ReturnType<typeof emptyTalentoAndinoCaseWork>
	revision: number
	storageError: string | null
}

const runtime = vi.hoisted(() => ({
	snapshot: null as Snapshot | null,
	canWrite: true,
	record: vi.fn(async (..._args: unknown[]) => undefined),
	runGate: null as Promise<void> | null,
	releaseRun: null as (() => void) | null,
	failNext: false,
}))

vi.mock('../../src/visual/common/contexts', () => ({
	useEscenario: () => ({
		escenario: {
			id: 103,
			slug: 'talentoandino-cargas-seguras',
			revision: 1,
			contentHash: 'hash',
			exercise: { caseId: 'cwe-434-talentoandino' },
		},
	}),
}))

vi.mock(
	'../../src/visual/features/activity-registry/ActivityRegistryProvider',
	() => ({
		useOptionalActivityRegistry: () => ({
			canWrite: runtime.canWrite,
			record: runtime.record,
		}),
	}),
)

const store = {
	run: vi.fn(async (command: Record<string, unknown>) => {
		if (runtime.runGate) await runtime.runGate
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
				const appliedRevision = {
					...saved,
					appliedAt: '2026-12-17T12:30:00.000Z',
				}
				runtime.snapshot = {
					...current,
					state: {
						...state,
						serviceStatus: 'running',
						savedRevision: null,
						appliedRevision,
						revisions: state.revisions.map((entry) =>
							entry.id === appliedRevision.id ? appliedRevision : entry,
						),
					},
				}
			} else {
				runtime.snapshot = {
					...current,
					state: { ...state, serviceStatus: 'running' },
				}
			}
		}
		if (!runtime.snapshot) throw new Error('missing snapshot')
		return runtime.snapshot.state
	}),
	getSnapshot: () => runtime.snapshot,
}

vi.mock(
	'../../src/visual/features/talentoandino/hooks/useTalentoAndinoCase',
	() => ({
		useTalentoAndinoCase: () => {
			if (!runtime.snapshot) throw new Error('missing snapshot')
			return { ...runtime.snapshot, store }
		},
	}),
)

import { TalentoAndinoDespliegueWindow } from '../../src/visual/features/talentoandino/components/TalentoAndinoDespliegueWindow'

function revision(
	id = 'R1',
	number = 1,
	reception: TaReceptionStrategy = 'content_validation',
): TaRevision {
	return {
		id,
		number,
		reception,
		label: taReceptionRevisionLabel(reception),
		savedAt: '2026-10-20T13:00:00.000Z',
		appliedAt: null,
	}
}

function snapshot(overrides: Partial<Snapshot['state']> = {}): Snapshot {
	return {
		state: { ...createTalentoAndinoCaseState(), ...overrides },
		work: emptyTalentoAndinoCaseWork(),
		revision: 1,
		storageError: null,
	}
}

afterEach(() => {
	cleanup()
	runtime.snapshot = null
	runtime.canWrite = true
	runtime.record.mockClear()
	runtime.runGate = null
	runtime.releaseRun = null
	runtime.failNext = false
	vi.clearAllMocks()
})

describe('TalentoAndinoDespliegueWindow', () => {
	it('shows the service state, pending saved reception changes and loads them on restart while keeping drafts', async () => {
		const saved = revision('R1', 1, 'content_validation')
		runtime.snapshot = snapshot({
			appliedRevision: revision('R0', 0, TA_RECEPTION_INITIAL),
			savedRevision: saved,
			revisions: [saved],
			draft: {
				reception: 'pending_review',
				updatedAt: '2026-10-20T13:10:00.000Z',
			},
		})
		const user = userEvent.setup()
		render(<TalentoAndinoDespliegueWindow />)

		expect(screen.getByText('Servicio web de TalentoAndino')).toBeTruthy()
		expect(screen.getByText('En ejecución')).toBeTruthy()
		expect(
			screen.getByText('Hay cambios guardados pendientes de cargar.'),
		).toBeTruthy()
		for (const label of [
			'Configuración inicial',
			'Versión inicial',
			'Revisión inicial',
			'Versión en uso',
		])
			expect(screen.queryByText(label)).toBeNull()
		expect(screen.getByRole('button', { name: 'Iniciar' })).toHaveProperty(
			'disabled',
			true,
		)
		expect(screen.getByRole('button', { name: 'Detener' })).toHaveProperty(
			'disabled',
			false,
		)
		expect(screen.getByRole('button', { name: 'Reiniciar' })).toHaveProperty(
			'disabled',
			false,
		)

		await user.click(screen.getByRole('button', { name: 'Reiniciar' }))
		await waitFor(() => {
			expect(
				screen.getByText('El servicio ya usa los cambios guardados.'),
			).toBeTruthy()
		})
		expect(screen.queryByText(/Configuración inicial|Versión/)).toBeNull()
		expect(store.run).toHaveBeenCalledWith({ kind: 'restart_service' })
		expect(runtime.snapshot?.state.appliedRevision.id).toBe('R1')
		expect(runtime.snapshot?.state.appliedRevision.reception).toBe(
			'content_validation',
		)
		expect(runtime.snapshot?.state.savedRevision).toBeNull()
		expect(runtime.snapshot?.state.draft).not.toBeNull()
		expect(
			screen.queryByText('Hay cambios guardados pendientes de cargar.'),
		).toBeNull()
	})

	it('stops and starts the service with the real status and permissions', async () => {
		runtime.snapshot = snapshot()
		const user = userEvent.setup()
		render(<TalentoAndinoDespliegueWindow />)

		await user.click(screen.getByRole('button', { name: 'Detener' }))
		await waitFor(() => {
			expect(screen.getByText('Detenido')).toBeTruthy()
		})
		expect(screen.getByText('Servicio detenido.')).toBeTruthy()
		expect(store.run).toHaveBeenCalledWith({ kind: 'stop_service' })
		expect(screen.getByRole('button', { name: 'Iniciar' })).toHaveProperty(
			'disabled',
			false,
		)
		expect(screen.getByRole('button', { name: 'Detener' })).toHaveProperty(
			'disabled',
			true,
		)

		await user.click(screen.getByRole('button', { name: 'Iniciar' }))
		await waitFor(() => {
			expect(screen.getByText('En ejecución')).toBeTruthy()
		})
		expect(screen.getByText('Servicio iniciado.')).toBeTruthy()
	})

	it('shows Reiniciando… and keeps saved changes when a restart fails so it can retry', async () => {
		const saved = revision('R1', 1, 'content_validation')
		runtime.snapshot = snapshot({
			appliedRevision: revision('R0', 0, TA_RECEPTION_INITIAL),
			savedRevision: saved,
			revisions: [saved],
		})
		runtime.runGate = new Promise<void>((resolve) => {
			runtime.releaseRun = resolve
		})
		const user = userEvent.setup()
		render(<TalentoAndinoDespliegueWindow />)

		await user.click(screen.getByRole('button', { name: 'Reiniciar' }))
		await waitFor(() => {
			expect(screen.getByText('Reiniciando…')).toBeTruthy()
		})
		expect(store.run).toHaveBeenCalledTimes(1)
		runtime.releaseRun?.()
		await waitFor(() => {
			expect(
				screen.getByText('El servicio ya usa los cambios guardados.'),
			).toBeTruthy()
		})

		cleanup()
		store.run.mockClear()
		runtime.runGate = null
		runtime.releaseRun = null
		runtime.failNext = true
		runtime.snapshot = snapshot({
			serviceStatus: 'running',
			appliedRevision: revision('R0', 0, TA_RECEPTION_INITIAL),
			savedRevision: saved,
			revisions: [saved],
		})
		render(<TalentoAndinoDespliegueWindow />)
		await user.click(screen.getByRole('button', { name: 'Reiniciar' }))
		await waitFor(() => {
			expect(
				screen.getByText(
					'No se pudo reiniciar el servicio. Puedes volver a intentarlo.',
				),
			).toBeTruthy()
		})
		expect(screen.getByText('En ejecución')).toBeTruthy()
		expect(
			screen.getByText('Hay cambios guardados pendientes de cargar.'),
		).toBeTruthy()
		expect(screen.getByRole('button', { name: 'Reiniciar' })).toHaveProperty(
			'disabled',
			false,
		)
		await user.click(screen.getByRole('button', { name: 'Reiniciar' }))
		await waitFor(() => {
			expect(
				screen.getByText('El servicio ya usa los cambios guardados.'),
			).toBeTruthy()
		})
	})

	it('shows only service controls without storage transfer', () => {
		runtime.snapshot = snapshot()
		render(<TalentoAndinoDespliegueWindow />)
		expect(screen.queryByText('Almacenamiento')).toBeNull()
		expect(
			screen.queryByRole('button', {
				name: 'Trasladar archivos al almacenamiento privado',
			}),
		).toBeNull()
		expect(screen.getByRole('button', { name: 'Iniciar' })).toBeTruthy()
		expect(screen.getByRole('button', { name: 'Detener' })).toBeTruthy()
		expect(screen.getByRole('button', { name: 'Reiniciar' })).toBeTruthy()
	})

	it('keeps controls disabled in read-only attempts', () => {
		runtime.canWrite = false
		runtime.snapshot = snapshot({
			savedRevision: revision(),
		})
		render(<TalentoAndinoDespliegueWindow />)
		expect(screen.getByText('Este intento está en solo lectura.')).toBeTruthy()
		expect(screen.getByRole('button', { name: 'Iniciar' })).toHaveProperty(
			'disabled',
			true,
		)
		expect(screen.getByRole('button', { name: 'Detener' })).toHaveProperty(
			'disabled',
			true,
		)
		expect(screen.getByRole('button', { name: 'Reiniciar' })).toHaveProperty(
			'disabled',
			true,
		)
	})
})
