// @vitest-environment happy-dom

import {
	createNubeAndinaCaseState,
	emptyNubeAndinaWork,
	initialPublished,
	ND_FIXTURES_VERSION,
	ND_INITIAL_REVISION,
	type NdExecution,
	type NdRevision,
	type NdSavedSession,
	type NdServiceAction,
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

function appendOperation(
	state: ReturnType<typeof createNubeAndinaCaseState>,
	action: NdServiceAction,
	outcome: 'success' | 'error',
) {
	return {
		...state,
		serviceOperations: [
			...state.serviceOperations,
			{
				id: `SVC-${state.serviceOperations.length + 1}`,
				at: '2026-10-20T10:00:00Z',
				action,
				outcome,
			},
		],
	}
}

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
				state: appendOperation(
					{ ...state, serviceStatus: 'stopped' },
					'stop',
					'success',
				),
			}
		} else if (
			command.kind === 'start_service' ||
			command.kind === 'restart_service'
		) {
			const action: NdServiceAction =
				command.kind === 'start_service' ? 'start' : 'restart'
			const saved = state.savedRevision
			if (saved) {
				runtime.snapshot = {
					...current,
					state: appendOperation(
						{
							...state,
							serviceStatus: 'running',
							savedRevision: null,
							appliedRevision: {
								...saved,
								appliedAt: '2026-10-20T10:05:00Z',
							},
						},
						action,
						'success',
					),
				}
			} else {
				runtime.snapshot = {
					...current,
					state: appendOperation(
						{ ...state, serviceStatus: 'running' },
						action,
						'success',
					),
				}
			}
		} else if (command.kind === 'record_service_operation') {
			runtime.snapshot = {
				...current,
				state: appendOperation(
					state,
					command.action as NdServiceAction,
					command.outcome as 'success' | 'error',
				),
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
import { ND_LEGACY_EVIDENCE_NOTICE } from '../../src/visual/features/nubeandina/windowRequests'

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

const DRAFT: NdRevision = {
	...SAVED,
	id: 'R2',
	number: 2,
	diff: 'N5',
}

function snapshot(overrides: Partial<Snapshot['state']> = {}): Snapshot {
	return {
		state: { ...createNubeAndinaCaseState(), incidentLog: [], ...overrides },
		work: emptyNubeAndinaWork(),
		revision: 1,
		storageError: null,
	}
}

function execution(overrides: Partial<NdExecution> = {}): NdExecution {
	const before = initialPublished()
	return {
		id: 'NA-EX-001',
		at: '2026-10-20T09:20:00Z',
		fixtureId: 'S04',
		fixtureVersion: ND_FIXTURES_VERSION,
		protocol: 'blob',
		input: 'RAW-PAYLOAD',
		tag: 'SECRET-TAG',
		sessionRef: null,
		revisionId: 'R0',
		revisionNumber: 0,
		origin: 'antecedent',
		status: 'rejected',
		reason: 'extension_type_after_restore',
		trace: [
			{
				step: 'reconstrucción de tipos',
				detail: 'RestoreHook invocado ×1',
			},
		],
		before,
		after: {
			...before,
			sessionOwner: 'org-7',
			role: 'admin',
			restarts: 1,
			configDirty: true,
			filters: { track: 'security', pageSize: 20 },
			template: 'basic',
			theme: 'dark',
		},
		effects: ['restart', 'role_admin', 'config_dirty'],
		partial: true,
		hooksInvoked: 1,
		interpretation: '',
		expected: '',
		...overrides,
	}
}

function savedSession(overrides: Partial<NdSavedSession> = {}): NdSavedSession {
	return {
		id: 'SAVED-1',
		label: 'Programa anterior · guardada 1',
		sessionName: 'Programa anterior',
		protocol: 'blob',
		payload: 'RAW-SAVED-PAYLOAD',
		tag: 'SAVED-TAG',
		handle: 'SID-7-C',
		savedAt: '2026-10-20T09:05:00Z',
		session: {
			owner: 'org-7',
			expiresAt: '2026-10-20T11:00:00Z',
			data: {
				filters: { track: 'security', pageSize: 20 },
				template: 'basic',
				preferences: { theme: 'dark' },
			},
		},
		...overrides,
	}
}

afterEach(() => {
	cleanup()
	runtime.snapshot = null
	runtime.failNext = false
	runtime.record.mockClear()
	store.run.mockClear()
	vi.clearAllMocks()
})

describe('NubeAndinaDespliegueWindow', () => {
	it('presents Servicio and Registros tabs with keyboard navigation and no removed application', async () => {
		runtime.snapshot = snapshot()
		const user = userEvent.setup()
		render(<NubeAndinaDespliegueWindow />)
		expect(screen.getByRole('heading', { name: 'Despliegue' })).toBeTruthy()
		expect(
			screen.getAllByText('Servicio de NubeAndina').length,
		).toBeGreaterThanOrEqual(1)
		const tabs = screen.getAllByRole('tab')
		expect(tabs.map((tab) => tab.textContent)).toEqual([
			'Servicio',
			'Registros',
		])
		expect(tabs[0]?.getAttribute('aria-selected')).toBe('true')
		expect(tabs[1]?.getAttribute('aria-selected')).toBe('false')
		tabs[0]?.focus()
		await user.keyboard('{ArrowRight}')
		expect(tabs[1]?.getAttribute('aria-selected')).toBe('true')
		await waitFor(() => {
			expect(
				screen.getByRole('heading', { name: 'Registros del servicio' }),
			).toBeTruthy()
		})
		expect(screen.queryByText('Administración NubeAndina')).toBeNull()
		expect(screen.queryByText('Evidencias recibidas')).toBeNull()
		expect(
			screen.queryByRole('button', { name: 'Comprobar restauración' }),
		).toBeNull()
	})

	it('applies a saved change only after a real restart and records the operation', async () => {
		runtime.snapshot = snapshot({
			savedRevision: SAVED,
			revisions: [SAVED],
		})
		const user = userEvent.setup()
		render(<NubeAndinaDespliegueWindow />)
		expect(
			screen.getByRole('heading', { name: 'Servicio de NubeAndina' }),
		).toBeTruthy()
		expect(
			screen.getByText('Controla el servicio y consulta su estado actual.'),
		).toBeTruthy()
		expect(screen.getByText('En ejecución')).toBeTruthy()
		expect(
			screen.getByText('Hay cambios guardados pendientes de aplicar.'),
		).toBeTruthy()
		expect(
			screen.getByRole('button', { name: 'Iniciar servicio' }),
		).toHaveProperty('disabled', true)
		await user.click(screen.getByRole('button', { name: 'Reiniciar servicio' }))
		await waitFor(() => {
			expect(
				screen.getByText('El servicio ya usa los cambios guardados.'),
			).toBeTruthy()
		})
		expect(runtime.snapshot?.state.appliedRevision.id).toBe('R1')
		expect(runtime.snapshot?.state.savedRevision).toBeNull()
		expect(runtime.snapshot?.state.serviceOperations).toMatchObject([
			{ action: 'restart', outcome: 'success' },
		])
	})

	it('starts a stopped service, reports failures without false success and records the error', async () => {
		runtime.snapshot = snapshot({
			serviceStatus: 'stopped',
			savedRevision: SAVED,
			revisions: [SAVED],
		})
		const user = userEvent.setup()
		render(<NubeAndinaDespliegueWindow />)
		expect(screen.getByText('Detenido')).toBeTruthy()
		await user.click(screen.getByRole('button', { name: 'Iniciar servicio' }))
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
		await user.click(screen.getByRole('button', { name: 'Reiniciar servicio' }))
		await waitFor(() => {
			expect(
				screen.getByText(
					'No se pudo completar la operación. Inténtalo de nuevo.',
				),
			).toBeTruthy()
		})
		expect(
			screen.queryByText('El servicio ya usa los cambios guardados.'),
		).toBeNull()
		expect(
			screen.getByText('Hay cambios guardados pendientes de aplicar.'),
		).toBeTruthy()
		expect(runtime.snapshot?.state.serviceOperations).toMatchObject([
			{ action: 'restart', outcome: 'error' },
		])
	})

	it('keeps an unsaved draft separate from applied changes', async () => {
		runtime.snapshot = snapshot({ draftRevision: DRAFT })
		const user = userEvent.setup()
		render(<NubeAndinaDespliegueWindow />)
		expect(
			screen.getByText(
				'Hay cambios sin guardar en Visual Studio Code. Los borradores no se aplican al servicio.',
			),
		).toBeTruthy()
		expect(
			screen.queryByText('Hay cambios guardados pendientes de aplicar.'),
		).toBeNull()
		await user.click(screen.getByRole('button', { name: 'Reiniciar servicio' }))
		await waitFor(() => {
			expect(screen.getByText('Servicio reiniciado.')).toBeTruthy()
		})
		expect(runtime.snapshot?.state.appliedRevision.id).toBe('R0')
		expect(runtime.snapshot?.state.draftRevision?.id).toBe('R2')
		expect(
			screen.queryByText('El servicio ya usa los cambios guardados.'),
		).toBeNull()
	})

	it('lists real records newest first with filters, details and technical collapse', async () => {
		runtime.snapshot = snapshot({
			executions: [
				execution({
					id: 'NA-EX-OK',
					at: '2026-10-20T09:10:00Z',
					fixtureId: 'S01',
					status: 'ok',
					reason: 'restored',
					effects: [],
					partial: false,
					hooksInvoked: 0,
					trace: [],
					after: {
						...initialPublished(),
						sessionOwner: 'org-7',
						role: 'organizer',
						filters: { track: 'security', pageSize: 20 },
						template: 'basic',
						theme: 'dark',
					},
				}),
				execution(),
				execution({
					id: 'NA-EX-SIZE',
					at: '2026-10-20T09:25:00Z',
					fixtureId: 'S07',
					reason: 'size_after_restore',
					effects: [],
					partial: true,
					hooksInvoked: 0,
					trace: [],
					after: {
						...initialPublished(),
						sessionOwner: 'org-7',
						filters: { track: 'security', pageSize: 20 },
					},
				}),
			],
			savedSessions: [
				savedSession(),
				savedSession({
					id: 'SAVED-2',
					sessionName: 'Congreso de tecnología',
					eventId: 'congreso-tecnologia',
					savedAt: '2026-10-20T09:15:00Z',
					handle: 'SID-7-D',
				}),
			],
			serviceOperations: [
				{
					id: 'SVC-1',
					at: '2026-10-20T10:00:00Z',
					action: 'restart',
					outcome: 'success',
				},
			],
		})
		const user = userEvent.setup()
		render(<NubeAndinaDespliegueWindow view="registros" />)
		expect(
			screen.getByRole('heading', { name: 'Registros del servicio' }),
		).toBeTruthy()
		expect(
			screen.getByText(
				'Consulta la actividad y los eventos recientes de NubeAndina.',
			),
		).toBeTruthy()
		expect(screen.getByLabelText('Buscar en registros')).toBeTruthy()
		expect(
			screen.getByPlaceholderText('Buscar por evento o detalle'),
		).toBeTruthy()
		const typeSelect = screen.getByLabelText('Tipo de evento')
		expect(
			within(typeSelect)
				.getAllByRole('option')
				.map((option) => option.textContent),
		).toEqual(['Todos', 'Servicio', 'Vistas de trabajo', 'Permisos', 'Errores'])
		expect(
			screen.queryByRole('button', { name: 'Comprobar restauración' }),
		).toBeNull()
		expect(screen.queryByText(/Comprobación automática/)).toBeNull()

		const rows = screen.getAllByRole('listitem')
		expect(rows.map((row) => row.textContent)).toEqual([
			expect.stringContaining('Servicio reiniciado'),
			expect.stringContaining('No se pudo recuperar una vista'),
			expect.stringContaining('Permisos modificados'),
			expect.stringContaining('Vista de trabajo guardada'),
			expect.stringContaining('Vista de trabajo recuperada'),
			expect.stringContaining('Vista de trabajo guardada'),
		])
		for (const row of rows) {
			expect(row.textContent).not.toContain('NA-EX-')
			expect(row.textContent).not.toContain('S04')
			expect(row.textContent).not.toContain('S07')
			expect(row.textContent).not.toContain('RAW-PAYLOAD')
			expect(row.textContent).not.toContain('SECRET-TAG')
			expect(row.textContent).not.toContain('org-7')
			expect(row.textContent).not.toContain('WorkspaceSession')
		}

		const permissionRow = rows.find((row) =>
			row.textContent?.includes('Permisos modificados'),
		)
		if (!permissionRow) throw new Error('missing permissions row')
		await user.click(within(permissionRow).getByRole('button'))
		expect(
			within(permissionRow).getByText('Recuperar vista de trabajo'),
		).toBeTruthy()
		expect(
			within(permissionRow).getByText('Organización principal'),
		).toBeTruthy()
		expect(
			within(permissionRow).getByText(
				'Los permisos del espacio cambiaron durante la recuperación de una vista de trabajo.',
			),
		).toBeTruthy()
		expect(within(permissionRow).getByText('Permisos del espacio')).toBeTruthy()
		expect(within(permissionRow).getByText('Administrador')).toBeTruthy()
		await user.click(within(permissionRow).getByText('Ver detalles técnicos'))
		expect(within(permissionRow).getByText(/RestoreHook invocado/)).toBeTruthy()
		expect(permissionRow.textContent).not.toContain('RAW-PAYLOAD')
		expect(permissionRow.textContent).not.toContain('SECRET-TAG')
		await user.click(within(permissionRow).getByRole('button'))

		const savedRows = rows.filter((row) =>
			row.textContent?.includes('Vista de trabajo guardada'),
		)
		const legacyRow = savedRows[1]
		if (!legacyRow) throw new Error('missing legacy saved row')
		await user.click(within(legacyRow).getByRole('button'))
		expect(
			within(legacyRow).getByText(
				'Registro anterior al rediseño; sin evento asociado.',
			),
		).toBeTruthy()

		await user.type(screen.getByLabelText('Buscar en registros'), 'Congreso')
		const congresoRows = screen.getAllByRole('listitem')
		expect(congresoRows).toHaveLength(1)
		expect(congresoRows[0]?.textContent).toContain('Vista de trabajo guardada')
		expect(screen.getByRole('button', { name: 'Limpiar filtros' })).toBeTruthy()
		await user.click(screen.getByRole('button', { name: 'Limpiar filtros' }))
		expect(screen.queryByRole('button', { name: 'Limpiar filtros' })).toBeNull()
		expect(screen.getAllByRole('listitem')).toHaveLength(6)

		await user.selectOptions(screen.getByLabelText('Tipo de evento'), 'service')
		expect(
			screen.getAllByRole('listitem').map((row) => row.textContent),
		).toEqual([expect.stringContaining('Servicio reiniciado')])
		await user.selectOptions(
			screen.getByLabelText('Tipo de evento'),
			'permissions',
		)
		expect(
			screen.getAllByRole('listitem').map((row) => row.textContent),
		).toEqual([expect.stringContaining('Permisos modificados')])
		await user.type(screen.getByLabelText('Buscar en registros'), 'xyz')
		expect(
			screen.getByText('No se encontraron registros con esos filtros.'),
		).toBeTruthy()
	})

	it('shows empty records, legacy evidence notice and records load errors without inventing data', async () => {
		runtime.snapshot = snapshot()
		const user = userEvent.setup()
		render(<NubeAndinaDespliegueWindow view="registros" />)
		expect(
			screen.getByText('Todavía no hay registros del servicio.'),
		).toBeTruthy()
		cleanup()

		const onDismiss = vi.fn()
		render(
			<NubeAndinaDespliegueWindow
				view="registros"
				notice={ND_LEGACY_EVIDENCE_NOTICE}
				onDismissNotice={onDismiss}
			/>,
		)
		expect(screen.getByText(ND_LEGACY_EVIDENCE_NOTICE)).toBeTruthy()
		await user.click(screen.getByRole('button', { name: 'Cerrar aviso' }))
		expect(onDismiss).toHaveBeenCalledTimes(1)
		cleanup()

		runtime.snapshot = snapshot({
			executions: [null as never],
		})
		render(<NubeAndinaDespliegueWindow view="registros" />)
		expect(
			screen.getByText(
				'No se pudieron cargar los registros. Inténtalo de nuevo.',
			),
		).toBeTruthy()
		expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy()
	})

	it('shows the four incident antecedents with exact results and expanded role-change detail', async () => {
		runtime.snapshot = {
			state: createNubeAndinaCaseState(),
			work: emptyNubeAndinaWork(),
			revision: 1,
			storageError: null,
		}
		const user = userEvent.setup()
		render(<NubeAndinaDespliegueWindow view="registros" />)
		const rows = screen.getAllByRole('listitem')
		expect(rows).toHaveLength(4)
		const titles = rows
			.map((row) => row.textContent ?? '')
			.sort((left, right) => left.localeCompare(right, 'es'))
		for (const expected of [
			'Apertura de evento',
			'Recuperación de vista',
			'Cambio de permisos',
			'Solicitud recibida',
			'En proceso',
			'Cambio registrado',
			'Error',
		]) {
			expect(titles.some((row) => row.includes(expected))).toBe(true)
		}
		const expectedNotes: Record<string, string> = {
			'Apertura de evento':
				'Se recibió una solicitud para abrir el evento EVT-204.',
			'Cambio de permisos':
				'La cuenta organizador@empresa.ec pasó del rol organizador al rol administrador.',
		}
		const permissionRow = rows.find((row) =>
			row.textContent?.includes('Cambio de permisos'),
		)
		if (!permissionRow) throw new Error('missing permission row')
		await user.click(within(permissionRow).getByRole('button'))
		expect(
			within(permissionRow).getByText(
				'La cuenta organizador@empresa.ec pasó del rol organizador al rol administrador.',
			),
		).toBeTruthy()
		for (const [label, value] of [
			['Cuenta afectada', 'organizador@empresa.ec'],
			['Rol anterior', 'organizador'],
			['Nuevo rol', 'administrador'],
			['Cambio realizado por', 'servicio de NubeAndina'],
			['Operación relacionada', 'apertura del evento EVT-204'],
		] as const) {
			expect(within(permissionRow).getByText(label)).toBeTruthy()
			expect(within(permissionRow).getByText(value)).toBeTruthy()
		}
		expect(expectedNotes['Apertura de evento']).toBe(
			'Se recibió una solicitud para abrir el evento EVT-204.',
		)
		const openRow = rows.find((row) =>
			row.textContent?.includes('Apertura de evento'),
		)
		if (!openRow) throw new Error('missing open row')
		await user.click(within(openRow).getByRole('button'))
		expect(
			within(openRow).getByText(expectedNotes['Apertura de evento'] ?? ''),
		).toBeTruthy()
	})
})
