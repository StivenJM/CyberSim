// @vitest-environment happy-dom

import {
	createNubeAndinaCaseState,
	emptyNubeAndinaWork,
	initialPublished,
	ND_INITIAL_REVISION,
	type NdExecution,
	type NdRevision,
	type NdSavedSession,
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
	record: vi.fn(async () => undefined),
	executeSample: vi.fn(),
	executeSaved: vi.fn(),
	issueSaved: vi.fn(),
}))

vi.mock('../../src/visual/common/contexts', () => ({
	useEscenario: () => ({ escenario: null }),
}))

vi.mock(
	'../../src/visual/features/activity-registry/ActivityRegistryProvider',
	() => ({
		useOptionalActivityRegistry: () => ({
			canWrite: true,
			record: runtime.record,
		}),
	}),
)

vi.mock('../../src/visual/features/activity-registry/annotationTarget', () => ({
	useAnnotationTarget: () => ({}),
}))

vi.mock(
	'../../src/visual/features/nubeandina/hooks/useNubeAndinaSeeds',
	() => ({
		useNubeAndinaSeeds: () => undefined,
	}),
)

vi.mock(
	'../../src/visual/features/nubeandina/engine',
	async (importOriginal) => {
		const actual =
			await importOriginal<
				typeof import('../../src/visual/features/nubeandina/engine')
			>()
		return {
			...actual,
			executeNdSample: runtime.executeSample,
			executeNdSavedSession: runtime.executeSaved,
			issueNdSavedSession: runtime.issueSaved,
		}
	},
)

const store = {
	getSnapshot: () => {
		if (!runtime.snapshot) throw new Error('missing snapshot')
		return runtime.snapshot
	},
	run: vi.fn(async (command: Record<string, unknown>) => {
		const current = runtime.snapshot
		if (!current) throw new Error('missing snapshot')
		if (command.kind === 'record_execution') {
			const execution = command.execution as NdExecution
			runtime.snapshot = {
				...current,
				state: {
					...current.state,
					executions: [...current.state.executions, execution],
				},
			}
		} else if (command.kind === 'add_saved_session') {
			runtime.snapshot = {
				...current,
				state: {
					...current.state,
					savedSessions: [
						...current.state.savedSessions,
						command.session as NdSavedSession,
					],
				},
			}
		}
		if (!runtime.snapshot) throw new Error('missing snapshot')
		return runtime.snapshot.state
	}),
	updateWork: vi.fn((patch: Record<string, unknown>) => {
		if (!runtime.snapshot) return
		runtime.snapshot = {
			...runtime.snapshot,
			work: { ...runtime.snapshot.work, ...patch },
		}
	}),
}

vi.mock('../../src/visual/features/nubeandina/hooks/useNubeAndinaCase', () => ({
	useNubeAndinaCase: () => {
		if (!runtime.snapshot) throw new Error('missing snapshot')
		return { ...runtime.snapshot, store }
	},
}))

import { NubeAndinaAppWindow } from '../../src/visual/features/nubeandina/components/NubeAndinaAppWindow'

function snapshot(stateOverrides: Partial<Snapshot['state']> = {}): Snapshot {
	return {
		state: { ...createNubeAndinaCaseState(), ...stateOverrides },
		work: emptyNubeAndinaWork(),
		revision: 1,
		storageError: null,
	}
}

const REVISION: NdRevision = {
	...ND_INITIAL_REVISION,
	id: 'R1',
	number: 1,
	diff: 'N3',
	commit: 'staged',
	appliedAt: '2026-10-20T10:05:00.000Z',
}

