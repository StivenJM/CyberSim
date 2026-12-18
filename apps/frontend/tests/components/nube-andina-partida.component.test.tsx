// @vitest-environment happy-dom

import {
	createNubeAndinaCaseState,
	emptyNubeAndinaWork,
	ND_FIXTURES_VERSION,
	ND_INITIAL_REVISION,
	ND_REVIEW_CONDITIONS,
	ND_REVIEW_INCIDENT_SUMMARY,
	ND_REVIEW_VERSION,
	type NdFinalClosure,
	type NdReview,
	type NdReviewConditionResult,
	ndReviewConfigurationSignature,
} from '@cybersim/exercises'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

type Snapshot = {
	state: ReturnType<typeof createNubeAndinaCaseState>
	work: ReturnType<typeof emptyNubeAndinaWork>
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
		markNoticeShown: vi.fn(),
		confirmFinalReceipt: vi.fn(),
	},
}))

vi.mock('../../src/visual/features/nubeandina/hooks/useNubeAndinaCase', () => ({
	useNubeAndinaCase: () => {
		if (!runtime.snapshot) throw new Error('missing snapshot')
		return { ...runtime.snapshot, store: runtime.store }
	},
}))

vi.mock(
	'../../src/visual/features/nubeandina/hooks/useNubeAndinaSeeds',
	() => ({
		useNubeAndinaSeeds: () => undefined,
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

vi.mock('../../src/visual/features/nubeandina/windowRequests', () => ({
	requestNdWindow: vi.fn(),
	requestNdLaunch: vi.fn(),
}))

import NubeAndinaPartida from '../../src/visual/features/nubeandina/components/NubeAndinaPartida'

function makeSnapshot(overrides: Partial<Snapshot> = {}): Snapshot {
	return {
		state: createNubeAndinaCaseState(),
		work: emptyNubeAndinaWork(),
		revision: 1,
		storageError: null,
		...overrides,
	}
}

function makeReview(
	state: Snapshot['state'],
	statuses: readonly ['met' | 'not_met' | 'incident', string?][],
	reviewId = 'review-1',
): NdReview {
	const conditions: NdReviewConditionResult[] = ND_REVIEW_CONDITIONS.map(
		(definition, index) => ({
			conditionId: definition.id,
			status: statuses[index]?.[0] ?? 'met',
			summary:
				statuses[index]?.[0] === 'incident'
					? ND_REVIEW_INCIDENT_SUMMARY
					: (statuses[index]?.[1] ?? 'Resumen.'),
		}),
	)
	const incidents = conditions
		.filter((condition) => condition.status === 'incident')
		.map((condition) => ({
			conditionId: condition.conditionId,
			source: 'client' as const,
			detail: ND_REVIEW_INCIDENT_SUMMARY,
		}))
	const savedRevisionId = state.savedRevision?.id ?? null
	return {
		reviewId,
		at: '2026-10-20T10:00:00.000Z',
		verifierVersion: ND_REVIEW_VERSION,
		dataVersion: ND_FIXTURES_VERSION,
		appliedRevisionId: state.appliedRevision.id,
		appliedRevisionNumber: state.appliedRevision.number,
		savedRevisionId,
		configurationSignature: ndReviewConfigurationSignature(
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
			<NubeAndinaPartida />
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

describe('NubeAndinaPartida', () => {
	it('opens with five activities, literal states and no old requirement blocks or locks', async () => {
		runtime.snapshot = makeSnapshot()
		const user = userEvent.setup()
		const { rerender } = renderPartida()

		expect(screen.getByRole('heading', { name: 'NubeAndina' })).toBeTruthy()
		expect(
			screen.getByText(
				'NubeAndina permite guardar y retomar espacios de trabajo con filtros, plantillas y preferencias. Operaciones observó reinicios y cambios de permisos que no reconoce. Te encargaron investigar el comportamiento y recuperar una restauración confiable.',
			),
		).toBeTruthy()
		expect(screen.getByText('Recursos del caso')).toBeTruthy()
		expect(
			screen.getByText(
				'En el PC de NubeAndina encontrarás el aviso en Correo, las sesiones y los registros en la aplicación y el proyecto del restaurador en Visual Studio Code. Las notas son opcionales.',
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
		expect(screen.queryByRole('button', { name: 'No lo sé' })).toBeNull()
		expect(
			within(nav)
				.getByRole('button', { name: /Investigación/ })
				.getAttribute('aria-current'),
		).toBe('step')

		await user.click(within(nav).getByRole('button', { name: /Intervención/ }))
		expect(
			screen.getByLabelText('Decisión de intervención', {
				selector: 'textarea',
			}),
		).toBeTruthy()
		expect(
			screen.getByText(
				'Puedes guardar y aplicar los cambios de restauración en Visual Studio Code.',
			),
		).toBeTruthy()
		expect(screen.queryByText('Pasar a verificación')).toBeNull()
		expect(
			screen.queryByRole('button', { name: 'Abrir Visual Studio Code' }),
		).toBeNull()

		await user.click(within(nav).getByRole('button', { name: /Comprobación/ }))
		expect(
			screen.getByText(
				'Pulsa Comprobar intervención para revisar la versión en uso.',
			),
		).toBeTruthy()
		expect(screen.getByText('Condiciones de la intervención')).toBeTruthy()
		for (const definition of ND_REVIEW_CONDITIONS)
			expect(screen.getByText(definition.statement)).toBeTruthy()
		expect(screen.getAllByText('Sin comprobar')).toHaveLength(5)
		await user.click(
			screen.getByRole('button', { name: 'Comprobar intervención' }),
		)
		expect(runtime.store.run).toHaveBeenCalledWith({
			kind: 'run_intervention_review',
		})

		await user.click(within(nav).getByRole('button', { name: /Entrega/ }))
		expect(
			screen.getByText(
				'Se guardarán tu diagnóstico, tu decisión, la versión en uso, tus comprobaciones y el informe. Después de entregar, el trabajo será de solo lectura.',
			),
		).toBeTruthy()
		expect(screen.getByText('Versión en uso: Versión inicial.')).toBeTruthy()
		expect(
			screen.queryByRole('button', { name: 'Reabrir entrega técnica' }),
		).toBeNull()

		runtime.snapshot = makeSnapshot({
			state: { ...createNubeAndinaCaseState(), noticeRead: true },
			work: {
				...emptyNubeAndinaWork(),
				diagnosisDraft: 'Diagnóstico escrito.',
				decision: 'Decisión registrada.',
			},
		})
		rerender(
			<MemoryRouter>
				<NubeAndinaPartida />
			</MemoryRouter>,
		)
		expect(screen.getByRole('heading', { name: 'Entrega' })).toBeTruthy()
		expect(
			within(
				screen.getByRole('navigation', { name: 'Actividades del expediente' }),
			).getByText('Diagnóstico guardado'),
		).toBeTruthy()
	})

	it('shows the four condition results, success, stale and incident states', async () => {
		const user = userEvent.setup()
		const state = createNubeAndinaCaseState()
		const review = makeReview(state, [
			['met', 'La aplicación usa la revisión guardada.'],
			[
				'met',
				'Las sesiones válidas recuperaron sus datos y conservaron sus permisos.',
			],
			[
				'met',
				'Las sesiones inválidas se rechazaron y el espacio quedó intacto.',
			],
			[
				'met',
				'Cuando se interrumpió la restauración, el espacio anterior quedó intacto.',
			],
		])
		runtime.snapshot = makeSnapshot({
			state: { ...state, reviews: [review] },
		})
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Comprobación/ }))
		const region = screen.getByRole('region', {
			name: 'Resultados de la revisión',
		})
		expect(within(region).getAllByText('Cumple')).toHaveLength(4)
		expect(
			screen.getByText('Objetivo técnico de la intervención cumplido.'),
		).toBeTruthy()
		expect(
			within(
				screen.getByRole('navigation', {
					name: 'Actividades del expediente',
				}),
			).getByText('4 de 4 condiciones cumplen'),
		).toBeTruthy()

		cleanup()
		const savedState = {
			...state,
			savedRevision: {
				...ND_INITIAL_REVISION,
				id: 'R1',
				number: 1,
				diff: 'N3' as const,
				commit: 'staged' as const,
				savedAt: '2026-10-20T09:55:00.000Z',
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
				'La versión cambió. Vuelve a comprobar la intervención.',
			),
		).toBeTruthy()
		expect(screen.queryByText('Cumple')).toBeNull()
		expect(
			within(
				screen.getByRole('navigation', {
					name: 'Actividades del expediente',
				}),
			).getByText('Comprobación desactualizada'),
		).toBeTruthy()

		cleanup()
		const incidentReview = makeReview(state, [
			['met', 'La aplicación usa la revisión guardada.'],
			['incident'],
			['not_met', 'Alguna sesión inválida produjo cambios.'],
			[
				'met',
				'Cuando se interrumpió la restauración, el espacio anterior quedó intacto.',
			],
		])
		runtime.snapshot = makeSnapshot({
			state: { ...state, reviews: [incidentReview] },
		})
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Comprobación/ }))
		expect(
			screen.getAllByText(ND_REVIEW_INCIDENT_SUMMARY).length,
		).toBeGreaterThan(0)
		expect(screen.getByText('No cumple')).toBeTruthy()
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
		await user.click(screen.getByRole('button', { name: 'Entregar' }))
		expect(
			screen.getByText('Escribe el informe antes de entregar.'),
		).toBeTruthy()
		expect(runtime.store.run).not.toHaveBeenCalledWith(
			expect.objectContaining({ kind: 'submit_report' }),
		)

		runtime.snapshot = makeSnapshot({
			work: {
				...emptyNubeAndinaWork(),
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
			...createNubeAndinaCaseState(),
			artifactSubmitted: true,
			reportSubmitted: true,
		}
		runtime.snapshot = makeSnapshot({
			state: presentedState,
			work: {
				...emptyNubeAndinaWork(),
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
				...emptyNubeAndinaWork(),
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

	it('shows a saved change pending notice and keeps historical report fields in legacy attempts', async () => {
		const user = userEvent.setup()
		const saved = {
			...ND_INITIAL_REVISION,
			id: 'R1',
			number: 1,
			diff: 'N3' as const,
			commit: 'staged' as const,
			savedAt: '2026-10-20T09:55:00.000Z',
			appliedAt: null,
		}
		runtime.snapshot = makeSnapshot({
			state: { ...createNubeAndinaCaseState(), savedRevision: saved },
			work: { ...emptyNubeAndinaWork(), reportDraft: 'Informe.' },
		})
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Entrega/ }))
		expect(
			screen.getByText(
				'Tu último cambio está guardado. La entrega conservará la versión que usa el servicio.',
			),
		).toBeTruthy()
		expect(screen.getByText('Versión en uso: Versión inicial.')).toBeTruthy()

		cleanup()
		runtime.snapshot = makeSnapshot({
			state: {
				...createNubeAndinaCaseState(),
				sealedDiagnosis: 'Diagnóstico inicial.',
				artifactSubmitted: true,
				reportSubmitted: false,
			},
			work: {
				...emptyNubeAndinaWork(),
				diagnosisDraft: 'Diagnóstico.',
				decision: 'Decisión.',
				reportFields: {
					...emptyNubeAndinaWork().reportFields,
					summary: 'Resumen histórico.',
				},
			},
		})
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Entrega/ }))
		expect(
			screen.getByText(
				'La versión que entregaste se conserva. Puedes completar el informe final.',
			),
		).toBeTruthy()
		expect(screen.getByText('Resumen para Operaciones')).toBeTruthy()
	})

	it('shows read-only, offline and local save messages literally', () => {
		runtime.readOnly = true
		runtime.snapshot = makeSnapshot({
			storageError: 'No se pudo guardar tu trabajo en este equipo.',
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
		expect(
			screen.getByText('No se pudo guardar tu trabajo en este equipo.'),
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

	it('shows the preserved review for a presented attempt without running the engine again', async () => {
		const user = userEvent.setup()
		const state = createNubeAndinaCaseState()
		const review = makeReview(state, [
			['met', 'La aplicación usa la revisión guardada.'],
			[
				'met',
				'Las sesiones válidas recuperaron sus datos y conservaron sus permisos.',
			],
			[
				'met',
				'Las sesiones inválidas se rechazaron y el espacio quedó intacto.',
			],
			[
				'met',
				'Cuando se interrumpió la restauración, el espacio anterior quedó intacto.',
			],
		])
		const closure: NdFinalClosure = {
			revision: 2,
			report: 'Informe final.',
			diagnosis: '',
			decision: '',
			appliedRevision: state.appliedRevision,
			deliverables: emptyNubeAndinaWork().deliverables,
			executions: [],
			reviews: [review],
			verification: null,
			presentedAt: '2026-10-20T10:00:00.000Z',
			versions: {
				flow: 'nubeandina-flow-2',
				review: ND_REVIEW_VERSION,
				fixtures: ND_FIXTURES_VERSION,
				verifier: 'nubeandina-verifier-1',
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
				...emptyNubeAndinaWork(),
				reportDraft: 'Informe final.',
				closure,
			},
		})
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Comprobación/ }))
		expect(screen.getAllByText('Cumple')).toHaveLength(4)
		expect(
			screen.getByRole('button', { name: 'Comprobar intervención' }),
		).toHaveProperty('disabled', true)
		expect(runtime.store.run).not.toHaveBeenCalled()
	})
})
