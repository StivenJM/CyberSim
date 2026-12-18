// @vitest-environment happy-dom

import {
	AL_FIXTURES_VERSION,
	AL_FLOW_VERSION,
	AL_INITIAL_REVISION,
	AL_REVIEW_CONDITIONS,
	AL_REVIEW_VERSION,
	type AlExecution,
	type AlFinalClosure,
	type AlReview,
	type AlReviewConditionResult,
	type AlRevision,
	alReviewConfigurationSignature,
	createAndeanLogixCaseState,
	emptyAndeanLogixWork,
	runAndeanLogixExecution,
} from '@cybersim/exercises'
import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

type Snapshot = {
	state: ReturnType<typeof createAndeanLogixCaseState>
	work: ReturnType<typeof emptyAndeanLogixWork>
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
		getSnapshot: () => runtime.snapshot,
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

const REFERENCE_CONFIG = {
	guard: 'server_roles',
	maintenanceBypass: false,
	adminIngress: 'ops_only',
	adminService: true,
	publicTracking: true,
} as const

function revision(number = 1): AlRevision {
	return {
		...AL_INITIAL_REVISION,
		id: `R${number}`,
		number,
		config: REFERENCE_CONFIG,
		label: 'Sesión y política del servicio',
		savedAt: '2026-03-02T09:05:00Z',
		appliedAt: '2026-03-02T09:06:00Z',
	}
}

function execution(
	revisionValue: AlRevision,
	action: 'tracking' | 'reassign',
	id: string,
): AlExecution {
	return runAndeanLogixExecution({
		at: '2026-03-02T10:00:00Z',
		id,
		origin: action === 'tracking' ? 'panel' : 'student',
		revision: revisionValue,
		request:
			action === 'tracking'
				? {
						action: 'tracking',
						method: 'GET',
						network: 'public',
						actor: 'anonymous',
						target: 'SH-301',
					}
				: {
						action: 'reassign',
						method: 'POST',
						network: 'ops',
						actor: 'dispatcher',
						target: 'SH-302',
						payload: { route: 'R3' },
					},
		maintenance: false,
		precondition: 'clean',
		expectation: '',
		expectationRecordedAfterRun: false,
	})
}

function makeSnapshot(overrides: Partial<Snapshot> = {}): Snapshot {
	return {
		state: {
			...createAndeanLogixCaseState(),
			appliedRevision: revision(1),
			revisions: [revision(1)],
		},
		work: emptyAndeanLogixWork(),
		revision: 1,
		storageError: null,
		...overrides,
	}
}

function makeReview(
	state: Snapshot['state'],
	statuses: Partial<
		Record<
			(typeof AL_REVIEW_CONDITIONS)[number]['id'],
			'met' | 'not_met' | 'incident'
		>
	> = {},
	reviewId = 'review-1',
): AlReview {
	const conditions: AlReviewConditionResult[] = AL_REVIEW_CONDITIONS.map(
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
			detail: 'No se pudo comprobar esta condición por un fallo del simulador.',
		}))
	const savedRevisionId = state.savedRevision?.id ?? null
	return {
		reviewId,
		at: '2026-03-02T10:10:00Z',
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
	runtime.confirmDelivery.mockReset()
	vi.clearAllMocks()
})