function execution(overrides: Partial<NdExecution> = {}): NdExecution {
	const state = initialPublished()
	return {
		id: 'NA-EX-001',
		at: '2026-10-20T10:06:00.000Z',
		fixtureId: 'S01',
		fixtureVersion: 'nubeandina-fixtures-1',
		protocol: 'blob',
		input: 'input',
		tag: 'tag',
		sessionRef: 'S01',
		revisionId: 'R0',
		revisionNumber: 0,
		origin: 'student',
		status: 'ok',
		reason: 'restored',
		trace: [{ step: 'publicación', detail: 'Estado publicado' }],
		before: state,
		after: {
			...state,
			sessionOwner: 'org-7',
			role: 'organizer',
			filters: { track: 'security', pageSize: 20 },
			template: 'basic',
			theme: 'dark',
		},
		effects: [],
		partial: false,
		hooksInvoked: 0,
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
		payload: 'payload',
		tag: 'tag',
		handle: 'SID-7-C',
		session: {
			owner: 'org-7',
			expiresAt: '2026-10-20T11:00:00Z',
			data: {
				type: 'WorkspaceSession',
				owner: 'org-7',
				expiresAt: '2026-10-20T11:00:00Z',
				filters: { track: 'design', pageSize: 33 },
				template: 'basic',
				preferences: { theme: 'dark' },
				extensions: [],
			},
		},
		savedAt: '2026-10-20T10:04:00.000Z',
	}
}

function renderApp(
	view: 'sessions' | 'samples' | 'records' | 'service',
	onViewChange = vi.fn(),
) {
	return render(<NubeAndinaAppWindow view={view} onViewChange={onViewChange} />)
}

afterEach(() => {
	cleanup()
	runtime.snapshot = null
	runtime.executeSample.mockReset()
	runtime.executeSaved.mockReset()
	runtime.issueSaved.mockReset()
	runtime.record.mockClear()
	store.run.mockClear()
	store.updateWork.mockClear()
})

