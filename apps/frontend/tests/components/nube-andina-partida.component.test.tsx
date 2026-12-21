// @vitest-environment happy-dom

import {
	createNubeAndinaCaseState,
	emptyNubeAndinaWork,
	initialPublished,
	ND_FIXTURES_VERSION,
	ND_FLOW_VERSION,
	ND_INITIAL_REVISION,
	ND_PROFILE_FIXTURES_VERSION,
	ND_PROFILE_INITIAL_REVISION,
	ND_PROFILE_REVIEW_CONDITIONS,
	ND_PROFILE_REVIEW_VERSION,
	ND_REVIEW_CONDITIONS,
	ND_REVIEW_VERSION,
	type NdExecution,
	type NdFinalClosure,
	type NdReview,
	type NdReviewConditionResult,
	type NdRevision,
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

const APPLIED: NdRevision = {
	...ND_INITIAL_REVISION,
	id: 'R1',
	number: 1,
	diff: 'N3',
	commit: 'staged',
	label: 'Restaurar campos de datos definidos',
	savedAt: '2026-10-20T09:05:00Z',
	appliedAt: '2026-10-20T09:06:00Z',
}

function makeSnapshot(overrides: Partial<Snapshot> = {}): Snapshot {
	return {
		state: {
			...createNubeAndinaCaseState(),
			appliedRevision: APPLIED,
			revisions: [APPLIED],
		},
		work: emptyNubeAndinaWork(),
		revision: 1,
		storageError: null,
		...overrides,
	}
}

function sessionExecution(): NdExecution {
	const state = initialPublished()
	return {
		id: 'NA-EX-001',
		at: '2026-10-20T10:06:00Z',
		fixtureId: 'S01',
		fixtureVersion: ND_FIXTURES_VERSION,
		protocol: 'blob',
		input: '',
		tag: '',
		sessionRef: 'S01',
		revisionId: 'R1',
		revisionNumber: 1,
		origin: 'student',
		status: 'ok',
		reason: 'restored',
		trace: [],
		before: state,
		after: {
			...state,
			sessionOwner: 'org-7',
			role: 'organizer',
			filters: { track: 'security', pageSize: 20 },
			template: 'basic',
			theme: 'dark',
		},
		effects: [],
		partial: false,
		hooksInvoked: 0,
		interpretation: '',
		expected: '',
	}
}

function makeReview(
	state: Snapshot['state'],
	statuses: Partial<
		Record<
			(typeof ND_REVIEW_CONDITIONS)[number]['id'],
			'met' | 'not_met' | 'incident'
		>
	> = {},
	reviewId = 'review-1',
): NdReview {
	const conditions: NdReviewConditionResult[] = ND_REVIEW_CONDITIONS.map(
		(definition) => ({
			conditionId: definition.id,
			status: statuses[definition.id] ?? 'met',
			summary: `Resumen de ${definition.id}.`,
		}),
	)
	const incidents = conditions
		.filter((condition) => condition.status === 'incident')
		.map((condition) => ({
			conditionId: condition.conditionId,
			source: 'client' as const,
			detail: 'Fallo del simulador.',
		}))
	const savedRevisionId = state.savedRevision?.id ?? null
	return {
		reviewId,
		at: '2026-10-20T10:10:00Z',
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

const PROFILE_APPLIED: NdRevision = {
	...ND_PROFILE_INITIAL_REVISION,
	id: 'R1',
	number: 1,
	diff: 'P4',
	commit: 'eager',
	label: 'Opción 4',
	savedAt: '2026-10-20T09:05:00Z',
	appliedAt: '2026-10-20T09:06:00Z',
}

function makeProfileReview(
	state: Snapshot['state'],
	statuses: Partial<
		Record<
			(typeof ND_PROFILE_REVIEW_CONDITIONS)[number]['id'],
			'met' | 'not_met' | 'incident'
		>
	> = {},
): NdReview {
	const summaries: Record<string, string> = {
		saved_configuration:
			state.appliedRevision.number > 0
				? 'El servicio ya usa los cambios guardados.'
				: 'El servicio está en ejecución y usa la configuración inicial.',
		safe_processing:
			'Las entradas comprobadas se procesaron sin cambios de permisos y con las reglas de preferencias esperadas.',
		valid_views: 'Las vistas válidas conservaron sus preferencias.',
	}
	const conditions: NdReviewConditionResult[] =
		ND_PROFILE_REVIEW_CONDITIONS.map((definition) => {
			const status = statuses[definition.id] ?? 'met'
			return {
				conditionId: definition.id,
				status,
				summary:
					status === 'incident'
						? 'No se pudo comprobar esta condición por un fallo del simulador.'
						: status === 'not_met'
							? 'Al menos una entrada produjo un efecto indebido o se aceptó fuera de las reglas.'
							: (summaries[definition.id] ?? 'Resumen.'),
			}
		})
	const incidents = conditions
		.filter((condition) => condition.status === 'incident')
		.map((condition) => ({
			conditionId: condition.conditionId,
			source: 'client' as const,
			detail: 'No se pudo comprobar esta condición por un fallo del simulador.',
		}))
	const savedRevisionId = state.savedRevision?.id ?? null
	return {
		reviewId: 'profile-review-1',
		at: '2026-10-20T10:10:00Z',
		verifierVersion: ND_PROFILE_REVIEW_VERSION,
		dataVersion: ND_PROFILE_FIXTURES_VERSION,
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
	runtime.confirmDelivery.mockReset()
	vi.clearAllMocks()
})

describe('NubeAndinaPartida', () => {
	it('uses shared panels and the new literal case texts', async () => {
		runtime.snapshot = makeSnapshot()
		const user = userEvent.setup()
		renderPartida()
		expect(
			screen.getByText(
				'NubeAndina es una plataforma que ayuda a los organizadores a gestionar eventos y sus actividades. Al volver a un evento, el portal recupera la vista de trabajo que la persona estaba utilizando.',
			),
		).toBeTruthy()
		expect(
			screen.getByText(
				'El equipo de operaciones detectó un cambio de permisos no reconocido al abrir un evento. Investiga qué ocurrió y corrige el problema sin impedir que los organizadores sigan recuperando sus preferencias de visualización.',
			),
		).toBeTruthy()
		expect(
			screen.getByText(
				'En Correo está el aviso del incidente, el resumen de operaciones y el contexto del servicio. En NubeAndina puedes consultar los eventos y continuar trabajando en ellos. En Despliegue puedes revisar el servicio y sus registros. El código está disponible en Visual Studio Code.',
			),
		).toBeTruthy()
		const nav = screen.getByRole('navigation', {
			name: 'Actividades del expediente',
		})
		await user.click(within(nav).getByRole('button', { name: /Investigación/ }))
		expect(
			screen.getByText('¿Qué ocurrió y en qué evidencia te apoyas?'),
		).toBeTruthy()
		expect(
			screen.getByLabelText('Diagnóstico', { selector: 'textarea' }),
		).toBeTruthy()
		await user.click(within(nav).getByRole('button', { name: /Intervención/ }))
		expect(
			screen.getAllByText('Explica qué cambiaste y por qué.').length,
		).toBeGreaterThan(0)
		expect(
			screen.getByText(
				'Guarda tus cambios en Visual Studio Code y ponlos en uso desde Despliegue.',
			),
		).toBeTruthy()
		await user.click(within(nav).getByRole('button', { name: /Comprobación/ }))
		expect(
			screen.getAllByText(
				'Después de aplicar tus cambios, abre un evento y comprueba si puedes continuar trabajando con la vista que habías elegido.',
			).length,
		).toBeGreaterThan(0)
		await user.click(within(nav).getByRole('button', { name: /Entrega/ }))
		expect(
			screen.getByText(
				'Se guardarán tu diagnóstico, tu decisión, los cambios aplicados, tus comprobaciones y el informe. Después de entregar, podrás consultar tu trabajo.',
			),
		).toBeTruthy()
		expect(screen.queryByText(/Versión en uso/)).toBeNull()
	})

	it('shows the visible conditions, automatic interruption evidence and the own-view guidance', async () => {
		const baseState = {
			...createNubeAndinaCaseState(),
			appliedRevision: APPLIED,
			revisions: [APPLIED],
		}
		const review = makeReview(baseState)
		runtime.snapshot = makeSnapshot({
			state: {
				...baseState,
				executions: [sessionExecution()],
				reviews: [review],
			},
		})
		const user = userEvent.setup()
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Comprobación/ }))
		const region = screen.getByRole('region', {
			name: 'Resultados de la revisión',
		})
		expect(within(region).getByText('Cambios en uso')).toBeTruthy()
		expect(
			within(region).getByText(
				'Una vista de trabajo legítima se recupera correctamente',
			),
		).toBeTruthy()
		expect(
			within(region).getByText('Recuperación de una vista legítima'),
		).toBeTruthy()
		expect(
			within(region).getByText('Rechazo de datos no válidos sin cambios'),
		).toBeTruthy()
		expect(
			within(region).getByText(
				'Conservación del espacio ante una interrupción',
			),
		).toBeTruthy()
		expect(within(region).getAllByText('Cumple')).toHaveLength(5)
		expect(
			within(region).getByText(
				'Tu vista de trabajo recuperada: Vista de trabajo válida conservó sus datos.',
			),
		).toBeTruthy()
		expect(
			within(region).getByText(
				'Comprobación automática: el espacio conservó sus datos al interrumpirse la comprobación.',
			),
		).toBeTruthy()

		cleanup()
		runtime.snapshot = makeSnapshot({
			state: { ...baseState, reviews: [review] },
		})
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Comprobación/ }))
		expect(
			screen.getAllByText(
				'Después de aplicar tus cambios, abre un evento y comprueba si puedes continuar trabajando con la vista que habías elegido.',
			).length,
		).toBeGreaterThan(0)
		expect(
			within(
				screen.getByRole('navigation', { name: 'Actividades del expediente' }),
			).getByText('4 de 5 condiciones cumplen'),
		).toBeTruthy()
	})

	it('does not mark invalid or interrupted restoration as safe when the legitimate view works', async () => {
		const baseState = {
			...createNubeAndinaCaseState(),
			appliedRevision: APPLIED,
			revisions: [APPLIED],
		}
		const review = makeReview(baseState, {
			invalid_sessions: 'not_met',
			interrupted_restore: 'not_met',
		})
		runtime.snapshot = makeSnapshot({
			state: {
				...baseState,
				executions: [sessionExecution()],
				reviews: [review],
			},
		})
		const user = userEvent.setup()
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Comprobación/ }))
		const region = screen.getByRole('region', {
			name: 'Resultados de la revisión',
		})
		expect(
			within(region).getByText('Recuperación de una vista legítima'),
		).toBeTruthy()
		expect(
			within(region).getByText('Rechazo de datos no válidos sin cambios'),
		).toBeTruthy()
		expect(
			within(region).getByText(
				'Conservación del espacio ante una interrupción',
			),
		).toBeTruthy()
		expect(within(region).getAllByText('Cumple')).toHaveLength(3)
		expect(within(region).getAllByText('No cumple')).toHaveLength(2)
		expect(
			within(region).getByText(
				'Comprobación automática: los datos no válidos produjeron cambios o recibieron permisos indebidos.',
			),
		).toBeTruthy()
		expect(
			within(region).getByText(
				'Comprobación automática: la interrupción dejó cambios parciales en el espacio.',
			),
		).toBeTruthy()
		expect(
			screen.queryByText('Objetivo técnico de la intervención cumplido.'),
		).toBeNull()
	})

	it('communicates service stopped, stale checks, tool failure and technical review failures', async () => {
		const user = userEvent.setup()
		runtime.snapshot = makeSnapshot({
			state: {
				...createNubeAndinaCaseState(),
				appliedRevision: APPLIED,
				revisions: [APPLIED],
				serviceStatus: 'stopped',
			},
		})
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Comprobación/ }))
		expect(
			screen.getByText(
				'El servicio está detenido. Puedes iniciarlo desde Despliegue.',
			),
		).toBeTruthy()
		expect(
			screen.getByRole('button', { name: 'Comprobar intervención' }),
		).toHaveProperty('disabled', true)

		cleanup()
		const oldState = {
			...createNubeAndinaCaseState(),
			appliedRevision: ND_INITIAL_REVISION,
			revisions: [],
		}
		const oldReview = makeReview(oldState)
		runtime.snapshot = makeSnapshot({
			state: {
				...createNubeAndinaCaseState(),
				appliedRevision: APPLIED,
				revisions: [APPLIED],
				reviews: [oldReview],
			},
		})
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Comprobación/ }))
		expect(
			screen.getByText(
				'El servicio cambió después de la comprobación. Puedes comprobarlo de nuevo.',
			),
		).toBeTruthy()

		cleanup()
		runtime.snapshot = makeSnapshot()
		runtime.store.run.mockRejectedValueOnce(new Error('tool'))
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Comprobación/ }))
		await user.click(
			screen.getByRole('button', { name: 'Comprobar intervención' }),
		)
		expect(
			screen.getByText(
				'No se pudo realizar la comprobación. Inténtalo de nuevo.',
			),
		).toBeTruthy()

		cleanup()
		const failureReview = makeReview(
			{
				...createNubeAndinaCaseState(),
				appliedRevision: APPLIED,
				revisions: [APPLIED],
			},
			{ valid_sessions: 'incident', invalid_sessions: 'incident' },
		)
		runtime.snapshot = makeSnapshot({
			state: {
				...createNubeAndinaCaseState(),
				appliedRevision: APPLIED,
				revisions: [APPLIED],
				reviews: [failureReview],
			},
		})
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Comprobación/ }))
		expect(
			screen.getAllByText(
				'No se pudo realizar la comprobación. Inténtalo de nuevo.',
			).length,
		).toBeGreaterThan(0)
		expect(
			screen.queryByText('Objetivo técnico de la intervención cumplido.'),
		).toBeNull()
	})

	it('shows the three new conditions as unchecked before checking and reports exact P4 results', async () => {
		const emptyState = {
			...createNubeAndinaCaseState(),
			appliedRevision: PROFILE_APPLIED,
			revisions: [PROFILE_APPLIED],
		}
		runtime.snapshot = makeSnapshot({ state: emptyState })
		const user = userEvent.setup()
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Comprobación/ }))
		expect(
			screen.getByText(
				'Revisa cómo responde el servicio con los cambios que están en uso.',
			),
		).toBeTruthy()
		expect(
			screen.getByRole('button', { name: 'Comprobar intervención' }),
		).toBeTruthy()
		const region = screen.getByRole('region', {
			name: 'Resultados de la revisión',
		})
		for (const statement of [
			'El servicio usa los cambios guardados',
			'Las vistas recibidas se procesan sin efectos indebidos',
			'Las vistas válidas siguen funcionando',
		]) {
			expect(within(region).getByText(statement)).toBeTruthy()
		}
		expect(within(region).getAllByText('Sin comprobar')).toHaveLength(3)
		expect(within(region).queryByText('Cumple')).toBeNull()
		expect(within(region).queryByText('No cumple')).toBeNull()

		cleanup()
		const satisfiedState = {
			...emptyState,
			reviews: [makeProfileReview(emptyState)],
		}
		runtime.snapshot = makeSnapshot({ state: satisfiedState })
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Comprobación/ }))
		const satisfied = screen.getByRole('region', {
			name: 'Resultados de la revisión',
		})
		expect(within(satisfied).getAllByText('Cumple')).toHaveLength(3)
		expect(
			within(satisfied).getByText('El servicio ya usa los cambios guardados.'),
		).toBeTruthy()
		expect(
			within(satisfied).getByText(
				'Las entradas comprobadas se procesaron sin cambios de permisos y con las reglas de preferencias esperadas.',
			),
		).toBeTruthy()
		expect(
			within(satisfied).getByText(
				'Las vistas válidas conservaron sus preferencias.',
			),
		).toBeTruthy()
		expect(
			screen.getByText('Objetivo técnico de la intervención cumplido.'),
		).toBeTruthy()
	})

	it('shows the new stale message, pending saved condition and incidents without marking no cumple', async () => {
		const reviewedState = {
			...createNubeAndinaCaseState(),
			appliedRevision: PROFILE_APPLIED,
			revisions: [PROFILE_APPLIED],
		}
		const review = makeProfileReview(reviewedState)
		const later: NdRevision = {
			...PROFILE_APPLIED,
			id: 'R2',
			number: 2,
			appliedAt: '2026-10-20T10:15:00Z',
		}
		const staleState = {
			...reviewedState,
			appliedRevision: later,
			revisions: [PROFILE_APPLIED, later],
			reviews: [review],
		}
		runtime.snapshot = makeSnapshot({ state: staleState })
		const user = userEvent.setup()
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Comprobación/ }))
		expect(
			screen.getByText(
				'Hay cambios desde la última comprobación. Vuelve a comprobar la intervención.',
			),
		).toBeTruthy()
		expect(
			within(
				screen.getByRole('region', { name: 'Resultados de la revisión' }),
			).getAllByText('Sin comprobar'),
		).toHaveLength(3)

		cleanup()
		const savedBase = {
			...reviewedState,
			savedRevision: { ...later, appliedAt: null },
			revisions: [PROFILE_APPLIED, later],
		}
		const savedReview = {
			...makeProfileReview(savedBase),
			conditions: makeProfileReview(savedBase).conditions.map((condition) =>
				condition.conditionId === 'saved_configuration'
					? {
							...condition,
							status: 'not_met' as const,
							summary:
								'Hay cambios guardados que el servicio todavía no está usando.',
						}
					: condition,
			),
		}
		runtime.snapshot = makeSnapshot({
			state: { ...savedBase, reviews: [savedReview] },
		})
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Comprobación/ }))
		const pendingRegion = screen.getByRole('region', {
			name: 'Resultados de la revisión',
		})
		expect(
			within(pendingRegion).getByText(
				'Hay cambios guardados que el servicio todavía no está usando.',
			),
		).toBeTruthy()
		expect(within(pendingRegion).getAllByText('No cumple')).toHaveLength(1)
		expect(within(pendingRegion).getAllByText('Cumple')).toHaveLength(2)

		cleanup()
		const incidentReview = makeProfileReview(reviewedState, {
			safe_processing: 'incident',
		})
		runtime.snapshot = makeSnapshot({
			state: { ...reviewedState, reviews: [incidentReview] },
		})
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Comprobación/ }))
		const incidentRegion = screen.getByRole('region', {
			name: 'Resultados de la revisión',
		})
		expect(within(incidentRegion).getAllByText('Sin comprobar')).toHaveLength(1)
		expect(within(incidentRegion).queryByText('No cumple')).toBeNull()
		expect(
			screen.getAllByText(
				'No se pudo realizar la comprobación. Inténtalo de nuevo.',
			).length,
		).toBeGreaterThan(0)
	})

	it('delivers with exact previews and separates receipt retry from a new delivery', async () => {
		const user = userEvent.setup()
		runtime.snapshot = makeSnapshot({
			work: { ...emptyNubeAndinaWork(), reportDraft: 'Informe breve.' },
		})
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Entrega/ }))
		expect(screen.getByRole('region', { name: 'Tu informe' })).toBeTruthy()
		runtime.confirmDelivery.mockResolvedValueOnce(null)
		await user.click(screen.getByRole('button', { name: 'Entregar' }))
		expect(runtime.store.run).toHaveBeenCalledWith({
			kind: 'submit_report',
			text: 'Informe breve.',
		})
		expect(
			screen.getByText(
				'No se pudo confirmar la recepción. Puedes reintentar la confirmación.',
			),
		).toBeTruthy()

		cleanup()
		runtime.store.run.mockClear()
		const presentedState = {
			...createNubeAndinaCaseState(),
			artifactSubmitted: true,
			reportSubmitted: true,
		}
		const deliverables = {
			diagnosis: {
				notes: [],
				additionalText: 'Diagnóstico presentado.',
				omitNotes: true,
			},
			decision: {
				notes: [],
				additionalText: 'Decisión presentada.',
				omitNotes: true,
			},
			interpretation: null,
			report: {
				notes: [],
				additionalText: 'Informe presentado.',
				omitNotes: true,
			},
		}
		const closure: NdFinalClosure = {
			revision: 2,
			report: 'Informe manual que no debe mostrarse solo.',
			diagnosis: 'Diagnóstico presentado.',
			decision: 'Decisión presentada.',
			appliedRevision: APPLIED,
			deliverables,
			executions: [],
			reviews: [],
			verification: null,
			presentedAt: '2026-10-20T10:00:00Z',
			versions: {
				flow: ND_FLOW_VERSION,
				review: ND_REVIEW_VERSION,
				fixtures: ND_FIXTURES_VERSION,
				verifier: 'nubeandina-verifier-1',
			},
		}
		runtime.snapshot = makeSnapshot({
			state: presentedState,
			work: {
				...emptyNubeAndinaWork(),
				reportDraft: 'Informe presentado.',
				deliverables,
				closure,
			},
			persistence: {
				status: 'synchronized',
				receipts: [{ checkpoint: 'report' }],
				finalReceipt: null,
			},
		})
		runtime.confirmDelivery.mockResolvedValueOnce({
			id: 'delivery-1',
			contentHash: 'sha256:x',
		})
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Investigación/ }))
		expect(screen.getByText('Diagnóstico presentado.')).toBeTruthy()
		await user.click(screen.getByRole('button', { name: /Entrega/ }))
		expect(screen.getByText('Trabajo presentado')).toBeTruthy()
		expect(screen.getByText('Informe presentado.')).toBeTruthy()
		expect(
			screen.getByText(
				'Tu informe está guardado. Falta confirmar la recepción.',
			),
		).toBeTruthy()
		await user.click(
			screen.getByRole('button', { name: 'Reintentar confirmación' }),
		)
		expect(runtime.store.confirmFinalReceipt).toHaveBeenCalledWith({
			id: 'delivery-1',
			contentHash: 'sha256:x',
		})
		expect(runtime.store.run).not.toHaveBeenCalledWith(
			expect.objectContaining({ kind: 'submit_report' }),
		)

		cleanup()
		runtime.snapshot = makeSnapshot({
			state: presentedState,
			work: { ...emptyNubeAndinaWork(), reportDraft: 'Informe presentado.' },
			persistence: {
				status: 'synchronized',
				receipts: [{ checkpoint: 'report' }],
				finalReceipt: { id: 'delivery-1', contentHash: 'sha256:x' },
			},
		})
		renderPartida()
		expect(screen.getAllByText(/Entrega recibida\./).length).toBeGreaterThan(0)
	})
})
