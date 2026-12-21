// @vitest-environment happy-dom

import {
	createNubeAndinaCaseState,
	emptyNubeAndinaWork,
	initialPublished,
	ND_FIXTURES_VERSION,
	ND_PROFILE_INITIAL_REVISION,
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

interface IssueOptions {
	readonly form: {
		readonly sessionName: string
		readonly track: 'security' | 'design' | 'infra'
		readonly pageSize: number
		readonly template: 'basic' | 'report'
		readonly theme: 'light' | 'dark'
	}
	readonly savedSessions: readonly NdSavedSession[]
	readonly at: string
	readonly eventId?: string
}

interface ExecuteOptions {
	readonly id: string
	readonly at: string
	readonly session: NdSavedSession
	readonly revision: NdRevision
	readonly savedSessions: readonly NdSavedSession[]
}

const runtime = vi.hoisted(() => ({
	snapshot: null as Snapshot | null,
	record: vi.fn(async () => undefined),
	issueSaved: vi.fn(),
	executeSaved: vi.fn(),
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
			issueNdSavedSession: runtime.issueSaved,
			executeNdSavedSession: runtime.executeSaved,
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

const APPLIED: NdRevision = {
	...ND_PROFILE_INITIAL_REVISION,
	id: 'R1',
	number: 1,
	diff: 'P4',
	commit: 'eager',
	appliedAt: '2026-10-20T10:05:00.000Z',
}

function buildSession(options: IssueOptions): NdSavedSession {
	const index = runtime.snapshot?.state.savedSessions.length ?? 0
	const data = {
		type: 'WorkspaceSession',
		owner: 'org-7',
		expiresAt: '2026-10-20T11:00:00Z',
		filters: { track: options.form.track, pageSize: options.form.pageSize },
		template: options.form.template,
		preferences: { theme: options.form.theme },
		extensions: [],
	}
	return {
		id: `SAVED-${index + 1}`,
		label: `${options.form.sessionName} · guardada ${index + 1}`,
		sessionName: options.form.sessionName,
		...(options.eventId ? { eventId: options.eventId } : {}),
		protocol: 'blob',
		payload: JSON.stringify(data),
		tag: 'tag',
		handle: `SID-7-${String.fromCharCode(67 + index)}`,
		savedAt: options.at,
		session: {
			owner: 'org-7',
			expiresAt: '2026-10-20T11:00:00Z',
			data,
		},
	}
}

function restoredExecution(options: ExecuteOptions): NdExecution {
	const data = options.session.session.data as {
		filters?: { track?: string; pageSize?: number }
		template?: string
		preferences?: { theme?: string }
	}
	const before = initialPublished()
	const after = {
		...before,
		sessionOwner: 'org-7',
		role: 'organizer' as const,
		filters: data.filters as { track: string; pageSize: number },
		template: data.template ?? null,
		theme: data.preferences?.theme ?? null,
	}
	return {
		id: options.id,
		at: options.at,
		fixtureId: options.session.id,
		fixtureVersion: ND_FIXTURES_VERSION,
		protocol: 'blob',
		input: options.session.payload,
		tag: options.session.tag,
		sessionRef: options.session.id,
		revisionId: options.revision.id,
		revisionNumber: options.revision.number,
		origin: 'student',
		status: 'ok',
		reason: 'restored',
		trace: [{ step: 'publicación', detail: 'Estado publicado' }],
		before,
		after,
		effects: [],
		partial: false,
		hooksInvoked: 0,
		interpretation: '',
		expected: '',
	}
}

function installEngineMock() {
	runtime.issueSaved.mockImplementation(async (options: IssueOptions) =>
		buildSession(options),
	)
	runtime.executeSaved.mockImplementation(async (options: ExecuteOptions) =>
		restoredExecution(options),
	)
}

afterEach(() => {
	cleanup()
	runtime.snapshot = null
	runtime.record.mockClear()
	runtime.issueSaved.mockReset()
	runtime.executeSaved.mockReset()
	store.run.mockClear()
	store.updateWork.mockClear()
	vi.clearAllMocks()
})

describe('NubeAndinaAppWindow', () => {
	it('shows Mis eventos with three credible events and no session form', () => {
		runtime.snapshot = snapshot()
		render(<NubeAndinaAppWindow />)
		expect(screen.getByRole('heading', { name: 'Mis eventos' })).toBeTruthy()
		expect(
			screen.getByText(
				'Consulta tus eventos y continúa organizando sus actividades.',
			),
		).toBeTruthy()
		expect(screen.queryByRole('heading', { name: 'Mis sesiones' })).toBeNull()
		expect(screen.queryByLabelText('Nombre de la sesión')).toBeNull()
		expect(screen.queryByRole('button', { name: 'Guardar sesión' })).toBeNull()
		expect(screen.queryByRole('button', { name: 'Retomar sesión' })).toBeNull()
		expect(
			screen.getAllByRole('button', { name: 'Abrir evento' }),
		).toHaveLength(3)
		expect(screen.getByText('Congreso de tecnología')).toBeTruthy()
		expect(screen.getByText('Taller de seguridad digital')).toBeTruthy()
		expect(screen.getByText('Encuentro de innovación')).toBeTruthy()
		expect(screen.getAllByText('En preparación').length).toBeGreaterThan(0)
		expect(
			screen.getAllByText('Inscripciones abiertas').length,
		).toBeGreaterThan(0)
		expect(screen.getAllByText('Borrador').length).toBeGreaterThan(0)
		expect(screen.queryByText(/org-7/)).toBeNull()
		expect(screen.queryByText(/WorkspaceSession/)).toBeNull()
	})

	it('opens an event, filters activities and applies results per page', async () => {
		runtime.snapshot = snapshot()
		installEngineMock()
		const user = userEvent.setup()
		render(<NubeAndinaAppWindow />)
		await user.click(screen.getAllByRole('button', { name: 'Abrir evento' })[0])
		await waitFor(() => {
			expect(
				screen.getByRole('heading', { name: 'Actividades del evento' }),
			).toBeTruthy()
		})
		expect(
			screen.getByRole('heading', { name: 'Congreso de tecnología' }),
		).toBeTruthy()
		expect(
			screen.getByRole('button', { name: 'Volver a Mis eventos' }),
		).toBeTruthy()
		expect(
			screen.getByText('Centro de Convenciones Metropolitano · Quito'),
		).toBeTruthy()
		expect(screen.getByText('Registro seguro de asistentes')).toBeTruthy()
		expect(screen.getByText('Mostrando 1–4 de 4 actividades')).toBeTruthy()
		expect(runtime.issueSaved).toHaveBeenCalledWith(
			expect.objectContaining({
				eventId: 'congreso-tecnologia',
				form: expect.objectContaining({ track: 'security', pageSize: 20 }),
			}),
		)
		expect(runtime.executeSaved).toHaveBeenCalledWith(
			expect.objectContaining({ revision: ND_PROFILE_INITIAL_REVISION }),
		)

		await user.selectOptions(
			screen.getByLabelText('Resultados por página'),
			'2',
		)
		await waitFor(() => {
			expect(screen.getByText('Mostrando 1–2 de 4 actividades')).toBeTruthy()
		})
		expect(screen.getByText('Página 1 de 2')).toBeTruthy()
		expect(screen.queryByText('Revisión de credenciales del evento')).toBeNull()
		await user.click(screen.getByRole('button', { name: /Siguiente/ }))
		expect(screen.getByText('Revisión de credenciales del evento')).toBeTruthy()

		await user.selectOptions(screen.getByLabelText('Área'), 'design')
		await waitFor(() => {
			expect(screen.getByText('Mostrando 1–2 de 4 actividades')).toBeTruthy()
		})
		expect(screen.getByText('Diseño del recorrido del asistente')).toBeTruthy()
		expect(screen.queryByText('Registro seguro de asistentes')).toBeNull()
		expect(runtime.issueSaved).toHaveBeenLastCalledWith(
			expect.objectContaining({
				eventId: 'congreso-tecnologia',
				form: expect.objectContaining({ track: 'design', pageSize: 2 }),
			}),
		)
	})

	it('restores each event view through the applied revision and keeps them separate', async () => {
		runtime.snapshot = snapshot({
			appliedRevision: APPLIED,
			revisions: [APPLIED],
		})
		installEngineMock()
		const user = userEvent.setup()
		render(<NubeAndinaAppWindow />)

		await user.click(screen.getAllByRole('button', { name: 'Abrir evento' })[0])
		await waitFor(() => {
			expect(screen.getByLabelText('Resultados por página')).toHaveProperty(
				'value',
				'20',
			)
		})
		await user.selectOptions(
			screen.getByLabelText('Resultados por página'),
			'2',
		)
		await user.selectOptions(screen.getByLabelText('Área'), 'design')
		await waitFor(() => {
			expect(
				screen.getByRole('button', { name: 'Volver a Mis eventos' }),
			).toBeTruthy()
		})
		await user.click(
			screen.getByRole('button', { name: 'Volver a Mis eventos' }),
		)
		await waitFor(() => {
			expect(screen.getByRole('heading', { name: 'Mis eventos' })).toBeTruthy()
		})

		await user.click(screen.getAllByRole('button', { name: 'Abrir evento' })[1])
		await waitFor(() => {
			expect(
				screen.getByRole('heading', {
					name: 'Taller de seguridad digital',
				}),
			).toBeTruthy()
		})
		expect(screen.getByLabelText('Área')).toHaveProperty('value', 'security')
		expect(screen.getByLabelText('Resultados por página')).toHaveProperty(
			'value',
			'3',
		)
		expect(
			screen.getByText('Inscripción y verificación de asistentes'),
		).toBeTruthy()
		await user.click(
			screen.getByRole('button', { name: 'Volver a Mis eventos' }),
		)

		await user.click(screen.getAllByRole('button', { name: 'Abrir evento' })[0])
		await waitFor(() => {
			expect(
				screen.getByText('Continuaste donde dejaste tu trabajo.'),
			).toBeTruthy()
		})
		expect(screen.getByLabelText('Área')).toHaveProperty('value', 'design')
		expect(screen.getByLabelText('Resultados por página')).toHaveProperty(
			'value',
			'2',
		)
		expect(screen.getByText('Diseño del recorrido del asistente')).toBeTruthy()
		const lastCall = runtime.executeSaved.mock.calls.at(-1)?.[0] as
			| ExecuteOptions
			| undefined
		if (!lastCall) throw new Error('missing execution call')
		expect(lastCall.revision.id).toBe('R1')
		expect(lastCall.session.eventId).toBe('congreso-tecnologia')
		expect(
			(lastCall.session.session.data as { filters?: unknown }).filters,
		).toEqual({ track: 'design', pageSize: 2 })
	})

	it('does not let a late recovery overwrite a newer event choice', async () => {
		runtime.snapshot = snapshot()
		const user = userEvent.setup()
		let resolveFirst: ((execution: NdExecution) => void) | undefined
		const first = new Promise<NdExecution>((resolve) => {
			resolveFirst = resolve
		})
		runtime.issueSaved.mockImplementation(async (options: IssueOptions) =>
			buildSession(options),
		)
		runtime.executeSaved.mockImplementation((options: ExecuteOptions) =>
			options.session.eventId === 'congreso-tecnologia'
				? first
				: Promise.resolve(restoredExecution(options)),
		)
		render(<NubeAndinaAppWindow />)
		await user.click(screen.getAllByRole('button', { name: 'Abrir evento' })[0])
		await user.click(
			screen.getByRole('button', { name: 'Volver a Mis eventos' }),
		)
		await waitFor(() => {
			expect(screen.getByRole('heading', { name: 'Mis eventos' })).toBeTruthy()
		})
		await user.click(screen.getAllByRole('button', { name: 'Abrir evento' })[1])
		await waitFor(() => {
			expect(
				screen.getByRole('heading', { name: 'Taller de seguridad digital' }),
			).toBeTruthy()
		})
		resolveFirst?.(
			restoredExecution({
				id: 'NA-EX-001',
				at: '2026-10-20T10:06:00.000Z',
				session: buildSession({
					form: {
						sessionName: 'Congreso de tecnología',
						track: 'security',
						pageSize: 4,
						template: 'basic',
						theme: 'dark',
					},
					savedSessions: [],
					at: '2026-10-20T10:05:00.000Z',
					eventId: 'congreso-tecnologia',
				}),
				revision: ND_PROFILE_INITIAL_REVISION,
				savedSessions: [],
			}),
		)
		await new Promise((resolve) => setTimeout(resolve, 0))
		expect(
			screen.getByRole('heading', { name: 'Taller de seguridad digital' }),
		).toBeTruthy()
		expect(
			screen.queryByRole('heading', { name: 'Congreso de tecnología' }),
		).toBeNull()
	})

	it('does not show a failed or stopped service as a successful recovery', async () => {
		runtime.snapshot = snapshot({ serviceStatus: 'stopped' })
		render(<NubeAndinaAppWindow />)
		expect(
			screen.getByText(
				'El servicio está detenido. Puedes iniciarlo desde Despliegue.',
			),
		).toBeTruthy()
		for (const button of screen.getAllByRole('button', {
			name: 'Abrir evento',
		}))
			expect(button).toHaveProperty('disabled', true)
		cleanup()

		runtime.snapshot = snapshot()
		installEngineMock()
		runtime.executeSaved.mockResolvedValueOnce({
			...restoredExecution({
				id: 'NA-EX-001',
				at: '2026-10-20T10:06:00.000Z',
				session: buildSession({
					form: {
						sessionName: 'Congreso de tecnología',
						track: 'security',
						pageSize: 4,
						template: 'basic',
						theme: 'dark',
					},
					savedSessions: [],
					at: '2026-10-20T10:05:00.000Z',
					eventId: 'congreso-tecnologia',
				}),
				revision: ND_PROFILE_INITIAL_REVISION,
				savedSessions: [],
			}),
			id: 'NA-EX-REJECTED',
			status: 'rejected',
			reason: 'integrity',
			after: initialPublished(),
		})
		const user = userEvent.setup()
		render(<NubeAndinaAppWindow />)
		await user.click(screen.getAllByRole('button', { name: 'Abrir evento' })[0])
		await waitFor(() => {
			expect(
				screen.getByText(
					'No se pudo recuperar tu vista de trabajo. Inténtalo de nuevo.',
				),
			).toBeTruthy()
		})
		expect(
			screen.queryByRole('heading', { name: 'Actividades del evento' }),
		).toBeNull()
		expect(screen.queryByLabelText('Área')).toBeNull()
		expect(
			screen.queryByText('Continuaste donde dejaste tu trabajo.'),
		).toBeNull()
	})

	it('reports a failed save and lets the organizer retry it', async () => {
		runtime.snapshot = snapshot()
		installEngineMock()
		const user = userEvent.setup()
		render(<NubeAndinaAppWindow />)
		await user.click(screen.getAllByRole('button', { name: 'Abrir evento' })[0])
		await waitFor(() => {
			expect(screen.getByLabelText('Área')).toBeTruthy()
		})
		runtime.issueSaved.mockRejectedValueOnce(new Error('save failed'))
		await user.selectOptions(
			screen.getByLabelText('Resultados por página'),
			'2',
		)
		await waitFor(() => {
			expect(
				screen.getByText(
					'No se pudo guardar tu vista de trabajo. Inténtalo de nuevo.',
				),
			).toBeTruthy()
		})
		expect(screen.queryByText('Vista de trabajo guardada.')).toBeNull()
		await user.click(screen.getByRole('button', { name: 'Reintentar' }))
		await waitFor(() => {
			expect(screen.getByText('Vista de trabajo guardada.')).toBeTruthy()
		})
		expect(runtime.issueSaved).toHaveBeenLastCalledWith(
			expect.objectContaining({
				eventId: 'congreso-tecnologia',
				form: expect.objectContaining({ pageSize: 2 }),
			}),
		)
	})

	it('keeps the most recent view when an earlier save resolves late', async () => {
		runtime.snapshot = snapshot()
		let resolveFirstIssue: ((session: NdSavedSession) => void) | undefined
		const firstIssue = new Promise<NdSavedSession>((resolve) => {
			resolveFirstIssue = resolve
		})
		let issueCall = 0
		runtime.issueSaved.mockImplementation(async (options: IssueOptions) => {
			issueCall += 1
			if (issueCall === 2) {
				const deferred = buildSession(options)
				resolveFirstIssue?.(deferred)
			}
			return buildSession(options)
		})
		runtime.executeSaved.mockImplementation(async (options: ExecuteOptions) =>
			restoredExecution(options),
		)
		const user = userEvent.setup()
		render(<NubeAndinaAppWindow />)
		await user.click(screen.getAllByRole('button', { name: 'Abrir evento' })[0])
		await waitFor(() => {
			expect(screen.getByLabelText('Área')).toBeTruthy()
		})
		runtime.issueSaved.mockImplementationOnce(async (options: IssueOptions) => {
			issueCall += 1
			const session = buildSession(options)
			await firstIssue
			return session
		})
		await user.selectOptions(screen.getByLabelText('Área'), 'design')
		runtime.issueSaved.mockImplementation(async (options: IssueOptions) => {
			issueCall += 1
			return buildSession(options)
		})
		await user.selectOptions(
			screen.getByLabelText('Resultados por página'),
			'2',
		)
		resolveFirstIssue?.(
			buildSession({
				form: {
					sessionName: 'Congreso de tecnología',
					track: 'design',
					pageSize: 4,
					template: 'basic',
					theme: 'dark',
				},
				savedSessions: runtime.snapshot?.state.savedSessions ?? [],
				at: '2026-10-20T10:06:00.000Z',
				eventId: 'congreso-tecnologia',
			}),
		)
		await waitFor(() => {
			const sessions = runtime.snapshot?.state.savedSessions ?? []
			const latest = sessions.at(-1)
			expect(
				(latest?.session.data as { filters?: unknown } | undefined)?.filters,
			).toEqual({ track: 'design', pageSize: 2 })
		})
		const sessions = runtime.snapshot?.state.savedSessions ?? []
		expect(
			sessions.filter((session) => session.eventId === 'congreso-tecnologia'),
		).toHaveLength(2)
	})

	it('uses the applied revision instead of an unsaved draft and saves in the applied format', async () => {
		const draft: NdRevision = {
			...ND_PROFILE_INITIAL_REVISION,
			id: 'R1',
			number: 1,
			diff: 'P4',
			commit: 'eager',
			savedAt: '2026-10-20T10:00:00.000Z',
			appliedAt: null,
		}
		runtime.snapshot = snapshot({
			appliedRevision: ND_PROFILE_INITIAL_REVISION,
			draftRevision: draft,
		})
		installEngineMock()
		const user = userEvent.setup()
		render(<NubeAndinaAppWindow />)
		await user.click(screen.getAllByRole('button', { name: 'Abrir evento' })[0])
		await waitFor(() => {
			expect(
				screen.getByRole('heading', { name: 'Actividades del evento' }),
			).toBeTruthy()
		})
		expect(runtime.executeSaved.mock.calls[0]?.[0]).toMatchObject({
			revision: { diff: 'P1' },
		})
		expect(runtime.issueSaved.mock.calls[0]?.[0]).toMatchObject({
			eventId: 'congreso-tecnologia',
			format: 'pickle',
		})
	})

	it('rejects an old pickle view, shows defaults and saves a new JSON view after switching to P4', async () => {
		const applied: NdRevision = {
			...ND_PROFILE_INITIAL_REVISION,
			id: 'R1',
			number: 1,
			diff: 'P4',
			commit: 'eager',
			savedAt: '2026-10-20T10:00:00.000Z',
			appliedAt: '2026-10-20T10:05:00.000Z',
		}
		const oldPickle: NdSavedSession = {
			id: 'SAVED-1',
			label: 'Congreso de tecnología · guardada 1',
			sessionName: 'Congreso de tecnología',
			eventId: 'congreso-tecnologia',
			format: 'pickle',
			protocol: 'blob',
			payload: 'OLD-PICKLE-PAYLOAD',
			tag: null,
			handle: 'SID-7-C',
			savedAt: '2026-10-20T09:30:00.000Z',
			session: {
				owner: 'org-7',
				expiresAt: '2026-10-20T11:00:00Z',
				data: {
					area: 'design',
					resultados_por_pagina: 10,
					plantilla: 'report',
					tema: 'light',
				},
			},
		}
		runtime.snapshot = snapshot({
			appliedRevision: applied,
			revisions: [applied],
			savedSessions: [oldPickle],
		})
		installEngineMock()
		runtime.executeSaved.mockResolvedValueOnce({
			...restoredExecution({
				id: 'NA-EX-OLD',
				at: '2026-10-20T10:06:00.000Z',
				session: oldPickle,
				revision: applied,
				savedSessions: [oldPickle],
			}),
			status: 'rejected',
			reason: 'legacy_format',
			effects: [],
			partial: false,
			hooksInvoked: 0,
			after: initialPublished(),
		})
		const user = userEvent.setup()
		render(<NubeAndinaAppWindow />)
		await user.click(screen.getAllByRole('button', { name: 'Abrir evento' })[0])
		await waitFor(() => {
			expect(
				screen.getByText(
					'La vista guardada usa un formato anterior. Vuelve a guardar tus preferencias.',
				),
			).toBeTruthy()
		})
		expect(screen.getByLabelText('Área')).toHaveProperty('value', 'security')
		expect(screen.getByLabelText('Resultados por página')).toHaveProperty(
			'value',
			'20',
		)
		expect(
			screen.queryByText('Continuaste donde dejaste tu trabajo.'),
		).toBeNull()
		await user.selectOptions(
			screen.getByLabelText('Resultados por página'),
			'2',
		)
		await waitFor(() => {
			expect(runtime.issueSaved).toHaveBeenCalledWith(
				expect.objectContaining({
					eventId: 'congreso-tecnologia',
					format: 'json',
					form: expect.objectContaining({
						track: 'security',
						pageSize: 2,
					}),
				}),
			)
		})
	})
})
