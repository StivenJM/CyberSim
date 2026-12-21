// @vitest-environment happy-dom

import {
	createNubeAndinaCaseState,
	emptyNubeAndinaWork,
	initialPublished,
	ND_INITIAL_REVISION,
	type NdExecution,
	type NdSavedSession,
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
	executeSample: vi.fn(),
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

vi.mock('../../src/visual/features/activity-registry/annotationTarget', () => ({
	useAnnotationTarget: () => ({}),
}))

vi.mock(
	'../../src/visual/features/nubeandina/hooks/useNubeAndinaSeeds',
	() => ({ useNubeAndinaSeeds: () => undefined }),
)

vi.mock(
	'../../src/visual/features/nubeandina/engine',
	async (importOriginal) => {
		const actual =
			await importOriginal<
				typeof import('../../src/visual/features/nubeandina/engine')
			>()
		return { ...actual, executeNdSample: runtime.executeSample }
	},
)

const store = {
	run: vi.fn(async (command: Record<string, unknown>) => {
		const current = runtime.snapshot
		if (!current) throw new Error('missing snapshot')
		if (command.kind === 'record_execution') {
			runtime.snapshot = {
				...current,
				state: {
					...current.state,
					executions: [
						...current.state.executions,
						command.execution as NdExecution,
					],
				},
			}
		} else if (command.kind === 'mark_material_seen') {
			const materialId = String(command.materialId)
			runtime.snapshot = {
				...current,
				state: {
					...current.state,
					materialsSeen: current.state.materialsSeen.includes(materialId)
						? current.state.materialsSeen
						: [...current.state.materialsSeen, materialId],
				},
			}
		}
		return runtime.snapshot!.state
	}),
	getSnapshot: () => runtime.snapshot,
}

vi.mock('../../src/visual/features/nubeandina/hooks/useNubeAndinaCase', () => ({
	useNubeAndinaCase: () => {
		if (!runtime.snapshot) throw new Error('missing snapshot')
		return { ...runtime.snapshot, store }
	},
}))

import { NubeAndinaAdministracionWindow } from '../../src/visual/features/nubeandina/components/NubeAndinaAdministracionWindow'

const published = initialPublished()

function execution(overrides: Partial<NdExecution> = {}): NdExecution {
	return {
		id: 'NA-EX-001',
		at: '2026-10-20T09:20:00Z',
		fixtureId: 'S04',
		fixtureVersion: 'nubeandina-fixtures-1',
		protocol: 'blob',
		input: '',
		tag: '',
		sessionRef: null,
		revisionId: 'R0',
		revisionNumber: 0,
		origin: 'antecedent',
		status: 'rejected',
		reason: 'active_type',
		trace: [],
		before: published,
		after: published,
		effects: ['restart', 'role_admin', 'config_dirty'],
		partial: true,
		hooksInvoked: 1,
		interpretation: '',
		expected: '',
		...overrides,
	}
}

function savedSession(): NdSavedSession {
	return {
		id: 'SAVED-1',
		label: 'Programa del encuentro · guardada 1',
		sessionName: 'Programa del encuentro',
		protocol: 'blob',
		payload: '',
		tag: '',
		handle: 'SID-7-C',
		savedAt: '2026-10-20T10:00:00Z',
		session: {
			owner: 'org-7',
			expiresAt: '2026-10-20T11:00:00Z',
			data: {
				filters: { track: 'security', pageSize: 20 },
				template: 'basic',
				preferences: { theme: 'dark' },
			},
		},
	}
}

function snapshot(stateOverrides: Partial<Snapshot['state']> = {}): Snapshot {
	return {
		state: { ...createNubeAndinaCaseState(), ...stateOverrides },
		work: emptyNubeAndinaWork(),
		revision: 1,
		storageError: null,
	}
}

afterEach(() => {
	cleanup()
	runtime.snapshot = null
	runtime.record.mockClear()
	runtime.executeSample.mockReset()
	vi.clearAllMocks()
})

describe('NubeAndinaAdministracionWindow', () => {
	it('lists evidences, shows the observed outcome, static preview and technical details on demand', async () => {
		runtime.snapshot = snapshot({ executions: [execution()] })
		const user = userEvent.setup()
		render(
			<NubeAndinaAdministracionWindow
				view="evidencias"
				onViewChange={vi.fn()}
			/>,
		)
		expect(
			screen.getByRole('heading', { name: 'Administración NubeAndina' }),
		).toBeTruthy()
		const tabs = within(
			screen.getByRole('navigation', { name: 'Vistas de administración' }),
		)
			.getAllByRole('button')
			.map((button) => button.textContent)
		expect(tabs).toEqual(['Evidencias', 'Registros'])
		expect(
			screen.getByText('Selecciona una evidencia para ver qué ocurrió.'),
		).toBeTruthy()
		expect(
			screen.getByText('Vista de trabajo que declara cambios al recuperarse'),
		).toBeTruthy()
		expect(screen.queryByText('Ver datos decodificados')).toBeNull()
		expect(screen.queryByText(/Representación recibida/)).toBeNull()

		await user.click(
			screen.getByRole('button', {
				name: /Vista de trabajo que declara cambios al recuperarse/,
			}),
		)
		const card = screen.getByRole('heading', {
			name: 'Resultado observado',
		}).parentElement
		expect(card).toBeTruthy()
		expect(screen.getByText('Cambio de permisos observado')).toBeTruthy()
		expect(screen.getByText('Cambio de preferencias observado')).toBeTruthy()
		expect(
			screen.getByText('Error al recuperar la vista de trabajo'),
		).toBeTruthy()
		expect(screen.getByRole('heading', { name: 'Vista previa' })).toBeTruthy()
		expect(screen.getByText('Datos técnicos')).toBeTruthy()
		expect(screen.queryByText(/Representación recibida/)).toBeNull()
		await waitFor(() => {
			expect(store.run).toHaveBeenCalledWith({
				kind: 'mark_material_seen',
				materialId: 'nd:evidence:S04',
			})
		})
	})

	it('runs closed benign checks on copies and shows the interruption message when the space is preserved', async () => {
		runtime.snapshot = snapshot({
			appliedRevision: {
				...ND_INITIAL_REVISION,
				id: 'R1',
				number: 1,
				diff: 'N3',
				commit: 'staged',
				appliedAt: '2026-10-20T10:05:00Z',
			},
		})
		runtime.executeSample.mockResolvedValueOnce(
			execution({
				id: 'NA-EX-REJECT',
				fixtureId: 'S06',
				origin: 'student',
				status: 'rejected',
				reason: 'expiry',
				partial: false,
				effects: [],
				hooksInvoked: 0,
				before: published,
				after: published,
			}),
		)
		runtime.executeSample.mockResolvedValueOnce(
			execution({
				id: 'NA-EX-INTERRUPT',
				fixtureId: 'S02',
				origin: 'student',
				status: 'rejected',
				reason: 'fault',
				partial: false,
				effects: [],
				hooksInvoked: 0,
				before: published,
				after: published,
			}),
		)
		const user = userEvent.setup()
		render(
			<NubeAndinaAdministracionWindow
				view="evidencias"
				onViewChange={vi.fn()}
			/>,
		)
		expect(
			screen.getByText(
				'La comprobación se realiza sobre una copia de tu espacio.',
			),
		).toBeTruthy()
		expect(
			screen.getByText(
				'Recupera una vista de trabajo válida sobre una copia y observa qué datos conserva.',
			),
		).toBeTruthy()

		await user.selectOptions(
			screen.getByLabelText('Qué quieres comprobar'),
			'reject',
		)
		await user.click(
			screen.getByRole('button', { name: 'Comprobar restauración' }),
		)
		expect(runtime.executeSample).toHaveBeenLastCalledWith(
			expect.objectContaining({
				document: expect.objectContaining({ id: 'S06' }),
			}),
		)

		await user.selectOptions(
			screen.getByLabelText('Qué quieres comprobar'),
			'interrupt',
		)
		expect(
			screen.getByText(
				'Simula una interrupción durante la recuperación y observa si el espacio permanece intacto.',
			),
		).toBeTruthy()
		await user.click(
			screen.getByRole('button', { name: 'Comprobar restauración' }),
		)
		await waitFor(() => {
			expect(
				screen.getByText(
					'El espacio conservó sus datos al interrumpirse la comprobación.',
				),
			).toBeTruthy()
		})
		expect(runtime.executeSample).toHaveBeenLastCalledWith(
			expect.objectContaining({
				document: expect.objectContaining({ id: 'S02' }),
				faultAfterFirstField: true,
			}),
		)
		expect(store.run).toHaveBeenCalledWith(
			expect.objectContaining({ kind: 'record_execution' }),
		)
	})

	it('shows a unified descending timeline with readable events, filters and one detail at a time', async () => {
		const rejected = execution({
			id: 'NA-EX-2',
			at: '2026-10-20T09:20:00Z',
			fixtureId: 'S04',
			origin: 'antecedent',
		})
		runtime.snapshot = snapshot({
			executions: [rejected],
			savedSessions: [savedSession()],
		})
		const user = userEvent.setup()
		render(
			<NubeAndinaAdministracionWindow
				view="registros"
				onViewChange={vi.fn()}
			/>,
		)
		expect(screen.getByLabelText('Tipo de evento')).toBeTruthy()
		expect(screen.getByLabelText('Evidencia')).toBeTruthy()
		expect(
			screen.getByPlaceholderText('Buscar evento o vista de trabajo'),
		).toBeTruthy()
		expect(screen.queryByText('Todas las revisiones')).toBeNull()
		expect(
			screen.queryByText(
				'Registros inmutables con fecha narrativa. No desaparecen después de corregir y no se reinterpretan con la revisión actual.',
			),
		).toBeNull()
		const rows = screen.getAllByRole('listitem')
		expect(rows[0]?.textContent).toContain('Vista de trabajo guardada')
		expect(rows[0]?.textContent).toContain('Programa del encuentro')
		expect(rows[0]?.textContent).toContain('Registro anterior')
		expect(rows[0]?.textContent).not.toContain('SAVED-1')
		expect(rows[1]?.textContent).toContain('Restauración interrumpida')
		expect(rows[1]?.textContent).not.toContain('NA-EX-2')
		await user.click(
			within(rows[0]).getByRole('button', { name: 'Ver detalles' }),
		)
		expect(
			within(rows[0]).getByText(
				'Registro anterior al rediseño; sin evento asociado.',
			),
		).toBeTruthy()
		await user.click(
			within(rows[1]).getByRole('button', { name: 'Ver detalles' }),
		)
		expect(
			within(rows[1]).getByRole('heading', {
				name: 'Resultado de la restauración',
			}),
		).toBeTruthy()
		expect(within(rows[1]).getByText('Datos técnicos')).toBeTruthy()
		expect(within(rows[1]).getByText('2026-10-20T09:20:00Z UTC')).toBeTruthy()
		expect(
			within(rows[0]).queryByRole('heading', {
				name: 'Resultado de la restauración',
			}),
		).toBeNull()
	})
})