describe('NubeAndinaAppWindow', () => {
	it('saves and retakes sessions with the applied revision and shows literal results', async () => {
		runtime.snapshot = snapshot()
		const issued = savedSession()
		runtime.issueSaved.mockResolvedValue(issued)
		runtime.executeSaved.mockResolvedValue(
			execution({
				id: 'NA-EX-001',
				fixtureId: 'SAVED-1',
				sessionRef: 'SAVED-1',
				revisionId: 'R0',
				revisionNumber: 0,
			}),
		)
		const user = userEvent.setup()
		const { rerender } = renderApp('sessions')

		expect(
			screen.getByRole('navigation', { name: 'Vistas de NubeAndina' }),
		).toBeTruthy()
		expect(
			screen.getByRole('button', { name: 'Muestras recibidas' }),
		).toBeTruthy()
		expect(screen.getByText('Versión en uso: Versión inicial.')).toBeTruthy()
		expect(screen.getByRole('button', { name: 'Guardar sesión' })).toBeTruthy()

		await user.click(screen.getByRole('button', { name: 'Guardar sesión' }))
		expect(runtime.issueSaved).toHaveBeenCalledWith(
			expect.objectContaining({ savedSessions: [] }),
		)
		expect(store.run).toHaveBeenCalledWith({
			kind: 'add_saved_session',
			session: issued,
		})
		rerender(<NubeAndinaAppWindow view="sessions" onViewChange={vi.fn()} />)
		expect(screen.getByText('Programa del encuentro · guardada 1')).toBeTruthy()

		const retakeButtons = screen.getAllByRole('button', {
			name: 'Retomar sesión',
		})
		await user.click(retakeButtons[retakeButtons.length - 1]!)
		expect(runtime.executeSaved).toHaveBeenCalledWith(
			expect.objectContaining({
				session: issued,
				revision: expect.objectContaining({ id: 'R0', number: 0 }),
			}),
		)
		expect(store.run).toHaveBeenCalledWith({
			kind: 'record_execution',
			execution: expect.objectContaining({
				fixtureId: 'SAVED-1',
				origin: 'student',
				revisionId: 'R0',
			}),
		})
		await waitFor(() =>
			expect(screen.getAllByText('Sesión retomada').length).toBeGreaterThan(0),
		)
		expect(screen.getAllByText('Ver detalles').length).toBeGreaterThan(0)
		expect(screen.getAllByText('Estado anterior').length).toBeGreaterThan(0)
		expect(screen.getAllByText('Estado posterior').length).toBeGreaterThan(0)

		cleanup()
		runtime.snapshot = snapshot({ appliedRevision: REVISION })
		runtime.executeSample.mockResolvedValue(
			execution({
				id: 'NA-EX-002',
				fixtureId: 'S01',
				revisionId: 'R1',
				revisionNumber: 1,
			}),
		)
		renderApp('sessions')
		expect(screen.getByText('Versión en uso: Versión 1.')).toBeTruthy()
		const baseRetake = screen.getAllByRole('button', {
			name: 'Retomar sesión',
		})[0]!
		await user.click(baseRetake)
		expect(runtime.executeSample).toHaveBeenCalledWith(
			expect.objectContaining({
				revision: expect.objectContaining({
					id: 'R1',
					diff: 'N3',
					commit: 'staged',
				}),
				origin: 'student',
			}),
		)
	})

	it('shows rejection and simulator failure results literally', async () => {
		const user = userEvent.setup()
		runtime.snapshot = snapshot()
		runtime.executeSample.mockResolvedValueOnce(
			execution({
				status: 'rejected',
				reason: 'integrity',
				effects: [],
			}),
		)
		renderApp('samples')
		await user.click(screen.getAllByRole('button', { name: 'Examinar' })[0]!)
		await user.click(
			screen.getByRole('button', { name: 'Ejecutar comprobación' }),
		)
		await waitFor(() =>
			expect(
				screen.getAllByText('La sesión fue rechazada.').length,
			).toBeGreaterThan(0),
		)

		cleanup()
		runtime.snapshot = snapshot()
		runtime.executeSample.mockResolvedValueOnce(
			execution({
				status: 'technical_error',
				reason: 'technical_error',
				trace: [{ step: 'simulador', detail: 'sin respuesta' }],
			}),
		)
		renderApp('samples')
		await user.click(screen.getAllByRole('button', { name: 'Examinar' })[0]!)
		await user.click(
			screen.getByRole('button', { name: 'Ejecutar comprobación' }),
		)
		await waitFor(() =>
			expect(
				screen.getAllByText(
					'No se pudo retomar la sesión por un fallo del simulador.',
				).length,
			).toBeGreaterThan(0),
		)
	})

	it('keeps samples in their view without the old expectation form and preserves records details', async () => {
		const antecedent = execution({
			id: 'NA-ANT-02',
			origin: 'antecedent',
			fixtureId: 'S04',
			status: 'rejected',
			reason: 'extension_type_after_restore',
			effects: ['restart', 'role_admin', 'config_dirty'],
			hooksInvoked: 1,
		})
		runtime.snapshot = snapshot({ executions: [antecedent] })
		renderApp('samples')
		expect(screen.getByText('S01')).toBeTruthy()
		expect(screen.queryByText('Resultado esperado (opcional)')).toBeNull()
		expect(
			screen.queryByText('¿Qué te permite concluir este resultado?'),
		).toBeNull()
		cleanup()

		renderApp('records')
		expect(screen.getByText('Antecedentes del incidente')).toBeTruthy()
		expect(
			screen.getAllByText('La sesión fue rechazada.').length,
		).toBeGreaterThan(0)
		expect(screen.getAllByText('Ver detalles').length).toBeGreaterThan(0)
		cleanup()

		renderApp('service', vi.fn())
		expect(screen.getByText('Versión en uso: Versión inicial.')).toBeTruthy()
		expect(screen.getByText('Estado efectivo del espacio')).toBeTruthy()
		expect(screen.queryByText('Revisión guardada más reciente')).toBeNull()
		expect(screen.queryByText('Estrategia de restauración')).toBeNull()
		expect(
			screen.queryByRole('button', { name: 'Abrir Visual Studio Code' }),
		).toBeNull()
	})
})
