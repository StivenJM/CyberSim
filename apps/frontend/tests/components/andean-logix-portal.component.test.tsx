// @vitest-environment happy-dom

import {
	AL_CONFIG_INITIAL,
	AL_INITIAL_REVISION,
	type AlConfig,
	type AlExecution,
	type AlRevision,
	createAndeanLogixCaseState,
	emptyAndeanLogixWork,
} from '@cybersim/exercises'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

type Snapshot = {
	state: ReturnType<typeof createAndeanLogixCaseState>
	work: ReturnType<typeof emptyAndeanLogixWork>
	revision: number
	storageError: string | null
}

const REFERENCE: AlConfig = {
	guard: 'server_roles',
	maintenanceBypass: false,
	adminIngress: 'ops_only',
	adminService: true,
	publicTracking: true,
}

const REVISION: AlRevision = {
	...AL_INITIAL_REVISION,
	id: 'R1',
	number: 1,
	config: REFERENCE,
	label: 'Sesión y política del servicio',
	savedAt: '2026-03-02T09:05:00Z',
	appliedAt: '2026-03-02T09:06:00Z',
}

const runtime = vi.hoisted(() => ({
	snapshot: null as Snapshot | null,
	canWrite: true,
	readOnly: false,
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
			canWrite: runtime.canWrite,
			readOnly: runtime.readOnly,
			record: runtime.record,
		}),
	}),
)

vi.mock('../../src/visual/features/activity-registry/annotationTarget', () => ({
	useAnnotationTarget: () => ({}),
}))

