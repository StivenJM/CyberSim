// @vitest-environment happy-dom

import {
	AL_FIXTURES_VERSION,
	AL_INITIAL_REVISION,
	AL_REVIEW_CONDITIONS,
	AL_REVIEW_VERSION,
	type AlFinalClosure,
	type AlReview,
	type AlReviewConditionResult,
	type AlRevision,
	alReviewConfigurationSignature,
	createAndeanLogixCaseState,
	emptyAndeanLogixWork,
} from '@cybersim/exercises'
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ActivityNote } from '../../src/visual/features/activity-registry/ActivityRegistryProvider'

type Snapshot = {
	state: ReturnType<typeof createAndeanLogixCaseState>
	work: ReturnType<typeof emptyAndeanLogixWork>
	revision: number
	storageError: string | null
	persistence?: {
		readonly status?: string
		readonly receipts?: readonly { readonly checkpoint: string }[]
		readonly finalReceipt?: {
			readonly id: string
			readonly contentHash: string
		} | null
	}
}

const runtime = vi.hoisted(() => ({
	snapshot: null as Snapshot | null,
	notes: [] as readonly ActivityNote[],
	canWrite: true,
	readOnly: false,
	confirmDelivery: vi.fn(),
	store: {
		run: vi.fn(async (..._args: unknown[]): Promise<unknown> => ({})),
		updateWork: vi.fn((patch: Record<string, unknown>) => {
			if (!runtime.snapshot) return
			runtime.snapshot = {
				...runtime.snapshot,
				work: { ...runtime.snapshot.work, ...patch },
			}
		}),
		confirmFinalReceipt: vi.fn(),
	},
}))

vi.mock(
	'../../src/visual/features/andeanlogix/hooks/useAndeanLogixCase',
	() => ({
		useAndeanLogixCase: () => {
			if (!runtime.snapshot) throw new Error('missing snapshot')
			return { ...runtime.snapshot, store: runtime.store }
		},
	}),
)

vi.mock(
	'../../src/visual/features/activity-registry/ActivityRegistryProvider',
	() => ({
		useOptionalActivityRegistry: () => ({
			notes: runtime.notes,
			canWrite: runtime.canWrite,
			readOnly: runtime.readOnly,
			confirmDelivery: runtime.confirmDelivery,
		}),
	}),
)

vi.mock('../../src/visual/features/andeanlogix/windowRequests', () => ({
	requestAlWindow: vi.fn(),
	requestAlLaunch: vi.fn(),
}))

import AndeanLogixPartida from '../../src/visual/features/andeanlogix/components/AndeanLogixPartida'

function makeSnapshot(overrides: Partial<Snapshot> = {}): Snapshot {
	return {
		state: createAndeanLogixCaseState(),
		work: emptyAndeanLogixWork(),
		revision: 1,
		storageError: null,
		...overrides,
	}
}

function makeReview(
	state: Snapshot['state'],
	statuses: readonly ['met' | 'not_met' | 'incident', string][],
	reviewId = 'review-1',
): AlReview {
	const conditions: AlReviewConditionResult[] = AL_REVIEW_CONDITIONS.map(
		(definition, index) => ({
			conditionId: definition.id,
			status: statuses[index]?.[0] ?? 'met',
			summary: statuses[index]?.[1] ?? 'Resumen.',
		}),
	)
	const incidents = conditions
		.filter((condition) => condition.status === 'incident')
		.map((condition) => ({
			conditionId: condition.conditionId,
			source: 'client' as const,
			detail: 'No se pudo comprobar esta condición por un fallo del simulador.',
		}))
	const savedRevisionId = state.savedRevision?.id ?? null
	return {
		reviewId,
		at: '2026-03-02T10:00:00Z',
		verifierVersion: AL_REVIEW_VERSION,
		dataVersion: AL_FIXTURES_VERSION,
		appliedRevisionId: state.appliedRevision.id,
		appliedRevisionNumber: state.appliedRevision.number,
		savedRevisionId,
		configurationSignature: alReviewConfigurationSignature(
			state.appliedRevision,
			savedRevisionId,
		),
		conditions,
		incidents,
		revision: state.reviews.length + 1,
	}
}

function renderPartida() {
	return render(
		<MemoryRouter>
			<AndeanLogixPartida />
		</MemoryRouter>,
	)
}

