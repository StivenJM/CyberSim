// @vitest-environment happy-dom

import {
	createTalentoAndinoCaseState,
	emptyTalentoAndinoCaseWork,
	runTalentoAndinoUpload,
	TA_FIXTURES,
	TA_INITIAL_REVISION,
	TA_LEGACY,
	type TaDocumentActionKind,
	type TaExecution,
	type TaReceptionStrategy,
	type TaRevision,
	taReceptionRevisionLabel,
} from '@cybersim/exercises'
import {
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
	within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

type Snapshot = {
	state: ReturnType<typeof createTalentoAndinoCaseState>
	work: ReturnType<typeof emptyTalentoAndinoCaseWork>
	revision: number
	storageError: string | null
	persistence?: { readonly status: string }
}

const runtime = vi.hoisted(() => ({
	snapshot: null as Snapshot | null,
	canWrite: true,
	record: vi.fn(async (..._args: unknown[]) => undefined),
	runGate: null as Promise<void> | null,
	releaseRun: null as (() => void) | null,
	failNext: false,
	nextDocumentEvent: 1,
}))

function documentNameFor(state: Snapshot['state'], documentId: string): string {
	const legacy = TA_LEGACY.find((entry) => entry.id === documentId)
	if (legacy) return legacy.name
	const execution = state.executions.find((entry) => entry.id === documentId)
	if (!execution) return documentId
	const fixture = TA_FIXTURES.find((entry) => entry.id === execution.fixtureId)
	return execution.observed.originalName ?? fixture?.originalName ?? documentId
}

function pushDocumentEvent(
	state: Snapshot['state'],
	documentId: string,
	action: TaDocumentActionKind,
) {
	return {
		id: `TA-DOC-${runtime.nextDocumentEvent++}`,
		documentId,
		documentName: documentNameFor(state, documentId),
		action,
		at: '2026-12-17T12:10:00.000Z',
	}
}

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

vi.mock('../../src/visual/features/talentoandino/activity', () => ({
	taAdministracionRef: () => ({ resourceId: 'administracion' }),
	taExecutionRef: () => ({ resourceId: 'execution' }),
	taLogRef: () => ({ resourceId: 'log' }),
	taObjectRef: () => ({ resourceId: 'object' }),
	taRevisionRef: () => ({ resourceId: 'revision' }),
	taUploadRef: () => ({ resourceId: 'upload' }),
}))

const store = {
	run: vi.fn(async (command: Record<string, unknown>) => {
		if (runtime.runGate) await runtime.runGate
		if (runtime.failNext) {
			runtime.failNext = false
			throw new Error('failed')
		}
		const current = runtime.snapshot
		if (!current) throw new Error('missing snapshot')
		const state = current.state
		if (command.kind === 'isolate_document') {
			const documentId = String(command.documentId)
			runtime.snapshot = {
				...current,
				state: {
					...state,
					documentState: {
						...state.documentState,
						isolated: state.documentState.isolated.includes(documentId)
							? state.documentState.isolated
							: [...state.documentState.isolated, documentId],
					},
					documentEvents: state.documentState.isolated.includes(documentId)
						? state.documentEvents
						: [
								...state.documentEvents,
								pushDocumentEvent(state, documentId, 'isolate'),
							],
				},
			}
		} else if (command.kind === 'delete_document') {
			const documentId = String(command.documentId)
			runtime.snapshot = {
				...current,
				state: {
					...state,
					documentState: {
						...state.documentState,
						deleted: state.documentState.deleted.includes(documentId)
							? state.documentState.deleted
							: [...state.documentState.deleted, documentId],
					},
					documentEvents: state.documentState.deleted.includes(documentId)
						? state.documentEvents
						: [
								...state.documentEvents,
								pushDocumentEvent(state, documentId, 'delete'),
							],
				},
			}
		} else if (command.kind === 'migrate_stored_documents') {
			const pending = TA_LEGACY.filter(
				(entry) =>
					!state.documentState.deleted.includes(entry.id) &&
					!state.documentState.migrated.includes(entry.id),
			).map((entry) => entry.id)
			const events = [...state.documentEvents]
			let working = state
			for (const documentId of pending) {
				events.push(pushDocumentEvent(working, documentId, 'migrate'))
				working = { ...working, documentEvents: events }
			}
			runtime.snapshot = {
				...current,
				state: {
					...state,
					documentState: {
						...state.documentState,
						migrated: [...state.documentState.migrated, ...pending],
					},
					documentEvents: events,
				},
			}
		}
		if (!runtime.snapshot) throw new Error('missing snapshot')
		return runtime.snapshot.state
	}),
	getSnapshot: () => runtime.snapshot,
	markMaterialSeen: vi.fn(),
}

vi.mock(
	'../../src/visual/features/talentoandino/hooks/useTalentoAndinoCase',
	() => ({
		useTalentoAndinoCase: () => {
			if (!runtime.snapshot) throw new Error('missing snapshot')
			return { ...runtime.snapshot, store }
		},
	}),
)

import { TalentoAndinoAdministracionWindow } from '../../src/visual/features/talentoandino/components/TalentoAndinoAdministracionWindow'

function appliedRevision(
	reception: TaReceptionStrategy = 'content_validation',
	id = 'R1',
	number = 1,
): TaRevision {
	return {
		...TA_INITIAL_REVISION,
		id,
		number,
		reception,
		label: taReceptionRevisionLabel(reception),
		savedAt: '2026-12-10T12:00:00.000Z',
		appliedAt: number === 0 ? null : '2026-12-10T12:05:00.000Z',
	}
}

function execution(
	id = 'TA-TEST-1',
	fixtureId = 'T01',
	overrides: Partial<TaExecution> = {},
): TaExecution {
	const observed = runTalentoAndinoUpload({
		revision: appliedRevision(),
		fixtureId,
		origin: 'form',
	})
	const fixture = TA_FIXTURES.find((entry) => entry.id === fixtureId)
	return {
		id,
		at: '2026-12-17T12:00:00.000Z',
		origin: 'student',
		operation: 'upload_form',
		fixtureId,
		field: observed.field ?? fixture?.field ?? null,
		actor: 'candidato-1',
		channel: null,
		revisionId: 'R1',
		revisionNumber: 1,
		inventoryVersion: 'inventario-inicial',
		expected: 'unknown',
		expectedText: '',
		observed,
		interpretation: '',
		cannotInterpret: true,
		...overrides,
	}
}

function pendingExecution(id = 'TA-TEST-PENDING', fixtureId = 'T01') {
	return execution(id, fixtureId, {
		observed: runTalentoAndinoUpload({
			revision: appliedRevision('pending_review'),
			fixtureId,
			origin: 'form',
		}),
	})
}

function snapshot(
	overrides: Partial<Snapshot['state']> = {},
	workOverrides: Partial<Snapshot['work']> = {},
): Snapshot {
	return {
		state: { ...createTalentoAndinoCaseState(), ...overrides },
		work: { ...emptyTalentoAndinoCaseWork(), ...workOverrides },
		revision: 1,
		storageError: null,
	}
}

function renderAdmin(view: 'files' | 'records', onViewChange = vi.fn()) {
	return render(
		<TalentoAndinoAdministracionWindow
			view={view}
			onViewChange={onViewChange}
		/>,
	)
}

function openMenu(name: string) {
	fireEvent.click(screen.getByRole('button', { name: `Acciones para ${name}` }))
	return screen.getByRole('menu', { name: `Acciones para ${name}` })
}

afterEach(() => {
	cleanup()
	runtime.snapshot = null
	runtime.canWrite = true
	runtime.record.mockClear()
	runtime.runGate = null
	runtime.releaseRun = null
	runtime.failNext = false
	runtime.nextDocumentEvent = 1
	vi.clearAllMocks()
})

describe('TalentoAndinoAdministracionWindow', () => {
	it('shows only Archivos and Registros with one Archivos cargados list', () => {
		runtime.snapshot = snapshot({
			appliedRevision: appliedRevision('content_validation', 'R1', 1),
			documentState: {
				isolated: ['LG02'],
				deleted: [],
				migrated: [],
			},
		})
		renderAdmin('files')

		expect(
			screen.getByRole('heading', { name: 'Administración TalentoAndino' }),
		).toBeTruthy()
		expect(screen.getByText('Documentos y operaciones internas')).toBeTruthy()
		const tabs = within(
			screen.getByRole('navigation', { name: 'Vistas de administración' }),
		)
			.getAllByRole('button')
			.map((button) => button.textContent)
		expect(tabs).toEqual(['Archivos', 'Registros'])
		expect(screen.queryByText('Pruebas del portal')).toBeNull()
		expect(screen.queryByText('Servicio')).toBeNull()
		expect(screen.getByRole('heading', { name: 'Archivos' })).toBeTruthy()
		expect(
			screen.getByText(
				'Consulta los documentos almacenados y revisa su procedencia y estado.',
			),
		).toBeTruthy()
		expect(
			screen.getByRole('heading', { name: 'Archivos cargados' }),
		).toBeTruthy()
		expect(
			screen.queryByRole('heading', { name: 'Archivos existentes' }),
		).toBeNull()
		expect(
			screen.queryByRole('heading', { name: 'Cargas de este intento' }),
		).toBeNull()
		expect(screen.getByText('curriculum.pdf')).toBeTruthy()
		expect(screen.getByText('pagina.php')).toBeTruthy()
		expect(screen.getByText('foto.jpg')).toBeTruthy()
		expect(screen.getAllByText('Aislado').length).toBeGreaterThan(0)
		expect(screen.queryByText('Trasladado')).toBeNull()
		expect(screen.queryByText('Ver detalles')).toBeNull()
		expect(screen.queryByText(/Identificador:/)).toBeNull()
		expect(screen.queryByText(/Referencia:/)).toBeNull()
		expect(screen.queryByText(/Perfil observado:/)).toBeNull()
		expect(screen.queryByText(/Componente activo:/)).toBeNull()
		expect(screen.queryByText(/Procedencia:/)).toBeNull()
		expect(screen.queryByText(/Propietario registrado:/)).toBeNull()
		expect(screen.queryByText(/Revisión:/)).toBeNull()
		expect(screen.queryByText(/Metadatos:/)).toBeNull()
		expect(screen.queryByText('candidato-1')).toBeNull()
		expect(screen.queryByText('desconocido')).toBeNull()
		expect(screen.queryByText(/El analizador representa únicamente/)).toBeNull()
		expect(screen.getByRole('heading', { name: 'Vista previa' })).toBeTruthy()
		expect(
			screen.getByText('Selecciona un archivo para ver su contenido.'),
		).toBeTruthy()
		expect(screen.queryByText('Todavía no hay archivos cargados.')).toBeNull()
		for (const name of ['curriculum.pdf', 'pagina.php', 'foto.jpg'])
			expect(
				screen.getByRole('button', { name: `Acciones para ${name}` }),
			).toBeTruthy()
	})

	it('shows the empty message only when the complete file list is empty', () => {
		runtime.snapshot = snapshot({
			documentState: {
				isolated: [],
				deleted: ['LG01', 'LG02', 'LG03'],
				migrated: [],
			},
		})
		renderAdmin('files')
		expect(screen.getByText('Todavía no hay archivos cargados.')).toBeTruthy()
		expect(screen.queryByText('curriculum.pdf')).toBeNull()
	})

	it('lists stored uploads with shared rows and keeps duplicate names distinguishable', () => {
		const first = execution('TA-TEST-1', 'T01')
		const second = execution('TA-TEST-2', 'T01')
		const rejected = execution('TA-TEST-3', 'T04')
		runtime.snapshot = snapshot({
			appliedRevision: appliedRevision(),
			executions: [first, second, rejected],
		})
		renderAdmin('files')

		expect(screen.getAllByText('cv_ana.pdf').length).toBe(2)
		expect(screen.getAllByRole('button', { name: 'cv_ana.pdf' })).toHaveLength(
			2,
		)
		expect(
			screen.getAllByRole('button', { name: 'Acciones para cv_ana.pdf' }),
		).toHaveLength(2)
		expect(screen.queryByText(/TA-TEST-1/)).toBeNull()
		expect(screen.queryByText(/TA-TEST-2/)).toBeNull()
		expect(screen.queryByText(/cv_ana\.pdf · Hoja de vida/)).toBeNull()
		expect(screen.queryByText('Admitido')).toBeNull()
		expect(screen.queryByText('cv.pdf')).toBeNull()
		expect(screen.queryByText('Todavía no hay archivos cargados.')).toBeNull()
	})

	it('selects files into the preview pane, including distinct same-name script and valid photo views', async () => {
		runtime.snapshot = snapshot({
			appliedRevision: appliedRevision(),
			executions: [execution('TA-TEST-PHOTO', 'T02')],
		})
		const user = userEvent.setup()
		const view = renderAdmin('files')
		const preview = screen.getByRole('region', { name: 'Vista previa' })

		expect(
			within(preview).getByText('Selecciona un archivo para ver su contenido.'),
		).toBeTruthy()
		expect(
			screen
				.getByRole('button', { name: 'curriculum.pdf' })
				.getAttribute('aria-pressed'),
		).toBe('false')

		await user.click(screen.getByRole('button', { name: 'curriculum.pdf' }))
		expect(
			screen
				.getByRole('button', { name: 'curriculum.pdf' })
				.getAttribute('aria-pressed'),
		).toBe('true')
		expect(within(preview).getByText('Ana Torres')).toBeTruthy()
		expect(
			within(preview).getByRole('heading', { name: 'Experiencia' }),
		).toBeTruthy()
		expect(
			within(preview).getByRole('heading', { name: 'Formación' }),
		).toBeTruthy()
		expect(within(preview).queryByRole('alert')).toBeNull()
		expect(runtime.record).toHaveBeenCalledTimes(1)
		expect(runtime.record).toHaveBeenCalledWith(
			'material.shown',
			[{ resourceId: 'object' }],
			{ materialId: 'legacy:LG01', revision: 'R1' },
		)

		fireEvent.click(
			screen.getByRole('button', { name: 'Acciones para pagina.php' }),
		)
		expect(
			screen.getByRole('menu', { name: 'Acciones para pagina.php' }),
		).toBeTruthy()
		expect(within(preview).getByText('Ana Torres')).toBeTruthy()
		expect(runtime.record).toHaveBeenCalledTimes(1)
		fireEvent.keyDown(document, { key: 'Escape' })

		const scriptButton = screen.getByRole('button', { name: 'pagina.php' })
		scriptButton.focus()
		await user.keyboard('{Enter}')
		expect(within(preview).getByRole('alert')).toBeTruthy()
		expect(
			within(preview).getByText('No se puede previsualizar este archivo.'),
		).toBeTruthy()
		expect(
			within(preview).getByText(
				'El contenido no se puede mostrar como un documento o una imagen.',
			),
		).toBeTruthy()
		expect(
			within(preview).getByRole('heading', { name: 'Fragmento del archivo' }),
		).toBeTruthy()
		expect(within(preview).getByText(/endstream/)).toBeTruthy()
		expect(within(preview).getByText(/32 0 obj/)).toBeTruthy()
		expect(within(preview).queryByText(/\[fragmento 01\]/)).toBeNull()
		expect(within(preview).queryByText('Ana Torres')).toBeNull()
		expect(runtime.record).toHaveBeenCalledTimes(2)
		expect(runtime.record).toHaveBeenLastCalledWith(
			'material.shown',
			[{ resourceId: 'object' }],
			{ materialId: 'legacy:LG02', revision: 'R1' },
		)

		expect(screen.getAllByRole('button', { name: 'foto.jpg' })).toHaveLength(2)
		await user.click(screen.getAllByRole('button', { name: 'foto.jpg' })[0])
		expect(within(preview).getByRole('alert')).toBeTruthy()
		expect(within(preview).getByText(/endstream/)).toBeTruthy()
		expect(within(preview).getByText(/32 0 obj/)).toBeTruthy()
		await user.click(screen.getAllByRole('button', { name: 'foto.jpg' })[1])
		expect(within(preview).queryByRole('alert')).toBeNull()
		expect(
			within(preview).getByRole('img', { name: 'Fotografía de postulación' }),
		).toBeTruthy()
		expect(within(preview).getByText('Fotografía de postulación')).toBeTruthy()
		expect(runtime.record).toHaveBeenCalledTimes(4)
		expect(runtime.record).toHaveBeenLastCalledWith(
			'material.shown',
			[{ resourceId: 'upload' }],
			{ materialId: 'upload:TA-TEST-PHOTO', revision: 'R1' },
		)

		view.rerender(
			<TalentoAndinoAdministracionWindow view="files" onViewChange={vi.fn()} />,
		)
		expect(runtime.record).toHaveBeenCalledTimes(4)
		expect(
			within(preview).getByRole('img', { name: 'Fotografía de postulación' }),
		).toBeTruthy()
	})

	it('shows the unavailable notice for content without a preview resource', async () => {
		const incomplete = execution('TA-TEST-INC', 'T11')
		runtime.snapshot = snapshot({
			appliedRevision: appliedRevision(),
			executions: [
				{
					...incomplete,
					observed: {
						...incomplete.observed,
						admitted: true,
						rejected: false,
						reason: null,
						objectReference: 'TA-9999.pdf',
					},
				},
			],
		})
		const user = userEvent.setup()
		renderAdmin('files')
		await user.click(screen.getByRole('button', { name: 'cortado.pdf' }))
		const preview = screen.getByRole('region', { name: 'Vista previa' })
		expect(
			within(preview).getByText(
				'No hay una vista previa disponible para este archivo.',
			),
		).toBeTruthy()
		expect(within(preview).queryByRole('alert')).toBeNull()
		expect(within(preview).queryByText('Fragmento del archivo')).toBeNull()
	})

	it('shows pending receipts once with the known synthetic preview and disabled file actions', async () => {
		const first = pendingExecution('TA-TEST-PENDING-1', 'T01')
		const second = pendingExecution('TA-TEST-PENDING-2', 'T01')
		runtime.snapshot = snapshot({
			appliedRevision: appliedRevision('pending_review'),
			executions: [first, second, first],
		})
		const user = userEvent.setup()
		renderAdmin('files')

		const rows = screen.getAllByRole('button', { name: /^cv_ana\.pdf/ })
		expect(rows).toHaveLength(2)
		expect(screen.getAllByText('En revisión')).toHaveLength(2)
		expect(screen.queryByText('Admitido')).toBeNull()
		const menus = screen.getAllByRole('button', {
			name: 'Acciones para cv_ana.pdf',
		})
		expect(menus).toHaveLength(2)
		expect(menus[0]).toHaveProperty('disabled', true)

		await user.click(rows[0])
		const preview = screen.getByRole('region', { name: 'Vista previa' })
		expect(within(preview).getByText('Ana Torres')).toBeTruthy()
		expect(
			within(preview).getByRole('heading', { name: 'Experiencia' }),
		).toBeTruthy()
		expect(within(preview).queryByText('Documento en revisión')).toBeNull()
		expect(
			within(preview).queryByText(
				'La vista previa estará disponible cuando termine la revisión.',
			),
		).toBeNull()
		expect(runtime.snapshot?.state.executions[0]?.observed).toMatchObject({
			admitted: null,
			rejected: null,
			reason: 'pending_review',
		})
		expect(store.run).not.toHaveBeenCalled()
	})

	it('shows a normal valid CV row without review or admitted badge and opens its preview directly', async () => {
		const accepted = execution('TA-TEST-CV', 'T01')
		runtime.snapshot = snapshot({
			appliedRevision: appliedRevision('content_validation'),
			executions: [accepted],
		})
		const user = userEvent.setup()
		renderAdmin('files')
		const row = screen.getByRole('button', { name: 'cv_ana.pdf' })
		expect(row.textContent).toBe('cv_ana.pdf')
		expect(screen.queryByText('En revisión')).toBeNull()
		expect(screen.queryByText('Admitido')).toBeNull()
		await user.click(row)
		const preview = screen.getByRole('region', { name: 'Vista previa' })
		expect(within(preview).getByText('Ana Torres')).toBeTruthy()
		expect(within(preview).queryByRole('alert')).toBeNull()
		expect(store.run).not.toHaveBeenCalled()
		expect(runtime.snapshot?.state.executions[0]?.observed).toMatchObject({
			admitted: true,
			rejected: false,
		})
	})

	it('shows the synthetic preview of a valid photo without changing its admission or download state', async () => {
		const photo = execution('TA-TEST-PHOTO-2', 'T02')
		runtime.snapshot = snapshot({
			appliedRevision: appliedRevision('content_validation'),
			executions: [photo],
		})
		const user = userEvent.setup()
		renderAdmin('files')
		expect(screen.queryByText('En revisión')).toBeNull()
		expect(screen.queryByText('Admitido')).toBeNull()
		const photoRows = screen.getAllByRole('button', { name: 'foto.jpg' })
		expect(photoRows).toHaveLength(2)
		await user.click(photoRows[1])
		const preview = screen.getByRole('region', { name: 'Vista previa' })
		expect(
			within(preview).getByRole('img', { name: 'Fotografía de postulación' }),
		).toBeTruthy()
		expect(store.run).not.toHaveBeenCalled()
		expect(runtime.snapshot?.state.executions[0]?.observed).toMatchObject({
			admitted: true,
			rejected: false,
		})
	})

	it('updates a pending reception in place when the same execution becomes accepted', async () => {
		const pending = pendingExecution('TA-TEST-1', 'T01')
		const accepted = execution('TA-TEST-1', 'T01')
		runtime.snapshot = snapshot({
			appliedRevision: appliedRevision('content_validation'),
			executions: [pending, accepted],
		})
		const user = userEvent.setup()
		renderAdmin('files')

		expect(
			screen.getAllByRole('button', { name: /^cv_ana\.pdf/ }),
		).toHaveLength(1)
		expect(screen.queryByText('En revisión')).toBeNull()
		await user.click(screen.getByRole('button', { name: 'cv_ana.pdf' }))
		const preview = screen.getByRole('region', { name: 'Vista previa' })
		expect(within(preview).getByText('Ana Torres')).toBeTruthy()
	})

	it('does not create file rows for rejected or failed uploads', () => {
		const rejected = execution('TA-TEST-REJECTED', 'T04')
		const failedBase = execution('TA-TEST-FAILED', 'T01')
		const failed: TaExecution = {
			...failedBase,
			observed: {
				...failedBase.observed,
				admitted: null,
				rejected: null,
				objectReference: null,
				technicalError: true,
				reason: null,
				handle: null,
				detail: 'El analizador no respondió.',
			},
		}
		runtime.snapshot = snapshot({
			appliedRevision: appliedRevision('content_validation'),
			executions: [rejected, failed],
		})
		renderAdmin('files')

		expect(screen.queryByRole('button', { name: /^cv\.pdf/ })).toBeNull()
		expect(screen.queryByRole('button', { name: /^cv_ana\.pdf/ })).toBeNull()
		expect(screen.queryByText('En revisión')).toBeNull()
	})

	it('keeps the selected preview across cancel and isolate and clears it when deleting the selected file', async () => {
		runtime.snapshot = snapshot({ appliedRevision: appliedRevision() })
		const user = userEvent.setup()
		renderAdmin('files')
		const preview = screen.getByRole('region', { name: 'Vista previa' })

		await user.click(screen.getByRole('button', { name: 'pagina.php' }))
		expect(within(preview).getByRole('alert')).toBeTruthy()
		openMenu('curriculum.pdf')
		await user.click(screen.getByRole('menuitem', { name: 'Aislar' }))
		expect(screen.getByRole('heading', { name: 'Aislar archivo' })).toBeTruthy()
		await user.click(screen.getByRole('button', { name: 'Cancelar' }))
		expect(within(preview).getByText('Fragmento del archivo')).toBeTruthy()

		openMenu('pagina.php')
		await user.click(screen.getByRole('menuitem', { name: 'Aislar' }))
		await user.click(screen.getByRole('button', { name: 'Aceptar' }))
		await waitFor(() => {
			expect(screen.getByText('Archivo aislado.')).toBeTruthy()
		})
		expect(screen.getByText('Aislado')).toBeTruthy()
		expect(within(preview).getByRole('alert')).toBeTruthy()
		expect(within(preview).getByText('Fragmento del archivo')).toBeTruthy()

		await user.click(screen.getByRole('button', { name: 'curriculum.pdf' }))
		expect(within(preview).getByText('Ana Torres')).toBeTruthy()
		openMenu('pagina.php')
		await user.click(screen.getByRole('menuitem', { name: 'Eliminar' }))
		await user.click(screen.getByRole('button', { name: 'Aceptar' }))
		await waitFor(() => {
			expect(screen.queryByText('pagina.php')).toBeNull()
		})
		expect(within(preview).getByText('Ana Torres')).toBeTruthy()

		openMenu('curriculum.pdf')
		await user.click(screen.getByRole('menuitem', { name: 'Eliminar' }))
		await user.click(screen.getByRole('button', { name: 'Aceptar' }))
		await waitFor(() => {
			expect(
				within(preview).getByText(
					'Selecciona un archivo para ver su contenido.',
				),
			).toBeTruthy()
		})
		expect(within(preview).queryByText('Ana Torres')).toBeNull()
		expect(screen.queryByRole('button', { name: 'curriculum.pdf' })).toBeNull()
	})

	it('opens the three-dot menu with exact options, supports keyboard and cancels safely', async () => {
		runtime.snapshot = snapshot({ appliedRevision: appliedRevision() })
		const user = userEvent.setup()
		renderAdmin('files')

		const trigger = screen.getByRole('button', {
			name: 'Acciones para curriculum.pdf',
		})
		trigger.focus()
		fireEvent.click(trigger)
		const menu = screen.getByRole('menu', {
			name: 'Acciones para curriculum.pdf',
		})
		expect(
			within(menu)
				.getAllByRole('menuitem')
				.map((item) => item.textContent),
		).toEqual(['Aislar', 'Eliminar'])
		fireEvent.keyDown(document, { key: 'Escape' })
		expect(screen.queryByRole('menu')).toBeNull()
		expect(trigger).toBe(document.activeElement)

		fireEvent.click(trigger)
		await user.click(screen.getByRole('menuitem', { name: 'Aislar' }))
		expect(screen.getByRole('heading', { name: 'Aislar archivo' })).toBeTruthy()
		expect(
			screen.getByText(
				'Si aíslas curriculum.pdf, dejará de estar disponible para tus compañeros mientras investigas si es malicioso. El archivo y su registro se conservarán.',
			),
		).toBeTruthy()
		expect(screen.getByRole('button', { name: 'Cancelar' })).toBeTruthy()
		expect(screen.getByRole('button', { name: 'Aceptar' })).toBeTruthy()
		await user.click(screen.getByRole('button', { name: 'Cancelar' }))
		expect(store.run).not.toHaveBeenCalled()
		expect(screen.getByText('curriculum.pdf')).toBeTruthy()
		expect(screen.queryByText('Archivo aislado.')).toBeNull()

		fireEvent.click(trigger)
		await user.click(screen.getByRole('menuitem', { name: 'Eliminar' }))
		expect(
			screen.getByRole('heading', { name: 'Eliminar archivo' }),
		).toBeTruthy()
		expect(
			screen.getByText(
				'Si eliminas curriculum.pdf, se quitará permanentemente de la plataforma. El archivo no se podrá recuperar. El registro de la eliminación se conservará.',
			),
		).toBeTruthy()
		fireEvent.keyDown(document, { key: 'Escape' })
		expect(store.run).not.toHaveBeenCalled()
		expect(screen.getByText('curriculum.pdf')).toBeTruthy()
	})

	it('isolates once after confirmation, shows the state and disables the repeated action', async () => {
		runtime.snapshot = snapshot({ appliedRevision: appliedRevision() })
		const user = userEvent.setup()
		renderAdmin('files')

		openMenu('pagina.php')
		await user.click(screen.getByRole('menuitem', { name: 'Aislar' }))
		await user.click(screen.getByRole('button', { name: 'Aceptar' }))
		await waitFor(() => {
			expect(screen.getByText('Archivo aislado.')).toBeTruthy()
		})
		expect(store.run).toHaveBeenCalledTimes(1)
		expect(store.run).toHaveBeenCalledWith({
			kind: 'isolate_document',
			documentId: 'LG02',
		})
		expect(screen.getByText('Aislado')).toBeTruthy()
		const menu = openMenu('pagina.php')
		expect(
			within(menu).getByRole('menuitem', { name: 'Aislar' }),
		).toHaveProperty('disabled', true)
		expect(
			within(menu).getByRole('menuitem', { name: 'Eliminar' }),
		).toHaveProperty('disabled', false)
	})

	it('deletes a file after confirmation, removes it from the list and logs the event', async () => {
		runtime.snapshot = snapshot({ appliedRevision: appliedRevision() })
		const user = userEvent.setup()
		const { rerender } = renderAdmin('files')

		openMenu('pagina.php')
		await user.click(screen.getByRole('menuitem', { name: 'Eliminar' }))
		await user.click(screen.getByRole('button', { name: 'Aceptar' }))
		await waitFor(() => {
			expect(screen.getByText('Archivo eliminado.')).toBeTruthy()
		})
		expect(store.run).toHaveBeenCalledWith({
			kind: 'delete_document',
			documentId: 'LG02',
		})
		expect(screen.queryByText('pagina.php')).toBeNull()

		openMenu('foto.jpg')
		await user.click(screen.getByRole('menuitem', { name: 'Aislar' }))
		await user.click(screen.getByRole('button', { name: 'Aceptar' }))
		await waitFor(() => {
			expect(screen.getByText('Archivo aislado.')).toBeTruthy()
		})

		rerender(
			<TalentoAndinoAdministracionWindow
				view="records"
				onViewChange={vi.fn()}
			/>,
		)
		const rows = screen.getAllByRole('listitem')
		expect(
			rows.some(
				(row) =>
					row.textContent?.includes('Archivo eliminado') &&
					row.textContent?.includes('pagina.php'),
			),
		).toBe(true)
		expect(
			rows.some(
				(row) =>
					row.textContent?.includes('Archivo aislado') &&
					row.textContent?.includes('foto.jpg'),
			),
		).toBe(true)
	})

	it('blocks double clicks, keeps read-only restrictions and reports failures', async () => {
		runtime.snapshot = snapshot({ appliedRevision: appliedRevision() })
		runtime.runGate = new Promise<void>((resolve) => {
			runtime.releaseRun = resolve
		})
		const user = userEvent.setup()
		renderAdmin('files')
		openMenu('pagina.php')
		await user.click(screen.getByRole('menuitem', { name: 'Aislar' }))
		const confirm = screen.getByRole('button', { name: 'Aceptar' })
		fireEvent.click(confirm)
		fireEvent.click(confirm)
		await waitFor(() => expect(store.run).toHaveBeenCalledTimes(1))
		runtime.releaseRun?.()
		await waitFor(() => {
			expect(screen.getByText('Archivo aislado.')).toBeTruthy()
		})
		expect(store.run).toHaveBeenCalledTimes(1)

		cleanup()
		store.run.mockClear()
		runtime.runGate = null
		runtime.releaseRun = null
		runtime.failNext = true
		runtime.snapshot = snapshot({ appliedRevision: appliedRevision() })
		renderAdmin('files')
		openMenu('foto.jpg')
		await user.click(screen.getByRole('menuitem', { name: 'Eliminar' }))
		await user.click(screen.getByRole('button', { name: 'Aceptar' }))
		await waitFor(() => {
			expect(
				screen.getByText('No se pudo eliminar el archivo. Inténtalo de nuevo.'),
			).toBeTruthy()
		})
		expect(screen.getByText('foto.jpg')).toBeTruthy()

		cleanup()
		runtime.canWrite = false
		runtime.failNext = false
		runtime.snapshot = snapshot({ appliedRevision: appliedRevision() })
		renderAdmin('files')
		expect(
			screen.getByRole('button', { name: 'Acciones para curriculum.pdf' }),
		).toHaveProperty('disabled', true)
		expect(screen.queryByText('Ver detalles')).toBeNull()
		await user.click(screen.getByRole('button', { name: 'curriculum.pdf' }))
		const preview = screen.getByRole('region', { name: 'Vista previa' })
		expect(within(preview).getByText('Ana Torres')).toBeTruthy()
	})

	it('renders Registros as a compact descending timeline with human dates and Spanish filters', () => {
		const stale = execution('TA-TEST-2', 'T01', {
			at: '2026-10-20T11:45:00+02:00',
			revisionId: 'R0',
			revisionNumber: 0,
			observed: {
				...execution('TA-TEST-2').observed,
				technicalError: true,
			},
		})
		runtime.snapshot = snapshot({
			appliedRevision: appliedRevision('content_validation', 'R1', 1),
			executions: [stale],
			documentState: {
				isolated: ['LG02'],
				deleted: ['LG03'],
				migrated: [],
			},
			documentEvents: [
				{
					id: 'TA-DOC-1',
					documentId: 'LG02',
					documentName: 'pagina.php',
					action: 'isolate',
					at: '2026-10-20T09:30:00Z',
				},
				{
					id: 'TA-DOC-2',
					documentId: 'LG03',
					documentName: 'foto.jpg',
					action: 'delete',
					at: '2026-10-20T10:30:00Z',
				},
			],
			amendments: [
				{
					id: 'TA-AMD-1',
					text: 'Sin fecha registrada.',
					at: '',
				},
			],
		})
		renderAdmin('records')

		expect(screen.getByRole('heading', { name: 'Registros' })).toBeTruthy()
		expect(
			screen.queryByRole('heading', { name: 'Registros del incidente' }),
		).toBeNull()
		expect(
			screen.queryByRole('heading', { name: 'Actividad de este intento' }),
		).toBeNull()
		expect(screen.getByText('Fecha y hora')).toBeTruthy()
		expect(screen.getByText('Qué ocurrió')).toBeTruthy()
		expect(screen.queryByLabelText('Revisión')).toBeNull()
		expect(screen.queryByText('Revisión probada')).toBeNull()
		expect(screen.queryByText('Revisión')).toBeNull()
		expect(screen.queryByText('Configuración inicial')).toBeNull()

		const rows = screen.getAllByRole('listitem')
		expect(rows[0]?.textContent).toContain('Archivo eliminado')
		expect(rows[0]?.textContent).toContain('foto.jpg')
		expect(rows[0]?.textContent).toContain('20 oct 2026, 05:30')
		expect(rows[0]?.textContent).not.toContain('TA-DOC-2')
		expect(rows[1]?.textContent).toContain('No se pudo procesar el documento')
		expect(rows[1]?.textContent).toContain('cv_ana.pdf')
		expect(rows[1]?.textContent).toContain('20 oct 2026, 04:45')
		expect(rows[1]?.textContent).toContain(
			'Este resultado corresponde a una comprobación anterior.',
		)
		expect(rows[1]?.textContent).not.toContain('TA-TEST-2')
		expect(rows[2]?.textContent).toContain('Archivo aislado')
		expect(rows[2]?.textContent).toContain('pagina.php')
		expect(rows.at(-1)?.textContent).toContain('Ampliación del diagnóstico')
		expect(rows.at(-1)?.textContent).toContain('Sin fecha')
		expect(screen.queryByText('Sin objeto')).toBeNull()
		expect(screen.queryByText('—')).toBeNull()
		expect(screen.queryByText('TA-LOG-ALARM')).toBeNull()

		const fileSelect = screen.getByLabelText('Archivo') as HTMLSelectElement
		const fileLabels = [...fileSelect.options].map(
			(option) => option.textContent,
		)
		expect(fileLabels).toEqual(
			expect.arrayContaining([
				'curriculum.pdf',
				'pagina.php',
				'foto.jpg',
				'cv_ana.pdf',
			]),
		)
		expect(fileLabels).not.toContain('LG01')

		const typeSelect = screen.getByLabelText(
			'Tipo de evento',
		) as HTMLSelectElement
		const typeLabels = [...typeSelect.options].map(
			(option) => option.textContent,
		)
		expect(typeLabels).toContain('Aislamiento de archivo')
		expect(typeLabels).toContain('Revisión de contenido')
		expect(typeLabels).not.toContain('isolate_document')
		expect(
			[...typeSelect.options].find(
				(option) => option.textContent === 'Aislamiento de archivo',
			)?.value,
		).toBe('isolate_document')

		fireEvent.change(typeSelect, {
			target: { value: 'isolate_document' },
		})
		const filteredRows = screen.getAllByRole('listitem')
		expect(filteredRows).toHaveLength(1)
		expect(filteredRows[0]?.textContent).toContain('Archivo aislado')

		fireEvent.change(typeSelect, { target: { value: 'all' } })
		fireEvent.change(fileSelect, { target: { value: 'LG01' } })
		const fileRows = screen.getAllByRole('listitem')
		expect(fileRows[0]?.textContent).toContain('Contenido revisado')
		expect(fileRows[1]?.textContent).toContain('Documento guardado')
		expect(fileRows[2]?.textContent).toContain('Documento recibido')

		fireEvent.change(typeSelect, {
			target: { value: 'isolate_document' },
		})
		expect(
			screen.getByText('No hay registros que coincidan con los filtros.'),
		).toBeTruthy()
	})

	it('shows content inspection summary and keeps raw log in closed Datos técnicos', async () => {
		runtime.snapshot = snapshot({
			appliedRevision: appliedRevision('content_validation', 'R1', 1),
		})
		const user = userEvent.setup()
		renderAdmin('records')
		const rows = screen.getAllByRole('listitem')
		const curriculumRow = rows.find(
			(row) =>
				row.textContent?.includes('Contenido revisado') &&
				row.textContent?.includes('curriculum.pdf'),
		)
		expect(curriculumRow).toBeTruthy()
		if (!curriculumRow) throw new Error('missing content inspection row')
		expect(curriculumRow.textContent).toContain(
			'Coincide con el formato declarado',
		)
		expect(curriculumRow.textContent).not.toContain('request=TA-R106')

		const toggle = within(curriculumRow).getByRole('button', {
			name: 'Ver detalles',
		})
		expect(toggle.getAttribute('aria-expanded')).toBe('false')
		await user.click(toggle)
		expect(toggle.getAttribute('aria-expanded')).toBe('true')

		const technicalSummary = within(curriculumRow).getByText('Datos técnicos')
		const technical = technicalSummary.closest('details')
		expect(technical?.open).toBe(false)
		expect(within(curriculumRow).queryByText('Revisión')).toBeNull()
		expect(within(curriculumRow).getByText('TA-LOG-R106')).toBeTruthy()
		expect(within(curriculumRow).getByText('TA-R106')).toBeTruthy()
		expect(within(curriculumRow).getByText('content_inspection')).toBeTruthy()
		expect(within(curriculumRow).getByText('2026-10-20T09:14:00Z')).toBeTruthy()
		expect(
			within(curriculumRow).getByText(/result=matches_declared_type/),
		).toBeTruthy()
		expect(within(curriculumRow).getByText(/request=TA-R106/)).toBeTruthy()

		fireEvent.click(technicalSummary)
		expect(technical?.open).toBe(true)

		const otherRow = rows.find(
			(row) =>
				row !== curriculumRow &&
				row.textContent?.includes('Documento guardado'),
		)
		expect(otherRow).toBeTruthy()
		if (!otherRow) throw new Error('missing other row')
		await user.click(
			within(otherRow).getByRole('button', { name: 'Ver detalles' }),
		)
		expect(within(otherRow).getByText('Datos técnicos')).toBeTruthy()
		expect(within(curriculumRow).queryByText('Datos técnicos')).toBeNull()
	})

	it('maps pending, accepted, rejected and failed uploads to human summaries', () => {
		const pending = pendingExecution('TA-TEST-PENDING', 'T01')
		const accepted = execution('TA-TEST-ACCEPTED', 'T01')
		const rejected = execution('TA-TEST-REJECTED', 'T04')
		const failedBase = execution('TA-TEST-FAILED', 'T01')
		const failed: TaExecution = {
			...failedBase,
			observed: {
				...failedBase.observed,
				admitted: null,
				rejected: null,
				objectReference: null,
				technicalError: true,
				reason: null,
				handle: null,
				detail: 'El analizador no respondió.',
			},
		}
		runtime.snapshot = snapshot({
			appliedRevision: appliedRevision('content_validation', 'R1', 1),
			executions: [pending, accepted, rejected, failed],
		})
		renderAdmin('records')
		const rows = screen.getAllByRole('listitem')
		const pendingRow = rows.find(
			(row) =>
				row.textContent?.includes('Documento recibido') &&
				row.textContent?.includes('cv_ana.pdf'),
		)
		expect(pendingRow?.textContent).toContain('En revisión')
		expect(
			rows.find(
				(row) =>
					row.textContent?.includes('Documento guardado') &&
					row.textContent?.includes('cv_ana.pdf'),
			),
		).toBeTruthy()
		const rejectedRow = rows.find(
			(row) =>
				row.textContent?.includes('Documento rechazado') &&
				row.textContent?.includes('cv.pdf'),
		)
		expect(rejectedRow?.textContent).toContain(
			'El contenido del archivo no cumple las reglas.',
		)
		const failedRow = rows.find(
			(row) =>
				row.textContent?.includes('No se pudo procesar el documento') &&
				row.textContent?.includes('cv_ana.pdf'),
		)
		expect(failedRow?.textContent).toContain('El analizador no respondió.')
	})

	it('keeps a stable order when two events share the exact timestamp', () => {
		runtime.snapshot = snapshot({
			appliedRevision: appliedRevision('content_validation', 'R1', 1),
			documentEvents: [
				{
					id: 'TA-DOC-A',
					documentId: 'LG02',
					documentName: 'pagina.php',
					action: 'isolate',
					at: '2026-10-20T10:30:00Z',
				},
				{
					id: 'TA-DOC-B',
					documentId: 'LG03',
					documentName: 'foto.jpg',
					action: 'delete',
					at: '2026-10-20T10:30:00Z',
				},
			],
		})
		renderAdmin('records')
		const rows = screen.getAllByRole('listitem')
		expect(rows[0]?.textContent).toContain('Archivo aislado')
		expect(rows[1]?.textContent).toContain('Archivo eliminado')
	})

	it('distinguishes saved and applied service changes and starts at the top', () => {
		runtime.snapshot = snapshot({
			appliedRevision: appliedRevision('content_validation', 'R1', 1),
			revisions: [
				{
					id: 'R1',
					number: 1,
					reception: 'content_validation',
					label: 'Recepción: Comprobar contenido antes de admitir',
					savedAt: '2026-12-18T07:00:00Z',
					appliedAt: '2026-12-18T07:05:00Z',
				},
			],
		})
		const view = renderAdmin('files')
		const filesPanel = screen.getByRole('region', { name: 'Archivos' })
		filesPanel.scrollTop = 240
		view.rerender(
			<TalentoAndinoAdministracionWindow
				view="records"
				onViewChange={vi.fn()}
			/>,
		)
		const recordsPanel = screen.getByRole('region', { name: 'Registros' })
		expect(recordsPanel.scrollTop).toBe(0)
		const rows = screen.getAllByRole('listitem')
		expect(rows[0]?.textContent).toContain('Cambios aplicados')
		expect(rows[0]?.textContent).toContain('18 dic 2026, 02:05')
		expect(rows[0]?.textContent).not.toContain('Recepción:')
		expect(rows[0]?.textContent).not.toContain('Revisión')
		expect(rows[1]?.textContent).toContain('Cambios guardados')
		expect(rows[1]?.textContent).toContain('18 dic 2026, 02:00')
		expect(rows[1]?.textContent).not.toContain('Recepción:')
		expect(rows[1]?.textContent).not.toContain('Revisión')
	})

	it('shows a legacy record without initial revision labels and preserves the original log', async () => {
		const legacyApplied: TaRevision = {
			id: 'R0',
			number: 0,
			policy: {
				validation: 'V2',
				size: 'L1',
				name: 'N1',
				storage: 'S1',
				delivery: 'D1',
				publication: 'P1',
			},
			inventory: [],
			label: 'Revisión inicial',
			savedAt: '2026-10-20T13:20:00Z',
			appliedAt: null,
		}
		const legacyRevision: TaRevision = {
			...legacyApplied,
			id: 'R1',
			number: 1,
			savedAt: '2026-10-20T13:30:00Z',
			appliedAt: '2026-10-20T13:35:00Z',
		}
		runtime.snapshot = snapshot({
			appliedRevision: legacyApplied,
			revisions: [legacyRevision],
		})
		const user = userEvent.setup()
		renderAdmin('records')

		expect(screen.getAllByText('Cambios guardados').length).toBeGreaterThan(0)
		expect(screen.getAllByText('Cambios aplicados').length).toBeGreaterThan(0)
		expect(screen.queryByText('Revisión inicial')).toBeNull()
		expect(screen.queryByText('Revisión probada')).toBeNull()
		expect(screen.queryByText('Revisión')).toBeNull()
		expect(screen.queryByLabelText('Revisión')).toBeNull()
		const rows = screen.getAllByRole('listitem')
		expect(
			rows.every((row) => !row.textContent?.includes('Revisión inicial')),
		).toBe(true)
		const record = rows.find(
			(row) =>
				row.textContent?.includes('Documento guardado') &&
				row.textContent?.includes('curriculum.pdf'),
		)
		expect(record).toBeTruthy()
		if (!record) throw new Error('missing legacy server record')
		await user.click(
			within(record).getByRole('button', { name: 'Ver detalles' }),
		)
		expect(within(record).queryByText('Revisión')).toBeNull()
		const technical = within(record).getByText('Datos técnicos')
		await user.click(technical)
		expect(
			within(record).getByText(/location=\/public\/uploads\/curriculum\.pdf/),
		).toBeTruthy()
		expect(
			within(record).getByText(/server_validation=not_performed/),
		).toBeTruthy()
	})
})
