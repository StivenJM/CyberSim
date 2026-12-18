// @vitest-environment happy-dom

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
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
	createTalentoAndinoStore,
	currentTalentoAndinoReview,
} from '../../src/visual/features/talentoandino/state/caseProgress'

function memory() {
	const values = new Map<string, string>()
	return {
		getItem: (key: string) => values.get(key) ?? null,
		setItem: (key: string, value: string) => {
			values.set(key, value)
		},
	}
}

const runtime = vi.hoisted(() => ({
	canWrite: true,
	record: vi.fn(async (..._args: unknown[]) => undefined),
}))

vi.mock('../../src/visual/common/contexts', () => ({
	useEscenario: () => ({
		escenario: {
			id: 103,
			slug: 'talentoandino-cargas-seguras',
			revision: 1,
			contentHash: 'hash-route',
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
			notes: [],
			readOnly: false,
		}),
	}),
)

vi.mock('../../src/visual/features/activity-registry/annotationTarget', () => ({
	useAnnotationTarget: () => ({}),
}))

vi.mock('../../src/visual/features/talentoandino/activity', () => ({
	taAdministracionRef: () => ({ resourceId: 'administracion' }),
	taBlockRef: () => ({ resourceId: 'block' }),
	taExecutionRef: () => ({ resourceId: 'execution' }),
	taFileRef: () => ({ resourceId: 'file' }),
	taLogRef: () => ({ resourceId: 'log' }),
	taObjectRef: () => ({ resourceId: 'object' }),
	taPortalRef: () => ({ resourceId: 'portal' }),
	taRevisionRef: () => ({ resourceId: 'revision' }),
	taUploadRef: () => ({ resourceId: 'upload' }),
}))

let sharedStore: ReturnType<typeof createTalentoAndinoStore>

vi.mock(
	'../../src/visual/features/talentoandino/hooks/useTalentoAndinoCase',
	() => ({
		useTalentoAndinoCase: () => {
			const snapshot = useSyncExternalStore(
				sharedStore.subscribe,
				sharedStore.getSnapshot,
			)
			return { ...snapshot, store: sharedStore }
		},
	}),
)

import { TalentoAndinoAdministracionWindow } from '../../src/visual/features/talentoandino/components/TalentoAndinoAdministracionWindow'
import { TalentoAndinoDespliegueWindow } from '../../src/visual/features/talentoandino/components/TalentoAndinoDespliegueWindow'
import { TalentoAndinoPortalWindow } from '../../src/visual/features/talentoandino/components/TalentoAndinoPortalWindow'
import { TalentoAndinoVsCodeWindow } from '../../src/visual/features/talentoandino/components/TalentoAndinoVsCodeWindow'

beforeEach(() => {
	sharedStore = createTalentoAndinoStore('test:route', memory(), {
		requireServerConfirmation: false,
	})
})

afterEach(() => {
	cleanup()
	runtime.canWrite = true
	runtime.record.mockClear()
	vi.clearAllMocks()
})

async function openAndSendCv(user: ReturnType<typeof userEvent.setup>) {
	await user.click(
		screen.getByRole('button', { name: 'Adjuntar hoja de vida' }),
	)
	const dialog = screen.getByRole('dialog', { name: 'Seleccionar archivo' })
	await user.click(within(dialog).getByRole('button', { name: /cv_ana\.pdf/ }))
	await user.click(within(dialog).getByRole('button', { name: 'Abrir' }))
	await user.click(screen.getByRole('button', { name: 'Enviar hoja de vida' }))
}

async function deleteFile(
	user: ReturnType<typeof userEvent.setup>,
	name: string,
) {
	await user.click(
		screen.getByRole('button', { name: `Acciones para ${name}` }),
	)
	await user.click(screen.getByRole('menuitem', { name: 'Eliminar' }))
	await user.click(screen.getByRole('button', { name: 'Aceptar' }))
}

describe('TalentoAndino complete route through the desktop applications', () => {
	it('edits, saves, restarts, sends a valid CV, previews it, deletes incident files and verifies the current review', async () => {
		sharedStore.markNotice()
		const user = userEvent.setup()
		const view = render(
			<MemoryRouter>
				<TalentoAndinoVsCodeWindow />
			</MemoryRouter>,
		)
		await user.click(screen.getByRole('button', { name: 'documentos.py' }))
		await user.click(screen.getByRole('radio', { name: 'Opción 2' }))
		expect(screen.getByText('Hay cambios sin guardar.')).toBeTruthy()
		expect(sharedStore.getSnapshot().state.appliedRevision.id).toBe('R0')
		expect(sharedStore.getSnapshot().state.draft?.reception).toBe(
			'content_validation',
		)
		await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))
		await waitFor(() => {
			expect(
				screen.getByText(
					'Cambios guardados. Reinicia el servicio desde Despliegue para aplicarlos.',
				),
			).toBeTruthy()
		})
		expect(sharedStore.getSnapshot().state.savedRevision?.id).toBe('R1')
		expect(sharedStore.getSnapshot().state.appliedRevision.id).toBe('R0')

		view.rerender(<TalentoAndinoDespliegueWindow />)
		expect(
			screen.getByText('Hay cambios guardados pendientes de cargar.'),
		).toBeTruthy()
		await user.click(screen.getByRole('button', { name: 'Reiniciar' }))
		await waitFor(() => {
			expect(
				screen.getByText('El servicio ya usa los cambios guardados.'),
			).toBeTruthy()
		})
		expect(sharedStore.getSnapshot().state.appliedRevision).toMatchObject({
			id: 'R1',
			reception: 'content_validation',
		})
		expect(sharedStore.getSnapshot().state.savedRevision).toBeNull()

		view.rerender(<TalentoAndinoPortalWindow />)
		await openAndSendCv(user)
		await waitFor(() => {
			expect(screen.getByText('Hoja de vida recibida.')).toBeTruthy()
		})
		const upload = sharedStore.getSnapshot().state.executions[0]
		expect(upload).toMatchObject({
			revisionId: 'R1',
			observed: { admitted: true, rejected: false },
		})

		view.rerender(
			<TalentoAndinoAdministracionWindow view="files" onViewChange={vi.fn()} />,
		)
		const files = screen.getByRole('region', { name: 'Archivos' })
		expect(
			within(files).getByRole('button', { name: 'cv_ana.pdf' }),
		).toBeTruthy()
		expect(within(files).queryByText('En revisión')).toBeNull()
		expect(within(files).queryByText('Admitido')).toBeNull()
		await user.click(within(files).getByRole('button', { name: 'cv_ana.pdf' }))
		const preview = within(files).getByRole('region', { name: 'Vista previa' })
		expect(within(preview).getByText('Ana Torres')).toBeTruthy()
		expect(
			within(files).getByRole('button', { name: 'curriculum.pdf' }),
		).toBeTruthy()

		await deleteFile(user, 'pagina.php')
		await waitFor(() => {
			expect(screen.getByText('Archivo eliminado.')).toBeTruthy()
		})
		expect(screen.queryByText('pagina.php')).toBeNull()
		await deleteFile(user, 'foto.jpg')
		await waitFor(() => {
			expect(screen.queryByText('foto.jpg')).toBeNull()
		})
		expect(sharedStore.getSnapshot().state.documentState.deleted).toEqual([
			'LG02',
			'LG03',
		])
		expect(sharedStore.getSnapshot().state.documentState.deleted).not.toContain(
			'LG01',
		)
		expect(screen.getByRole('button', { name: 'curriculum.pdf' })).toBeTruthy()

		await sharedStore.run({ kind: 'run_intervention_review' })
		const review = currentTalentoAndinoReview(sharedStore.getSnapshot())
		expect(review?.incidents).toEqual([])
		expect(
			review?.conditions.every((condition) => condition.status === 'met'),
		).toBe(true)

		view.rerender(
			<TalentoAndinoAdministracionWindow
				view="records"
				onViewChange={vi.fn()}
			/>,
		)
		const records = screen.getByRole('region', { name: 'Registros' })
		for (const name of ['pagina.php', 'foto.jpg']) {
			expect(
				within(records)
					.getAllByRole('listitem')
					.some(
						(row) =>
							row.textContent?.includes('Archivo eliminado') &&
							row.textContent?.includes(name),
					),
			).toBe(true)
		}
	})

	it('keeps removal before deployment and presents it as a partial intervention in the store', async () => {
		sharedStore.markNotice()
		await sharedStore.run({ kind: 'delete_document', documentId: 'LG02' })
		await sharedStore.run({ kind: 'delete_document', documentId: 'LG03' })
		sharedStore.updateWork({
			diagnosisDraft: 'Retiré los archivos sospechosos antes de desplegar.',
			decision: 'Contengo el incidente antes de cambiar la recepción.',
		})
		await sharedStore.run({
			kind: 'submit_report',
			text: 'Intervención parcial presentada.',
		})
		const snapshot = sharedStore.getSnapshot()
		expect(snapshot.state.reportSubmitted).toBe(true)
		expect(snapshot.state.appliedRevision.id).toBe('R0')
		expect(snapshot.state.documentState.deleted).toEqual(['LG02', 'LG03'])
		expect(snapshot.work.closure?.report).toBe(
			'Intervención parcial presentada.',
		)
	})
})
