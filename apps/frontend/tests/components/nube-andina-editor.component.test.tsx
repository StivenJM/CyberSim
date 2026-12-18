// @vitest-environment happy-dom

import {
	createNubeAndinaCaseState,
	emptyNubeAndinaWork,
	ND_DEPENDENCY_CATALOG,
	ND_INITIAL_REVISION,
	type NdRevision,
} from '@cybersim/exercises'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

type Snapshot = {
	state: ReturnType<typeof createNubeAndinaCaseState>
	work: ReturnType<typeof emptyNubeAndinaWork>
}

const runtime = vi.hoisted(() => ({
	snapshot: null as Snapshot | null,
	canWrite: true,
	record: vi.fn(async (..._args: unknown[]) => undefined),
	failNext: false,
}))

vi.mock('../../src/visual/common/contexts', () => ({
	useEscenario: () => ({
		escenario: { slug: 'nubeandina-sesiones-no-confiables', revision: 1 },
	}),
}))

vi.mock(
	'../../src/visual/features/activity-registry/ActivityRegistryProvider',
	() => ({
		useOptionalActivityRegistry: () => ({
			canWrite: runtime.canWrite,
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
			const number =
				Math.max(
					state.appliedRevision.number,
					...state.revisions.map((entry) => entry.number),
				) + 1
			const draft: NdRevision = {
				id: `R${number}`,
				number,
				diff: command.diff as NdRevision['diff'],
				commit: command.commit as NdRevision['commit'],
				dependency: command.dependency as NdRevision['dependency'],
				label: 'Revisión',
				savedAt: '2026-10-20T10:00:00.000Z',
				appliedAt: null,
			}
			runtime.snapshot = {
				...current,
				state: { ...state, draftRevision: draft },
			}
		} else if (command.kind === 'save_revision') {
			if (!state.draftRevision) throw new Error('No hay cambios para guardar.')
			const saved = {
				...state.draftRevision,
				savedAt: '2026-10-20T10:00:00.000Z',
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
		} else if (command.kind === 'discard_draft') {
			runtime.snapshot = {
				...current,
				state: { ...state, draftRevision: null },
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

import { NubeAndinaVsCodeWindow } from '../../src/visual/features/nubeandina/components/NubeAndinaVsCodeWindow'

function snapshot(overrides: Partial<Snapshot['state']> = {}): Snapshot {
	return {
		state: { ...createNubeAndinaCaseState(), ...overrides },
		work: emptyNubeAndinaWork(),
	}
}

function renderEditor() {
	return render(
		<MemoryRouter>
			<NubeAndinaVsCodeWindow />
		</MemoryRouter>,
	)
}

afterEach(() => {
	cleanup()
	runtime.snapshot = null
	runtime.canWrite = true
	runtime.failNext = false
	runtime.record.mockClear()
	vi.clearAllMocks()
})

describe('NubeAndinaVsCodeWindow', () => {
	it('centers the edit on restore-session.ts with the two purpose blocks and no apply action', () => {
		runtime.snapshot = snapshot()
		renderEditor()
		expect(
			screen.getByRole('heading', { name: 'Restauración de sesiones' }),
		).toBeTruthy()
		expect(
			screen.getByRole('heading', { name: 'Datos que se restauran' }),
		).toBeTruthy()
		expect(
			screen.getByText(
				'Revisa qué datos de la sesión puede recuperar el servicio.',
			),
		).toBeTruthy()
		expect(
			screen.getByRole('heading', { name: 'Cuándo se aplican los cambios' }),
		).toBeTruthy()
		expect(
			screen.getByText('Revisa cuándo se actualiza el espacio de trabajo.'),
		).toBeTruthy()
		expect(
			screen.getByText(
				'// Cuándo se aplican los cambios al espacio de trabajo',
			),
		).toBeTruthy()
		expect(screen.getAllByRole('radio')).toHaveLength(8)
		expect(screen.getByText('Dependencia del servicio')).toBeTruthy()
		expect(screen.queryByRole('button', { name: 'Aplicar cambios' })).toBeNull()
		expect(screen.queryByText(/Versión en uso/)).toBeNull()
		expect(screen.queryByText(/Estado de la revisión/)).toBeNull()
		expect(
			screen.getByRole('button', { name: /session-policy\.ts/ }),
		).toBeTruthy()
		expect(
			screen.getByRole('button', { name: /session-types\.ts/ }),
		).toBeTruthy()
	})

	it('changes the draft and visible code, shows diff and saves with the single status message', async () => {
		runtime.snapshot = snapshot()
		const user = userEvent.setup()
		const view = renderEditor()
		await user.click(screen.getByRole('radio', { name: 'Opción 5' }))
		expect(store.run).toHaveBeenCalledWith({
			kind: 'select_draft',
			diff: 'N4',
			commit: 'eager',
			dependency: '1.4.0',
		})
		view.rerender(
			<MemoryRouter>
				<NubeAndinaVsCodeWindow />
			</MemoryRouter>,
		)
		expect(screen.getByText('Hay cambios sin guardar.')).toBeTruthy()
		expect(screen.getByText(/request\.kind !== 'reference'/)).toBeTruthy()

		await user.click(
			screen.getByRole('radio', { name: 'Al terminar la restauración' }),
		)
		expect(store.run).toHaveBeenLastCalledWith({
			kind: 'select_draft',
			diff: 'N4',
			commit: 'staged',
			dependency: '1.4.0',
		})
		view.rerender(
			<MemoryRouter>
				<NubeAndinaVsCodeWindow />
			</MemoryRouter>,
		)
		await user.click(screen.getByRole('button', { name: 'Ver cambios' }))
		expect(
			document.querySelectorAll('[data-diff-kind="added"]').length,
		).toBeGreaterThan(0)
		expect(
			document.querySelectorAll('[data-diff-kind="removed"]').length,
		).toBeGreaterThan(0)
		await user.click(screen.getByRole('button', { name: 'Volver al código' }))

		await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))
		view.rerender(
			<MemoryRouter>
				<NubeAndinaVsCodeWindow />
			</MemoryRouter>,
		)
		expect(
			screen.getByText(
				'Cambios guardados. Puedes ponerlos en uso desde Despliegue.',
			),
		).toBeTruthy()
		expect(store.run).toHaveBeenCalledWith({ kind: 'save_revision' })
		const saved = runtime.record.mock.calls.find(
			([event]) => event === 'revision.saved',
		)
		expect(saved?.[2]).toMatchObject({ detail: 'Cambios guardados' })
	})

	it('allows a secondary dependency change and reports save failures and read-only mode', async () => {
		runtime.snapshot = snapshot({
			draftRevision: {
				...ND_INITIAL_REVISION,
				id: 'R1',
				number: 1,
				savedAt: '2026-10-20T10:00:00Z',
			},
		})
		const user = userEvent.setup()
		renderEditor()
		await user.selectOptions(
			screen.getByLabelText('Versión de la dependencia'),
			ND_DEPENDENCY_CATALOG,
		)
		expect(store.run).toHaveBeenCalledWith(
			expect.objectContaining({
				kind: 'select_draft',
				dependency: ND_DEPENDENCY_CATALOG,
			}),
		)

		cleanup()
		runtime.snapshot = snapshot({
			draftRevision: {
				...ND_INITIAL_REVISION,
				id: 'R1',
				number: 1,
				savedAt: '2026-10-20T10:00:00Z',
			},
		})
		runtime.failNext = true
		renderEditor()
		await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))
		expect(screen.getByText('No se pudieron guardar los cambios.')).toBeTruthy()

		cleanup()
		runtime.snapshot = snapshot({
			artifactSubmitted: true,
			reportSubmitted: true,
		})
		renderEditor()
		expect(screen.getByText('Esta entrega es de solo lectura.')).toBeTruthy()
		for (const radio of screen.getAllByRole('radio'))
			expect(radio).toHaveProperty('disabled', true)
		expect(screen.queryByRole('button', { name: 'Guardar cambios' })).toBeNull()
	})
})
