// @vitest-environment happy-dom

import {
	createTalentoAndinoCaseState,
	emptyTalentoAndinoCaseWork,
	runTalentoAndinoUpload,
	TA_FIXTURES_VERSION,
	TA_FLOW_VERSION,
	TA_INITIAL_REVISION,
	TA_REVIEW_CONDITIONS,
	TA_REVIEW_VERSION,
	type TaExecution,
	type TaFinalClosure,
	type TaReceptionStrategy,
	type TaReview,
	type TaReviewConditionResult,
	type TaRevision,
	taReceptionRevisionLabel,
	taReviewConfigurationSignature,
} from '@cybersim/exercises'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CaseSubmissionError } from '../../src/visual/features/andinapay/state/CaseSubmissionClient'

type Snapshot = {
	state: ReturnType<typeof createTalentoAndinoCaseState>
	work: ReturnType<typeof emptyTalentoAndinoCaseWork>
	revision: number
	storageError: string | null
	persistence?: {
		readonly status: string
		readonly receipts: readonly {
			readonly checkpoint: string
			readonly storedAt?: string
		}[]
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

function revision(
	reception: TaReceptionStrategy = 'content_validation',
	number = 1,
	id = `R${number}`,
): TaRevision {
	return {
		...TA_INITIAL_REVISION,
		id,
		number,
		reception,
		label: taReceptionRevisionLabel(reception),
		savedAt: '2026-12-10T12:00:00.000Z',
		appliedAt: number === 0 ? null : '2026-12-10T12:05:00.000Z',
	}
}

function execution(
	state: Snapshot['state'],
	id = 'TA-TEST-1',
	fixtureId = 'T01',
): TaExecution {
	const observed = runTalentoAndinoUpload({
		revision: state.appliedRevision,
		fixtureId,
		origin: 'form',
	})
	const fixture =
		fixtureId === 'T01' ? { field: 'cv' as const } : { field: 'photo' as const }
	return {
		id,
		at: '2026-12-10T12:06:00.000Z',
		origin: 'student',
		operation: 'upload_form',
		fixtureId,
		field: observed.field ?? fixture.field,
		actor: 'candidato-1',
		channel: null,
		revisionId: state.appliedRevision.id,
		revisionNumber: state.appliedRevision.number,
		inventoryVersion: 'recepcion:content_validation',
		expected: 'unknown',
		expectedText: '',
		observed,
		interpretation: '',
		cannotInterpret: true,
	}
}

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
	statuses: Partial<
		Record<
			(typeof TA_REVIEW_CONDITIONS)[number]['id'],
			'met' | 'not_met' | 'incident'
		>
	> = {},
	reviewId = 'review-1',
): TaReview {
	const conditions: TaReviewConditionResult[] = TA_REVIEW_CONDITIONS.map(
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
		documentState: {
			isolated: [...state.documentState.isolated],
			deleted: [...state.documentState.deleted],
			migrated: [...state.documentState.migrated],
		},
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
	runtime.confirmDelivery.mockReset()
	vi.clearAllMocks()
})

describe('TalentoAndinoPartida', () => {
	it('opens with five activities and shared editable panels without locks or old labels', async () => {
		runtime.snapshot = makeSnapshot()
		runtime.notes = [
			{
				id: 'note-1',
				title: 'Observación de prueba',
				state: 'active',
				currentRevision: 1,
				revisions: [
					{
						noteType: 'observation',
						text: 'La recepción admitió un archivo incompatible.',
						resourceRefs: [],
					},
				],
			},
		]
		const user = userEvent.setup()
		const { rerender } = renderPartida()

		expect(
			screen.getByRole('heading', {
				name: 'TalentoAndino: archivos inesperados',
			}),
		).toBeTruthy()
		expect(
			screen.getByText(
				'TalentoAndino es una bolsa de empleo en línea. Las personas que buscan trabajo envían su hoja de vida y su fotografía desde el portal, y el equipo de Reclutamiento revisa las postulaciones.',
			),
		).toBeTruthy()
		expect(
			screen.getByText(
				'Reclutamiento encontró archivos que requieren revisión y dejó los nuevos envíos en espera. Investiga qué ocurrió, trata los archivos sospechosos y restablece la recepción de documentos válidos.',
			),
		).toBeTruthy()
		expect(
			screen.getByText(
				'En el PC de TalentoAndino puedes leer el aviso en Correo, ver lo que usa un postulante en Portal TalentoAndino, consultar archivos y registros en Administración TalentoAndino, revisar la recepción de documentos en Visual Studio Code y controlar el servicio en Despliegue.',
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
		expect(screen.queryByRole('button', { name: 'Abrir Correo' })).toBeNull()
		expect(document.querySelector('[data-editable]')).toBeNull()

		await user.click(within(nav).getByRole('button', { name: /Investigación/ }))
		expect(
			screen.getByRole('region', {
				name: 'Diagnóstico',
			}),
		).toBeTruthy()
		expect(screen.getByRole('heading', { name: 'Diagnóstico' })).toBeTruthy()
		expect(
			screen.getByLabelText('Diagnóstico', { selector: 'textarea' }),
		).toBeTruthy()
		expect(screen.getByText('Observación de prueba')).toBeTruthy()
		expect(screen.queryByText('Presentar diagnóstico')).toBeNull()
		expect(screen.queryByRole('button', { name: 'No lo sé' })).toBeNull()

		await user.click(within(nav).getByRole('button', { name: /Intervención/ }))
		expect(
			screen.getByRole('region', {
				name: 'Notas de la intervención',
			}),
		).toBeTruthy()
		expect(
			screen.getByRole('heading', { name: 'Notas de la intervención' }),
		).toBeTruthy()
		expect(
			screen.getByText(
				'Puedes revisar la recepción en Visual Studio Code, gestionar los archivos en Administración TalentoAndino y controlar el servicio en Despliegue.',
			),
		).toBeTruthy()
		expect(screen.queryByText('Pasar a verificación')).toBeNull()

		await user.click(within(nav).getByRole('button', { name: /Comprobación/ }))
		expect(
			screen.getByText(
				'Pulsa Comprobar intervención para revisar el estado actual.',
			),
		).toBeTruthy()
		expect(screen.getByText('Condiciones de la intervención')).toBeTruthy()
		for (const name of [
			'Cambios en uso',
			'Recepción de documentos',
			'Archivos del incidente',
		])
			expect(screen.getByText(name)).toBeTruthy()
		expect(
			screen.queryByText(
				'El portal usa las reglas y los cambios de archivos guardados',
			),
		).toBeNull()
		expect(
			screen.getByText(
				'Aún no hay un envío del Portal con los cambios en uso. Puedes enviar un documento de ejemplo desde Portal TalentoAndino.',
			),
		).toBeTruthy()
		const region = screen.getByRole('region', {
			name: 'Resultados de la revisión',
		})
		expect(within(region).getAllByText('No cumple')).toHaveLength(2)
		expect(within(region).getAllByText('Sin comprobar')).toHaveLength(1)
		await user.click(
			screen.getByRole('button', { name: 'Comprobar intervención' }),
		)
		expect(runtime.store.run).toHaveBeenCalledWith({
			kind: 'run_intervention_review',
		})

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
		expect(
			within(
				screen.getByRole('navigation', { name: 'Actividades del expediente' }),
			).getByText('Diagnóstico guardado'),
		).toBeTruthy()
		expect(
			screen.queryByText(
				/Configuración inicial|Versión inicial|Revisión inicial|Versión en uso/,
			),
		).toBeNull()
	})

	it('shows real evidence, automatic observation and student upload separately, and recalculates the summary', async () => {
		const user = userEvent.setup()
		const applied = revision('content_validation', 1)
		const base = {
			...createTalentoAndinoCaseState(),
			appliedRevision: applied,
			revisions: [applied],
			documentState: {
				isolated: [],
				deleted: ['LG02', 'LG03'],
				migrated: [],
			},
		}
		const upload = execution(base)
		const withUpload = { ...base, executions: [upload] }
		const review = makeReview(withUpload)
		const state = { ...withUpload, reviews: [review] }
		runtime.snapshot = makeSnapshot({ state })
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Comprobación/ }))

		const region = screen.getByRole('region', {
			name: 'Resultados de la revisión',
		})
		expect(within(region).getAllByText('Cumple')).toHaveLength(3)
		expect(
			within(region).getByText(
				'Tu envío por el Portal: cv_ana.pdf fue recibido y quedó disponible.',
			),
		).toBeTruthy()
		expect(
			within(region).getByText('Eliminados: pagina.php, foto.jpg.'),
		).toBeTruthy()
		expect(
			screen.getByText(
				'Comprobación automática: con los casos inertes evaluados, el servicio admitió los documentos válidos y rechazó los archivos fuera de las reglas.',
			),
		).toBeTruthy()
		expect(
			screen.getByText('Objetivo técnico de la intervención cumplido.'),
		).toBeTruthy()
		expect(
			screen.getByText(
				/no demuestra que el portal carezca de otras vulnerabilidades/,
			),
		).toBeTruthy()
		expect(
			within(
				screen.getByRole('navigation', { name: 'Actividades del expediente' }),
			).getByText('3 de 3 condiciones cumplen'),
		).toBeTruthy()

		cleanup()
		const withoutUpload = { ...base }
		const automaticOnly = makeReview(withoutUpload)
		runtime.snapshot = makeSnapshot({
			state: { ...withoutUpload, reviews: [automaticOnly] },
		})
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Comprobación/ }))
		expect(
			screen.getByText(
				'Aún no hay un envío del Portal con los cambios en uso. Puedes enviar un documento de ejemplo desde Portal TalentoAndino.',
			),
		).toBeTruthy()
		expect(
			within(
				screen.getByRole('region', { name: 'Resultados de la revisión' }),
			).queryByText(/fue recibido y quedó disponible/),
		).toBeNull()
		expect(screen.getByText(/^Comprobación automática:/)).toBeTruthy()
		expect(
			within(
				screen.getByRole('navigation', { name: 'Actividades del expediente' }),
			).getByText('2 de 3 condiciones cumplen'),
		).toBeTruthy()
	})

	it('updates deployment on saved changes and marks stale service or inventory separately', async () => {
		const user = userEvent.setup()
		const applied = revision('content_validation', 1)
		const reviewState = {
			...createTalentoAndinoCaseState(),
			appliedRevision: applied,
			revisions: [applied],
			documentState: { isolated: [], deleted: [], migrated: [] },
		}
		const review = makeReview(reviewState)
		const saved = revision('pending_review', 2)
		runtime.snapshot = makeSnapshot({
			state: {
				...reviewState,
				reviews: [review],
				savedRevision: { ...saved, appliedAt: null },
			},
		})
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Comprobación/ }))
		expect(
			screen.getByText('Hay cambios guardados pendientes de aplicar.'),
		).toBeTruthy()
		expect(screen.queryByText(/El servicio cambió después/)).toBeNull()

		cleanup()
		const appliedNext = {
			...applied,
			id: 'R2',
			number: 2,
			reception: 'pending_review' as const,
		}
		runtime.snapshot = makeSnapshot({
			state: {
				...reviewState,
				appliedRevision: appliedNext,
				revisions: [applied, appliedNext],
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
		expect(screen.queryByText(/^Comprobación automática:/)).toBeNull()
		const staleRegion = screen.getByRole('region', {
			name: 'Resultados de la revisión',
		})
		expect(within(staleRegion).getAllByText('Cumple')).toHaveLength(1)
		expect(within(staleRegion).getAllByText('Sin comprobar')).toHaveLength(1)

		cleanup()
		runtime.snapshot = makeSnapshot({
			state: {
				...reviewState,
				reviews: [review],
				documentState: { isolated: ['LG02'], deleted: [], migrated: [] },
			},
		})
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Comprobación/ }))
		expect(
			screen.getByText(
				'La comprobación anterior se invalidó porque cambió el tratamiento de los archivos del incidente. Puedes comprobarlo de nuevo.',
			),
		).toBeTruthy()
		expect(
			screen.getByText(
				'Pendientes de tratar: foto.jpg. Aislados: pagina.php. Se conservan como medida de contención.',
			),
		).toBeTruthy()
		expect(
			screen.getByRole('button', { name: 'Comprobar intervención' }),
		).toHaveProperty('disabled', false)
	})

	it('communicates stopped service, tool failure and incomplete checks without false success', async () => {
		const user = userEvent.setup()
		runtime.snapshot = makeSnapshot({
			state: { ...createTalentoAndinoCaseState(), serviceStatus: 'stopped' },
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
		runtime.store.run.mockRejectedValueOnce(new Error('tool failed'))
		runtime.snapshot = makeSnapshot()
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Comprobación/ }))
		await user.click(
			screen.getByRole('button', { name: 'Comprobar intervención' }),
		)
		expect(
			screen.getByText(
				'No se pudo ejecutar la comprobación. Inténtalo de nuevo.',
			),
		).toBeTruthy()

		cleanup()
		const state = createTalentoAndinoCaseState()
		const incidentReview = makeReview(
			state,
			{
				valid_documents: 'incident',
				rejects_invalid: 'incident',
			},
			'review-incident',
		)
		runtime.snapshot = makeSnapshot({
			state: { ...state, reviews: [incidentReview] },
		})
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Comprobación/ }))
		expect(
			screen.getAllByText(
				'No se pudo ejecutar la comprobación. Inténtalo de nuevo.',
			).length,
		).toBeGreaterThan(0)
		expect(
			screen.queryByText('Objetivo técnico de la intervención cumplido.'),
		).toBeNull()
		expect(
			within(
				screen.getByRole('navigation', { name: 'Actividades del expediente' }),
			).getByText(/condiciones cumplen/),
		).toBeTruthy()
	})

	it('delivers with the exact shared notices and keeps confirmation separate from a new delivery', async () => {
		const user = userEvent.setup()
		runtime.snapshot = makeSnapshot()
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Entrega/ }))
		expect(
			screen.getByText(
				'Se guardarán tu diagnóstico, tu decisión, los cambios que usa el servicio, tus comprobaciones y el informe. Después de entregar, podrás consultar tu trabajo.',
			),
		).toBeTruthy()
		expect(screen.getByRole('region', { name: 'Tu informe' })).toBeTruthy()
		await user.click(screen.getByRole('button', { name: 'Entregar' }))
		expect(
			screen.getByText('Escribe el informe antes de entregar.'),
		).toBeTruthy()
		expect(runtime.store.run).not.toHaveBeenCalledWith(
			expect.objectContaining({ kind: 'submit_report' }),
		)

		cleanup()
		runtime.snapshot = makeSnapshot({
			state: {
				...createTalentoAndinoCaseState(),
				savedRevision: { ...revision('pending_review', 2), appliedAt: null },
			},
			work: {
				...emptyTalentoAndinoCaseWork(),
				reportDraft: 'Informe breve.',
			},
		})
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Entrega/ }))
		expect(
			screen.getByText(
				'Hay cambios guardados pendientes de aplicar. La entrega conservará los cambios que usa el servicio.',
			),
		).toBeTruthy()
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
		runtime.confirmDelivery.mockReset()
		runtime.store.run.mockRejectedValueOnce(new Error('network'))
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Entrega/ }))
		await user.click(screen.getByRole('button', { name: 'Entregar' }))
		expect(
			screen.getByText('No se pudo enviar la entrega. Tu trabajo se conserva.'),
		).toBeTruthy()

		cleanup()
		runtime.store.run.mockRejectedValueOnce(
			new CaseSubmissionError(
				409,
				'DELIVERABLE_NOTE_REVISION_NOT_FOUND',
				'Note revision',
			),
		)
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Entrega/ }))
		await user.click(screen.getByRole('button', { name: 'Entregar' }))
		expect(screen.getByRole('alert').textContent).toBe(
			'No se pudo verificar una nota adjunta. Selecciónala de nuevo o quítala antes de volver a entregar.',
		)
		expect(screen.getByRole('textbox').getAttribute('disabled')).toBeNull()
		expect(runtime.confirmDelivery).not.toHaveBeenCalled()

		cleanup()
		runtime.store.run.mockClear()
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
				receipts: [
					{ checkpoint: 'report', storedAt: '2026-12-10T12:00:00.000Z' },
				],
				finalReceipt: null,
			},
		})
		runtime.confirmDelivery.mockResolvedValueOnce({
			id: 'delivery-1',
			contentHash: 'sha256:x',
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
		await user.click(screen.getByRole('button', { name: /Entrega/ }))
		expect(screen.getAllByText(/Entrega recibida\./).length).toBeGreaterThan(0)
		expect(
			screen.getByText(/La valoración queda pendiente del docente\./),
		).toBeTruthy()
	})

	it('shows the presented work with shared read-only previews including attached notes', async () => {
		const user = userEvent.setup()
		const state = createTalentoAndinoCaseState()
		const deliverables = {
			diagnosis: {
				notes: [
					{
						noteId: 'note-1',
						revision: 1,
						noteType: 'observation' as const,
						text: 'Nota de observación presentada.',
						resourceRefs: [],
					},
				],
				additionalText: 'Diagnóstico presentado.',
				omitNotes: false,
			},
			decision: {
				notes: [],
				additionalText: 'Decisión presentada.',
				omitNotes: true,
			},
			interpretation: null,
			report: {
				notes: [
					{
						noteId: 'note-2',
						revision: 1,
						noteType: 'action' as const,
						text: 'Nota de acción presentada.',
						resourceRefs: [],
					},
				],
				additionalText: 'Informe presentado.',
				omitNotes: false,
			},
		}
		const closure: TaFinalClosure = {
			revision: 2,
			report: 'Informe manual que no debe anteponerse.',
			diagnosis: 'Diagnóstico presentado.',
			decision: 'Decisión presentada.',
			appliedRevision: state.appliedRevision,
			deliverables,
			executions: [],
			reviews: [],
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
			},
			work: {
				...emptyTalentoAndinoCaseWork(),
				reportDraft: 'Informe presentado.',
				diagnosisDraft: 'Diagnóstico presentado.',
				decision: 'Decisión presentada.',
				deliverables,
				closure,
			},
			persistence: {
				status: 'synchronized',
				receipts: [{ checkpoint: 'report' }],
				finalReceipt: { id: 'delivery-1', contentHash: 'sha256:x' },
			},
		})
		renderPartida()
		await user.click(screen.getByRole('button', { name: /Investigación/ }))
		expect(screen.getByText('Diagnóstico presentado.')).toBeTruthy()
		expect(screen.getByText('Nota de observación presentada.')).toBeTruthy()
		expect(
			screen.queryByLabelText('Diagnóstico', { selector: 'textarea' }),
		).toBeNull()
		await user.click(screen.getByRole('button', { name: /Intervención/ }))
		expect(screen.getByText('Decisión presentada.')).toBeTruthy()
		expect(document.querySelectorAll('textarea')).toHaveLength(0)
		await user.click(screen.getByRole('button', { name: /Entrega/ }))
		expect(screen.getByText('Trabajo presentado')).toBeTruthy()
		expect(screen.getByText('Informe presentado.')).toBeTruthy()
		expect(screen.getByText('Nota de acción presentada.')).toBeTruthy()
		expect(
			screen.queryByText('Informe manual que no debe anteponerse.'),
		).toBeNull()
		expect(screen.queryByRole('button', { name: 'Entregar' })).toBeNull()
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
