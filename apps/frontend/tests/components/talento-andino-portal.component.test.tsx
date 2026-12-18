// @vitest-environment happy-dom

import {
	createTalentoAndinoCaseState,
	emptyTalentoAndinoCaseWork,
	TA_INITIAL_REVISION,
	TA_POLICY_INITIAL,
	type TaPolicy,
	type TaRevision,
} from '@cybersim/exercises'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

type Snapshot = {
	state: ReturnType<typeof createTalentoAndinoCaseState>
	work: ReturnType<typeof emptyTalentoAndinoCaseWork>
}

const REFERENCE: TaPolicy = {
	validation: 'V2',
	size: 'L1',
	name: 'N1',
	storage: 'S1',
	delivery: 'D1',
	publication: 'P1',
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
	taExecutionRef: () => ({ resourceId: 'execution' }),
	taLogRef: () => ({ resourceId: 'log' }),
	taObjectRef: () => ({ resourceId: 'object' }),
	taPortalRef: () => ({ resourceId: 'portal' }),
	taRevisionRef: () => ({ resourceId: 'revision' }),
	taUploadRef: () => ({ resourceId: 'upload' }),
}))

const store = {
	run: vi.fn(async (command: Record<string, unknown>) => {
		const current = runtime.snapshot
		if (!current) throw new Error('missing snapshot')
		if (command.kind === 'apply_revision' && current.state.savedRevision) {
			const applied = {
				...current.state.savedRevision,
				appliedAt: '2026-12-10T12:05:00.000Z',
			}
			runtime.snapshot = {
				...current,
				state: {
					...current.state,
					savedRevision: null,
					appliedRevision: applied,
					revisions: current.state.revisions.map((entry) =>
						entry.id === applied.id ? applied : entry,
					),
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

import { TalentoAndinoPortalWindow } from '../../src/visual/features/talentoandino/components/TalentoAndinoPortalWindow'

function snapshot(overrides: Partial<Snapshot['state']> = {}): Snapshot {
	return {
		state: { ...createTalentoAndinoCaseState(), ...overrides },
		work: emptyTalentoAndinoCaseWork(),
	}
}

function savedRevision(
	id = 'R1',
	policy: TaPolicy = REFERENCE,
	inventory: TaRevision['inventory'] = [],
): TaRevision {
	return {
		id,
		number: Number(id.slice(1)),
		policy,
		inventory,
		label: 'Revisión guardada',
		savedAt: '2026-12-10T12:00:00.000Z',
		appliedAt: null,
	}
}

function renderPortal(
	view: 'applications' | 'files' | 'records' | 'checks' | 'service',
	onViewChange = vi.fn(),
) {
	return render(
		<MemoryRouter>
			<TalentoAndinoPortalWindow view={view} onViewChange={onViewChange} />
		</MemoryRouter>,
	)
}

afterEach(() => {
	cleanup()
	runtime.snapshot = null
	runtime.canWrite = true
	vi.clearAllMocks()
})

describe('TalentoAndinoPortalWindow', () => {
	it('keeps the portal tabs with Pruebas del portal and the application contract without host file input', async () => {
		runtime.snapshot = snapshot()
		const user = userEvent.setup()
		const onViewChange = vi.fn()
		const { container } = renderPortal('applications', onViewChange)
		for (const name of [
			'Postulaciones',
			'Archivos',
			'Registros',
			'Pruebas del portal',
			'Servicio',
		])
			expect(screen.getByRole('button', { name })).toBeTruthy()
		expect(screen.queryByRole('button', { name: 'Comprobaciones' })).toBeNull()
		expect(screen.getAllByText('Hoja de vida').length).toBeGreaterThan(0)
		expect(screen.getAllByText('Fotografía').length).toBeGreaterThan(0)
		expect(screen.getByText('Solo PDF o JPG · máximo 5 MiB')).toBeTruthy()
		expect(screen.getByText('Solo PDF o JPG · máximo 2 MiB')).toBeTruthy()
		expect(container.querySelector('input[type="file"]')).toBeNull()

		await user.click(screen.getByRole('button', { name: 'Enviar archivo' }))
		expect(store.run).toHaveBeenCalledWith({
			kind: 'run_portal_operation',
			operation: 'upload_form',
			fixtureId: 'T01',
			reference: null,
			actor: 'candidato-1',
			channel: null,
		})
		await user.click(screen.getByRole('button', { name: 'Archivos' }))
		expect(onViewChange).toHaveBeenCalledWith('files')
	})

	it('uses the full saved-pending draft base for inventory preparation and labels the effective state', async () => {
		const saved = savedRevision('R1', REFERENCE, ['quarantine:LG02'])
		runtime.snapshot = snapshot({
			appliedRevision: TA_INITIAL_REVISION,
			savedRevision: saved,
			revisions: [saved],
		})
		const user = userEvent.setup()
		renderPortal('files')
		expect(screen.getAllByText('Ver detalles').length).toBeGreaterThan(0)
		expect(screen.getAllByText('Clasificar').length).toBeGreaterThan(0)
		expect(screen.getAllByText('Preparar aislamiento').length).toBeGreaterThan(
			0,
		)
		expect(screen.getAllByText('Preparar traslado').length).toBeGreaterThan(0)
		expect(screen.getByText('Aislamiento preparado')).toBeTruthy()
		await user.click(
			screen.getByRole('button', { name: 'Quitar del borrador' }),
		)
		expect(store.run).toHaveBeenCalledWith({
			kind: 'toggle_inventory',
			action: 'quarantine:LG02',
		})
		await user.click(
			screen.getAllByRole('button', { name: 'Ver detalles' })[1] as HTMLElement,
		)
		expect(screen.getAllByText(/Procedencia:/).length).toBeGreaterThan(0)
		expect(screen.getAllByText(/Metadatos:/).length).toBeGreaterThan(0)

		cleanup()
		runtime.snapshot = snapshot({
			appliedRevision: savedRevision('R1', REFERENCE, [
				'quarantine:LG02',
				'migrate:LG01',
			]),
		})
		renderPortal('files')
		expect(screen.getAllByText('Aislado').length).toBeGreaterThan(0)
		expect(screen.getAllByText('Trasladado').length).toBeGreaterThan(0)
	})

	it('applies from Servicio with the same command, disables with a draft pending and shows the version of the rules in use', async () => {
		const saved = savedRevision('R1', REFERENCE, [])
		runtime.snapshot = snapshot({
			appliedRevision: TA_INITIAL_REVISION,
			savedRevision: saved,
			revisions: [saved],
		})
		const user = userEvent.setup()
		renderPortal('service')
		expect(
			screen.getByText('Reglas e inventario en uso: Versión inicial.'),
		).toBeTruthy()
		await user.click(screen.getByRole('button', { name: 'Aplicar cambios' }))
		expect(store.run).toHaveBeenCalledWith({ kind: 'apply_revision' })
		expect(
			screen.getByText('El servicio ya está usando Versión 1.'),
		).toBeTruthy()
		expect(
			runtime.record.mock.calls.filter(
				([event]) => event === 'revision.applied',
			),
		).toHaveLength(1)

		cleanup()
		runtime.record.mockClear()
		runtime.snapshot = snapshot({
			appliedRevision: TA_INITIAL_REVISION,
			savedRevision: saved,
			revisions: [saved],
			draft: {
				policy: { ...TA_POLICY_INITIAL, validation: 'V2' },
				inventory: [],
				updatedAt: '2026-12-10T12:00:00.000Z',
			},
		})
		renderPortal('service')
		expect(
			screen.getByRole('button', { name: 'Aplicar cambios' }),
		).toHaveProperty('disabled', true)
		expect(
			screen.getAllByText('Hay cambios sin guardar.').length,
		).toBeGreaterThan(0)
		await user.click(screen.getByRole('button', { name: 'Descartar borrador' }))
		expect(store.run).toHaveBeenCalledWith({ kind: 'discard_draft' })
	})

	it('keeps portal operations without expectation, selection or interpretation forms', async () => {
		runtime.snapshot = snapshot()
		const user = userEvent.setup()
		renderPortal('checks')
		expect(
			screen.getByRole('heading', { name: 'Pruebas del portal' }),
		).toBeTruthy()
		expect(screen.queryByText('Resultado esperado')).toBeNull()
		expect(screen.queryByText('Guardar comprobación')).toBeNull()
		expect(screen.queryByText('Incluir en la entrega técnica')).toBeNull()
		expect(screen.queryByText(/Declarar omisión/)).toBeNull()
		expect(screen.getByText('Comprobar una operación')).toBeTruthy()
		expect(screen.getByText('Comprobar durante el análisis')).toBeTruthy()
		await user.click(screen.getByRole('button', { name: 'Ejecutar' }))
		expect(store.run).toHaveBeenCalledWith({
			kind: 'run_portal_operation',
			operation: 'upload_form',
			fixtureId: 'T01',
			reference: null,
			actor: 'candidato-1',
			channel: null,
		})
	})
})