describe('AndeanLogixPartida', () => {
	it('uses the shared editable panels and the new literal case texts', async () => {
		runtime.snapshot = makeSnapshot()
		const user = userEvent.setup()
		renderPartida()
		expect(
			screen.getByText(
				'Operaciones encontró dos envíos cancelados que no reconoce. Investiga qué ocurrió y comprueba que el personal autorizado y los clientes puedan seguir usando el servicio.',
			),
		).toBeTruthy()
		expect(
			screen.getByText(
				'En Correo está el aviso. Administración reúne los envíos y registros. En Visual Studio Code puedes revisar el código y en Despliegue poner los cambios en uso.',
			),
		).toBeTruthy()
		expect(
			screen.getByText(
				'Puedes abrir Comprobaciones para reunir el resultado de tus actuaciones y la comprobación automática.',
			),
		).toBeTruthy()
		expect(screen.queryByRole('button', { name: 'Abrir Correo' })).toBeNull()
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
		expect(screen.queryByText(/variant/i)).toBeNull()
		await user.click(within(nav).getByRole('button', { name: /Intervención/ }))
		expect(
			screen.getAllByText('Explica qué decidiste cambiar y por qué.').length,
		).toBeGreaterThan(0)
		expect(
			screen.getByText(
				'Puedes editar en Visual Studio Code y poner los cambios en uso desde Despliegue.',
			),
		).toBeTruthy()
		await user.click(within(nav).getByRole('button', { name: /Entrega/ }))
		expect(
			screen.getByText(
				'Se guardarán tu diagnóstico, tu decisión, los cambios aplicados, tus comprobaciones y el informe. Después de entregar, podrás consultar tu trabajo.',
			),
		).toBeTruthy()
		expect(screen.queryByText(/Versión en uso/)).toBeNull()
	})

	it('shows the three visible groups and separates the student evidence from automatic checks', async () => {
		const applied = revision(1)
		const tracking = execution(applied, 'tracking', 'EX-1')
		const operation = execution(applied, 'reassign', 'EX-2')
		const baseState = {
			...createAndeanLogixCaseState(),
			appliedRevision: applied,
			revisions: [applied],
			executions: [tracking, operation],
		}
		const review = makeReview(baseState)
		runtime.snapshot = makeSnapshot({
			state: { ...baseState, reviews: [review] },
		})
		const user = userEvent.setup()
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Comprobación/ }))
		const region = screen.getByRole('region', {
			name: 'Resultados de la revisión',
		})
		expect(within(region).getByText('Cambios en uso')).toBeTruthy()
		expect(
			within(region).getByText('Permisos y trabajo de Operaciones'),
		).toBeTruthy()
		expect(within(region).getByText('Seguimiento de envíos')).toBeTruthy()
		expect(within(region).getAllByText('Cumple')).toHaveLength(3)
		expect(
			within(region).getByText('La operación autorizada se completó: SH-302.'),
		).toBeTruthy()
		expect(
			within(region).getByText(
				'Tu consulta de seguimiento: SH-301 respondió correctamente.',
			),
		).toBeTruthy()
		expect(screen.getByText(/^Comprobación automática:/)).toBeTruthy()
		expect(
			within(
				screen.getByRole('navigation', { name: 'Actividades del expediente' }),
			).getByText('3 de 3 condiciones cumplen'),
		).toBeTruthy()

		cleanup()
		runtime.snapshot = makeSnapshot({
			state: { ...baseState, executions: [], reviews: [makeReview(baseState)] },
		})
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Comprobación/ }))
		expect(
			screen.getByText(
				'Puedes consultar un envío en el Portal y probar una operación autorizada en Administración.',
			),
		).toBeTruthy()
		expect(
			within(
				screen.getByRole('region', { name: 'Resultados de la revisión' }),
			).getAllByText('No cumple'),
		).toHaveLength(2)
		expect(
			within(
				screen.getByRole('navigation', { name: 'Actividades del expediente' }),
			).getByText('1 de 3 condiciones cumplen'),
		).toBeTruthy()
	})

	it('communicates no evidence, saved pending, stale service, stopped service and tool failure', async () => {
		const user = userEvent.setup()
		runtime.snapshot = makeSnapshot({
			state: {
				...createAndeanLogixCaseState(),
				appliedRevision: AL_INITIAL_REVISION,
				revisions: [],
			},
		})
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Comprobación/ }))
		expect(
			screen.getByText(
				'Todavía no hay una comprobación con los cambios en uso.',
			),
		).toBeTruthy()
		expect(
			screen.getByText(
				'Puedes consultar un envío en el Portal y probar una operación autorizada en Administración.',
			),
		).toBeTruthy()

		cleanup()
		const applied = revision(1)
		const review = makeReview({
			...createAndeanLogixCaseState(),
			appliedRevision: applied,
			revisions: [applied],
		})
		runtime.snapshot = makeSnapshot({
			state: {
				...createAndeanLogixCaseState(),
				appliedRevision: applied,
				revisions: [applied],
				reviews: [review],
				savedRevision: { ...revision(2), appliedAt: null },
			},
		})
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Comprobación/ }))
		expect(
			screen.getByText('Hay cambios guardados pendientes de aplicar.'),
		).toBeTruthy()

		cleanup()
		runtime.snapshot = makeSnapshot({
			state: {
				...createAndeanLogixCaseState(),
				appliedRevision: revision(2),
				revisions: [applied, revision(2)],
				reviews: [review],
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
		runtime.snapshot = makeSnapshot({
			state: {
				...createAndeanLogixCaseState(),
				appliedRevision: revision(1),
				revisions: [revision(1)],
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
		runtime.snapshot = makeSnapshot({
			state: {
				...createAndeanLogixCaseState(),
				appliedRevision: revision(1),
				revisions: [revision(1)],
			},
		})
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
	})

	it('delivers once with exact texts, keeps the receipt retry separate and shows shared previews', async () => {
		const user = userEvent.setup()
		runtime.snapshot = makeSnapshot({
			work: { ...emptyAndeanLogixWork(), reportDraft: 'Informe breve.' },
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
		expect(runtime.confirmDelivery).toHaveBeenCalledTimes(1)
		expect(
			screen.getByText(
				'No se pudo confirmar la recepción. Puedes reintentar la confirmación.',
			),
		).toBeTruthy()

		cleanup()
		runtime.store.run.mockClear()
		const presentedState = {
			...createAndeanLogixCaseState(),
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
		const closure: AlFinalClosure = {
			revision: 2,
			report: 'Informe manual que no debe mostrarse solo.',
			diagnosis: 'Diagnóstico presentado.',
			decision: 'Decisión presentada.',
			appliedRevision: AL_INITIAL_REVISION,
			deliverables,
			executions: [],
			reviews: [],
			verification: null,
			presentedAt: '2026-03-02T10:00:00Z',
			versions: {
				flow: AL_FLOW_VERSION,
				review: AL_REVIEW_VERSION,
				fixtures: AL_FIXTURES_VERSION,
				verifier: 'andeanlogix-verifier-2',
			},
		}
		runtime.snapshot = makeSnapshot({
			state: presentedState,
			work: {
				...emptyAndeanLogixWork(),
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
		expect(
			screen.queryByLabelText('Diagnóstico', { selector: 'textarea' }),
		).toBeNull()
		await user.click(screen.getByRole('button', { name: /Intervención/ }))
		expect(screen.getByText('Decisión presentada.')).toBeTruthy()
		await user.click(screen.getByRole('button', { name: /Entrega/ }))
		expect(screen.getByText('Trabajo presentado')).toBeTruthy()
		expect(screen.getByText('Informe presentado.')).toBeTruthy()
		expect(
			screen.getByText(
				'Tu informe está guardado. Falta confirmar la recepción.',
			),
		).toBeTruthy()
		await act(async () => {
			await user.click(
				screen.getByRole('button', { name: 'Reintentar confirmación' }),
			)
		})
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
			work: { ...emptyAndeanLogixWork(), reportDraft: 'Informe presentado.' },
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
