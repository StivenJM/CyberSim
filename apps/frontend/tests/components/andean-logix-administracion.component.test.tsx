// @vitest-environment happy-dom

import {
	AL_INITIAL_REVISION,
	type AlExecution,
	type AlRevision,
	createAndeanLogixCaseState,
	emptyAndeanLogixWork,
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

function renderAdmin() {
	return render(<AndeanLogixAdministracionWindow />)
}

async function loginAsOperaciones() {
	const user = userEvent.setup()
	renderAdmin()
	await user.click(
		screen.getByRole('button', { name: 'Entrar con mi cuenta de trabajo' }),
	)
	return user
}

afterEach(() => {
	cleanup()
	runtime.snapshot = null
	runtime.record.mockClear()
	vi.clearAllMocks()
})

describe('AndeanLogixAdministracionWindow', () => {
	it('opens on the corporate access screen and hides all panel data before login', async () => {
		runtime.snapshot = snapshot()
		const view = renderAdmin()
		expect(
			screen.getByRole('heading', { name: 'Administración AndeanLogix' }),
		).toBeTruthy()
		expect(
			screen.getByText(
				'Inicia sesión con tu cuenta de trabajo para gestionar envíos.',
			),
		).toBeTruthy()
		expect(
			screen.getByRole('button', { name: 'Entrar con mi cuenta de trabajo' }),
		).toBeTruthy()
		expect(screen.queryByLabelText('Cuenta de trabajo')).toBeNull()
		expect(screen.queryByRole('table')).toBeNull()
		expect(screen.queryByRole('navigation')).toBeNull()
		expect(screen.queryByText('SH-301')).toBeNull()
		expect(screen.queryByText('Registros')).toBeNull()
		expect(screen.queryByText('Envíos del incidente')).toBeNull()

		view.rerender(
			<AndeanLogixAdministracionWindow view="envios" onViewChange={vi.fn()} />,
		)
		expect(
			screen.getByText(
				'Inicia sesión con tu cuenta de trabajo para gestionar envíos.',
			),
		).toBeTruthy()
		expect(store.run).not.toHaveBeenCalled()
	})

	it('shows the work account, shipments and access policy after login without the retired views', async () => {
		runtime.snapshot = snapshot()
		const user = await loginAsOperaciones()
		expect(screen.getByText('Sesión iniciada como Operaciones.')).toBeTruthy()
		expect(screen.getByRole('button', { name: 'Cerrar sesión' })).toBeTruthy()
		expect(screen.getAllByText('SH-301').length).toBeGreaterThan(0)
		expect(screen.getAllByText('SH-302').length).toBeGreaterThan(0)
		expect(screen.getAllByText('Mateo Herrera').length).toBeGreaterThan(0)
		expect(screen.queryByText('SH-299')).toBeNull()
		expect(screen.queryByText('Envíos del incidente')).toBeNull()
		expect(screen.queryByText('Registros')).toBeNull()
		expect(screen.queryByRole('navigation')).toBeNull()
		expect(screen.getByRole('button', { name: 'Cambiar ruta' })).toBeTruthy()
		expect(screen.getByRole('button', { name: 'Cancelar envío' })).toBeTruthy()
		expect(screen.getByText('Política de acceso')).toBeTruthy()
		expect(
			screen.getByText('Lo que la empresa espera de cada cuenta.'),
		).toBeTruthy()
		expect(screen.getByText('Quién puede realizarla')).toBeTruthy()
		await waitFor(() => {
			expect(store.run).toHaveBeenCalledWith({
				kind: 'mark_material_seen',
				materialId: 'al:admin:envios',
			})
		})
		void user
	})

	it('logs out to the access screen and clears open confirmations, results and errors', async () => {
		runtime.snapshot = snapshot()
		const user = await loginAsOperaciones()
		await user.click(screen.getByRole('button', { name: 'Cambiar ruta' }))
		await waitFor(() => {
			expect(screen.getByText('Repartidor actualizado.')).toBeTruthy()
		})
		await user.click(screen.getByRole('button', { name: 'Cerrar sesión' }))
		expect(
			screen.getByText(
				'Inicia sesión con tu cuenta de trabajo para gestionar envíos.',
			),
		).toBeTruthy()
		expect(screen.queryByText('Repartidor actualizado.')).toBeNull()
		await user.click(
			screen.getByRole('button', { name: 'Entrar con mi cuenta de trabajo' }),
		)
		expect(screen.queryByText('Repartidor actualizado.')).toBeNull()
	})

	it('keeps a support work account differentiated with reset permissions', async () => {
		runtime.snapshot = snapshot()
		const user = userEvent.setup()
		renderAdmin()
		await user.click(
			screen.getByRole('button', { name: 'Entrar con cuenta de Soporte' }),
		)
		expect(screen.getByText('Sesión iniciada como Soporte.')).toBeTruthy()
		expect(screen.queryByRole('button', { name: 'Cambiar ruta' })).toBeNull()
		expect(screen.queryByRole('button', { name: 'Cancelar envío' })).toBeNull()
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
		expect(
			screen.getByText(/Si restableces el acceso del repartidor Mateo Herrera/),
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
						target: 'Mateo Herrera',
					}),
				}),
			)
		})
	})

	it('confirms a legitimate reassignment and requires explicit confirmation for cancellation', async () => {
		runtime.snapshot = snapshot()
		const user = await loginAsOperaciones()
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
		await waitFor(() => {
			expect(screen.getByText('Repartidor actualizado.')).toBeTruthy()
		})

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

	it('does not reopen the panel when an operation started before logout finishes', async () => {
		runtime.snapshot = snapshot()
		const user = await loginAsOperaciones()
		let release: (() => void) | null = null
		const original = store.run.getMockImplementation()
		store.run.mockImplementationOnce(async (command) => {
			await new Promise<void>((resolve) => {
				release = resolve
			})
			return original ? original(command) : runtime.snapshot?.state
		})
		await user.click(screen.getByRole('button', { name: 'Cambiar ruta' }))
		await user.click(screen.getByRole('button', { name: 'Cerrar sesión' }))
		if (!release) throw new Error('operation was not started')
		const finish = release as () => void
		finish()
		await waitFor(() => {
			expect(screen.queryByText('Cambiar ruta')).toBeNull()
		})
		expect(
			screen.getByText(
				'Inicia sesión con tu cuenta de trabajo para gestionar envíos.',
			),
		).toBeTruthy()
		expect(screen.queryByText('Repartidor actualizado.')).toBeNull()
	})
})
