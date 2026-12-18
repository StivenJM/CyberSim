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
	() => ({ useNubeAndinaSeeds: () => undefined }),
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
		return runtime.snapshot!.state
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
		revisionId: 'R1',
		revisionNumber: 1,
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
		savedAt: '2026-10-20T10:10:00.000Z',
		session: {
			owner: 'org-7',
			expiresAt: '2026-10-20T11:00:00.000Z',
			data: {
				filters: { track: 'security', pageSize: 20 },
				template: 'basic',
				preferences: { theme: 'dark' },
			},
		},
	}
}

const APPLIED: NdRevision = {
	...ND_INITIAL_REVISION,
	id: 'R1',
	number: 1,
	diff: 'N3',
	commit: 'staged',
	appliedAt: '2026-10-20T10:05:00.000Z',
}

afterEach(() => {
	cleanup()
	runtime.snapshot = null
	runtime.record.mockClear()
	runtime.executeSample.mockReset()
	runtime.executeSaved.mockReset()
	runtime.issueSaved.mockReset()
	vi.clearAllMocks()
})

describe('NubeAndinaAppWindow', () => {
	it('shows only Mis sesiones with readable preferences and no lab identity or version labels', () => {
		runtime.snapshot = snapshot()
		render(<NubeAndinaAppWindow />)
		expect(screen.getByRole('heading', { name: 'Mis sesiones' })).toBeTruthy()
		expect(
			screen.getByText('Guarda tu vista de trabajo para retomarla más tarde.'),
		).toBeTruthy()
		expect(screen.queryByRole('navigation')).toBeNull()
		expect(screen.queryByText('Muestras recibidas')).toBeNull()
		expect(screen.queryByText('Registros')).toBeNull()
		expect(screen.queryByText('Servicio')).toBeNull()
		expect(screen.queryByText('Identidad autenticada')).toBeNull()
		expect(screen.queryByText(/org-7/)).toBeNull()
		expect(screen.queryByText(/Versión en uso/)).toBeNull()
		expect(screen.queryByText(/Última restauración/)).toBeNull()
		expect(screen.getByText('Programa del encuentro')).toBeTruthy()
		expect(screen.getAllByText(/Área: Seguridad/).length).toBeGreaterThan(0)
		expect(
			screen.getAllByText(/Resultados por página: 20/).length,
		).toBeGreaterThan(0)
		expect(screen.getAllByText(/Plantilla: Básica/).length).toBeGreaterThan(0)
		expect(screen.getAllByText(/Tema: Oscuro/).length).toBeGreaterThan(0)
		expect(
			screen.getByText('Dale un nombre a esta vista para retomarla después.'),
		).toBeTruthy()
		expect(screen.getByLabelText('Nombre de la sesión')).toBeTruthy()
	})

	it('saves a named session and shows the confirmation in the same list', async () => {
		runtime.snapshot = snapshot()
		runtime.issueSaved.mockResolvedValue(savedSession())
		const user = userEvent.setup()
		render(<NubeAndinaAppWindow />)
		await user.type(
			screen.getByLabelText('Nombre de la sesión'),
			'Cierre de trimestre',
		)
		expect(runtime.issueSaved).toHaveBeenCalledTimes(0)
		await user.click(screen.getByRole('button', { name: 'Guardar sesión' }))
		await waitFor(() => {
			expect(screen.getByText('Sesión guardada.')).toBeTruthy()
		})
		expect(runtime.issueSaved).toHaveBeenCalledWith(
			expect.objectContaining({
				form: expect.objectContaining({ sessionName: 'Cierre de trimestre' }),
			}),
		)
		expect(
			screen.getAllByText('Programa del encuentro').length,
		).toBeGreaterThan(1)
	})

	it('retakes a session with the active change and shows the recovered workspace', async () => {
		runtime.snapshot = snapshot({
			appliedRevision: APPLIED,
			revisions: [APPLIED],
		})
		runtime.executeSample.mockResolvedValue(execution())
		const user = userEvent.setup()
		render(<NubeAndinaAppWindow />)
		await user.click(
			screen.getAllByRole('button', { name: 'Retomar sesión' })[0],
		)
		await waitFor(() => {
			expect(screen.getByText('Sesión retomada.')).toBeTruthy()
		})
		expect(
			screen.getByRole('heading', { name: 'Espacio de trabajo' }),
		).toBeTruthy()
		expect(screen.getByText('Resultado de la sesión retomada')).toBeTruthy()
		expect(screen.getByText('Sesión')).toBeTruthy()
		expect(screen.getAllByText('Seguridad').length).toBeGreaterThan(0)
		expect(screen.getAllByText('Básica').length).toBeGreaterThan(0)
	})

	it('distinguishes a rejected session and a technical failure while keeping the previous workspace', async () => {
		runtime.snapshot = snapshot({
			appliedRevision: APPLIED,
			revisions: [APPLIED],
			executions: [execution({ id: 'NA-EX-PREV' })],
		})
		runtime.executeSample.mockResolvedValueOnce(
			execution({
				id: 'NA-EX-REJECTED',
				status: 'rejected',
				reason: 'expiry',
				after: initialPublished(),
			}),
		)
		const user = userEvent.setup()
		render(<NubeAndinaAppWindow />)
		await user.click(
			screen.getAllByRole('button', { name: 'Retomar sesión' })[0],
		)
		await waitFor(() => {
			expect(screen.getByText(/No se pudo retomar esta sesión\./)).toBeTruthy()
		})
		expect(
			screen.getByRole('heading', { name: 'Espacio de trabajo' }),
		).toBeTruthy()

		cleanup()
		runtime.snapshot = snapshot({
			appliedRevision: APPLIED,
			revisions: [APPLIED],
		})
		runtime.executeSample.mockResolvedValueOnce(
			execution({
				id: 'NA-EX-TECH',
				status: 'technical_error',
				reason: 'technical_error',
			}),
		)
		render(<NubeAndinaAppWindow />)
		await user.click(
			screen.getAllByRole('button', { name: 'Retomar sesión' })[0],
		)
		await waitFor(() => {
			expect(
				screen.getByText('No se pudo retomar la sesión. Inténtalo de nuevo.'),
			).toBeTruthy()
		})
	})

	it('shows the stopped-service message and blocks session actions', () => {
		runtime.snapshot = snapshot({ serviceStatus: 'stopped' })
		render(<NubeAndinaAppWindow />)
		expect(
			screen.getByText(
				'El servicio está detenido. Puedes iniciarlo desde Despliegue.',
			),
		).toBeTruthy()
		for (const button of screen.getAllByRole('button', {
			name: 'Retomar sesión',
		}))
			expect(button).toHaveProperty('disabled', true)
		expect(
			screen.getByRole('button', { name: 'Guardar sesión' }),
		).toHaveProperty('disabled', true)
	})
})
