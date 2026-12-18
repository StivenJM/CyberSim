// @vitest-environment happy-dom

import {
	createTalentoAndinoCaseState,
	emptyTalentoAndinoCaseWork,
	TA_POLICY_INITIAL,
	type TaPolicy,
	type TaRevision,
} from '@cybersim/exercises'
import { cleanup, render, screen, within } from '@testing-library/react'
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

const store = {
	run: vi.fn(async (command: Record<string, unknown>) => {
		const current = runtime.snapshot
		if (!current) throw new Error('missing snapshot')
		const state = current.state
		if (command.kind === 'select_draft') {
			runtime.snapshot = {
				...current,
				state: {
					...state,
					draft: {
						policy: command.policy as TaPolicy,
						inventory: command.inventory as TaRevision['inventory'],
						updatedAt: '2026-12-10T12:00:00.000Z',
					},
				},
			}
		} else if (command.kind === 'save_revision') {
			const draft = state.draft
			if (!draft) throw new Error('No hay cambios para guardar.')
			const number =
				Math.max(
					state.appliedRevision.number,
					...state.revisions.map((entry) => entry.number),
				) + 1
			const saved: TaRevision = {
				id: `R${number}`,
				number,
				policy: draft.policy,
				inventory: draft.inventory,
				label: 'Revisión guardada',
				savedAt: '2026-12-10T12:01:00.000Z',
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
		} else if (command.kind === 'apply_revision') {
			const saved = state.savedRevision
			if (!saved) throw new Error('No hay una revisión guardada para aplicar.')
			const applied = {
				...saved,
				appliedAt: '2026-12-10T12:02:00.000Z',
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
			runtime.snapshot = {
				...current,
				state: { ...state, draft: null },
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

import { TalentoAndinoVsCodeWindow } from '../../src/visual/features/talentoandino/components/TalentoAndinoVsCodeWindow'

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
		savedAt: '2026-12-10T11:00:00.000Z',
		appliedAt: null,
	}
}

function renderEditor() {
	return render(
		<MemoryRouter>
			<TalentoAndinoVsCodeWindow />
		</MemoryRouter>,
	)
}

async function openPolicy(
	user: ReturnType<typeof userEvent.setup>,
	name: string,
) {
	await user.click(screen.getByRole('button', { name: new RegExp(name) }))
}

afterEach(() => {
	cleanup()
	runtime.snapshot = null
	runtime.canWrite = true
	vi.clearAllMocks()
})

describe('TalentoAndinoVsCodeWindow', () => {
	it('edits policy without a sealed diagnosis and preserves the saved-pending base fields and inventory', async () => {
		runtime.snapshot = snapshot({
			sealedDiagnosis: null,
			appliedRevision: {
				...snapshot().state.appliedRevision,
			},
			savedRevision: savedRevision('R1', REFERENCE, ['quarantine:LG02']),
			revisions: [savedRevision('R1', REFERENCE, ['quarantine:LG02'])],
		})
		const user = userEvent.setup()
		renderEditor()
		expect(screen.getByText(/# Servicio de documentos/)).toBeTruthy()

		await openPolicy(user, 'recepcion\\.policy')
		expect(
			screen.getByRole('heading', { name: 'Recepción de documentos' }),
		).toBeTruthy()
		expect(screen.getByText('Versión 1')).toBeTruthy()
		expect(
			screen.getByText(
				'Cambio guardado. El servicio sigue usando Versión inicial.',
			),
		).toBeTruthy()
		expect(screen.getByText('Validación del archivo')).toBeTruthy()
		expect(screen.getByText('Tamaño')).toBeTruthy()
		expect(screen.getByText('Disponibilidad durante el análisis')).toBeTruthy()

		await user.click(screen.getByRole('radio', { name: /Extensión y tipo/ }))
		expect(store.run).toHaveBeenCalledWith({
			kind: 'select_draft',
			policy: { ...REFERENCE, validation: 'V1' },
			inventory: ['quarantine:LG02'],
		})
		expect(screen.getByText('Hay cambios sin guardar.')).toBeTruthy()
	})

	it('shows the group headings and one comparison control only with real differences', async () => {
		runtime.snapshot = snapshot({
			appliedRevision: {
				...snapshot().state.appliedRevision,
			},
		})
		const user = userEvent.setup()
		renderEditor()
		await openPolicy(user, 'almacenamiento\\.policy')
		expect(screen.getByRole('heading', { name: 'Almacenamiento' })).toBeTruthy()
		expect(screen.getByText('Nombre del archivo guardado')).toBeTruthy()
		expect(screen.getByText('Ubicación de los archivos')).toBeTruthy()
		expect(screen.queryByRole('button', { name: 'Ver cambios' })).toBeNull()

		await user.click(
			screen.getByRole('radio', { name: /Almacenamiento privado/ }),
		)
		const actions = screen.getByText('Guardar cambios').closest('div')
		expect(actions).toBeTruthy()
		if (actions) {
			expect(
				within(actions).getAllByRole('button', { name: 'Ver cambios' }),
			).toHaveLength(1)
		}
		await user.click(screen.getByRole('button', { name: 'Ver cambios' }))
		expect(
			screen.getAllByRole('button', { name: 'Volver al código' }),
		).toHaveLength(1)
		expect(
			screen.getAllByText(/ubicacion = privada_fuera_del_sitio/).length,
		).toBeGreaterThan(0)
	})

	it('saves and applies once with literal statuses and error messages', async () => {
		const saved = savedRevision('R1', REFERENCE, [])
		runtime.snapshot = snapshot({
			appliedRevision: {
				...snapshot().state.appliedRevision,
			},
			savedRevision: saved,
			revisions: [saved],
		})
		const user = userEvent.setup()
		renderEditor()
		await openPolicy(user, 'recepcion\\.policy')
		await user.click(screen.getByRole('button', { name: 'Aplicar cambios' }))
		expect(runtime.snapshot?.state.appliedRevision.id).toBe('R1')
		expect(
			screen.getByText('El servicio ya está usando Versión 1.'),
		).toBeTruthy()
		expect(
			runtime.record.mock.calls.filter(
				([event]) => event === 'revision.applied',
			),
		).toHaveLength(1)
		expect(
			runtime.record.mock.calls.filter(([event]) => event === 'change.applied'),
		).toHaveLength(1)

		cleanup()
		runtime.record.mockClear()
		runtime.snapshot = snapshot({
			draft: {
				policy: { ...TA_POLICY_INITIAL, validation: 'V2' },
				inventory: [],
				updatedAt: '2026-12-10T12:00:00.000Z',
			},
		})
		store.run.mockRejectedValueOnce(new Error('save failed'))
		renderEditor()
		await openPolicy(user, 'recepcion\\.policy')
		expect(screen.getByText('Hay cambios sin guardar.')).toBeTruthy()
		expect(
			screen.getByRole('button', { name: 'Aplicar cambios' }),
		).toHaveProperty('disabled', true)
		await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))
		expect(screen.getByText('No se pudieron guardar los cambios.')).toBeTruthy()

		cleanup()
		runtime.snapshot = snapshot({
			savedRevision: saved,
			revisions: [saved],
		})
		store.run.mockRejectedValueOnce(new Error('apply failed'))
		renderEditor()
		await openPolicy(user, 'recepcion\\.policy')
		await user.click(screen.getByRole('button', { name: 'Aplicar cambios' }))
		expect(
			screen.getByText(
				'No se pudo aplicar el cambio. El servicio sigue usando Versión inicial.',
			),
		).toBeTruthy()
	})

	it('keeps frozen deliveries read-only and shows the literal notice', async () => {
		runtime.snapshot = snapshot({
			artifactSubmitted: true,
			reportSubmitted: true,
		})
		const user = userEvent.setup()
		renderEditor()
		await openPolicy(user, 'entrega\\.policy')
		expect(
			screen.getByRole('heading', { name: 'Descarga de documentos' }),
		).toBeTruthy()
		expect(screen.getByText('Acceso a la descarga')).toBeTruthy()
		expect(screen.getByText('Esta entrega es de solo lectura.')).toBeTruthy()
		expect(
			screen.getByRole('radio', { name: /Entrega por registro/ }),
		).toHaveProperty('disabled', true)
		expect(screen.queryByRole('button', { name: 'Guardar cambios' })).toBeNull()
		expect(screen.queryByRole('button', { name: 'Aplicar cambios' })).toBeNull()
	})
})
