// @vitest-environment happy-dom

import {
	AL_FIXTURES_VERSION,
	AL_FLOW_VERSION,
	AL_INITIAL_REVISION,
	AL_REVIEW_VERSION,
	type AlFinalClosure,
	type AlRevision,
	alReviewConfigurationSignature,
	createAndeanLogixCaseState,
	emptyAndeanLogixWork,
	evaluateAndeanLogixReview,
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
		readonly message?: string | null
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
		synchronize: vi.fn(async (): Promise<void> => undefined),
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
	it('offers a retry when a review cannot be synchronized', async () => {
		runtime.snapshot = makeSnapshot({
			persistence: {
				status: 'error',
				message: 'El servidor rechazó la revisión.',
				receipts: [],
				finalReceipt: null,
			},
		})
		const user = userEvent.setup()
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Comprobación/ }))
		expect(
			screen.getByText(
				'Tu trabajo se conserva en este equipo, pero no se pudo guardar en el servidor.',
			),
		).toBeTruthy()
		await user.click(
			screen.getByRole('button', { name: 'Reintentar guardado' }),
		)
		expect(runtime.store.synchronize).toHaveBeenCalledWith(true)
	})
	it('uses the shared editable panels and the redesigned literal case texts', async () => {
		runtime.snapshot = makeSnapshot()
		const user = userEvent.setup()
		renderPartida()
		expect(
			screen.getByText(
				'AndeanLogix es una empresa ecuatoriana de logística. Sus clientes consultan el estado de sus envíos en el portal y el equipo de Operaciones usa un panel interno para gestionar las entregas.',
			),
		).toBeTruthy()
		expect(
			screen.getByText(
				'En Correo está el aviso de Soporte. En Despliegue puedes consultar los registros del servicio. En Visual Studio Code está el proyecto. Tu cuenta de Operaciones te permite gestionar envíos en Administración. El Portal muestra lo que puede consultar un cliente.',
			),
		).toBeTruthy()
		expect(screen.queryByText(/Puedes abrir Comprobaciones/)).toBeNull()
		expect(screen.queryByRole('button', { name: 'Abrir Correo' })).toBeNull()
		const nav = screen.getByRole('navigation', {
			name: 'Actividades del expediente',
		})
		expect(
			within(nav).getByRole('button', { name: /Comprobación/ }),
		).toBeTruthy()
		expect(screen.queryByText('Comprobar intervención')).toBeNull()
		expect(screen.queryByText(/Comprobando/)).toBeNull()
		expect(screen.queryByText(/condiciones cumplen/)).toBeNull()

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
			screen.getByText(
				'Puedes editar en Visual Studio Code y poner los cambios en uso desde Despliegue.',
			),
		).toBeTruthy()
		await user.click(within(nav).getByRole('button', { name: /Entrega/ }))
		expect(
			screen.getByText(
				'Se guardarán tu diagnóstico, tu decisión, la revisión en uso, tus evidencias y tu informe. Después de entregar podrás consultar tu trabajo.',
			),
		).toBeTruthy()
		expect(screen.queryByText(/Versión en uso/)).toBeNull()
	})

	it('communicates empty review, saved versus applied, stopped service and previous review', async () => {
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
				'Pulsa Comprobar intervención para revisar el estado actual.',
			),
		).toBeTruthy()
		expect(
			screen.getByRole('button', { name: 'Comprobar intervención' }),
		).toHaveProperty('disabled', false)

		cleanup()
		const applied = revision(1)
		runtime.snapshot = makeSnapshot({
			state: {
				...createAndeanLogixCaseState(),
				appliedRevision: applied,
				revisions: [applied],
				savedRevision: { ...revision(2), appliedAt: null },
			},
		})
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Comprobación/ }))
		expect(
			screen.getByText(
				'Hay cambios guardados pendientes de aplicar. La comprobación usa la versión en ejecución.',
			),
		).toBeTruthy()

		cleanup()
		runtime.snapshot = makeSnapshot({
			state: {
				...createAndeanLogixCaseState(),
				appliedRevision: applied,
				revisions: [applied],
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
		const previousEvaluation = evaluateAndeanLogixReview({
			config: AL_INITIAL_REVISION.config,
			appliedRevisionId: AL_INITIAL_REVISION.id,
			savedRevisionId: null,
		})
		const previousReview = {
			reviewId: 'review-previous',
			at: '2026-03-02T09:00:00Z',
			verifierVersion: AL_REVIEW_VERSION,
			dataVersion: AL_FIXTURES_VERSION,
			appliedRevisionId: AL_INITIAL_REVISION.id,
			appliedRevisionNumber: AL_INITIAL_REVISION.number,
			savedRevisionId: null,
			configurationSignature: alReviewConfigurationSignature(
				AL_INITIAL_REVISION,
				null,
			),
			conditions: previousEvaluation.conditions,
			incidents: previousEvaluation.incidents,
			revision: 1,
		}
		runtime.snapshot = makeSnapshot({
			state: {
				...createAndeanLogixCaseState(),
				appliedRevision: applied,
				revisions: [applied],
				reviews: [previousReview],
			},
		})
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Comprobación/ }))
		expect(
			screen.getByText(
				'Hay cambios desde la última comprobación. Vuelve a comprobar la intervención.',
			),
		).toBeTruthy()
		const results = screen.getByRole('region', {
			name: 'Resultados de la revisión',
		})
		expect(within(results).getAllByText('Sin comprobar')).toHaveLength(3)
	})

	it('executes the check and shows only the three results for the applied revision', async () => {
		const applied = revision(1)
		const evaluation = evaluateAndeanLogixReview({
			config: applied.config,
			appliedRevisionId: applied.id,
			savedRevisionId: null,
		})
		const review = {
			reviewId: 'review-1',
			at: '2026-03-02T10:00:00Z',
			verifierVersion: AL_REVIEW_VERSION,
			dataVersion: AL_FIXTURES_VERSION,
			appliedRevisionId: applied.id,
			appliedRevisionNumber: applied.number,
			savedRevisionId: null,
			configurationSignature: alReviewConfigurationSignature(applied, null),
			conditions: evaluation.conditions,
			incidents: evaluation.incidents,
			revision: 1,
		}
		runtime.snapshot = makeSnapshot({
			state: {
				...createAndeanLogixCaseState(),
				appliedRevision: applied,
				revisions: [applied],
			},
		})
		const user = userEvent.setup()
		const view = renderPartida()
		await user.click(screen.getByRole('button', { name: /Comprobación/ }))
		await user.click(
			screen.getByRole('button', { name: 'Comprobar intervención' }),
		)
		expect(runtime.store.run).toHaveBeenCalledWith({
			kind: 'run_intervention_review',
		})
		runtime.snapshot = {
			...runtime.snapshot!,
			state: { ...runtime.snapshot!.state, reviews: [review] },
		}
		view.rerender(
			<MemoryRouter>
				<AndeanLogixPartida />
			</MemoryRouter>,
		)
		const results = screen.getByRole('region', {
			name: 'Resultados de la revisión',
		})
		expect(within(results).getAllByText('Cumple')).toHaveLength(3)
		expect(
			within(results).getByText(
				'Las operaciones administrativas están protegidas',
			),
		).toBeTruthy()
		expect(
			within(results).queryByText('El panel queda dentro de Operaciones'),
		).toBeNull()
		expect(
			screen.getByText('Objetivo técnico de la intervención cumplido.'),
		).toBeTruthy()
		expect(
			screen.getByText(
				"Ahora puedes realizar el informe final en la sección 'Entrega'.",
			),
		).toBeTruthy()
	})

	it('marks a prior review stale after a saved change and disables checking when stopped', async () => {
		const applied = revision(1)
		const evaluation = evaluateAndeanLogixReview({
			config: applied.config,
			appliedRevisionId: applied.id,
			savedRevisionId: null,
		})
		const review = {
			reviewId: 'review-1',
			at: '2026-03-02T10:00:00Z',
			verifierVersion: AL_REVIEW_VERSION,
			dataVersion: AL_FIXTURES_VERSION,
			appliedRevisionId: applied.id,
			appliedRevisionNumber: applied.number,
			savedRevisionId: null,
			configurationSignature: alReviewConfigurationSignature(applied, null),
			conditions: evaluation.conditions,
			incidents: evaluation.incidents,
			revision: 1,
		}
		runtime.snapshot = makeSnapshot({
			state: {
				...createAndeanLogixCaseState(),
				appliedRevision: applied,
				revisions: [applied],
				savedRevision: { ...revision(2), appliedAt: null },
				reviews: [review],
			},
		})
		const user = userEvent.setup()
		const view = renderPartida()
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
		runtime.snapshot = {
			...runtime.snapshot!,
			state: { ...runtime.snapshot!.state, serviceStatus: 'stopped' },
		}
		view.rerender(
			<MemoryRouter>
				<AndeanLogixPartida />
			</MemoryRouter>,
		)
		expect(
			screen.getByRole('button', { name: 'Comprobar intervención' }),
		).toHaveProperty('disabled', true)
	})

	it('reports a checking failure without marking a condition as failed', async () => {
		runtime.snapshot = makeSnapshot()
		const user = userEvent.setup()
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Comprobación/ }))
		runtime.store.run.mockRejectedValueOnce(new Error('verifier unavailable'))
		await user.click(
			screen.getByRole('button', { name: 'Comprobar intervención' }),
		)
		expect(screen.getByRole('alert').textContent).toBe(
			'No se pudo realizar la comprobación. Inténtalo de nuevo.',
		)
		const results = screen.getByRole('region', {
			name: 'Resultados de la revisión',
		})
		expect(within(results).getAllByText('Sin comprobar')).toHaveLength(3)
		expect(within(results).queryByText('No cumple')).toBeNull()
	})

	it('shows the unprotected initial service as not meeting the access condition', async () => {
		const applied = AL_INITIAL_REVISION
		const evaluation = evaluateAndeanLogixReview({
			config: applied.config,
			appliedRevisionId: applied.id,
			savedRevisionId: null,
		})
		const review = {
			reviewId: 'review-initial',
			at: '2026-03-02T10:00:00Z',
			verifierVersion: AL_REVIEW_VERSION,
			dataVersion: AL_FIXTURES_VERSION,
			appliedRevisionId: applied.id,
			appliedRevisionNumber: applied.number,
			savedRevisionId: null,
			configurationSignature: alReviewConfigurationSignature(applied, null),
			conditions: evaluation.conditions,
			incidents: evaluation.incidents,
			revision: 1,
		}
		runtime.snapshot = makeSnapshot({
			state: { ...createAndeanLogixCaseState(), reviews: [review] },
		})
		const user = userEvent.setup()
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Comprobación/ }))
		const results = screen.getByRole('region', {
			name: 'Resultados de la revisión',
		})
		expect(within(results).getByText('No cumple')).toBeTruthy()
		expect(
			within(results).getByText(
				'El servicio está en ejecución y usa la configuración inicial.',
			),
		).toBeTruthy()
		expect(
			within(results).queryByText(
				/Objetivo técnico de la intervención cumplido/,
			),
		).toBeNull()
	})

	it('delivers partial work with zero old-inspector results and keeps receipt retry and presented preview', async () => {
		const user = userEvent.setup()
		runtime.snapshot = makeSnapshot({
			state: {
				...createAndeanLogixCaseState(),
				appliedRevision: AL_INITIAL_REVISION,
				revisions: [],
			},
			work: { ...emptyAndeanLogixWork(), reportDraft: 'Informe parcial.' },
		})
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Entrega/ }))
		expect(screen.getByRole('region', { name: 'Tu informe' })).toBeTruthy()
		runtime.confirmDelivery.mockResolvedValueOnce(null)
		await user.click(screen.getByRole('button', { name: 'Entregar' }))
		expect(runtime.store.run).toHaveBeenCalledWith({
			kind: 'submit_report',
			text: 'Informe parcial.',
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
			appliedRevision: AL_INITIAL_REVISION,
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
			report: 'Informe presentado.',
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
				verifier: 'andeanlogix-verifier-1',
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
