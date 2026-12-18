// @vitest-environment happy-dom

import {
	BV_CODE_REFERENCE,
	BV_REFERENCE_CONFIG,
	type BvQueryConfig,
	type BvRevision,
	createBibliotecaVivaCaseState,
	emptyBibliotecaVivaWork,
} from '@cybersim/exercises'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

type Snapshot = {
	state: ReturnType<typeof createBibliotecaVivaCaseState>
	work: ReturnType<typeof emptyBibliotecaVivaWork>
}

const runtime = vi.hoisted(() => ({
	snapshot: null as Snapshot | null,
	canWrite: true,
	record: vi.fn(async () => undefined),
}))

vi.mock('../../src/visual/common/contexts', () => ({
	useEscenario: () => ({ escenario: null }),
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
			const draft: BvRevision = {
				id: 'R1',
				number: 1,
				config: command.config as BvQueryConfig,
				code: String(command.code),
				label: 'Separar la consulta y sus valores',
				savedAt: '2026-10-26T10:00:00.000Z',
				appliedAt: null,
			}
			runtime.snapshot = {
				...current,
				state: { ...state, draftRevision: draft },
			}
		} else if (command.kind === 'save_revision') {
			if (!state.draftRevision) throw new Error('No hay cambios para guardar.')
			runtime.snapshot = {
				...current,
				state: {
					...state,
					draftRevision: null,
					savedRevision: state.draftRevision,
					revisions: [...state.revisions, state.draftRevision],
				},
			}
		} else if (command.kind === 'stop_service') {
			runtime.snapshot = {
				...current,
				state: { ...state, serviceStatus: 'stopped' },
			}
		} else if (
			command.kind === 'restart_service' ||
			command.kind === 'start_service'
		) {
			const applied = state.savedRevision
				? { ...state.savedRevision, appliedAt: '2026-10-26T10:05:00.000Z' }
				: state.appliedRevision
			runtime.snapshot = {
				...current,
				state: {
					...state,
					serviceStatus: 'running',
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

vi.mock(
	'../../src/visual/features/bibliotecaviva/hooks/useBibliotecaVivaCase',
	() => ({
		useBibliotecaVivaCase: () => {
			if (!runtime.snapshot) throw new Error('missing snapshot')
			return { ...runtime.snapshot, store }
		},
	}),
)

import { BibliotecaVivaDespliegueWindow } from '../../src/visual/features/bibliotecaviva/components/BibliotecaVivaDespliegueWindow'
import { BibliotecaVivaVsCodeWindow } from '../../src/visual/features/bibliotecaviva/components/BibliotecaVivaVsCodeWindow'

function snapshot(overrides: Partial<Snapshot['state']> = {}): Snapshot {
	return {
		state: { ...createBibliotecaVivaCaseState(), ...overrides },
		work: emptyBibliotecaVivaWork(),
	}
}

function renderEditor() {
	return render(
		<MemoryRouter>
			<BibliotecaVivaVsCodeWindow />
		</MemoryRouter>,
	)
}

afterEach(() => {
	cleanup()
	runtime.snapshot = null
	runtime.canWrite = true
	vi.clearAllMocks()
})

describe('BibliotecaVivaVsCodeWindow', () => {
	it('shows the README paragraphs and query controls only with historial.py open', async () => {
		runtime.snapshot = snapshot()
		const user = userEvent.setup()
		renderEditor()

		expect(
			screen.getByText(
				'El buscador muestra los préstamos de la persona que inició sesión. Filtra por el texto del título. Con el campo vacío, muestra todos los préstamos de esa persona.',
			),
		).toBeTruthy()
		expect(
			screen.getByText(
				'`src/historial.py` contiene el buscador. `src/catalogo.py` contiene la consulta del catálogo.',
			),
		).toBeTruthy()
		expect(screen.queryByRole('button', { name: 'Editar archivo' })).toBeNull()

		await user.click(screen.getByRole('button', { name: /historial\.py/ }))
		expect(
			screen.getByText(
				'Puedes editar el archivo historial.py. Los demás archivos son de solo lectura.',
			),
		).toBeTruthy()
		expect(
			screen.getByRole('button', { name: 'Guardar cambios' }),
		).toHaveProperty('disabled', true)
		expect(screen.queryByRole('button', { name: 'Aplicar cambios' })).toBeNull()
		expect(
			screen.getByRole('button', { name: 'Descartar borrador' }),
		).toHaveProperty('disabled', true)
		expect(screen.queryByText('Opciones de consulta')).toBeNull()
		expect(screen.queryByText('Vista previa del bloque')).toBeNull()
	})

	it('shows only the table definitions in datos/esquema.sql without sample inserts', async () => {
		runtime.snapshot = snapshot()
		const user = userEvent.setup()
		renderEditor()

		await user.click(screen.getByRole('button', { name: /esquema\.sql/ }))
		expect(
			screen.getByText(
				'CREATE TABLE users(student_id TEXT PRIMARY KEY, display_name TEXT);',
			),
		).toBeTruthy()
		expect(
			screen.getByText(
				'CREATE TABLE books(book_id INTEGER PRIMARY KEY, title TEXT, author TEXT);',
			),
		).toBeTruthy()
		expect(
			screen.getByText(
				'CREATE TABLE loans(loan_id INTEGER PRIMARY KEY, student_id TEXT, book_id INTEGER, loan_date TEXT);',
			),
		).toBeTruthy()
		expect(screen.queryByText(/INSERT INTO/)).toBeNull()
		expect(screen.queryByText(/Ana Demo/)).toBeNull()
	})

	it('uses a single comparison control and the four neutral option labels', async () => {
		runtime.snapshot = snapshot()
		const user = userEvent.setup()
		const { rerender } = renderEditor()
		await user.click(screen.getByRole('button', { name: /historial\.py/ }))
		await user.click(screen.getByRole('button', { name: 'Editar archivo' }))
		expect(screen.getByText('Opciones de consulta')).toBeTruthy()
		for (const option of ['Opción 1', 'Opción 2', 'Opción 3', 'Opción 4'])
			expect(screen.getByText(option)).toBeTruthy()
		expect(screen.queryByText(/recomendad/i)).toBeNull()

		await user.click(screen.getByRole('radio', { name: 'Opción 2' }))
		expect(store.run).toHaveBeenCalledWith({
			kind: 'select_draft',
			config: BV_REFERENCE_CONFIG,
			code: BV_CODE_REFERENCE,
		})
		rerender(
			<MemoryRouter>
				<BibliotecaVivaVsCodeWindow />
			</MemoryRouter>,
		)
		expect(screen.getByText('Hay cambios sin guardar')).toBeTruthy()
		expect(screen.getAllByRole('button', { name: 'Ver cambios' })).toHaveLength(
			1,
		)
		await user.click(screen.getByRole('button', { name: 'Ver cambios' }))
		expect(screen.getByText('Antes')).toBeTruthy()
		expect(screen.getByText('Después')).toBeTruthy()
		expect(screen.queryByText(/Versión|Preparando/)).toBeNull()
		expect(
			screen.getAllByRole('button', { name: 'Volver al código' }),
		).toHaveLength(1)
	})

	it('saves in the editor and loads the saved version from Despliegue', async () => {
		runtime.snapshot = snapshot({
			draftRevision: {
				id: 'R1',
				number: 1,
				config: BV_REFERENCE_CONFIG,
				code: BV_CODE_REFERENCE,
				label: 'Separar la consulta y sus valores',
				savedAt: '2026-10-26T10:00:00.000Z',
				appliedAt: null,
			},
		})
		const user = userEvent.setup()
		const { rerender } = renderEditor()
		await user.click(screen.getByRole('button', { name: /historial\.py/ }))
		expect(screen.getByText('Hay cambios sin guardar')).toBeTruthy()
		await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))
		rerender(
			<MemoryRouter>
				<BibliotecaVivaVsCodeWindow />
			</MemoryRouter>,
		)
		expect(screen.getByText('Cambios guardados')).toBeTruthy()
		expect(screen.queryByText(/Versión|versión/)).toBeNull()
		expect(screen.queryByRole('button', { name: 'Aplicar cambios' })).toBeNull()
		expect(runtime.snapshot?.state.appliedRevision.id).toBe('R0')
		const deployment = render(<BibliotecaVivaDespliegueWindow />)
		expect(
			screen.getByText('Hay cambios guardados pendientes de cargar'),
		).toBeTruthy()
		expect(screen.queryByText(/Versión|versión/)).toBeNull()
		await user.click(screen.getByRole('button', { name: 'Reiniciar' }))
		deployment.rerender(<BibliotecaVivaDespliegueWindow />)
		expect(
			screen.queryByText('Hay cambios guardados pendientes de cargar'),
		).toBeNull()
		expect(
			screen.getByText('El servicio ya usa los cambios guardados'),
		).toBeTruthy()
		expect(store.run).toHaveBeenCalledWith({ kind: 'save_revision' })
		expect(store.run).toHaveBeenCalledWith({ kind: 'restart_service' })
	})

	it('enables start or stop according to the service state', async () => {
		runtime.snapshot = snapshot()
		const user = userEvent.setup()
		const view = render(<BibliotecaVivaDespliegueWindow />)
		const start = screen.getByRole('button', { name: 'Iniciar' })
		const stop = screen.getByRole('button', { name: 'Detener' })
		expect(start).toHaveProperty('disabled', true)
		await user.click(stop)
		view.rerender(<BibliotecaVivaDespliegueWindow />)
		expect(store.run).toHaveBeenCalledWith({ kind: 'stop_service' })
		expect(screen.getByText('Detenido')).toBeTruthy()
		expect(stop).toHaveProperty('disabled', true)
		expect(screen.getByRole('button', { name: 'Reiniciar' })).toHaveProperty(
			'disabled',
			false,
		)

		await user.click(start)
		view.rerender(<BibliotecaVivaDespliegueWindow />)
		expect(store.run).toHaveBeenCalledWith({ kind: 'start_service' })
		expect(screen.getByText('En ejecución')).toBeTruthy()
		expect(start).toHaveProperty('disabled', true)
	})

	it('keeps the editor read-only without session permission', async () => {
		runtime.canWrite = false
		runtime.snapshot = snapshot()
		const user = userEvent.setup()
		renderEditor()
		await user.click(screen.getByRole('button', { name: /historial\.py/ }))
		expect(screen.getByText('Este intento está en solo lectura.')).toBeTruthy()
		expect(screen.queryByRole('button', { name: 'Editar archivo' })).toBeNull()
		expect(screen.queryByRole('button', { name: 'Guardar cambios' })).toBeNull()
		expect(
			screen.queryByRole('button', { name: 'Descartar borrador' }),
		).toBeNull()
	})

	it('reports save and restart failures and keeps read-only deliveries locked', async () => {
		runtime.snapshot = snapshot({
			draftRevision: {
				id: 'R1',
				number: 1,
				config: BV_REFERENCE_CONFIG,
				code: BV_CODE_REFERENCE,
				label: 'Separar la consulta y sus valores',
				savedAt: '2026-10-26T10:00:00.000Z',
				appliedAt: null,
			},
		})
		store.run.mockRejectedValueOnce(new Error('save failed'))
		const user = userEvent.setup()
		renderEditor()
		await user.click(screen.getByRole('button', { name: /historial\.py/ }))
		await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))
		expect(screen.getByText('No se pudieron guardar los cambios.')).toBeTruthy()

		cleanup()
		runtime.snapshot = snapshot({
			savedRevision: {
				id: 'R1',
				number: 1,
				config: BV_REFERENCE_CONFIG,
				code: BV_CODE_REFERENCE,
				label: 'Separar la consulta y sus valores',
				savedAt: '2026-10-26T10:00:00.000Z',
				appliedAt: null,
			},
		})
		store.run.mockRejectedValueOnce(new Error('restart failed'))
		render(<BibliotecaVivaDespliegueWindow />)
		await user.click(screen.getByRole('button', { name: 'Reiniciar' }))
		expect(
			screen.getByText(
				'No se pudo reiniciar el servicio. Puedes volver a intentarlo.',
			),
		).toBeTruthy()
		expect(
			screen.getByText('Hay cambios guardados pendientes de cargar'),
		).toBeTruthy()

		cleanup()
		runtime.snapshot = snapshot({
			artifactSubmitted: true,
			reportSubmitted: true,
		})
		renderEditor()
		await user.click(screen.getByRole('button', { name: /historial\.py/ }))
		expect(screen.getByText('Esta entrega es de solo lectura.')).toBeTruthy()
		expect(screen.queryByRole('button', { name: 'Editar archivo' })).toBeNull()
		render(<BibliotecaVivaDespliegueWindow />)
		for (const name of ['Iniciar', 'Detener', 'Reiniciar'])
			expect(screen.getByRole('button', { name })).toHaveProperty(
				'disabled',
				true,
			)
	})
})
