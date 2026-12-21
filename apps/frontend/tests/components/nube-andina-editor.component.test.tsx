// @vitest-environment happy-dom

import {
	createNubeAndinaCaseState,
	emptyNubeAndinaWork,
	ND_PROFILE_INITIAL_REVISION,
	type NdProfileDiff,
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
	readOnly: false,
	record: vi.fn(async (..._args: unknown[]) => undefined),
	failNext: false,
}))

vi.mock('../../src/visual/common/contexts', () => ({
	useEscenario: () => ({
		escenario: {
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
				...ND_PROFILE_INITIAL_REVISION,
				id: `R${number}`,
				number,
				diff: command.diff as NdProfileDiff,
				commit: command.commit as NdRevision['commit'],
				dependency: command.dependency as NdRevision['dependency'],
				label: `Opción ${String(command.diff).replace('P', '')}`,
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
import { ND_OPTION_CODE } from '../../src/visual/features/nubeandina/data/project'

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
	runtime.readOnly = false
	runtime.failNext = false
	runtime.record.mockClear()
	store.run.mockClear()
	vi.clearAllMocks()
})

describe('NubeAndinaVsCodeWindow', () => {
	it('shows NUBEANDINA-API with Python files and the options panel only on vistas_trabajo.py', async () => {
		runtime.snapshot = snapshot()
		const user = userEvent.setup()
		const { container } = renderEditor()
		expect(screen.getByText('NUBEANDINA-API')).toBeTruthy()
		expect(screen.getByRole('button', { name: 'app' })).toBeTruthy()
		expect(screen.queryByRole('button', { name: 'docs' })).toBeNull()
		for (const file of [
			/README\.md/,
			/main\.py/,
			/vistas_trabajo\.py/,
			/modelos\.py/,
			/usuarios\.py/,
		]) {
			expect(screen.getByRole('button', { name: file })).toBeTruthy()
		}
		expect(
			screen.queryByRole('button', { name: /restore-session\.ts/ }),
		).toBeNull()
		expect(
			screen.queryByRole('button', { name: /mantenimiento\.md/ }),
		).toBeNull()
		expect(screen.queryByRole('button', { name: /incidente\.log/ })).toBeNull()
		expect(container.textContent).not.toMatch(/laboratorio|nubesession-lab/i)
		expect(container.querySelector('[data-vscode-icon="python"]')).toBeTruthy()
		expect(screen.getByText('Python')).toBeTruthy()
		expect(container.querySelector('[class*="editorAside"]')).toBeTruthy()
		expect(
			screen.getByRole('heading', { name: 'Modificar código' }),
		).toBeTruthy()
		expect(
			screen.getByText('Selecciona una opción para actualizar el archivo.'),
		).toBeTruthy()
		expect(screen.getByText('Opciones de código')).toBeTruthy()
		const radios = screen.getAllByRole('radio')
		expect(radios.map((radio) => radio.parentElement?.textContent)).toEqual([
			'Opción 1',
			'Opción 2',
			'Opción 3',
			'Opción 4',
		])
		expect(screen.getByRole('radio', { name: 'Opción 1' })).toHaveProperty(
			'checked',
			true,
		)
		expect(screen.queryByText('Cuándo se aplican los cambios')).toBeNull()
		expect(screen.queryByText('Versión de la dependencia')).toBeNull()
		expect(container.querySelector('[class*="config"]')).toBeTruthy()

		await user.click(screen.getByRole('button', { name: /README\.md/ }))
		expect(container.querySelector('[class*="editorAside"]')).toBeNull()
		expect(
			screen.queryByRole('heading', { name: 'Modificar código' }),
		).toBeNull()
		expect(screen.getByText('Markdown')).toBeTruthy()
		const readmeLine = screen.getByText(/# NubeAndina API/).parentElement
		expect(readmeLine?.className).toContain('codeLineWrap')
		expect(container.textContent).not.toMatch(/laboratorio|nubesession-lab/i)
	})

	it('selects an option, changes visible Python code, shows diff, saves and discards', async () => {
		runtime.snapshot = snapshot()
		const user = userEvent.setup()
		const view = renderEditor()
		expect(
			screen.getByText(
				ND_OPTION_CODE.P1.split('\n').find((line) =>
					line.includes('def recuperar_vista'),
				) ?? '',
			),
		).toBeTruthy()

		await user.click(screen.getByRole('radio', { name: 'Opción 4' }))
		expect(store.run).toHaveBeenCalledWith({
			kind: 'select_draft',
			diff: 'P4',
			commit: 'eager',
			dependency: '1.4.0',
		})
		view.rerender(
			<MemoryRouter>
				<NubeAndinaVsCodeWindow />
			</MemoryRouter>,
		)
		expect(screen.getByText('Hay cambios sin guardar.')).toBeTruthy()
		expect(
			screen.getByText('AREAS_PERMITIDAS = {"security", "design", "infra"}'),
		).toBeTruthy()
		expect(screen.getByRole('radio', { name: 'Opción 4' })).toHaveProperty(
			'checked',
			true,
		)
		await user.click(screen.getByRole('button', { name: 'Ver cambios' }))
		const comparison = screen.getByRole('region', {
			name: 'Cambios del código',
		})
		expect(comparison.textContent).toContain('AREAS_PERMITIDAS')
		expect(comparison.querySelector('[data-diff-kind="added"]')).toBeTruthy()
		const removedTexts = Array.from(
			comparison.querySelectorAll('[data-diff-kind="removed"]'),
		).map((row) => row.textContent ?? '')
		expect(removedTexts.some((row) => row.includes('import pickle'))).toBe(true)
		const addedTexts = Array.from(
			comparison.querySelectorAll('[data-diff-kind="added"]'),
		).map((row) => row.textContent ?? '')
		expect(addedTexts.some((row) => row.includes('import json'))).toBe(true)
		expect(addedTexts.some((row) => row.includes('json.loads'))).toBe(true)
		await user.click(screen.getByRole('button', { name: 'Volver al código' }))
		expect(
			screen.queryByRole('region', { name: 'Cambios del código' }),
		).toBeNull()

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
		expect(
			runtime.record.mock.calls.some(([event]) => event === 'revision.saved'),
		).toBe(true)

		await user.click(screen.getByRole('radio', { name: 'Opción 2' }))
		view.rerender(
			<MemoryRouter>
				<NubeAndinaVsCodeWindow />
			</MemoryRouter>,
		)
		expect(screen.getByRole('radio', { name: 'Opción 2' })).toHaveProperty(
			'checked',
			true,
		)
		expect(screen.getByText('Hay cambios sin guardar.')).toBeTruthy()
		await user.click(screen.getByRole('button', { name: 'Descartar borrador' }))
		view.rerender(
			<MemoryRouter>
				<NubeAndinaVsCodeWindow />
			</MemoryRouter>,
		)
		expect(screen.getByRole('radio', { name: 'Opción 4' })).toHaveProperty(
			'checked',
			true,
		)
		expect(
			screen.getByText(
				'Cambios guardados. Puedes ponerlos en uso desde Despliegue.',
			),
		).toBeTruthy()
	})

	it('reports save failures, keeps read-only state locked and handles unsupported historical revisions', async () => {
		runtime.snapshot = snapshot({
			draftRevision: {
				...ND_PROFILE_INITIAL_REVISION,
				id: 'R1',
				number: 1,
				diff: 'P2',
				commit: 'eager',
				savedAt: '2026-10-20T10:00:00Z',
			},
		})
		const user = userEvent.setup()
		renderEditor()
		runtime.failNext = true
		await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))
		expect(
			screen.getByText(
				'No se pudieron guardar los cambios. Inténtalo de nuevo.',
			),
		).toBeTruthy()
		cleanup()

		runtime.snapshot = snapshot({
			appliedRevision: {
				...ND_PROFILE_INITIAL_REVISION,
				id: 'R1',
				number: 1,
				diff: 'N4',
				commit: 'staged',
			},
		})
		const view = renderEditor()
		for (const radio of screen.getAllByRole('radio'))
			expect(radio).toHaveProperty('checked', false)
		expect(
			screen.getByText(
				/La revisión en uso no corresponde a una de las opciones actuales/,
			),
		).toBeTruthy()
		expect(screen.getByText('# Revisión histórica del servicio')).toBeTruthy()
		await user.click(screen.getByRole('radio', { name: 'Opción 2' }))
		expect(store.run).toHaveBeenLastCalledWith({
			kind: 'select_draft',
			diff: 'P2',
			commit: 'eager',
			dependency: '1.4.0',
		})
		view.rerender(
			<MemoryRouter>
				<NubeAndinaVsCodeWindow />
			</MemoryRouter>,
		)
		expect(
			screen.queryByText(
				/La revisión en uso no corresponde a una de las opciones actuales/,
			),
		).toBeNull()
		cleanup()

		runtime.snapshot = snapshot({
			artifactSubmitted: true,
			reportSubmitted: true,
		})
		renderEditor()
		expect(screen.getByText('Esta entrega es de solo lectura.')).toBeTruthy()
		for (const radio of screen.getAllByRole('radio'))
			expect(radio).toHaveProperty('disabled', true)
		expect(
			screen.getByRole('button', { name: 'Guardar cambios' }),
		).toHaveProperty('disabled', true)
	})

	it('shows the stopped service notice and restores the draft option when returning to the editable file', async () => {
		runtime.snapshot = snapshot({
			serviceStatus: 'stopped',
			draftRevision: {
				...ND_PROFILE_INITIAL_REVISION,
				id: 'R1',
				number: 1,
				diff: 'P3',
				commit: 'eager',
				savedAt: '2026-10-20T10:00:00Z',
			},
		})
		const user = userEvent.setup()
		renderEditor()
		expect(
			screen.getByText(
				'El servicio está detenido. Puedes iniciarlo desde Despliegue.',
			),
		).toBeTruthy()
		expect(screen.getByRole('radio', { name: 'Opción 3' })).toHaveProperty(
			'checked',
			true,
		)
		await user.click(screen.getByRole('button', { name: /usuarios\.py/ }))
		expect(screen.getByText(/def cambiar_rol/)).toBeTruthy()
		expect(document.querySelector('[class*="editorAside"]')).toBeNull()
		await user.click(screen.getByRole('button', { name: /vistas_trabajo\.py/ }))
		expect(document.querySelector('[class*="editorAside"]')).toBeTruthy()
		expect(screen.getByRole('radio', { name: 'Opción 3' })).toHaveProperty(
			'checked',
			true,
		)
	})
})
