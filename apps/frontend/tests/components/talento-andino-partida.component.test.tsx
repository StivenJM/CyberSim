// @vitest-environment happy-dom

import {
	createTalentoAndinoCaseState,
	emptyTalentoAndinoCaseWork,
	TA_FIXTURES_VERSION,
	TA_FLOW_VERSION,
	TA_REVIEW_CONDITIONS,
	TA_REVIEW_VERSION,
	type TaFinalClosure,
	type TaReview,
	type TaReviewConditionResult,
	taReviewConfigurationSignature,
} from '@cybersim/exercises'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

type Snapshot = {
	state: ReturnType<typeof createTalentoAndinoCaseState>
	work: ReturnType<typeof emptyTalentoAndinoCaseWork>
	revision: number
	storageError: string | null
	persistence?: {
		readonly status: string
		readonly receipts: readonly { readonly checkpoint: string }[]
		readonly finalReceipt: {
			readonly id: string
			readonly contentHash: string
		} | null
	}
}

const runtime = vi.hoisted(() => ({
	snapshot: null as Snapshot | null,
	notes: [] as readonly unknown[],
	canWrite: true,
	readOnly: false,
	confirmDelivery: vi.fn(),
	store: {
		run: vi.fn(async (): Promise<unknown> => ({})),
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
	'../../src/visual/features/talentoandino/hooks/useTalentoAndinoCase',
	() => ({
		useTalentoAndinoCase: () => {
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

vi.mock('../../src/visual/features/talentoandino/windowRequests', () => ({
	requestTaWindow: vi.fn(),
	requestTaLaunch: vi.fn(),
}))

import TalentoAndinoPartida from '../../src/visual/features/talentoandino/components/TalentoAndinoPartida'

function makeSnapshot(overrides: Partial<Snapshot> = {}): Snapshot {
	return {
		state: createTalentoAndinoCaseState(),
		work: emptyTalentoAndinoCaseWork(),
		revision: 1,
		storageError: null,
		...overrides,
	}
}

function makeReview(
	state: Snapshot['state'],
	statuses: readonly ['met' | 'not_met' | 'incident', string][],
	reviewId = 'review-1',
): TaReview {
	const conditions: TaReviewConditionResult[] = TA_REVIEW_CONDITIONS.map(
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
		at: '2026-12-10T12:00:00.000Z',
		verifierVersion: TA_REVIEW_VERSION,
		dataVersion: TA_FIXTURES_VERSION,
		appliedRevisionId: state.appliedRevision.id,
		appliedRevisionNumber: state.appliedRevision.number,
		savedRevisionId,
		configurationSignature: taReviewConfigurationSignature(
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
			<TalentoAndinoPartida />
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

describe('TalentoAndinoPartida', () => {
	it('opens with five activities, literal states and no old requirement blocks or locks', async () => {
		runtime.snapshot = makeSnapshot()
		const user = userEvent.setup()
		const { rerender } = renderPartida()

		expect(
			screen.getByRole('heading', {
				name: 'TalentoAndino: archivos inesperados',
			}),
		).toBeTruthy()
		expect(
			screen.getByText(
				'TalentoAndino recibe hojas de vida y fotografías por su portal. Reclutamiento encontró una página inesperada y archivos que no reconoce. Te encargaron investigar qué ocurrió y proteger los documentos sin interrumpir las postulaciones.',
			),
		).toBeTruthy()
		expect(screen.getByText('Recursos del caso')).toBeTruthy()
		expect(
			screen.getByText(
				'En el PC de TalentoAndino encontrarás el aviso en Correo, los archivos y registros en el portal y el código del sevicio web de Talento Andino en Visual Studio Code.',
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
		expect(screen.queryByRole('button', { name: 'Abrir Correo' })).toBeNull()
		expect(screen.queryByRole('button', { name: 'Ir a la oficina' })).toBeNull()
		expect(screen.queryByText('Producto esperado')).toBeNull()

		await user.click(within(nav).getByRole('button', { name: /Comprobación/ }))
		expect(
			screen.getByText(
				'Pulsa Comprobar intervención para revisar la versión en uso.',
			),
		).toBeTruthy()
		expect(screen.getByText('Condiciones de la intervención')).toBeTruthy()
		for (const definition of TA_REVIEW_CONDITIONS)
			expect(screen.getByText(definition.statement)).toBeTruthy()
		expect(screen.getAllByText('Sin comprobar')).toHaveLength(6)
		await user.click(
			screen.getByRole('button', { name: 'Comprobar intervención' }),
		)
		expect(runtime.store.run).toHaveBeenCalledWith({
			kind: 'run_intervention_review',
		})

		await user.click(within(nav).getByRole('button', { name: /Investigación/ }))
		expect(
			screen.getByLabelText('Diagnóstico', { selector: 'textarea' }),
		).toBeTruthy()
		expect(screen.queryByText('Presentar diagnóstico')).toBeNull()
		expect(screen.queryByRole('button', { name: 'No lo sé' })).toBeNull()

		await user.click(within(nav).getByRole('button', { name: /Intervención/ }))
		expect(
			screen.getByLabelText('Decisión de intervención', {
				selector: 'textarea',
			}),
		).toBeTruthy()
		expect(
			screen.getByText(
				'Puedes cambiar las reglas en Visual Studio Code y revisar los archivos anteriores en el portal.',
			),
		).toBeTruthy()
		expect(screen.queryByText('Pasar a verificación')).toBeNull()

		runtime.snapshot = makeSnapshot({
			state: { ...createTalentoAndinoCaseState(), noticeRead: true },
			work: {
				...emptyTalentoAndinoCaseWork(),
				diagnosisDraft: 'Diagnóstico escrito.',
				decision: 'Decisión registrada.',
			},
		})
		rerender(
			<MemoryRouter>
				<TalentoAndinoPartida />
			</MemoryRouter>,
		)
		expect(screen.getByRole('heading', { name: 'Intervención' })).toBeTruthy()
		expect(
			within(
				screen.getByRole('navigation', { name: 'Actividades del expediente' }),
			).getByText('Diagnóstico guardado'),
		).toBeTruthy()
	})

	it('shows five condition results, success, stale and incident states', async () => {
		const user = userEvent.setup()
		const state = createTalentoAndinoCaseState()
		const met = makeReview(
			state,
			TA_REVIEW_CONDITIONS.map(
				(definition) => ['met', `Resumen de ${definition.id}.`] as const,
			),
		)
		runtime.snapshot = makeSnapshot({
			state: { ...state, reviews: [met] },
		})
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
		const partial = makeReview(
			state,
			[
				['met', 'El portal usa la revisión guardada.'],
				['not_met', 'Algún documento válido se perdió.'],
				['met', 'El servicio rechazó los archivos fuera de las reglas.'],
				[
					'met',
					'Los documentos quedaron disponibles solo cuando correspondía.',
				],
				['not_met', 'Quedaron archivos anteriores sin tratar.'],
			],
			'review-partial',
		)
		runtime.snapshot = makeSnapshot({
			state: { ...state, reviews: [partial] },
		})
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Comprobación/ }))
		expect(screen.getAllByText('No cumple')).toHaveLength(2)
		expect(
			within(
				screen.getByRole('navigation', {
					name: 'Actividades del expediente',
				}),
			).getByText('3 de 5 condiciones cumplen'),
		).toBeTruthy()

		cleanup()
		const savedState = {
			...state,
			savedRevision: {
				id: 'R1',
				number: 1,
				policy: {
					validation: 'V2' as const,
					size: 'L1' as const,
					name: 'N1' as const,
					storage: 'S1' as const,
					delivery: 'D1' as const,
					publication: 'P1' as const,
				},
				inventory: [],
				label: 'Revisión guardada',
				savedAt: '2026-12-10T12:00:00.000Z',
				appliedAt: null,
			},
		}
		runtime.snapshot = makeSnapshot({
			state: { ...savedState, reviews: [met] },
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
		const incidentReview = makeReview(
			state,
			[
				['met', 'El portal usa la revisión guardada.'],
				[
					'incident',
					'No se pudo comprobar esta condición por un fallo del simulador.',
				],
				['met', 'El servicio rechazó los archivos fuera de las reglas.'],
				[
					'met',
					'Los documentos quedaron disponibles solo cuando correspondía.',
				],
				['met', 'Se conservó el documento legítimo.'],
			],
			'review-incident',
		)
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

	it('delivers a report, handles empty and failed submissions, and keeps pending confirmation separate', async () => {
		const user = userEvent.setup()
		runtime.snapshot = makeSnapshot()
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Entrega/ }))
		expect(
			screen.getByText(
				'Se guardarán tu diagnóstico, tu decisión, la versión en uso, tus comprobaciones y el informe. Después de entregar, el trabajo será de solo lectura.',
			),
		).toBeTruthy()
		expect(screen.getByText('Versión en uso: Versión inicial.')).toBeTruthy()
		await user.click(screen.getByRole('button', { name: 'Entregar' }))
		expect(
			screen.getByText('Escribe el informe antes de entregar.'),
		).toBeTruthy()
		expect(runtime.store.run).not.toHaveBeenCalledWith(
			expect.objectContaining({ kind: 'submit_report' }),
		)

		runtime.snapshot = makeSnapshot({
			work: {
				...emptyTalentoAndinoCaseWork(),
				reportDraft: 'Informe breve.',
			},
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
			...createTalentoAndinoCaseState(),
			artifactSubmitted: true,
			reportSubmitted: true,
		}
		runtime.snapshot = makeSnapshot({
			state: presentedState,
			work: {
				...emptyTalentoAndinoCaseWork(),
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
				...emptyTalentoAndinoCaseWork(),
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
	})

	it('shows the preserved review for a presented attempt without running the engine again', async () => {
		const user = userEvent.setup()
		const state = createTalentoAndinoCaseState()
		const review = makeReview(
			state,
			TA_REVIEW_CONDITIONS.map(
				(definition) => ['met', `Resumen de ${definition.id}.`] as const,
			),
		)
		const closure: TaFinalClosure = {
			revision: 2,
			report: 'Informe final.',
			diagnosis: '',
			decision: '',
			appliedRevision: state.appliedRevision,
			deliverables: emptyTalentoAndinoCaseWork().deliverables,
			executions: [],
			reviews: [review],
			verification: null,
			presentedAt: '2026-12-10T12:00:00.000Z',
			versions: {
				flow: TA_FLOW_VERSION,
				review: TA_REVIEW_VERSION,
				fixtures: TA_FIXTURES_VERSION,
				verifier: 'talentoandino-verifier-2',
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
				...emptyTalentoAndinoCaseWork(),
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

	it('shows read-only and synchronization messages with their literal text', () => {
		runtime.readOnly = true
		runtime.snapshot = makeSnapshot({
			persistence: {
				status: 'offline',
				receipts: [],
				finalReceipt: null,
			},
		})
		renderPartida()
		expect(screen.getByText('Este intento está en solo lectura.')).toBeTruthy()
		expect(
			screen.getByText('Sin conexión. Tu trabajo se conserva en este equipo.'),
		).toBeTruthy()
		cleanup()
		runtime.readOnly = false
		runtime.snapshot = makeSnapshot({
			persistence: {
				status: 'error',
				receipts: [],
				finalReceipt: null,
			},
		})
		renderPartida()
		expect(
			screen.getByText(
				'No se pudo sincronizar tu trabajo. Revisa la conexión y vuelve a intentarlo.',
			),
		).toBeTruthy()
	})
})
