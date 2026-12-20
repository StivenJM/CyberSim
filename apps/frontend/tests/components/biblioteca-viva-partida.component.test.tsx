// @vitest-environment happy-dom

import {
	BV_REVIEW_CONDITIONS,
	BV_REVIEW_VERSION,
	BV_SIMPLIFIED_FIXTURES,
	type BvFinalClosure,
	type BvReview,
	type BvReviewConditionResult,
	bvReviewConfigurationSignature,
	createBibliotecaVivaCaseState,
	emptyBibliotecaVivaWork,
} from '@cybersim/exercises'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

type Snapshot = {
	state: ReturnType<typeof createBibliotecaVivaCaseState>
	work: ReturnType<typeof emptyBibliotecaVivaWork>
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
	'../../src/visual/features/bibliotecaviva/hooks/useBibliotecaVivaCase',
	() => ({
		useBibliotecaVivaCase: () => {
			if (!runtime.snapshot) throw new Error('missing snapshot')
			return { ...runtime.snapshot, store: runtime.store }
		},
	}),
)

vi.mock(
	'../../src/visual/features/bibliotecaviva/hooks/useBibliotecaVivaSeeds',
	() => ({
		useBibliotecaVivaSeeds: () => undefined,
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

vi.mock('../../src/visual/features/bibliotecaviva/windowRequests', () => ({
	requestBvWindow: vi.fn(),
	requestBvLaunch: vi.fn(),
}))

import BibliotecaVivaPartida from '../../src/visual/features/bibliotecaviva/components/BibliotecaVivaPartida'

function makeSnapshot(overrides: Partial<Snapshot> = {}): Snapshot {
	return {
		state: createBibliotecaVivaCaseState(),
		work: emptyBibliotecaVivaWork(),
		revision: 1,
		storageError: null,
		...overrides,
	}
}

function makeReview(
	state: Snapshot['state'],
	statuses: readonly ['met' | 'not_met' | 'incident', string][],
	reviewId = 'review-1',
): BvReview {
	const conditions: BvReviewConditionResult[] = BV_REVIEW_CONDITIONS.map(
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
		at: '2026-10-26T10:00:00-05:00',
		verifierVersion: BV_REVIEW_VERSION,
		dataVersion: BV_SIMPLIFIED_FIXTURES,
		appliedRevisionId: state.appliedRevision.id,
		appliedRevisionNumber: state.appliedRevision.number,
		savedRevisionId,
		configurationSignature: bvReviewConfigurationSignature(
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
			<BibliotecaVivaPartida />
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

describe('BibliotecaVivaPartida', () => {
	it('opens with five activities, literal states and no old requirement blocks or locks', async () => {
		runtime.snapshot = makeSnapshot()
		const user = userEvent.setup()
		const { rerender } = renderPartida()

		expect(screen.getByRole('heading', { name: 'BibliotecaViva' })).toBeTruthy()
		expect(
			screen.getByText(
				'BibliotecaViva es la plataforma de préstamos de una biblioteca universitaria. Los estudiantes la usan para consultar qué libros han pedido prestados y revisar su historial.',
			),
		).toBeTruthy()
		expect(
			screen.getByText(
				'Una estudiante informó que el buscador de su historial mostró también préstamos de otras personas.',
			),
		).toBeTruthy()
		expect(screen.getByText(/Formas parte del equipo técnico/)).toBeTruthy()
		expect(screen.getByText('Recursos del caso')).toBeTruthy()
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
		expect(
			screen.getByText(
				'El aviso inicial está en Correo. Puedes volver aquí en cualquier momento.',
			),
		).toBeTruthy()
		expect(screen.queryByRole('button', { name: 'Ir a la oficina' })).toBeNull()
		expect(screen.queryByText('Producto esperado')).toBeNull()
		expect(screen.queryByText(/requisitos/i)).toBeNull()

		await user.click(within(nav).getByRole('button', { name: /Comprobación/ }))
		expect(
			screen.getByText(
				'Revisa si el portal está usando el cambio guardado, si protege los préstamos ajenos y si las búsquedas habituales siguen funcionando.',
			),
		).toBeTruthy()
		expect(screen.getByText('Condiciones de la intervención')).toBeTruthy()
		expect(
			screen.getByText(
				'Pulsa Comprobar intervención para revisar el estado actual.',
			),
		).toBeTruthy()
		expect(screen.getByText('El portal usa los cambios guardados')).toBeTruthy()
		expect(screen.getAllByText('Sin comprobar')).toHaveLength(4)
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
		expect(screen.getByText('Notas de la intervención')).toBeTruthy()
		expect(
			screen.getByLabelText('Comentario adicional (opcional)', {
				selector: 'textarea',
			}),
		).toBeTruthy()
		expect(screen.queryByText('Pasar a verificación')).toBeNull()

		runtime.snapshot = makeSnapshot({
			state: { ...createBibliotecaVivaCaseState(), noticeRead: true },
			work: {
				...emptyBibliotecaVivaWork(),
				diagnosisDraft: 'Diagnóstico escrito.',
				decision: 'Decisión registrada.',
			},
		})
		rerender(
			<MemoryRouter>
				<BibliotecaVivaPartida />
			</MemoryRouter>,
		)
		expect(screen.getByRole('heading', { name: 'Intervención' })).toBeTruthy()
		expect(
			within(
				screen.getByRole('navigation', { name: 'Actividades del expediente' }),
			).getByText('Diagnóstico guardado'),
		).toBeTruthy()
	})

	it('shows the three condition results, success, stale and incident states', async () => {
		const user = userEvent.setup()
		const state = createBibliotecaVivaCaseState()
		const review = makeReview(state, [
			['met', 'El portal usa los cambios guardados.'],
			['met', 'La búsqueda respetó el historial de cada sesión comprobada.'],
			['met', 'Las búsquedas habituales devolvieron los préstamos esperados.'],
		])
		runtime.snapshot = makeSnapshot({
			state: { ...state, reviews: [review] },
		})
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Comprobación/ }))
		const region = screen.getByRole('region', {
			name: 'Resultados de la revisión',
		})
		expect(within(region).getAllByText('Cumple')).toHaveLength(3)
		expect(
			screen.getByText('Objetivo técnico de la intervención cumplido.'),
		).toBeTruthy()
		expect(
			within(
				screen.getByRole('navigation', {
					name: 'Actividades del expediente',
				}),
			).getByText('3 de 3 condiciones cumplen'),
		).toBeTruthy()

		cleanup()
		runtime.snapshot = makeSnapshot({
			state: { ...state, serviceStatus: 'stopped', reviews: [review] },
		})
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Comprobación/ }))
		expect(
			screen.getByRole('button', { name: 'Comprobar intervención' }),
		).toHaveProperty('disabled', true)
		expect(
			screen.getByText(
				'El servicio web está detenido. La comprobación no está disponible.',
			),
		).toBeTruthy()
		expect(
			screen.queryByText('Objetivo técnico de la intervención cumplido.'),
		).toBeNull()

		cleanup()
		const savedState = {
			...state,
			savedRevision: {
				id: 'R1',
				number: 1,
				config: { constructor: 'positional' as const },
				code: 'code',
				label: 'Separar la consulta y sus valores',
				savedAt: '2026-10-26T10:00:00-05:00',
				appliedAt: null,
			},
		}
		runtime.snapshot = makeSnapshot({
			state: { ...savedState, reviews: [review] },
		})
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Comprobación/ }))
		expect(
			screen.getByText(
				'Hay cambios desde la última comprobación. Vuelve a comprobar la intervención',
			),
		).toBeTruthy()
		expect(screen.queryByText('Cumple')).toBeNull()

		cleanup()
		const incidentReview = makeReview(state, [
			['met', 'El portal usa los cambios guardados.'],
			[
				'incident',
				'No se pudo comprobar esta condición por un fallo del simulador.',
			],
			['met', 'Las búsquedas habituales devolvieron los préstamos esperados.'],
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

	it('delivers a report, handles empty and failed submissions, and keeps pending confirmation separate', async () => {
		const user = userEvent.setup()
		runtime.snapshot = makeSnapshot()
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Entrega/ }))
		expect(
			screen.getByText(
				'Se guardarán tu diagnóstico, tu decisión, los cambios guardados, tus búsquedas y el informe. Después de entregar, el trabajo será de solo lectura.',
			),
		).toBeTruthy()
		expect(screen.queryByText(/Versión en uso|Última versión/)).toBeNull()
		await user.click(screen.getByRole('button', { name: 'Entregar' }))
		expect(
			screen.getByText('Escribe el informe antes de entregar.'),
		).toBeTruthy()
		expect(runtime.store.run).not.toHaveBeenCalledWith(
			expect.objectContaining({ kind: 'submit_report' }),
		)

		runtime.snapshot = makeSnapshot({
			work: {
				...emptyBibliotecaVivaWork(),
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
			...createBibliotecaVivaCaseState(),
			artifactSubmitted: true,
			reportSubmitted: true,
		}
		runtime.snapshot = makeSnapshot({
			state: presentedState,
			work: {
				...emptyBibliotecaVivaWork(),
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
				...emptyBibliotecaVivaWork(),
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
		const state = createBibliotecaVivaCaseState()
		const review = makeReview(state, [
			['met', 'El portal usa los cambios guardados.'],
			['met', 'La búsqueda respetó el historial de cada sesión comprobada.'],
			['met', 'Las búsquedas habituales devolvieron los préstamos esperados.'],
		])
		const closure: BvFinalClosure = {
			revision: 2,
			report: 'Informe final.',
			diagnosis: '',
			decision: '',
			appliedRevision: state.appliedRevision,
			deliverables: emptyBibliotecaVivaWork().deliverables,
			executions: [],
			reviews: [review],
			verification: null,
			presentedAt: '2026-10-26T10:00:00-05:00',
			versions: {
				flow: 'bibliotecaviva-flow-2',
				review: BV_REVIEW_VERSION,
				fixtures: BV_SIMPLIFIED_FIXTURES,
				verifier: 'bibliotecaviva-simple-verifier-1',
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
				...emptyBibliotecaVivaWork(),
				reportDraft: 'Informe final.',
				closure,
			},
		})
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Comprobación/ }))
		expect(screen.getAllByText('Cumple')).toHaveLength(3)
		expect(
			screen.getByRole('button', { name: 'Comprobar intervención' }),
		).toHaveProperty('disabled', true)
		expect(runtime.store.run).not.toHaveBeenCalled()
	})
})