afterEach(() => {
	cleanup()
	runtime.snapshot = null
	runtime.notes = []
	runtime.canWrite = true
	runtime.readOnly = false
	vi.clearAllMocks()
})

describe('AndeanLogixPartida', () => {
	it('opens with five activities, literal texts and no old locks or intermediate forms', async () => {
		runtime.snapshot = makeSnapshot()
		const user = userEvent.setup()
		const { rerender } = renderPartida()

		expect(screen.getByRole('heading', { name: 'AndeanLogix' })).toBeTruthy()
		expect(
			screen.getByText(
				'AndeanLogix usa un panel interno para gestionar envíos y un portal público para seguirlos. Soporte encontró dos envíos cancelados que Operaciones no reconoce. Te encargaron investigar qué ocurrió y conservar el trabajo legítimo del servicio.',
			),
		).toBeTruthy()
		expect(screen.getByText('Recursos del caso')).toBeTruthy()
		expect(
			screen.getByText(
				'En el PC de AndeanLogix encontrarás Correo, el portal con el seguimiento, el panel y la configuración del servicio, y Visual Studio Code con el proyecto. El Inspector permite revisar operaciones simuladas. Las notas son opcionales.',
			),
		).toBeTruthy()
		const nav = screen.getByRole('navigation', {
			name: 'Actividades del expediente',
		})
		for (const name of [
			'Encargo',
			'Investigación',
			'Intervención',
			'Comprobación',
			'Entrega',
		])
			expect(within(nav).getByText(name)).toBeTruthy()
		expect(within(nav).getByText('Aviso sin consultar')).toBeTruthy()
		expect(within(nav).getByText('Sin diagnóstico registrado')).toBeTruthy()
		expect(within(nav).getByText('Decisión sin registrar')).toBeTruthy()
		expect(within(nav).getByText('Sin comprobar')).toBeTruthy()
		expect(within(nav).getByText('Trabajo abierto')).toBeTruthy()
		expect(screen.getByText('Actividad 1 de 5')).toBeTruthy()
		expect(
			screen.getByText(
				'Trabajo abierto · Puedes volver a cualquier actividad.',
			),
		).toBeTruthy()
		expect(screen.getByRole('button', { name: 'Abrir Correo' })).toBeTruthy()
		expect(screen.queryByRole('button', { name: 'Ir a la oficina' })).toBeNull()
		expect(screen.queryByText('Producto esperado')).toBeNull()
		expect(screen.queryByText(/requisitos/i)).toBeNull()

		await user.click(within(nav).getByRole('button', { name: /Investigación/ }))
		expect(
			screen.getByLabelText('Diagnóstico', { selector: 'textarea' }),
		).toBeTruthy()
		expect(screen.queryByText('Presentar diagnóstico')).toBeNull()
		expect(screen.queryByRole('button', { name: /No lo sé/ })).toBeNull()
		expect(
			within(nav)
				.getByRole('button', { name: /Investigación/ })
				.getAttribute('aria-current'),
		).toBe('step')

		// A remote/state change must not move the chosen activity.
		runtime.snapshot = makeSnapshot({
			state: { ...createAndeanLogixCaseState(), noticeRead: true },
		})
		rerender(
			<MemoryRouter>
				<AndeanLogixPartida />
			</MemoryRouter>,
		)
		expect(screen.getByRole('heading', { name: 'Investigación' })).toBeTruthy()

		await user.click(within(nav).getByRole('button', { name: /Intervención/ }))
		expect(
			screen.getByLabelText('Decisión de intervención', {
				selector: 'textarea',
			}),
		).toBeTruthy()
		expect(
			screen.getByText(
				'Puedes guardar y aplicar el cambio en Configuración del servicio, dentro del portal.',
			),
		).toBeTruthy()
		expect(screen.queryByText('Pasar a verificación')).toBeNull()
		expect(screen.queryByText('Conservar revisión inicial')).toBeNull()

		await user.click(within(nav).getByRole('button', { name: /Comprobación/ }))
		expect(screen.getByText('Condiciones de la intervención')).toBeTruthy()
		for (const definition of AL_REVIEW_CONDITIONS)
			expect(screen.getByText(definition.statement)).toBeTruthy()
		expect(screen.getAllByText('Sin comprobar')).toHaveLength(6)
		await user.click(
			screen.getByRole('button', { name: 'Comprobar intervención' }),
		)
		expect(runtime.store.run).toHaveBeenCalledWith({
			kind: 'run_intervention_review',
		})

		await user.click(within(nav).getByRole('button', { name: /Entrega/ }))
		expect(
			screen.getByLabelText('Informe final', { selector: 'textarea' }),
		).toBeTruthy()
		expect(
			screen.getByText(
				'Se guardarán tu diagnóstico, tu decisión, la versión en uso, tus comprobaciones y el informe. Después de entregar, el trabajo será de solo lectura.',
			),
		).toBeTruthy()
		expect(screen.getByText('Versión en uso: Versión inicial.')).toBeTruthy()
		expect(screen.queryByText('Presentar informe y cerrar')).toBeNull()
		expect(screen.queryByText(/Qué ocurrió según la evidencia/)).toBeNull()
	})

	it('shows five condition results, success, stale and incident states', async () => {
		const user = userEvent.setup()
		const state = createAndeanLogixCaseState()
		const review = makeReview(state, [
			['met', 'El servicio usa la revisión guardada.'],
			['met', 'El panel respetó los permisos comprobados.'],
			['met', 'El panel quedó disponible solo en la red de Operaciones.'],
			['met', 'Las operaciones autorizadas produjeron el resultado esperado.'],
			['met', 'El seguimiento público mostró el estado esperado.'],
		])
		runtime.snapshot = makeSnapshot({ state: { ...state, reviews: [review] } })
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Comprobación/ }))
		const region = screen.getByRole('region', {
			name: 'Resultados de la revisión',
		})
		expect(within(region).getAllByText('Cumple')).toHaveLength(5)
		expect(
			screen.getByText('Objetivo técnico de la intervención cumplido.'),
		).toBeTruthy()
		expect(
			within(
				screen.getByRole('navigation', {
					name: 'Actividades del expediente',
				}),
			).getByText('5 de 5 condiciones cumplen'),
		).toBeTruthy()

		cleanup()
		const savedState = {
			...state,
			savedRevision: {
				id: 'R1',
				number: 1,
				config: { ...AL_INITIAL_REVISION.config },
				label: 'Cambio guardado',
				savedAt: '2026-03-02T09:05:00Z',
				appliedAt: null,
			} satisfies AlRevision,
		}
		runtime.snapshot = makeSnapshot({
			state: { ...savedState, reviews: [review] },
		})
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Comprobación/ }))
		expect(
			screen.getByText(
				'La versión cambió. Vuelve a comprobar la intervención.',
			),
		).toBeTruthy()
		expect(screen.queryByText('Cumple')).toBeNull()

		cleanup()
		const incidentReview = makeReview(state, [
			['met', 'El servicio usa la revisión guardada.'],
			[
				'incident',
				'No se pudo comprobar esta condición por un fallo del simulador.',
			],
			['met', 'El panel quedó disponible solo en la red de Operaciones.'],
			['met', 'Las operaciones autorizadas produjeron el resultado esperado.'],
			['met', 'El seguimiento público mostró el estado esperado.'],
		])
		runtime.snapshot = makeSnapshot({
			state: { ...state, reviews: [incidentReview] },
		})
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Comprobación/ }))
		expect(
			screen.getAllByText(
				'No se pudo comprobar esta condición por un fallo del simulador.',
			).length,
		).toBeGreaterThan(0)
		expect(
			within(
				screen.getByRole('navigation', {
					name: 'Actividades del expediente',
				}),
			).getByText('Comprobación incompleta'),
		).toBeTruthy()
	})

	it('delivers a report, handles empty and failed submissions and pending confirmation', async () => {
		const user = userEvent.setup()
		runtime.snapshot = makeSnapshot()
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Entrega/ }))
		await user.click(screen.getByRole('button', { name: 'Entregar' }))
		expect(
			screen.getByText('Escribe el informe antes de entregar.'),
		).toBeTruthy()
		expect(runtime.store.run).not.toHaveBeenCalledWith(
			expect.objectContaining({ kind: 'submit_report' }),
		)

		runtime.snapshot = makeSnapshot({
			work: { ...emptyAndeanLogixWork(), reportDraft: 'Informe breve.' },
		})
		cleanup()
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Entrega/ }))
		await user.click(screen.getByRole('button', { name: 'Entregar' }))
		expect(runtime.store.run).toHaveBeenCalledWith({
			kind: 'submit_report',
			text: 'Informe breve.',
		})

		runtime.store.run.mockRejectedValueOnce(new Error('network'))
		cleanup()
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Entrega/ }))
		await user.click(screen.getByRole('button', { name: 'Entregar' }))
		expect(
			screen.getByText('No se pudo enviar la entrega. Tu trabajo se conserva.'),
		).toBeTruthy()

		cleanup()
		runtime.confirmDelivery.mockClear()
		const presentedState = {
			...createAndeanLogixCaseState(),
			artifactSubmitted: true,
			reportSubmitted: true,
		}
		runtime.snapshot = makeSnapshot({
			state: presentedState,
			work: {
				...emptyAndeanLogixWork(),
				reportDraft: 'Informe guardado.',
			},
			persistence: {
				status: 'synchronized',
				receipts: [{ checkpoint: 'report' }],
				finalReceipt: null,
			},
		})
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Entrega/ }))
		expect(
			screen.getByText(
				'Tu informe está guardado. Falta confirmar la recepción.',
			),
		).toBeTruthy()
		await user.click(
			screen.getByRole('button', { name: 'Reintentar confirmación' }),
		)
		expect(runtime.confirmDelivery).toHaveBeenCalledTimes(1)

		cleanup()
		runtime.snapshot = makeSnapshot({
			state: presentedState,
			work: {
				...emptyAndeanLogixWork(),
				reportDraft: 'Informe guardado.',
			},
			persistence: {
				status: 'synchronized',
				receipts: [{ checkpoint: 'report' }],
				finalReceipt: { id: 'delivery-1', contentHash: 'sha256:x' },
			},
		})
		renderPartida()
		expect(screen.getByText('Entrega recibida.')).toBeTruthy()
		expect(
			within(
				screen.getByRole('navigation', {
					name: 'Actividades del expediente',
				}),
			).getByText('Entrega recibida'),
		).toBeTruthy()
	})

	it('warns about a saved pending change and shows the applied version in use', async () => {
		const revision: AlRevision = {
			...AL_INITIAL_REVISION,
			id: 'R1',
			number: 1,
			label: 'Sesión y política del servicio',
			savedAt: '2026-03-02T09:05:00Z',
			appliedAt: '2026-03-02T09:06:00Z',
		}
		runtime.snapshot = makeSnapshot({
			state: {
				...createAndeanLogixCaseState(),
				appliedRevision: revision,
				revisions: [revision],
				savedRevision: {
					...revision,
					id: 'R2',
					number: 2,
					savedAt: '2026-03-02T09:08:00Z',
					appliedAt: null,
				},
			},
		})
		renderPartida()
		await userEvent
			.setup()
			.click(screen.getByRole('button', { name: /Entrega/ }))
		expect(screen.getByText('Versión en uso: Versión 1.')).toBeTruthy()
		expect(
			screen.getByText(
				'Tu último cambio está guardado. La entrega conservará la versión que usa el servicio.',
			),
		).toBeTruthy()
	})

	it('shows the preserved review for a presented attempt without running the engine again', async () => {
		const user = userEvent.setup()
		const state = createAndeanLogixCaseState()
		const review = makeReview(state, [
			['met', 'El servicio usa la revisión guardada.'],
			['met', 'El panel respetó los permisos comprobados.'],
			['met', 'El panel quedó disponible solo en la red de Operaciones.'],
			['met', 'Las operaciones autorizadas produjeron el resultado esperado.'],
			['met', 'El seguimiento público mostró el estado esperado.'],
		])
		const closure: AlFinalClosure = {
			revision: 2,
			report: 'Informe final.',
			diagnosis: '',
			decision: '',
			appliedRevision: state.appliedRevision,
			deliverables: emptyAndeanLogixWork().deliverables,
			executions: [],
			reviews: [review],
			verification: null,
			presentedAt: '2026-03-02T10:00:00Z',
			versions: {
				flow: 'andeanlogix-flow-2',
				review: AL_REVIEW_VERSION,
				fixtures: AL_FIXTURES_VERSION,
				verifier: 'andeanlogix-verifier-1',
			},
		}
		runtime.snapshot = makeSnapshot({
			state: {
				...state,
				artifactSubmitted: true,
				reportSubmitted: true,
				reviews: [review],
			},
			work: {
				...emptyAndeanLogixWork(),
				reportDraft: 'Informe final.',
				closure,
			},
		})
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Comprobación/ }))
		expect(screen.getAllByText('Cumple')).toHaveLength(5)
		expect(
			screen.getByRole('button', { name: 'Comprobar intervención' }),
		).toHaveProperty('disabled', true)
		expect(runtime.store.run).not.toHaveBeenCalled()
	})

	it('allows completing the report of a legacy frozen technical delivery', async () => {
		const user = userEvent.setup()
		runtime.snapshot = makeSnapshot({
			state: {
				...createAndeanLogixCaseState(),
				artifactSubmitted: true,
				reportSubmitted: false,
			},
			work: {
				...emptyAndeanLogixWork(),
				reportDraft: '',
			},
		})
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Entrega/ }))
		expect(
			screen.getByText(
				'La versión que entregaste se conserva. Puedes completar el informe final.',
			),
		).toBeTruthy()
		expect(
			screen.getByLabelText('Informe final', { selector: 'textarea' }),
		).not.toHaveProperty('disabled', true)
	})

	it('blocks duplicate review and delivery submissions while a request is in flight', async () => {
		const user = userEvent.setup()
		let releaseReview: () => void = () => {}
		runtime.store.run.mockImplementationOnce(
			() =>
				new Promise<unknown>((resolve) => {
					releaseReview = () => resolve({})
				}),
		)
		runtime.snapshot = makeSnapshot()
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Comprobación/ }))
		const checkButton = screen.getByRole('button', {
			name: 'Comprobar intervención',
		})
		fireEvent.click(checkButton)
		fireEvent.click(checkButton)
		expect(runtime.store.run).toHaveBeenCalledTimes(1)
		await act(async () => {
			releaseReview()
		})

		cleanup()
		runtime.store.run.mockClear()
		let releaseDelivery: () => void = () => {}
		runtime.store.run.mockImplementationOnce(
			() =>
				new Promise<unknown>((resolve) => {
					releaseDelivery = () => resolve({})
				}),
		)
		runtime.snapshot = makeSnapshot({
			work: { ...emptyAndeanLogixWork(), reportDraft: 'Informe breve.' },
		})
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Entrega/ }))
		const deliverButton = screen.getByRole('button', { name: 'Entregar' })
		fireEvent.click(deliverButton)
		fireEvent.click(deliverButton)
		expect(
			runtime.store.run.mock.calls.filter(
				([command]) => (command as { kind?: string }).kind === 'submit_report',
			),
		).toHaveLength(1)
		await act(async () => {
			releaseDelivery()
		})
	})

	it('reuses the simplified notes panel with Observaciones and Acciones only when notes exist', async () => {
		const user = userEvent.setup()
		const timestamp = '2026-03-02T10:00:00Z'
		const note = (
			id: string,
			title: string,
			text: string,
			noteType: 'observation' | 'action',
		): ActivityNote => ({
			id,
			attemptId: 'attempt-1',
			scopeKey: `scope:${id}`,
			title,
			state: 'active' as const,
			currentRevision: 1,
			createdAt: timestamp,
			updatedAt: timestamp,
			archivedAt: null,
			revisions: [
				{
					id: `revision-${id}`,
					noteId: id,
					revision: 1,
					text,
					noteType,
					resourceRefs: [],
					authorRole: 'student' as const,
					operationId: `operation-${id}`,
					clientCreatedAt: timestamp,
					createdAtServer: timestamp,
					previousRevision: null,
					context: {},
				},
			],
		})
		runtime.notes = [
			note(
				'n1',
				'Registro SH-299',
				'La petición no traía sesión.',
				'observation',
			),
			note(
				'n2',
				'Cambio de política',
				'Aplicar sesión y rol del servidor.',
				'action',
			),
		]
		runtime.snapshot = makeSnapshot()
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Investigación/ }))
		expect(screen.getByText('Adjuntar notas')).toBeTruthy()
		expect(screen.getByText('Observaciones')).toBeTruthy()
		expect(screen.getByText('Registro SH-299')).toBeTruthy()
		expect(screen.queryByText('Cambio de política')).toBeNull()

		await user.click(screen.getByRole('button', { name: /Intervención/ }))
		expect(screen.getByText('Acciones')).toBeTruthy()
		expect(screen.getByText('Cambio de política')).toBeTruthy()
	})
})
