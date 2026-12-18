// @vitest-environment happy-dom

import {
	createTalentoAndinoCaseState,
	emptyTalentoAndinoCaseWork,
	TA_LEGACY_INITIAL_REVISION,
	type TaPolicy,
	type TaReceptionStrategy,
	type TaRevision,
	taReceptionRevisionLabel,
} from '@cybersim/exercises'
import {
	cleanup,
	render,
	screen,
	waitFor,
	within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useSyncExternalStore } from 'react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

type Snapshot = {
	state: ReturnType<typeof createTalentoAndinoCaseState>
	work: ReturnType<typeof emptyTalentoAndinoCaseWork>
}

const runtime = vi.hoisted(() => ({
	snapshot: null as Snapshot | null,
	canWrite: true,
	record: vi.fn(async (..._args: unknown[]) => undefined),
}))

vi.mock('../../src/visual/common/contexts', () => ({
	useEscenario: () => ({
		escenario: {
			id: 103,
			slug: 'talentoandino-cargas-seguras',
			revision: 1,
			contentHash: 'hash',
			exercise: { caseId: 'cwe-434-talentoandino' },
		},
	}),
}))

vi.mock('../../src/visual/features/talentoandino/activity', () => ({
	taFileRef: () => ({ resourceId: 'file' }),
	taBlockRef: () => ({ resourceId: 'block' }),
	taRevisionRef: () => ({ resourceId: 'revision' }),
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

function revision(
	id: string,
	number: number,
	reception: TaReceptionStrategy,
): TaRevision {
	return {
		id,
		number,
		reception,
		label: taReceptionRevisionLabel(reception),
		savedAt: '2026-10-20T13:00:00.000Z',
		appliedAt: number === 0 ? null : '2026-10-20T13:05:00.000Z',
	}
}

const store = {
	run: vi.fn(async (command: Record<string, unknown>) => {
		const current = runtime.snapshot
		if (!current) throw new Error('missing snapshot')
		const state = current.state
		if (command.kind === 'select_reception') {
			runtime.snapshot = {
				...current,
				state: {
					...state,
					draft: {
						reception: command.reception as TaReceptionStrategy,
						updatedAt: '2026-10-20T13:10:00.000Z',
					},
				},
			}
		} else if (command.kind === 'save_revision') {
			const draft = state.draft
			if (!draft?.reception) throw new Error('No hay cambios para guardar.')
			const number =
				Math.max(
					state.appliedRevision.number,
					...state.revisions.map((entry) => entry.number),
				) + 1
			const saved: TaRevision = {
				id: `R${number}`,
				number,
				reception: draft.reception,
				label: taReceptionRevisionLabel(draft.reception),
				savedAt: '2026-10-20T13:20:00.000Z',
				appliedAt: null,
			}
			runtime.snapshot = {
				...current,
				state: {
					...state,
					draft: null,
					savedRevision: saved,
					revisions: [...state.revisions, saved],
				},
			}
		} else if (command.kind === 'discard_draft') {
			runtime.snapshot = { ...current, state: { ...state, draft: null } }
		}
		if (!runtime.snapshot) throw new Error('missing snapshot')
		for (const listener of listeners) listener()
		return runtime.snapshot.state
	}),
	getSnapshot: () => runtime.snapshot,
	subscribe: (listener: () => void) => {
		listeners.add(listener)
		return () => {
			listeners.delete(listener)
		}
	},
	markMaterialSeen: vi.fn(),
}

const listeners = new Set<() => void>()

vi.mock(
	'../../src/visual/features/talentoandino/hooks/useTalentoAndinoCase',
	() => ({
		useTalentoAndinoCase: () => {
			const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot)
			if (!snapshot) throw new Error('missing snapshot')
			return { ...snapshot, store }
		},
	}),
)

import { TalentoAndinoVsCodeWindow } from '../../src/visual/features/talentoandino/components/TalentoAndinoVsCodeWindow'

function snapshot(overrides: Partial<Snapshot['state']> = {}): Snapshot {
	return {
		state: { ...createTalentoAndinoCaseState(), ...overrides },
		work: emptyTalentoAndinoCaseWork(),
	}
}

function renderEditor() {
	return render(
		<MemoryRouter>
			<TalentoAndinoVsCodeWindow />
		</MemoryRouter>,
	)
}

async function openFile(
	user: ReturnType<typeof userEvent.setup>,
	name: string,
) {
	await user.click(screen.getByRole('button', { name }))
}

afterEach(() => {
	cleanup()
	runtime.snapshot = null
	runtime.canWrite = true
	vi.clearAllMocks()
})

describe('TalentoAndinoVsCodeWindow', () => {
	it('shows the new documentation tree and its literal materials', async () => {
		runtime.snapshot = snapshot()
		const user = userEvent.setup()
		renderEditor()

		for (const name of [
			'documentacion',
			'servicio.md',
			'servicio',
			'documentos.py',
			'web',
			'postulacion.html',
			'README.md',
		])
			expect(screen.getByRole('button', { name })).toBeTruthy()
		expect(screen.queryByRole('button', { name: 'incidente.md' })).toBeNull()
		expect(screen.queryByRole('button', { name: 'requisitos' })).toBeNull()
		expect(screen.queryByRole('button', { name: 'lanzamiento.md' })).toBeNull()
		expect(screen.queryByRole('button', { name: /\.policy/ })).toBeNull()
		expect(
			screen.getByText(
				/Aquí está el código que usa el portal al recibir, guardar y entregar documentos/,
			),
		).toBeTruthy()

		expect(
			screen.queryByText(
				/Configuración inicial|Versión inicial|Revisión inicial|Versión en uso/,
			),
		).toBeNull()

		await openFile(user, 'servicio.md')
		expect(
			screen.getByText(
				/El portal envía el archivo al servicio cuando el postulante pulsa Enviar\./,
			),
		).toBeTruthy()
		expect(screen.getByText(/catálogo inerte del escenario/)).toBeTruthy()
		expect(
			screen.queryByText(
				/Configuración inicial|Versión inicial|Revisión inicial|Versión en uso/,
			),
		).toBeNull()
	})

	it('shows documentos.py as Python with four reception options and only the selected block', async () => {
		runtime.snapshot = snapshot()
		const user = userEvent.setup()
		renderEditor()

		await openFile(user, 'documentos.py')
		expect(screen.getByText('Python')).toBeTruthy()
		expect(
			screen.getByText('# Servicio de documentos del Portal TalentoAndino.'),
		).toBeTruthy()
		expect(screen.getByText('"hoja_de_vida": 5 * MIB,')).toBeTruthy()
		expect(screen.getByText('"fotografia": 2 * MIB,')).toBeTruthy()
		expect(
			screen.getByText('return guardar_documento(archivo, campo, postulacion)'),
		).toBeTruthy()
		expect(
			screen.getByRole('heading', { name: 'Recepción de documentos' }),
		).toBeTruthy()
		expect(
			screen.queryByText(
				'¿Qué hace el servicio después de revisar el formato declarado y el tamaño?',
			),
		).toBeNull()
		expect(screen.queryByText('Configuración inicial')).toBeNull()
		expect(
			screen.queryByText('El servicio usa la configuración inicial.'),
		).toBeNull()
		expect(
			screen.queryByText(
				'documentos.py representa el comportamiento del servicio. Solo puedes cambiar la decisión de recepción.',
			),
		).toBeNull()
		expect(
			screen.queryByText(
				'Cambios guardados. Reinicia el servicio desde Despliegue para aplicarlos.',
			),
		).toBeNull()
		expect(
			screen.queryByText(
				'Cambios guardados. Inicia el servicio desde Despliegue para aplicarlos.',
			),
		).toBeNull()
		expect(screen.getAllByRole('radio')).toHaveLength(4)
		expect(screen.getByRole('radio', { name: 'Opción 1' })).toHaveProperty(
			'checked',
			true,
		)
		for (const label of ['Opción 2', 'Opción 3', 'Opción 4'])
			expect(screen.getByRole('radio', { name: label })).toBeTruthy()
		expect(screen.queryByRole('radio', { name: 'Opción 5' })).toBeNull()
		expect(
			screen.queryByText(
				'El envío queda pendiente y el documento todavía no se puede descargar.',
			),
		).toBeNull()
		expect(
			screen.queryByText(
				'El servicio revisa el contenido del documento y su correspondencia con el campo. Si lo valida, lo guarda. Si el resultado no es concluyente, lo deja pendiente.',
			),
		).toBeNull()
		expect(document.querySelectorAll('[data-editable="true"]')).toHaveLength(0)
		expect(document.querySelectorAll('input[type="radio"]')).toHaveLength(4)
		expect(screen.queryByRole('button', { name: 'Almacenamiento' })).toBeNull()
		expect(screen.queryByRole('button', { name: 'Descarga' })).toBeNull()
		expect(screen.queryByText('Solo lectura')).toBeNull()
	})

	it('opens the code diff when reception changes and saves the pending change', async () => {
		runtime.snapshot = snapshot({
			appliedRevision: revision('R0', 0, 'declared_only'),
			revisions: [revision('R0', 0, 'declared_only')],
		})
		const user = userEvent.setup()
		renderEditor()
		await openFile(user, 'documentos.py')

		await user.click(screen.getByRole('radio', { name: 'Opción 2' }))
		expect(store.run).toHaveBeenCalledWith({
			kind: 'select_reception',
			reception: 'content_validation',
		})
		expect(
			screen.getByText('resultado = analizar_contenido(archivo, campo)'),
		).toBeTruthy()
		expect(
			screen.getAllByText(
				'return guardar_documento(archivo, campo, postulacion)',
			),
		).toHaveLength(2)
		expect(
			screen.getByText(
				'return dejar_pendiente_de_revision(archivo, campo, postulacion)',
			),
		).toBeTruthy()
		expect(
			screen.getByText(
				'return rechazar("El contenido del archivo no cumple las reglas")',
			),
		).toBeTruthy()
		expect(screen.getByText('Hay cambios sin guardar.')).toBeTruthy()
		expect(screen.queryByText('Borrador')).toBeNull()
		expect(screen.queryByRole('button', { name: 'Aplicar cambios' })).toBeNull()

		expect(screen.getByText('Antes')).toBeTruthy()
		expect(screen.getByText('Después')).toBeTruthy()
		const added = document.querySelectorAll('[data-diff-kind="added"]')
		const removed = document.querySelectorAll('[data-diff-kind="removed"]')
		expect(added.length).toBeGreaterThan(0)
		expect(removed.length).toBeGreaterThan(0)
		expect(
			Array.from(added).some((row) =>
				row.textContent?.includes(
					'resultado = analizar_contenido(archivo, campo)',
				),
			),
		).toBe(true)
		expect(
			screen
				.getByText('if not tipo_declarado_admitido(archivo, campo):')
				.closest('[data-diff-kind]')
				?.getAttribute('data-diff-kind'),
		).toBe('same')
		expect(
			Array.from(removed).some((row) =>
				row.textContent?.includes(
					'return guardar_documento(archivo, campo, postulacion)',
				),
			),
		).toBe(true)
		expect(
			Array.from(added).every((row) => /diffAdded/.test(row.className)),
		).toBe(true)
		expect(
			Array.from(removed).every((row) => /diffRemoved/.test(row.className)),
		).toBe(true)
		await user.click(screen.getByRole('button', { name: 'Volver al código' }))

		await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))
		await waitFor(() => {
			expect(
				screen.getByText(
					'Cambios guardados. Reinicia el servicio desde Despliegue para aplicarlos.',
				),
			).toBeTruthy()
		})
		expect(screen.queryByText('Configuración inicial')).toBeNull()
		expect(store.run).toHaveBeenCalledWith({ kind: 'save_revision' })
		const savedCall = runtime.record.mock.calls.find(
			([event]) => event === 'revision.saved',
		)
		expect(savedCall?.[2]).toMatchObject({
			revisionId: 'R1',
			detail: 'Cambios guardados',
		})
	})

	it('keeps reception edits disabled in read-only deliveries and keeps drafts discardable', async () => {
		runtime.snapshot = snapshot({
			draft: {
				reception: 'content_validation',
				updatedAt: '2026-10-20T13:10:00.000Z',
			},
		})
		const user = userEvent.setup()
		const view = renderEditor()
		await openFile(user, 'documentos.py')
		expect(screen.getByRole('radio', { name: 'Opción 2' })).toHaveProperty(
			'checked',
			true,
		)
		expect(screen.getByText('Hay cambios sin guardar.')).toBeTruthy()
		expect(
			screen.getByRole('button', { name: 'Descartar borrador' }),
		).toHaveProperty('disabled', false)
		await user.click(screen.getByRole('button', { name: 'Descartar borrador' }))
		expect(store.run).toHaveBeenCalledWith({ kind: 'discard_draft' })
		await waitFor(() => {
			expect(screen.getByRole('radio', { name: 'Opción 1' })).toHaveProperty(
				'checked',
				true,
			)
		})
		expect(screen.queryByText('Hay cambios sin guardar.')).toBeNull()

		cleanup()
		store.run.mockClear()
		runtime.snapshot = snapshot({
			appliedRevision: revision('R1', 1, 'content_validation'),
			revisions: [revision('R1', 1, 'content_validation')],
			artifactSubmitted: true,
			reportSubmitted: true,
		})
		view.unmount()
		renderEditor()
		await openFile(user, 'documentos.py')
		expect(screen.getByText('Esta entrega es de solo lectura.')).toBeTruthy()
		expect(screen.getByRole('radio', { name: 'Opción 2' })).toHaveProperty(
			'disabled',
			true,
		)
		expect(screen.queryByRole('button', { name: 'Guardar cambios' })).toBeNull()
		expect(
			screen.queryByRole('button', { name: 'Descartar borrador' }),
		).toBeNull()
		expect(screen.queryByRole('button', { name: 'Almacenamiento' })).toBeNull()
	})

	it('reports save failures and preserves the historical policy representation for old attempts', async () => {
		runtime.snapshot = snapshot({
			draft: {
				reception: 'content_validation',
				updatedAt: '2026-10-20T13:10:00.000Z',
			},
		})
		const user = userEvent.setup()
		renderEditor()
		await openFile(user, 'documentos.py')
		store.run.mockRejectedValueOnce(new Error('save failed'))
		await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))
		expect(screen.getByText('No se pudieron guardar los cambios.')).toBeTruthy()

		cleanup()
		const legacyPolicy: TaPolicy = {
			validation: 'V2',
			size: 'L1',
			name: 'N1',
			storage: 'S1',
			delivery: 'D1',
			publication: 'P1',
		}
		runtime.snapshot = snapshot({
			appliedRevision: TA_LEGACY_INITIAL_REVISION,
			revisions: [],
			sealedDiagnosis: 'Diagnóstico histórico.',
		})
		runtime.snapshot = {
			...runtime.snapshot,
			state: {
				...runtime.snapshot.state,
				appliedRevision: {
					...TA_LEGACY_INITIAL_REVISION,
					policy: legacyPolicy,
				},
			},
		}
		renderEditor()
		expect(
			screen.getByRole('button', { name: 'recepcion.policy' }),
		).toBeTruthy()
		await openFile(user, 'recepcion.policy')
		expect(screen.getByText(/validacion = contenido_por_campo/)).toBeTruthy()
		expect(
			screen.getByText(
				'Expediente histórico: se muestra la representación original de sus archivos.',
			),
		).toBeTruthy()
		expect(screen.queryByText('Revisión inicial')).toBeNull()
		expect(screen.queryByText('Versión inicial')).toBeNull()
		expect(screen.queryByText('Configuración inicial')).toBeNull()
		expect(
			within(
				screen.getByRole('complementary', { name: /recepcion\.policy/ }),
			).queryByRole('radio'),
		).toBeNull()
	})

	it('keeps the editor clean after applied changes and when the service is stopped with saved changes', async () => {
		const applied = revision('R1', 1, 'content_validation')
		runtime.snapshot = snapshot({
			appliedRevision: applied,
			revisions: [applied],
		})
		const user = userEvent.setup()
		renderEditor()
		await openFile(user, 'documentos.py')

		for (const label of [
			'Configuración inicial',
			'Cambios aplicados',
			'Cambios guardados',
			'Hay cambios sin guardar.',
			'Cambios guardados. Reinicia el servicio desde Despliegue para aplicarlos.',
		])
			expect(screen.queryByText(label)).toBeNull()
		expect(screen.getAllByRole('radio')).toHaveLength(4)

		cleanup()
		const saved = revision('R1', 1, 'content_validation')
		runtime.snapshot = snapshot({
			serviceStatus: 'stopped',
			appliedRevision: revision('R0', 0, 'declared_only'),
			savedRevision: { ...saved, appliedAt: null },
			revisions: [saved],
		})
		renderEditor()
		await openFile(user, 'documentos.py')
		expect(
			screen.getByText(
				'Cambios guardados. Inicia el servicio desde Despliegue para aplicarlos.',
			),
		).toBeTruthy()
		expect(screen.queryByText(/Reinicia el servicio/)).toBeNull()
		expect(screen.queryByText('Configuración inicial')).toBeNull()
	})
})
