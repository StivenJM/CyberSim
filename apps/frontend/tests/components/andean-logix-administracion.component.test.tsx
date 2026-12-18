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
		const current = runtime.snapshot
		if (!current) throw new Error('missing snapshot')
		const state = current.state
		if (command.kind === 'record_execution') {
			runtime.snapshot = {
				...current,
				state: {
					...state,
					executions: [...state.executions, command.execution as AlExecution],
				},
			}
		} else if (command.kind === 'mark_material_seen') {
			const materialId = String(command.materialId)
			runtime.snapshot = {
				...current,
				state: {
					...state,
					materialsSeen: state.materialsSeen.includes(materialId)
						? state.materialsSeen
						: [...state.materialsSeen, materialId],
				},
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

import { AndeanLogixAdministracionWindow } from '../../src/visual/features/andeanlogix/components/AndeanLogixAdministracionWindow'

const APPLIED: AlRevision = {
	...AL_INITIAL_REVISION,
	id: 'R1',
	number: 1,
	config: {
		guard: 'server_roles',
		maintenanceBypass: false,
		adminIngress: 'ops_only',
		adminService: true,
		publicTracking: true,
	},
	savedAt: '2026-03-02T09:05:00Z',
	appliedAt: '2026-03-02T09:06:00Z',
}

function snapshot(stateOverrides: Partial<Snapshot['state']> = {}): Snapshot {
	return {
		state: {
			...createAndeanLogixCaseState(),
			appliedRevision: APPLIED,
			revisions: [APPLIED],
			...stateOverrides,
		},
		work: emptyAndeanLogixWork(),
		revision: 1,
		storageError: null,
	}
}

function renderAdmin(view: 'envios' | 'registros', onViewChange = vi.fn()) {
	return render(
		<AndeanLogixAdministracionWindow view={view} onViewChange={onViewChange} />,
	)
}

afterEach(() => {
	cleanup()
	runtime.snapshot = null
	runtime.record.mockClear()
	vi.clearAllMocks()
})

describe('AndeanLogixAdministracionWindow', () => {
	it('shows Envíos and Registros with the work session, incident shipments and permission reference', async () => {
		runtime.snapshot = snapshot()
		const user = userEvent.setup()
		const view = renderAdmin('envios')
		expect(
			screen.getByRole('heading', { name: 'Administración AndeanLogix' }),
		).toBeTruthy()
		const tabs = within(
			screen.getByRole('navigation', { name: 'Vistas de administración' }),
		)
			.getAllByRole('button')
			.map((button) => button.textContent)
		expect(tabs).toEqual(['Envíos', 'Registros'])
		expect(
			screen.getByText('Inicia sesión para gestionar envíos.'),
		).toBeTruthy()
		expect(screen.getByLabelText('Cuenta de trabajo')).toBeTruthy()
		expect(screen.queryByText('Cuenta de prueba')).toBeNull()
		expect(screen.queryByText(/La pantalla de acceso no demuestra/)).toBeNull()
		await user.click(screen.getByRole('button', { name: 'Iniciar sesión' }))
		expect(screen.getByText('Sesión iniciada como Operaciones.')).toBeTruthy()
		expect(
			screen.getByRole('heading', { name: 'Envíos del incidente' }),
		).toBeTruthy()
		expect(screen.getAllByText('SH-299').length).toBeGreaterThan(0)
		expect(screen.getAllByText('Cancelado').length).toBeGreaterThan(0)
		expect(
			screen.getByText(
				'Iniciar sesión identifica a la persona. El servicio comprueba qué operaciones tiene permitidas.',
			),
		).toBeTruthy()
		expect(screen.getByText('Quién puede realizarla')).toBeTruthy()
		await waitFor(() => {
			expect(store.run).toHaveBeenCalledWith({
				kind: 'mark_material_seen',
				materialId: 'al:admin:envios',
			})
		})
		view.rerender(
			<AndeanLogixAdministracionWindow
				view="registros"
				onViewChange={vi.fn()}
			/>,
		)
		expect(screen.getByRole('heading', { name: 'Registros' })).toBeTruthy()
		expect(screen.getByText('Fecha y hora')).toBeTruthy()
		expect(screen.getByText('Qué ocurrió')).toBeTruthy()
		expect(screen.getByText('Envío')).toBeTruthy()
	})

	it('limits a customer account to consultation and keeps the operation buttons unavailable', async () => {
		runtime.snapshot = snapshot()
		const user = userEvent.setup()
		renderAdmin('envios')
		await user.selectOptions(
			screen.getByLabelText('Cuenta de trabajo'),
			'customer',
		)
		await user.click(screen.getByRole('button', { name: 'Iniciar sesión' }))
		expect(
			screen.getByText(
				'Esta cuenta puede consultar envíos, pero no puede gestionarlos.',
			),
		).toBeTruthy()
		expect(screen.queryByRole('button', { name: 'Cambiar ruta' })).toBeNull()
		expect(screen.queryByRole('button', { name: 'Cancelar envío' })).toBeNull()
	})

	it('offers Soporte reset next to the DR-7 shipment and keeps it unchanged when the dialog is cancelled', async () => {
		runtime.snapshot = snapshot()
		const user = userEvent.setup()
		renderAdmin('envios')
		await user.selectOptions(
			screen.getByLabelText('Cuenta de trabajo'),
			'support',
		)
		await user.click(screen.getByRole('button', { name: 'Iniciar sesión' }))
		const rows = screen.getAllByRole('row')
		const sh301 = rows.find((row) => row.textContent?.includes('SH-301'))
		if (!sh301) throw new Error('missing SH-301 row')
		const reset = within(sh301).getByRole('button', {
			name: 'Restablecer acceso',
		})
		expect(reset).toBeTruthy()
		store.run.mockClear()
		await user.click(reset)
		expect(
			screen.getByRole('heading', { name: 'Restablecer acceso' }),
		).toBeTruthy()
		await user.click(screen.getByRole('button', { name: 'Cancelar' }))
		expect(store.run).not.toHaveBeenCalledWith(
			expect.objectContaining({ kind: 'record_execution' }),
		)
		await user.click(reset)
		await user.click(screen.getByRole('button', { name: 'Aceptar' }))
		await waitFor(() => {
			expect(store.run).toHaveBeenCalledWith(
				expect.objectContaining({
					kind: 'record_execution',
					execution: expect.objectContaining({
						action: 'reset',
						actor: 'support',
						target: 'DR-7',
					}),
				}),
			)
		})
	})

	it('confirms a legitimate reassignment and requires explicit confirmation for cancellation', async () => {
		runtime.snapshot = snapshot()
		const user = userEvent.setup()
		const view = renderAdmin('envios')
		await user.click(screen.getByRole('button', { name: 'Iniciar sesión' }))
		await user.click(screen.getByRole('button', { name: 'Cambiar ruta' }))
		expect(store.run).toHaveBeenCalledWith(
			expect.objectContaining({
				kind: 'record_execution',
				execution: expect.objectContaining({
					action: 'reassign',
					origin: 'panel',
					actor: 'dispatcher',
					outcome: expect.objectContaining({ status: 200 }),
				}),
			}),
		)
		view.rerender(
			<AndeanLogixAdministracionWindow view="envios" onViewChange={vi.fn()} />,
		)
		expect(screen.getByText('Repartidor actualizado.')).toBeTruthy()

		store.run.mockClear()
		await user.click(screen.getByRole('button', { name: 'Cancelar envío' }))
		expect(screen.getByRole('heading', { name: 'Cancelar envío' })).toBeTruthy()
		await user.click(screen.getByRole('button', { name: 'Cancelar' }))
		expect(store.run).not.toHaveBeenCalled()

		await user.click(screen.getByRole('button', { name: 'Cancelar envío' }))
		await user.click(screen.getByRole('button', { name: 'Aceptar' }))
		await waitFor(() => {
			expect(store.run).toHaveBeenCalledWith(
				expect.objectContaining({
					kind: 'record_execution',
					execution: expect.objectContaining({ action: 'cancel' }),
				}),
			)
		})
	})

	it('orders the unified timeline, translates historical events and opens one detail at a time', async () => {
		const execution = runAndeanLogixExecution({
			at: '2026-03-02T10:00:00Z',
			id: 'EX-1',
			origin: 'panel',
			revision: APPLIED,
			request: {
				action: 'reassign',
				method: 'POST',
				network: 'ops',
				actor: 'dispatcher',
				target: 'SH-302',
				payload: { route: 'R3' },
			},
			maintenance: false,
			precondition: 'clean',
			expectation: '',
			expectationRecordedAfterRun: false,
		})
		runtime.snapshot = snapshot({ executions: [execution] })
		const user = userEvent.setup()
		renderAdmin('registros')
		const rows = screen.getAllByRole('listitem')
		expect(rows[0]?.textContent).toContain('Ruta de envío actualizada')
		expect(rows[0]?.textContent).not.toContain('EX-1')
		const canceled = rows.find(
			(row) =>
				row.textContent?.includes('Envío cancelado') &&
				row.textContent?.includes('SH-299'),
		)
		expect(canceled).toBeTruthy()
		const login = rows.find((row) =>
			row.textContent?.includes('Inicio de sesión registrado'),
		)
		expect(login).toBeTruthy()
		expect(screen.queryByText(/Horas locales de Ecuador \(UTC/)).toBeNull()
		if (!canceled) throw new Error('missing canceled row')
		const detailButtons = within(canceled).getAllByRole('button', {
			name: 'Ver detalles',
		})
		expect(detailButtons).toHaveLength(1)
		await user.click(detailButtons[0])
		expect(
			within(canceled).getByText(
				'No consta una sesión iniciada para esta operación.',
			),
		).toBeTruthy()
		expect(within(canceled).getByText('Datos técnicos')).toBeTruthy()
		expect(within(canceled).getByText(/request=h1/)).toBeTruthy()
		expect(within(rows[0]).queryByText('No consta una sesión')).toBeNull()
	})
})
