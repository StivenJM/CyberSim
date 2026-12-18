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
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createTalentoAndinoStore } from '../../src/visual/features/talentoandino/state/caseProgress'

function memory() {
	const values = new Map<string, string>()
	return {
		getItem: (key: string) => values.get(key) ?? null,
		setItem: (key: string, value: string) => values.set(key, value),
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
			contentHash: 'hash-pending-flow',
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
import { TalentoAndinoPortalWindow } from '../../src/visual/features/talentoandino/components/TalentoAndinoPortalWindow'

function renderFlow(view: 'files' | 'records' = 'files') {
	return render(
		<>
			<TalentoAndinoPortalWindow />
			<TalentoAndinoAdministracionWindow view={view} onViewChange={vi.fn()} />
		</>,
	)
}

beforeEach(() => {
	sharedStore = createTalentoAndinoStore('test:shared-pending-flow', memory(), {
		requireServerConfirmation: false,
	})
})

afterEach(() => {
	cleanup()
	runtime.canWrite = true
	runtime.record.mockClear()
	vi.clearAllMocks()
})

describe('TalentoAndino pending portal receipt flow', () => {
	it('shows a pending portal receipt once in Archivos and Registros without enabling file actions', async () => {
		await sharedStore.run({
			kind: 'select_reception',
			reception: 'pending_review',
		})
		await sharedStore.run({ kind: 'save_revision' })
		await sharedStore.run({ kind: 'apply_revision' })
		const user = userEvent.setup()
		const view = renderFlow('files')

		await user.click(
			screen.getByRole('button', { name: 'Adjuntar hoja de vida' }),
		)
		const dialog = screen.getByRole('dialog', { name: 'Seleccionar archivo' })
		await user.click(
			within(dialog).getByRole('button', { name: /cv_ana\.pdf/ }),
		)
		await user.click(within(dialog).getByRole('button', { name: 'Abrir' }))
		await user.click(
			screen.getByRole('button', { name: 'Enviar hoja de vida' }),
		)
		await waitFor(() => {
			expect(
				screen.getByText('Documento recibido. Está en revisión.'),
			).toBeTruthy()
		})

		const snapshot = sharedStore.getSnapshot()
		expect(snapshot.state.executions).toHaveLength(1)
		expect(snapshot.state.executions[0]?.observed).toMatchObject({
			admitted: null,
			rejected: null,
			reason: 'pending_review',
		})
		expect(snapshot.state.executions[0]?.observed.handle).toBeTruthy()

		const files = screen.getByRole('region', { name: 'Archivos' })
		expect(
			within(files).getAllByRole('button', { name: /^cv_ana\.pdf/ }),
		).toHaveLength(1)
		expect(within(files).getByText('En revisión')).toBeTruthy()
		const menu = within(files).getByRole('button', {
			name: 'Acciones para cv_ana.pdf',
		})
		expect(menu).toHaveProperty('disabled', true)

		await user.click(
			within(files).getByRole('button', { name: /^cv_ana\.pdf/ }),
		)
		const preview = within(files).getByRole('region', {
			name: 'Vista previa',
		})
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
		expect(
			sharedStore.getSnapshot().state.executions[0]?.observed,
		).toMatchObject({
			admitted: null,
			rejected: null,
			reason: 'pending_review',
		})
		expect(sharedStore.getSnapshot().state.executions).toHaveLength(1)

		view.rerender(
			<>
				<TalentoAndinoPortalWindow />
				<TalentoAndinoAdministracionWindow
					view="records"
					onViewChange={vi.fn()}
				/>
			</>,
		)
		const records = screen.getByRole('region', { name: 'Registros' })
		const recordRow = within(records)
			.getAllByRole('listitem')
			.find(
				(row) =>
					row.textContent?.includes('Documento recibido') &&
					row.textContent?.includes('cv_ana.pdf'),
			)
		expect(recordRow?.textContent).toContain('En revisión')

		view.rerender(
			<>
				<TalentoAndinoPortalWindow />
				<TalentoAndinoAdministracionWindow
					view="files"
					onViewChange={vi.fn()}
				/>
			</>,
		)
		expect(
			within(screen.getByRole('region', { name: 'Archivos' })).getAllByRole(
				'button',
				{ name: /^cv_ana\.pdf/ },
			),
		).toHaveLength(1)
		expect(sharedStore.getSnapshot().state.executions).toHaveLength(1)
	})
})
