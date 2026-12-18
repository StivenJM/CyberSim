// @vitest-environment happy-dom

import {
	createTalentoAndinoCaseState,
	emptyTalentoAndinoCaseWork,
	runTalentoAndinoUpload,
	TA_INITIAL_REVISION,
	TA_LIMITS,
	type TaExecution,
	type TaReceptionStrategy,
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
	throwNext: false,
	forceTechnical: false,
	forceReview: false,
	forceRejected: null as 'rejected_type' | 'rejected_size' | null,
	runGate: null as Promise<void> | null,
	releaseRun: null as (() => void) | null,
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
	taPortalRef: () => ({ resourceId: 'portal' }),
}))

const store = {
	run: vi.fn(async (command: Record<string, unknown>) => {
		if (runtime.runGate) await runtime.runGate
		if (runtime.throwNext) {
			runtime.throwNext = false
			throw new Error('No se pudo registrar la carga.')
		}
		const current = runtime.snapshot
		if (!current) throw new Error('missing snapshot')
		if (command.kind === 'run_portal_operation') {
			const fixtureId = String(command.fixtureId)
			const observed = runTalentoAndinoUpload({
				revision: current.state.appliedRevision,
				fixtureId,
				origin: 'form',
			})
			const nextObserved = runtime.forceRejected
				? {
						...observed,
						admitted: false,
						rejected: true,
						reason: runtime.forceRejected,
					}
				: runtime.forceTechnical
					? { ...observed, technicalError: true }
					: runtime.forceReview
						? {
								...observed,
								admitted: null,
								rejected: null,
								technicalError: false,
							}
						: observed
			const execution: TaExecution = {
				id: `TA-TEST-${current.state.executions.length + 1}`,
				at: '2026-12-17T12:00:00.000Z',
				origin: 'student',
				operation: 'upload_form',
				fixtureId,
				field: observed.field,
				actor: 'candidato-1',
				channel: null,
				revisionId: current.state.appliedRevision.id,
				revisionNumber: current.state.appliedRevision.number,
				inventoryVersion: 'inventario-inicial',
				expected: 'unknown',
				expectedText: '',
				observed: nextObserved,
				interpretation: '',
				cannotInterpret: true,
			}
			runtime.snapshot = {
				...current,
				state: {
					...current.state,
					executions: [...current.state.executions, execution],
				},
			}
			runtime.forceTechnical = false
			runtime.forceReview = false
			runtime.forceRejected = null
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

function appliedRevision(
	reception: TaReceptionStrategy = 'content_validation',
) {
	return {
		...TA_INITIAL_REVISION,
		id: 'R1',
		number: 1,
		reception,
		label: taReceptionRevisionLabel(reception),
		savedAt: '2026-12-10T12:00:00.000Z',
		appliedAt: '2026-12-10T12:05:00.000Z',
	}
}

function snapshot(
	overrides: Partial<Snapshot['state']> = {},
	persistence?: Snapshot['persistence'],
): Snapshot {
	return {
		state: { ...createTalentoAndinoCaseState(), ...overrides },
		work: emptyTalentoAndinoCaseWork(),
		revision: 1,
		storageError: null,
		...(persistence ? { persistence } : {}),
	}
}

function renderPortal() {
	return render(<TalentoAndinoPortalWindow />)
}

function dialog() {
	return screen.getByRole('dialog', { name: 'Seleccionar archivo' })
}

function fileRow(name: string) {
	return within(dialog()).getByRole('button', {
		name: new RegExp(name.replace('.', '\\.')),
	})
}

async function openAndChoose(
	user: ReturnType<typeof userEvent.setup>,
	trigger: string,
	fileName: string,
) {
	await user.click(screen.getByRole('button', { name: trigger }))
	await user.click(fileRow(fileName))
	await user.click(within(dialog()).getByRole('button', { name: 'Abrir' }))
}

afterEach(() => {
	cleanup()
	runtime.snapshot = null
	runtime.canWrite = true
	runtime.throwNext = false
	runtime.forceTechnical = false
	runtime.forceReview = false
	runtime.forceRejected = null
	runtime.runGate = null
	runtime.releaseRun = null
	vi.clearAllMocks()
})

describe('TalentoAndinoPortalWindow', () => {
	it('opens with the single application form and no file catalog', () => {
		runtime.snapshot = snapshot()
		renderPortal()

		expect(screen.getByText('TalentoAndino')).toBeTruthy()
		expect(
			screen.getByRole('heading', {
				name: 'Postula a Asistente de Operaciones',
			}),
		).toBeTruthy()
		expect(
			screen.getByText(
				'Adjunta tu hoja de vida para que el equipo de Reclutamiento pueda revisarla.',
			),
		).toBeTruthy()
		expect(
			screen.getByRole('form', { name: 'Formulario de postulación' }),
		).toBeTruthy()
		expect(screen.getByRole('heading', { name: 'Hoja de vida' })).toBeTruthy()
		expect(screen.getByText('PDF · Hasta 5 MiB')).toBeTruthy()
		expect(
			screen.getByRole('button', { name: 'Adjuntar hoja de vida' }),
		).toBeTruthy()
		expect(
			screen.getByRole('button', { name: 'Enviar hoja de vida' }),
		).toHaveProperty('disabled', true)
		expect(
			screen
				.getByRole('button', { name: 'Añadir fotografía (opcional)' })
				.getAttribute('aria-expanded'),
		).toBe('false')
		expect(screen.queryByText('JPG · Hasta 2 MiB')).toBeNull()
		expect(
			screen.queryByRole('button', { name: 'Adjuntar fotografía' }),
		).toBeNull()
		expect(screen.queryByText('cv_ana.pdf')).toBeNull()
		expect(screen.queryByText('foto.jpg')).toBeNull()
		expect(screen.queryByText('Portal TalentoAndino')).toBeNull()
		expect(screen.queryByRole('navigation')).toBeNull()
		expect(screen.queryByText('Documentos de postulación')).toBeNull()
		expect(
			screen.queryByText(
				/Configuración inicial|Versión inicial|Revisión inicial|Versión en uso/,
			),
		).toBeNull()
		expect(TA_LIMITS.cv).toBe(5 * 1024 * 1024)
		expect(TA_LIMITS.photo).toBe(2 * 1024 * 1024)
	})

	it('opens the simulated file selector and only attaches the file after Abrir', async () => {
		runtime.snapshot = snapshot()
		const user = userEvent.setup()
		renderPortal()

		await user.click(
			screen.getByRole('button', { name: 'Adjuntar hoja de vida' }),
		)
		const openDialog = dialog()
		expect(within(openDialog).getByText('Seleccionar archivo')).toBeTruthy()
		expect(
			within(openDialog).getAllByText('Documentos').length,
		).toBeGreaterThan(0)
		expect(
			within(openDialog).getByRole('button', { name: /cv_ana\.pdf/ }),
		).toBeTruthy()
		expect(within(openDialog).getByText('Documento PDF')).toBeTruthy()
		expect(within(openDialog).getByText('250 KB')).toBeTruthy()
		expect(
			within(openDialog).queryByRole('button', { name: /foto\.jpg/ }),
		).toBeNull()
		expect(
			within(openDialog).getByRole('button', { name: 'Abrir' }),
		).toHaveProperty('disabled', true)
		expect(store.run).not.toHaveBeenCalled()

		await user.click(fileRow('cv_ana.pdf'))
		expect(fileRow('cv_ana.pdf').getAttribute('aria-pressed')).toBe('true')
		expect(
			within(openDialog).getByRole('button', { name: 'Abrir' }),
		).toHaveProperty('disabled', false)
		await user.click(within(openDialog).getByRole('button', { name: 'Abrir' }))

		expect(screen.queryByRole('dialog')).toBeNull()
		expect(screen.getByText('cv_ana.pdf')).toBeTruthy()
		expect(screen.getByText('250 KB')).toBeTruthy()
		expect(screen.getByRole('button', { name: 'Cambiar archivo' })).toBeTruthy()
		expect(
			screen.getByRole('button', { name: 'Enviar hoja de vida' }),
		).toHaveProperty('disabled', false)
		expect(store.run).not.toHaveBeenCalled()
	})

	it('supports keyboard selection, cancel, Escape and focus return while preserving the previous attachment', async () => {
		runtime.snapshot = snapshot()
		const user = userEvent.setup()
		renderPortal()

		await user.click(
			screen.getByRole('button', { name: 'Adjuntar hoja de vida' }),
		)
		fireEvent.keyDown(fileRow('cv_ana.pdf'), { key: 'Enter' })
		expect(fileRow('cv_ana.pdf').getAttribute('aria-pressed')).toBe('true')
		expect(
			within(dialog()).getByRole('button', { name: 'Abrir' }),
		).toHaveProperty('disabled', false)
		await user.click(within(dialog()).getByRole('button', { name: 'Cancelar' }))
		expect(screen.queryByText('cv_ana.pdf')).toBeNull()
		expect(screen.getByRole('button', { name: 'Adjuntar hoja de vida' })).toBe(
			document.activeElement,
		)

		await user.click(
			screen.getByRole('button', { name: 'Adjuntar hoja de vida' }),
		)
		await user.click(fileRow('cv_ana.pdf'))
		await user.click(within(dialog()).getByRole('button', { name: 'Abrir' }))
		expect(screen.getByText('cv_ana.pdf')).toBeTruthy()

		await user.click(screen.getByRole('button', { name: 'Cambiar archivo' }))
		expect(fileRow('cv_ana.pdf').getAttribute('aria-pressed')).toBe('true')
		fireEvent.keyDown(dialog(), { key: 'Escape' })
		await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
		expect(screen.getByText('cv_ana.pdf')).toBeTruthy()
		await waitFor(() =>
			expect(screen.getByRole('button', { name: 'Cambiar archivo' })).toBe(
				document.activeElement,
			),
		)

		await user.click(screen.getByRole('button', { name: 'Cambiar archivo' }))
		await user.click(within(dialog()).getByRole('button', { name: 'Cerrar' }))
		expect(screen.getByText('cv_ana.pdf')).toBeTruthy()
		expect(store.run).not.toHaveBeenCalled()
	})

	it('sends a valid CV alone, keeps photo optional and registers each confirmed upload once', async () => {
		runtime.snapshot = snapshot({ appliedRevision: appliedRevision() })
		const user = userEvent.setup()
		renderPortal()

		await openAndChoose(user, 'Adjuntar hoja de vida', 'cv_ana.pdf')
		await user.click(
			screen.getByRole('button', { name: 'Enviar hoja de vida' }),
		)
		await waitFor(() => {
			expect(screen.getByText('Hoja de vida recibida.')).toBeTruthy()
		})
		expect(store.run).toHaveBeenCalledTimes(1)
		expect(store.run).toHaveBeenCalledWith({
			kind: 'run_portal_operation',
			operation: 'upload_form',
			fixtureId: 'T01',
			reference: null,
			actor: 'candidato-1',
			channel: null,
		})
		expect(screen.getByText('PDF · Hasta 5 MiB')).toBeTruthy()
		expect(screen.queryByText('JPG · Hasta 2 MiB')).toBeNull()

		await user.click(
			screen.getByRole('button', { name: 'Añadir fotografía (opcional)' }),
		)
		expect(screen.getByText('JPG · Hasta 2 MiB')).toBeTruthy()
		expect(
			screen.getByRole('button', { name: 'Enviar fotografía' }),
		).toHaveProperty('disabled', true)
		await openAndChoose(user, 'Adjuntar fotografía', 'foto.jpg')
		expect(screen.getByText('125 KB')).toBeTruthy()
		await user.click(screen.getByRole('button', { name: 'Enviar fotografía' }))
		await waitFor(() => {
			expect(screen.getByText('Fotografía recibida.')).toBeTruthy()
		})
		expect(screen.getByText('Hoja de vida recibida.')).toBeTruthy()
		expect(store.run).toHaveBeenCalledTimes(2)
		expect(store.run).toHaveBeenLastCalledWith({
			kind: 'run_portal_operation',
			operation: 'upload_form',
			fixtureId: 'T02',
			reference: null,
			actor: 'candidato-1',
			channel: null,
		})
		expect(runtime.snapshot?.state.executions).toHaveLength(2)
	})

	it('shows format, size, review and technical failures without claiming reception', async () => {
		runtime.snapshot = snapshot({ appliedRevision: appliedRevision() })
		const user = userEvent.setup()
		renderPortal()
		await openAndChoose(user, 'Adjuntar hoja de vida', 'cv_ana.pdf')

		runtime.forceRejected = 'rejected_type'
		await user.click(
			screen.getByRole('button', { name: 'Enviar hoja de vida' }),
		)
		await waitFor(() => {
			expect(
				screen.getByText(
					'No se pudo enviar el documento. Elige un archivo con el formato admitido para el campo.',
				),
			).toBeTruthy()
		})
		expect(screen.queryByText('Hoja de vida recibida.')).toBeNull()
		expect(screen.getByText('cv_ana.pdf')).toBeTruthy()

		runtime.forceRejected = 'rejected_size'
		await user.click(
			screen.getByRole('button', { name: 'Enviar hoja de vida' }),
		)
		await waitFor(() => {
			expect(
				screen.getByText('El archivo supera el tamaño máximo permitido.'),
			).toBeTruthy()
		})

		runtime.forceReview = true
		await user.click(
			screen.getByRole('button', { name: 'Enviar hoja de vida' }),
		)
		await waitFor(() => {
			expect(
				screen.getByText('Documento recibido. Está en revisión.'),
			).toBeTruthy()
		})
		expect(screen.queryByText('Hoja de vida recibida.')).toBeNull()

		runtime.throwNext = true
		await user.click(
			screen.getByRole('button', { name: 'Enviar hoja de vida' }),
		)
		await waitFor(() => {
			expect(
				screen.getByText('No pudimos procesar el envío. Inténtalo de nuevo.'),
			).toBeTruthy()
		})
		expect(screen.getByText('cv_ana.pdf')).toBeTruthy()
		await user.click(
			screen.getByRole('button', { name: 'Enviar hoja de vida' }),
		)
		await waitFor(() => {
			expect(screen.getByText('Hoja de vida recibida.')).toBeTruthy()
		})
	})

	it('blocks simultaneous submissions, retries and keeps read-only attempts locked', async () => {
		runtime.snapshot = snapshot({ appliedRevision: appliedRevision() })
		runtime.runGate = new Promise<void>((resolve) => {
			runtime.releaseRun = resolve
		})
		const user = userEvent.setup()
		renderPortal()
		await openAndChoose(user, 'Adjuntar hoja de vida', 'cv_ana.pdf')
		const send = screen.getByRole('button', { name: 'Enviar hoja de vida' })
		fireEvent.click(send)
		await waitFor(() => expect(store.run).toHaveBeenCalledTimes(1))
		fireEvent.click(send)
		expect(store.run).toHaveBeenCalledTimes(1)
		expect(screen.getByText('Enviando documento…')).toBeTruthy()
		runtime.releaseRun?.()
		await waitFor(() => {
			expect(screen.getByText('Hoja de vida recibida.')).toBeTruthy()
		})

		cleanup()
		runtime.runGate = null
		runtime.releaseRun = null
		runtime.snapshot = snapshot()
		runtime.canWrite = false
		renderPortal()
		expect(screen.getByText('Este intento es de solo lectura.')).toBeTruthy()
		expect(
			screen.getByRole('button', { name: 'Adjuntar hoja de vida' }),
		).toHaveProperty('disabled', true)
		expect(
			screen.getByRole('button', { name: 'Enviar hoja de vida' }),
		).toHaveProperty('disabled', true)
	})

	it('shows pending review instead of receipt when the applied reception leaves uploads waiting', async () => {
		runtime.snapshot = snapshot({
			appliedRevision: appliedRevision('pending_review'),
		})
		const user = userEvent.setup()
		renderPortal()
		await openAndChoose(user, 'Adjuntar hoja de vida', 'cv_ana.pdf')
		await user.click(
			screen.getByRole('button', { name: 'Enviar hoja de vida' }),
		)
		await waitFor(() => {
			expect(
				screen.getByText('Documento recibido. Está en revisión.'),
			).toBeTruthy()
		})
		expect(screen.queryByText('Hoja de vida recibida.')).toBeNull()
		expect(runtime.snapshot?.state.executions.at(-1)?.observed).toMatchObject({
			admitted: null,
			rejected: null,
			reason: 'pending_review',
		})
	})

	it('reflects temporary unavailability and blocks sending while the service is stopped', () => {
		runtime.snapshot = snapshot({ serviceStatus: 'stopped' })
		renderPortal()

		expect(
			screen.getByText(
				'El servicio web está temporalmente indisponible. Vuelve a intentarlo cuando se inicie.',
			),
		).toBeTruthy()
		expect(
			screen.getByRole('button', { name: 'Adjuntar hoja de vida' }),
		).toHaveProperty('disabled', true)
		expect(
			screen.getByRole('button', { name: 'Enviar hoja de vida' }),
		).toHaveProperty('disabled', true)
	})

	it('does not show a pending synchronization as received until it synchronizes', async () => {
		runtime.snapshot = snapshot(
			{ appliedRevision: appliedRevision() },
			{ status: 'pending' },
		)
		const user = userEvent.setup()
		const view = renderPortal()
		await openAndChoose(user, 'Adjuntar hoja de vida', 'cv_ana.pdf')
		await user.click(
			screen.getByRole('button', { name: 'Enviar hoja de vida' }),
		)
		await waitFor(() => {
			expect(screen.getByText('Enviando documento…')).toBeTruthy()
		})
		expect(screen.queryByText('Hoja de vida recibida.')).toBeNull()

		runtime.snapshot = {
			...(runtime.snapshot as Snapshot),
			persistence: { status: 'synchronized' },
		}
		view.rerender(<TalentoAndinoPortalWindow />)
		await waitFor(() => {
			expect(screen.getByText('Hoja de vida recibida.')).toBeTruthy()
		})
	})
})
