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
		} else if (command.kind === 'apply_revision') {
			if (!state.savedRevision)
				throw new Error('Guarda una revisión antes de aplicarla.')
			const applied = {
				...state.savedRevision,
				appliedAt: '2026-10-20T10:05:00.000Z',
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
			if (!state.draftRevision) throw new Error('No hay un borrador.')
			runtime.snapshot = {
				...current,
				state: { ...state, draftRevision: null },
			}
		}
		if (!runtime.snapshot) throw new Error('missing snapshot')
		return runtime.snapshot.state
	}),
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
	runtime.record.mockClear()
	vi.clearAllMocks()
})

describe('NubeAndinaVsCodeWindow', () => {
	it('shows the README, restore, publication and dependency controls with literal labels', async () => {
		runtime.snapshot = snapshot()
		const user = userEvent.setup()
		renderEditor()

		expect(
			screen.getByText(
				'NubeAndina conserva sesiones de trabajo para que un organizador pueda retomarlas.',
			),
		).toBeTruthy()
		expect(screen.queryByRole('button', { name: 'Guardar cambios' })).toBeNull()

		await user.click(
			screen.getByRole('button', { name: /restore-session\.ts/ }),
		)
		expect(
			screen.getByRole('heading', { name: 'Restauración de sesiones' }),
		).toBeTruthy()
		expect(screen.getByText('Versión en uso: Versión inicial.')).toBeTruthy()
		for (const option of [
			'Opción 1',
			'Opción 2',
			'Opción 3',
			'Opción 4',
			'Opción 5',
			'Opción 6',
		])
			expect(screen.getByText(option)).toBeTruthy()
		expect(screen.queryByText(/N0|N3|N6/)).toBeNull()
		expect(
			screen.getByRole('button', { name: 'Guardar cambios' }),
		).toHaveProperty('disabled', true)
		expect(
			screen.getByRole('button', { name: 'Aplicar cambios' }),
		).toHaveProperty('disabled', true)
		expect(
			screen.getByRole('button', { name: 'Descartar borrador' }),
		).toHaveProperty('disabled', true)
		expect(screen.queryByRole('button', { name: 'Ver cambios' })).toBeNull()

		await user.click(
			screen.getByRole('button', { name: /publish-session\.ts/ }),
		)
		expect(
			screen.getByRole('heading', {
				name: 'Aplicación de cambios al espacio de trabajo',
			}),
		).toBeTruthy()
		expect(screen.getByText('Cuándo se aplican los cambios')).toBeTruthy()
		expect(screen.getByText('A medida que se recuperan')).toBeTruthy()
		expect(screen.getByText('Al terminar la restauración')).toBeTruthy()

		await user.click(screen.getByRole('button', { name: /dependencies\.lock/ }))
		expect(screen.getByLabelText('Versión de la dependencia')).toHaveProperty(
			'value',
			ND_INITIAL_REVISION.dependency,
		)
		expect(screen.getByText('nubesession-lab 1.4.0')).toBeTruthy()

		await user.click(screen.getByRole('button', { name: /catalogo-local\.md/ }))
		expect(
			screen.getByText(/nubesession-lab es una dependencia ficticia/),
		).toBeTruthy()
	})

	it('preserves prepared options across diff, publication and dependency changes and compares real differences', async () => {
		runtime.snapshot = snapshot()
		const user = userEvent.setup()
		const { rerender } = renderEditor()
		await user.click(
			screen.getByRole('button', { name: /restore-session\.ts/ }),
		)
		await user.click(screen.getByRole('radio', { name: 'Opción 4' }))
		expect(store.run).toHaveBeenCalledWith({
			kind: 'select_draft',
			diff: 'N3',
			commit: 'eager',
			dependency: '1.4.0',
		})
		rerender(
			<MemoryRouter>
				<NubeAndinaVsCodeWindow />
			</MemoryRouter>,
		)
		expect(screen.getByText('Hay cambios sin guardar.')).toBeTruthy()
		expect(screen.getAllByRole('button', { name: 'Ver cambios' })).toHaveLength(
			1,
		)

		await user.click(
			screen.getByRole('button', { name: /publish-session\.ts/ }),
		)
		await user.click(
			screen.getByRole('radio', { name: 'Al terminar la restauración' }),
		)
		expect(store.run).toHaveBeenLastCalledWith({
			kind: 'select_draft',
			diff: 'N3',
			commit: 'staged',
			dependency: '1.4.0',
		})
		rerender(
			<MemoryRouter>
				<NubeAndinaVsCodeWindow />
			</MemoryRouter>,
		)
		await user.click(screen.getByRole('button', { name: /dependencies\.lock/ }))
		await user.selectOptions(
			screen.getByLabelText('Versión de la dependencia'),
			ND_DEPENDENCY_CATALOG,
		)
		expect(store.run).toHaveBeenLastCalledWith({
			kind: 'select_draft',
			diff: 'N3',
			commit: 'staged',
			dependency: '1.5.0',
		})
		rerender(
			<MemoryRouter>
				<NubeAndinaVsCodeWindow />
			</MemoryRouter>,
		)
		expect(screen.getAllByRole('button', { name: 'Ver cambios' })).toHaveLength(
			1,
		)
		await user.click(screen.getByRole('button', { name: 'Ver cambios' }))
		expect(
			screen.getAllByRole('button', { name: 'Volver al código' }),
		).toHaveLength(1)
		await user.click(
			screen.getAllByRole('button', { name: 'Volver al código' })[0]!,
		)
		expect(screen.queryByText('Volver al código')).toBeNull()
	})

	it('saves and applies one revision with literal statuses and one event per operation', async () => {
		runtime.snapshot = snapshot({
			draftRevision: {
				...ND_INITIAL_REVISION,
				id: 'R1',
				number: 1,
				diff: 'N3',
				commit: 'staged',
				dependency: '1.4.0',
				savedAt: '2026-10-20T10:00:00.000Z',
				appliedAt: null,
			},
		})
		const user = userEvent.setup()
		const { rerender } = renderEditor()
		await user.click(
			screen.getByRole('button', { name: /restore-session\.ts/ }),
		)
		expect(screen.getByText('Hay cambios sin guardar.')).toBeTruthy()
		await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))
		rerender(
			<MemoryRouter>
				<NubeAndinaVsCodeWindow />
			</MemoryRouter>,
		)
		expect(
			screen.getByText(
				'Cambio guardado. El servicio sigue usando Versión inicial.',
			),
		).toBeTruthy()
		expect(
			screen.getByRole('button', { name: 'Aplicar cambios' }),
		).toHaveProperty('disabled', false)
		await user.click(screen.getByRole('button', { name: 'Aplicar cambios' }))
		rerender(
			<MemoryRouter>
				<NubeAndinaVsCodeWindow />
			</MemoryRouter>,
		)
		expect(
			screen.getByText('El servicio ya está usando Versión 1.'),
		).toBeTruthy()
		expect(screen.getByText('Versión en uso: Versión 1.')).toBeTruthy()
		expect(store.run).toHaveBeenCalledWith({ kind: 'save_revision' })
		expect(store.run).toHaveBeenCalledWith({ kind: 'apply_revision' })
		expect(runtime.record).toHaveBeenCalledWith(
			'revision.saved',
			expect.anything(),
			expect.objectContaining({ revisionId: 'R1' }),
		)
		expect(runtime.record).toHaveBeenCalledWith(
			'revision.applied',
			expect.anything(),
			expect.objectContaining({ revisionId: 'R1' }),
		)
		expect(
			runtime.record.mock.calls.filter(([event]) => event === 'change.applied'),
		).toHaveLength(1)
	})

	it('reports save and apply failures and keeps read-only deliveries locked', async () => {
		runtime.snapshot = snapshot({
			draftRevision: {
				...ND_INITIAL_REVISION,
				id: 'R1',
				number: 1,
				diff: 'N3',
				commit: 'staged',
				dependency: '1.4.0',
				savedAt: '2026-10-20T10:00:00.000Z',
				appliedAt: null,
			},
		})
		store.run.mockRejectedValueOnce(new Error('save failed'))
		const user = userEvent.setup()
		renderEditor()
		await user.click(
			screen.getByRole('button', { name: /restore-session\.ts/ }),
		)
		await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))
		expect(screen.getByText('No se pudieron guardar los cambios.')).toBeTruthy()

		cleanup()
		runtime.snapshot = snapshot({
			savedRevision: {
				...ND_INITIAL_REVISION,
				id: 'R1',
				number: 1,
				diff: 'N3',
				commit: 'staged',
				dependency: '1.4.0',
				savedAt: '2026-10-20T10:00:00.000Z',
				appliedAt: null,
			},
		})
		store.run.mockRejectedValueOnce(new Error('apply failed'))
		renderEditor()
		await user.click(
			screen.getByRole('button', { name: /restore-session\.ts/ }),
		)
		await user.click(screen.getByRole('button', { name: 'Aplicar cambios' }))
		expect(
			screen.getByText(
				'No se pudo aplicar el cambio. El servicio sigue usando Versión inicial.',
			),
		).toBeTruthy()

		cleanup()
		runtime.snapshot = snapshot({
			artifactSubmitted: true,
			reportSubmitted: true,
		})
		renderEditor()
		await user.click(
			screen.getByRole('button', { name: /restore-session\.ts/ }),
		)
		expect(screen.getByText('Esta entrega es de solo lectura.')).toBeTruthy()
		expect(screen.queryByRole('button', { name: 'Guardar cambios' })).toBeNull()
		expect(screen.queryByRole('radio', { name: 'Opción 1' })).toBeNull()
	})
})