const store = {
	getSnapshot: () => {
		if (!runtime.snapshot) throw new Error('missing snapshot')
		return runtime.snapshot
	},
	run: vi.fn(async (command: Record<string, unknown>) => {
		const current = runtime.snapshot
		if (!current) throw new Error('missing snapshot')
		const state = current.state
		if (command.kind === 'select_draft') {
			const draft: AlRevision = {
				...AL_INITIAL_REVISION,
				id: 'R1',
				number: 1,
				config: command.config as AlConfig,
				label: String(command.label),
				savedAt: '2026-03-02T09:05:00.000Z',
				appliedAt: null,
			}
			runtime.snapshot = {
				...current,
				state: { ...state, draftRevision: draft },
			}
		} else if (command.kind === 'save_revision') {
			if (!state.draftRevision) throw new Error('No hay cambios para guardar.')
			const saved: AlRevision = {
				...state.draftRevision,
				savedAt: '2026-03-02T09:06:00.000Z',
			}
			runtime.snapshot = {
				...current,
				state: {
					...state,
					draftRevision: null,
					savedRevision: saved,
					revisions: [...state.revisions, saved],
				},
			}
		} else if (command.kind === 'apply_revision') {
			if (!state.savedRevision)
				throw new Error('Guarda una revisión antes de aplicarla.')
			const applied: AlRevision = {
				...state.savedRevision,
				appliedAt: '2026-03-02T09:07:00.000Z',
			}
			runtime.snapshot = {
				...current,
				state: {
					...state,
					savedRevision: null,
					appliedRevision: applied,
					revisions: state.revisions.map((entry) =>
						entry.id === applied.id ? applied : entry,
					),
				},
			}
		} else if (command.kind === 'discard_draft') {
			if (!state.draftRevision)
				throw new Error('No hay un borrador para descartar.')
			runtime.snapshot = {
				...current,
				state: { ...state, draftRevision: null },
			}
		} else if (command.kind === 'record_execution') {
			const execution = command.execution as AlExecution
			runtime.snapshot = {
				...current,
				state: {
					...state,
					executions: [...state.executions, execution],
				},
			}
		}
		if (!runtime.snapshot) throw new Error('missing snapshot')
		return runtime.snapshot.state
	}),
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

import { AndeanLogixPortalWindow } from '../../src/visual/features/andeanlogix/components/AndeanLogixPortalWindow'

function snapshot(
	stateOverrides: Partial<Snapshot['state']> = {},
	workOverrides: Partial<Snapshot['work']> = {},
): Snapshot {
	return {
		state: { ...createAndeanLogixCaseState(), ...stateOverrides },
		work: { ...emptyAndeanLogixWork(), ...workOverrides },
		revision: 1,
		storageError: null,
	}
}

function renderPortal(
	view: 'tracking' | 'panel' | 'expediente' | 'config',
	onViewChange = vi.fn(),
) {
	return render(
		<AndeanLogixPortalWindow view={view} onViewChange={onViewChange} />,
	)
}

function lastExecution(): AlExecution {
	const calls = store.run.mock.calls.filter(
		([command]) => command.kind === 'record_execution',
	)
	const command = calls.at(-1)?.[0] as { execution: AlExecution } | undefined
	if (!command) throw new Error('missing execution')
	return command.execution
}

afterEach(() => {
	cleanup()
	runtime.snapshot = null
	runtime.canWrite = true
	runtime.readOnly = false
	vi.clearAllMocks()
})

describe('AndeanLogixPortalWindow', () => {
	it('keeps the four portal tabs and the reduced Expediente sections', async () => {
		runtime.snapshot = snapshot()
		const onViewChange = vi.fn()
		const user = userEvent.setup()
		renderPortal('expediente', onViewChange)
		for (const name of [
			'Seguimiento público',
			'Panel interno',
			'Expediente',
			'Configuración del servicio',
		])
			expect(screen.getByRole('button', { name })).toBeTruthy()
		expect(
			screen.getByRole('heading', { name: 'Política de acceso' }),
		).toBeTruthy()
		expect(
			screen.getByRole('heading', { name: 'Registros del incidente' }),
		).toBeTruthy()
		expect(
			screen.getByRole('heading', { name: 'Envíos del incidente' }),
		).toBeTruthy()
		expect(screen.getByText('Cambiar ruta')).toBeTruthy()
		expect(screen.getByText('Restablecer acceso')).toBeTruthy()
		expect(
			screen.queryByText('Instrucciones de operación del laboratorio'),
		).toBeNull()
		expect(screen.queryByText('Equivalencias de fixtures')).toBeNull()
		expect(screen.queryByText('Topología lógica')).toBeNull()
		expect(screen.queryByText(/B306|Q306|C306/)).toBeNull()

		await user.click(
			screen.getByRole('button', { name: 'Configuración del servicio' }),
		)
		expect(onViewChange).toHaveBeenCalledWith('config')
	})

	it('edits, saves and applies the five configuration fields with literal states', async () => {
		runtime.snapshot = snapshot()
		const user = userEvent.setup()
		const confirmSpy = vi.fn((_message?: string) => true)
		const originalConfirm = window.confirm
		window.confirm = confirmSpy
		renderPortal('config')

		expect(
			screen.getByRole('heading', { name: 'Configuración del servicio' }),
		).toBeTruthy()
		for (const label of [
			'Control de acceso del panel',
			'Excepción durante mantenimiento',
			'Redes con acceso al panel',
			'Panel interno',
			'Seguimiento público',
		])
			expect(screen.getAllByText(label).length).toBeGreaterThan(0)
		expect(screen.getByText('Versión inicial')).toBeTruthy()
		expect(screen.getByText('Versión en uso: Versión inicial.')).toBeTruthy()
		expect(screen.queryByText('Conservar revisión inicial')).toBeNull()
		expect(screen.queryByText(/presentar tu explicación/i)).toBeNull()

		const guardSelect = screen.getByLabelText(
			'Control de acceso del panel',
		) as HTMLSelectElement
		for (const option of [
			'Opción 1',
			'Opción 2',
			'Opción 3',
			'Opción 4',
			'Opción 5',
		])
			expect(
				within(guardSelect).getByRole('option', { name: option }),
			).toBeTruthy()
		expect(guardSelect.options[0]?.value).toBe('request_roles')
		expect(guardSelect.options[2]?.value).toBe('server_roles')
		expect(screen.getByText('Control de acceso de la interfaz')).toBeTruthy()
		expect(screen.getByText('Mantiene el comportamiento inicial.')).toBeTruthy()

		const networkSelect = screen.getByLabelText(
			'Redes con acceso al panel',
		) as HTMLSelectElement
		for (const option of [
			'Red pública y Operaciones',
			'Solo Operaciones',
			'Sin acceso',
		])
			expect(
				within(networkSelect).getByRole('option', { name: option }),
			).toBeTruthy()
		const panelSelect = screen.getByLabelText(
			'Panel interno',
		) as HTMLSelectElement
		for (const option of ['Activo', 'Detenido'])
			expect(
				within(panelSelect).getByRole('option', { name: option }),
			).toBeTruthy()
		const trackingSelect = screen.getByLabelText(
			'Seguimiento público',
		) as HTMLSelectElement
		for (const option of ['Activo', 'Detenido'])
			expect(
				within(trackingSelect).getByRole('option', { name: option }),
			).toBeTruthy()

		await user.selectOptions(guardSelect, 'server_roles')
		expect(store.run).toHaveBeenCalledWith(
			expect.objectContaining({
				kind: 'select_draft',
				config: { ...AL_CONFIG_INITIAL, guard: 'server_roles' },
			}),
		)
		expect(screen.getByText('Hay cambios sin guardar.')).toBeTruthy()
		expect(screen.getByText('Versión 1')).toBeTruthy()

		await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))
		expect(store.run).toHaveBeenCalledWith({ kind: 'save_revision' })
		expect(
			screen.getByText(
				'Cambio guardado. El servicio sigue usando Versión inicial.',
			),
		).toBeTruthy()
		expect(
			runtime.record.mock.calls.filter(([event]) => event === 'revision.saved'),
		).toHaveLength(1)

		await user.click(screen.getByRole('button', { name: 'Aplicar cambios' }))
		expect(store.run).toHaveBeenCalledWith({ kind: 'apply_revision' })
		expect(
			screen.getByText('El servicio ya está usando Versión 1.'),
		).toBeTruthy()
		expect(
			runtime.record.mock.calls.filter(
				([event]) => event === 'revision.applied',
			),
		).toHaveLength(1)

		cleanup()
		runtime.snapshot = snapshot({
			appliedRevision: REVISION,
			revisions: [REVISION],
			draftRevision: {
				...REVISION,
				id: 'R2',
				number: 2,
				config: { ...REFERENCE, publicTracking: false },
				savedAt: '2026-03-02T09:08:00Z',
				appliedAt: null,
			},
		})
		renderPortal('config')
		expect(screen.getByText('Hay cambios sin guardar.')).toBeTruthy()
		await user.click(screen.getByRole('button', { name: 'Descartar borrador' }))
		expect(store.run).toHaveBeenCalledWith({ kind: 'discard_draft' })
		expect(confirmSpy).not.toHaveBeenCalled()
		window.confirm = originalConfirm
	})

	it('shows literal save and apply errors and read-only state', async () => {
		runtime.snapshot = snapshot({
			appliedRevision: REVISION,
			revisions: [REVISION],
			draftRevision: {
				...REVISION,
				id: 'R2',
				number: 2,
				config: { ...REFERENCE, publicTracking: false },
				savedAt: '2026-03-02T09:08:00Z',
				appliedAt: null,
			},
		})
		const user = userEvent.setup()
		store.run.mockRejectedValueOnce(new Error('save failed'))
		renderPortal('config')
		await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))
		expect(screen.getByText('No se pudieron guardar los cambios.')).toBeTruthy()

		cleanup()
		runtime.snapshot = snapshot({
			appliedRevision: REVISION,
			revisions: [REVISION],
			savedRevision: {
				...REVISION,
				id: 'R2',
				number: 2,
				config: { ...REFERENCE, publicTracking: false },
				savedAt: '2026-03-02T09:08:00Z',
				appliedAt: null,
			},
		})
		store.run.mockRejectedValueOnce(new Error('apply failed'))
		renderPortal('config')
		expect(
			screen.getByRole('button', { name: 'Aplicar cambios' }),
		).not.toHaveProperty('disabled', true)
		await user.click(screen.getByRole('button', { name: 'Aplicar cambios' }))
		expect(
			screen.getByText(
				'No se pudo aplicar el cambio. El servicio sigue usando Versión 1.',
			),
		).toBeTruthy()

		cleanup()
		runtime.snapshot = snapshot({
			artifactSubmitted: true,
			reportSubmitted: true,
		})
		renderPortal('config')
		expect(screen.getByText('Esta entrega es de solo lectura.')).toBeTruthy()
		expect(screen.getByLabelText('Control de acceso del panel')).toHaveProperty(
			'disabled',
			true,
		)
		expect(
			screen.getByRole('button', { name: 'Guardar cambios' }),
		).toHaveProperty('disabled', true)
	})

	it('runs public tracking as a read-only panel execution on the applied revision', async () => {
		runtime.snapshot = snapshot({
			appliedRevision: REVISION,
			revisions: [REVISION],
			savedRevision: {
				...REVISION,
				id: 'R2',
				number: 2,
				config: { ...AL_CONFIG_INITIAL, publicTracking: false },
				savedAt: '2026-03-02T09:08:00Z',
				appliedAt: null,
			},
		})
		const user = userEvent.setup()
		renderPortal('tracking')
		await user.click(
			screen.getByRole('button', { name: 'Consultar seguimiento' }),
		)
		const execution = lastExecution()
		expect(execution).toMatchObject({
			origin: 'panel',
			revisionId: 'R1',
			revisionNumber: 1,
			action: 'tracking',
			method: 'GET',
			network: 'public',
			actor: 'anonymous',
		})
		expect(execution.outcome.status).toBe(200)
		expect(execution.outcome.changedFields).toEqual([])
	})

	it('makes legitimate panel controls observable with panel origin and applied revision', async () => {
		runtime.snapshot = snapshot({
			appliedRevision: REVISION,
			revisions: [REVISION],
		})
		const user = userEvent.setup()
		const { rerender } = renderPortal('panel')
		await user.click(screen.getByRole('button', { name: 'Iniciar sesión' }))
		await user.click(screen.getByRole('button', { name: 'Cancelar envío' }))
		let execution = lastExecution()
		expect(execution).toMatchObject({
			origin: 'panel',
			revisionId: 'R1',
			action: 'cancel',
			actor: 'dispatcher',
			network: 'ops',
		})
		expect(execution.outcome.status).toBe(200)
		expect(execution.outcome.changedFields).toEqual([
			'SH-301.status: in_transit → cancelled',
		])

		store.run.mockClear()
		await user.click(screen.getByRole('button', { name: 'Cambiar ruta' }))
		execution = lastExecution()
		expect(execution).toMatchObject({
			origin: 'panel',
			revisionId: 'R1',
			action: 'reassign',
		})
		expect(execution.outcome.changedFields).toEqual(['SH-302.route: R2 → R3'])

		cleanup()
		store.run.mockClear()
		renderPortal('panel')
		await user.selectOptions(
			screen.getByLabelText('Cuenta de prueba'),
			'support',
		)
		await user.click(screen.getByRole('button', { name: 'Iniciar sesión' }))
		await user.click(screen.getByRole('button', { name: 'Restablecer acceso' }))
		execution = lastExecution()
		expect(execution).toMatchObject({
			origin: 'panel',
			revisionId: 'R1',
			action: 'reset',
			actor: 'support',
		})
		expect(execution.outcome.changedFields).toEqual([
			'DR-7.credentialRevision: 7 → 8',
		])
		void rerender
	})
})
