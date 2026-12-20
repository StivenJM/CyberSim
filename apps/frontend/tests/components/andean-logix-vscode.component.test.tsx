// @vitest-environment happy-dom

import {
	AL_INITIAL_REVISION,
	type AlConfig,
	type AlRevision,
	createAndeanLogixCaseState,
	emptyAndeanLogixWork,
} from '@cybersim/exercises'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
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

vi.mock('../../src/visual/features/activity-registry/annotationTarget', () => ({
	useAnnotationTarget: () => ({}),
}))

const store = {
	run: vi.fn(async (command: Record<string, unknown>) => {
		if (runtime.failNext) {
			runtime.failNext = false
			throw new Error('failed')
		}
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
				savedAt: '2026-03-02T09:05:00Z',
				appliedAt: null,
			}
			runtime.snapshot = {
				...current,
				state: { ...state, draftRevision: draft },
			}
		} else if (command.kind === 'save_revision') {
			if (!state.draftRevision) throw new Error('No hay cambios para guardar.')
			const saved = { ...state.draftRevision, savedAt: '2026-03-02T09:06:00Z' }
			runtime.snapshot = {
				...current,
				state: {
					...state,
					draftRevision: null,
					savedRevision: saved,
					revisions: [...state.revisions, saved],
				},
			}
		} else if (command.kind === 'discard_draft') {
			runtime.snapshot = {
				...current,
				state: { ...state, draftRevision: null },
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

import { AndeanLogixVsCodeWindow } from '../../src/visual/features/andeanlogix/components/AndeanLogixVsCodeWindow'

function snapshot(stateOverrides: Partial<Snapshot['state']> = {}): Snapshot {
	return {
		state: { ...createAndeanLogixCaseState(), ...stateOverrides },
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

describe('AndeanLogixVsCodeWindow', () => {
	it('fills the editor width when no side panel is needed and wraps the README text', async () => {
		runtime.snapshot = snapshot()
		const user = userEvent.setup()
		const { container } = render(
			<MemoryRouter>
				<AndeanLogixVsCodeWindow />
			</MemoryRouter>,
		)
		expect(container.querySelector('[class*="editorAside"]')).toBeNull()
		expect(screen.getByRole('button', { name: 'src' }).style.paddingLeft).toBe(
			'4px',
		)
		expect(
			screen.getByRole('button', { name: 'routes' }).style.paddingLeft,
		).toBe('20px')
		expect(
			screen.getByRole('button', { name: 'admin.ts' }).style.paddingLeft,
		).toBe('36px')
		const readmeLine = screen.getByText(
			/Este proyecto es el servicio/,
		).parentElement
		expect(readmeLine?.className).toContain('codeLineWrap')

		await user.click(screen.getByRole('button', { name: 'admin.ts' }))
		expect(container.querySelector('[class*="editorAside"]')).toBeTruthy()
	})

	it('shows logs/access.log and omits the evidence folder in the explorer', async () => {
		runtime.snapshot = snapshot()
		const user = userEvent.setup()
		render(
			<MemoryRouter>
				<AndeanLogixVsCodeWindow />
			</MemoryRouter>,
		)
		expect(screen.queryByRole('button', { name: 'evidence' })).toBeNull()
		expect(
			screen.queryByRole('button', { name: /incident-shipments\.json/ }),
		).toBeNull()
		expect(
			screen.queryByRole('button', { name: /incident-access\.log/ }),
		).toBeNull()
		await user.click(screen.getByRole('button', { name: /access\.log/ }))
		expect(screen.getByText(/request=h1 network=public/)).toBeTruthy()
	})

	it('shows authentication code and the administrative routes separately', async () => {
		runtime.snapshot = snapshot()
		const user = userEvent.setup()
		render(
			<MemoryRouter>
				<AndeanLogixVsCodeWindow />
			</MemoryRouter>,
		)
		expect(
			screen.queryByRole('button', { name: /sesion-registry\.log/ }),
		).toBeNull()
		await user.click(screen.getByRole('button', { name: 'auth.ts' }))
		expect(screen.getByText(/function exigirSesion/)).toBeTruthy()
		await user.click(screen.getByRole('button', { name: 'admin.ts' }))
		expect(
			screen.getByText(/router.post\('\/envios\/:id\/cancelar'/),
		).toBeTruthy()
	})

	it('removes the portal divergence and edits the authorization block in the code view', async () => {
		runtime.snapshot = snapshot()
		const user = userEvent.setup()
		const view = render(
			<MemoryRouter>
				<AndeanLogixVsCodeWindow />
			</MemoryRouter>,
		)
		expect(screen.getByText(/La carpeta src\/routes contiene/)).toBeTruthy()
		expect(
			screen.queryByText(/Configuración del servicio, dentro del portal/),
		).toBeNull()
		expect(screen.queryByText(/Versión en uso/)).toBeNull()
		expect(screen.queryByText(/Versión inicial/)).toBeNull()

		await user.click(screen.getByRole('button', { name: 'admin.ts' }))
		expect(
			screen.getByRole('heading', { name: 'Permisos para gestionar envíos' }),
		).toBeTruthy()
		expect(screen.queryByText(/const GUARD/)).toBeNull()
		expect(screen.getAllByRole('radio')).toHaveLength(4)
		expect(screen.queryByRole('radio', { name: 'Opción 5' })).toBeNull()
		expect(screen.queryByRole('button', { name: 'Aplicar cambios' })).toBeNull()
		for (const label of [
			'Excepción durante mantenimiento',
			'Redes con acceso al panel',
			'Panel interno',
			'Seguimiento público',
		])
			expect(screen.queryByText(label)).toBeNull()
		expect(screen.queryByText(/Ver código de la opción/)).toBeNull()

		await user.click(screen.getByRole('radio', { name: 'Opción 3' }))
		expect(store.run).toHaveBeenCalledWith(
			expect.objectContaining({
				kind: 'select_draft',
				config: expect.objectContaining({ guard: 'server_roles' }),
			}),
		)
		view.rerender(
			<MemoryRouter>
				<AndeanLogixVsCodeWindow />
			</MemoryRouter>,
		)
		expect(screen.getByText('Hay cambios sin guardar.')).toBeTruthy()
		expect(screen.getByText("exigirPermiso('cancel'),")).toBeTruthy()
		expect(screen.getByRole('radio', { name: 'Opción 3' })).toHaveProperty(
			'checked',
			true,
		)
		expect(screen.getByRole('button', { name: 'Ver cambios' })).toBeTruthy()
		await user.click(screen.getByRole('button', { name: 'Ver cambios' }))
		const comparison = screen.getByRole('region', {
			name: 'Cambios del código',
		})
		expect(comparison.textContent).toContain("exigirPermiso('cancel')")
		expect(comparison.querySelector('[data-diff-kind="added"]')).toBeTruthy()
		await user.click(screen.getByRole('button', { name: 'Volver al código' }))
		expect(
			screen.queryByRole('region', { name: 'Cambios del código' }),
		).toBeNull()

		await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))
		view.rerender(
			<MemoryRouter>
				<AndeanLogixVsCodeWindow />
			</MemoryRouter>,
		)
		expect(
			screen.getByText(
				'Cambios guardados. Puedes ponerlos en uso desde Despliegue.',
			),
		).toBeTruthy()
		expect(store.run).toHaveBeenCalledWith({ kind: 'save_revision' })
		const savedCall = runtime.record.mock.calls.find(
			([event]) => event === 'revision.saved',
		)
		expect(savedCall?.[2]).toMatchObject({ detail: 'Cambios guardados' })
	})

	it('reports save failures and keeps read-only deliveries locked', async () => {
		runtime.snapshot = snapshot({
			draftRevision: {
				...AL_INITIAL_REVISION,
				id: 'R1',
				number: 1,
				savedAt: '2026-03-02T09:05:00Z',
			},
		})
		const user = userEvent.setup()
		render(
			<MemoryRouter>
				<AndeanLogixVsCodeWindow />
			</MemoryRouter>,
		)
		await user.click(screen.getByRole('button', { name: 'admin.ts' }))
		runtime.failNext = true
		await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))
		expect(screen.getByText('No se pudieron guardar los cambios.')).toBeTruthy()

		cleanup()
		runtime.snapshot = snapshot({
			artifactSubmitted: true,
			reportSubmitted: true,
		})
		render(
			<MemoryRouter>
				<AndeanLogixVsCodeWindow />
			</MemoryRouter>,
		)
		await user.click(screen.getByRole('button', { name: 'admin.ts' }))
		expect(screen.getByText('Esta entrega es de solo lectura.')).toBeTruthy()
		for (const radio of screen.getAllByRole('radio'))
			expect(radio).toHaveProperty('disabled', true)
		expect(
			screen.getByRole('button', { name: 'Guardar cambios' }),
		).toHaveProperty('disabled', true)
	})

	it('presents a historical role-from-request revision without selecting a different option', async () => {
		runtime.snapshot = snapshot({
			appliedRevision: {
				...AL_INITIAL_REVISION,
				config: { ...AL_INITIAL_REVISION.config, guard: 'request_roles' },
			},
		})
		const user = userEvent.setup()
		render(
			<MemoryRouter>
				<AndeanLogixVsCodeWindow />
			</MemoryRouter>,
		)
		await user.click(screen.getByRole('button', { name: 'admin.ts' }))
		expect(
			screen.getByText(/Esta revisión anterior usa una configuración/),
		).toBeTruthy()
		expect(screen.getByText("exigirPermisoDeclarado('cancel'),")).toBeTruthy()
		for (const radio of screen.getAllByRole('radio')) {
			expect(radio).toHaveProperty('checked', false)
		}
	})
})
