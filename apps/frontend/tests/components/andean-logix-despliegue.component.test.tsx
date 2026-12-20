// @vitest-environment happy-dom

import {
	AL_INITIAL_REVISION,
	type AlExecution,
	type AlRevision,
	createAndeanLogixCaseState,
	emptyAndeanLogixWork,
	runAndeanLogixExecution,
} from '@cybersim/exercises'
import {
	cleanup,
	render,
	screen,
	waitFor,
	within,
} from '@testing-library/react'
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

function appliedRevision(): AlRevision {
	return {
		...AL_INITIAL_REVISION,
		id: 'R1',
		number: 1,
		label: 'Sesión y política del servicio',
		savedAt: '2026-03-02T09:05:00Z',
		appliedAt: '2026-03-02T09:06:00Z',
	}
}

function execution(
	revision: AlRevision,
	id: string,
	target = 'SH-302',
): AlExecution {
	return runAndeanLogixExecution({
		at: '2026-03-02T10:00:00Z',
		id,
		origin: 'panel',
		revision,
		request: {
			action: 'reassign',
			method: 'POST',
			network: 'ops',
			actor: 'dispatcher',
			target,
			payload: { route: 'R3' },
		},
		maintenance: false,
		precondition: 'clean',
		expectation: '',
		expectationRecordedAfterRun: false,
	})
}

describe('AndeanLogixDespliegueWindow', () => {
	it('shows Servicio by default and opens Registros even when the service is stopped or delivered', async () => {
		runtime.snapshot = snapshot({
			serviceStatus: 'stopped',
			artifactSubmitted: true,
			reportSubmitted: true,
		})
		const user = userEvent.setup()
		render(<AndeanLogixDespliegueWindow />)
		const tabs = within(
			screen.getByRole('navigation', { name: 'Vistas de Despliegue' }),
		)
			.getAllByRole('button')
			.map((button) => button.textContent)
		expect(tabs).toEqual(['Servicio', 'Registros'])
		expect(screen.getByText('Servicio web de AndeanLogix')).toBeTruthy()
		await user.click(screen.getByRole('button', { name: 'Registros' }))
		expect(screen.getByRole('heading', { name: 'Registros' })).toBeTruthy()
		expect(screen.getByText('Fecha y hora')).toBeTruthy()
		expect(screen.getByText('Qué ocurrió')).toBeTruthy()
		expect(screen.getByText('Envío')).toBeTruthy()
		const canceled = screen
			.getAllByRole('listitem')
			.find((row) => row.textContent?.includes('SH-299'))
		expect(canceled?.textContent).toContain('Envío cancelado')
	})

	it('opens Registros directly from a view request and expands one detail with evidence facts', async () => {
		runtime.snapshot = snapshot({
			serviceStatus: 'stopped',
			executions: [execution(appliedRevision(), 'EX-1')],
		})
		const user = userEvent.setup()
		render(<AndeanLogixDespliegueWindow view="registros" />)
		const rows = screen.getAllByRole('listitem')
		expect(rows[0]?.textContent).toContain('Ruta de envío actualizada')
		expect(rows[0]?.textContent).toContain('SH-302')
		const canceled = rows.find(
			(row) =>
				row.textContent?.includes('Envío cancelado') &&
				row.textContent?.includes('SH-299'),
		)
		const login = rows.find((row) =>
			row.textContent?.includes('Inicio de sesión registrado'),
		)
		expect(canceled).toBeTruthy()
		expect(login).toBeTruthy()
		if (!canceled) throw new Error('missing canceled row')
		const detailButtons = within(canceled).getAllByRole('button', {
			name: 'Ver detalles',
		})
		expect(detailButtons).toHaveLength(1)
		store.run.mockClear()
		await user.click(detailButtons[0])
		expect(
			within(canceled).getByText('Resultado del servicio · Operación aceptada'),
		).toBeTruthy()
		expect(
			within(canceled).getByText('Estado registrado · Cancelado'),
		).toBeTruthy()
		expect(within(canceled).getByText('Sesión asociada · Ninguna')).toBeTruthy()
		expect(within(canceled).getByText('Datos técnicos')).toBeTruthy()
		expect(within(canceled).getByText(/request=h1/)).toBeTruthy()
		expect(canceled.querySelector('details[open]')).toBeNull()
		expect(runtime.snapshot?.state.serviceStatus).toBe('stopped')
		expect(store.run).not.toHaveBeenCalledWith(
			expect.objectContaining({ kind: 'record_execution' }),
		)
		expect(store.run).not.toHaveBeenCalledWith(
			expect.objectContaining({ kind: 'stop_service' }),
		)

		const executionRow = rows.find((row) =>
			row.textContent?.includes('Ruta de envío actualizada'),
		)
		if (!executionRow) throw new Error('missing execution row')
		await user.click(
			within(executionRow).getByRole('button', { name: 'Ver detalles' }),
		)
		expect(within(canceled).queryByText('Sesión asociada · Ninguna')).toBeNull()
		expect(
			within(executionRow).getByText(
				'Operación observada · Cambiar ruta en SH-302',
			),
		).toBeTruthy()
		expect(
			within(executionRow).getByText('Revisión aplicada · R1'),
		).toBeTruthy()
	})

	it('keeps the revision that produced an execution even after a later revision exists', async () => {
		const previous = execution(appliedRevision(), 'EX-OLD')
		runtime.snapshot = snapshot({
			appliedRevision: { ...appliedRevision(), id: 'R2', number: 2 },
			revisions: [appliedRevision()],
			executions: [previous],
		})
		const user = userEvent.setup()
		render(<AndeanLogixDespliegueWindow view="registros" />)
		const row = screen
			.getAllByRole('listitem')
			.find((item) => item.textContent?.includes('Ruta de envío actualizada'))
		if (!row) throw new Error('missing previous execution row')
		await user.click(within(row).getByRole('button', { name: 'Ver detalles' }))
		expect(within(row).getByText('Revisión aplicada · R1')).toBeTruthy()
	})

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
