import {
	createNubeAndinaCaseState,
	emptyNubeAndinaWork,
	ND_FIXTURES_VERSION,
	ND_PROFILE_REVIEW_CONDITIONS,
	ND_REVIEW_VERSION,
	type NdRevision,
	ndReviewConfigurationSignature,
} from '@cybersim/exercises'
import { describe, expect, it } from 'vitest'
import { mergeNotificationFacts } from '../src/visual/features/case-notifications/ledger'
import {
	NUBEANDINA_RESOLVED_IDS,
	NUBEANDINA_RESOLVED_PREFIXES,
	nubeAndinaNotificationFacts,
} from '../src/visual/features/case-notifications/nubeAndinaNotifications'
import {
	ND_INCIDENT_MAIL_ID,
	ND_INCIDENT_VIEW_MATERIAL_LINES,
	ND_MAIL,
	ND_NOTICE_BODY,
	ND_NOTICE_TITLE,
	ND_SERVICE_CONTEXT_LINES,
	ND_SUMMARY_ATTACHMENT,
} from '../src/visual/features/nubeandina/data/mailbox'
import type { NubeAndinaSnapshot } from '../src/visual/features/nubeandina/state/caseProgress'

const ATTEMPT = { attemptId: 'nd-attempt-1', explored: false }

const APPLIED: NdRevision = {
	...createNubeAndinaCaseState().appliedRevision,
	id: 'R1',
	number: 1,
	diff: 'P4',
	commit: 'eager',
	dependency: '1.4.0',
	label: 'Opción 4',
	savedAt: '2026-10-20T09:05:00Z',
	appliedAt: '2026-10-20T09:06:00Z',
}

function snapshot(
	overrides: Partial<NubeAndinaSnapshot['state']> = {},
	workOverrides: Partial<NubeAndinaSnapshot['work']> = {},
	persistence?: NubeAndinaSnapshot['persistence'],
): NubeAndinaSnapshot {
	return {
		state: { ...createNubeAndinaCaseState(), ...overrides },
		work: { ...emptyNubeAndinaWork(), ...workOverrides },
		revision: 1,
		storageError: null,
		...(persistence ? { persistence } : {}),
	}
}

function ids(facts: ReturnType<typeof nubeAndinaNotificationFacts>) {
	return facts.map((fact) => fact.id)
}

describe('nubeAndina notification facts', () => {
	it('emits the exact initial Operaciones notice and mail guidance', () => {
		const unread = nubeAndinaNotificationFacts(snapshot(), ATTEMPT)
		expect(ids(unread)).toEqual(['nd:notice'])
		expect(unread[0]).toMatchObject({
			title: 'Nuevo mensaje de Operaciones',
			text: 'Operaciones informó de un cambio de permisos. Puedes leer el aviso en Correo.',
			tone: 'pending',
			pending: true,
		})
		const read = nubeAndinaNotificationFacts(
			snapshot({ noticeRead: true }),
			ATTEMPT,
		)
		expect(ids(read)).toEqual(['nd:mail-read', 'nd:records-guidance'])
		expect(read[0]).toMatchObject({
			title: 'Aviso consultado',
			text: 'Ya abriste el mensaje de Operaciones.',
			tone: 'confirmed',
			pending: false,
		})
		expect(read[1]).toMatchObject({
			title: 'Registros del servicio',
			text: 'En Despliegue puedes consultar los registros relacionados con el incidente.',
		})
	})

	it('does not infer comprehension from legacy evidence markers', () => {
		const consulted = snapshot({
			noticeRead: true,
			materialsSeen: ['nd:evidence:S04'],
		})
		expect(
			nubeAndinaNotificationFacts(consulted, ATTEMPT).some(
				(fact) => fact.id === 'nd:case-tools',
			),
		).toBe(false)
		const afterProgress = nubeAndinaNotificationFacts(
			snapshot({
				noticeRead: true,
				materialsSeen: ['nd:evidence:S04'],
				savedRevision: { ...APPLIED, appliedAt: null },
			}),
			ATTEMPT,
		)
		expect(afterProgress.some((fact) => fact.id === 'nd:case-tools')).toBe(
			false,
		)
	})

	it('emits saved, applied and delivery with exact copy and reload dedupe', () => {
		const saved = nubeAndinaNotificationFacts(
			snapshot({
				noticeRead: true,
				savedRevision: { ...APPLIED, appliedAt: null },
			}),
			ATTEMPT,
		)
		expect(
			saved.find((fact) => fact.id === 'nd:change-saved:R1'),
		).toMatchObject({
			title: 'Cambios guardados',
			text: 'Los cambios están guardados. Puedes ponerlos en uso desde Despliegue.',
			tone: 'pending',
			pending: true,
		})
		expect(saved.some((fact) => fact.id.startsWith('nd:change-applied:'))).toBe(
			false,
		)

		const appliedState = {
			noticeRead: true,
			appliedRevision: APPLIED,
			revisions: [APPLIED],
		}
		const applied = nubeAndinaNotificationFacts(snapshot(appliedState), ATTEMPT)
		expect(
			applied.find((fact) => fact.id === 'nd:change-applied:R1'),
		).toMatchObject({
			title: 'Cambios en uso',
			text: 'El servicio ya usa los cambios guardados.',
			tone: 'confirmed',
		})

		const review = {
			reviewId: 'review-1',
			at: '2026-10-20T10:10:00Z',
			verifierVersion: ND_REVIEW_VERSION,
			dataVersion: ND_FIXTURES_VERSION,
			appliedRevisionId: 'R1',
			appliedRevisionNumber: 1,
			savedRevisionId: null,
			configurationSignature: ndReviewConfigurationSignature(APPLIED, null),
			conditions: ND_PROFILE_REVIEW_CONDITIONS.map((definition) => ({
				conditionId: definition.id,
				status: 'met' as const,
				summary: 'Resumen.',
			})),
			incidents: [],
			revision: 1,
		}
		const withReview = nubeAndinaNotificationFacts(
			snapshot({ ...appliedState, reviews: [review] }),
			ATTEMPT,
		)
		expect(
			withReview.some((fact) => fact.id.startsWith('nd:result-available:')),
		).toBe(false)

		const delivery = nubeAndinaNotificationFacts(
			snapshot(
				{ noticeRead: true, reportSubmitted: true },
				{},
				{
					activityAttemptId: 'act-1',
					attemptId: 'nd-attempt-1',
					serverRevision: 3,
					contentHash: 'sha256:abc',
					status: 'synchronized',
					message: null,
					receipts: [
						{
							operationId: 'op',
							checkpoint: 'report',
							revision: 3,
							contentHash: 'sha256:abc',
							requestHash: 'sha256:def',
							storedAt: '2026-10-20T11:00:00Z',
						},
					],
					pendingCheckpoint: null,
					finalReceipt: { id: 'delivery-1', contentHash: 'sha256:abc' },
				},
			),
			ATTEMPT,
		)
		expect(
			delivery.find((fact) => fact.id === 'nd:delivery-received:delivery-1'),
		).toMatchObject({
			title: 'Entrega recibida',
			text: 'Entrega recibida. La valoración queda pendiente del docente.',
			tone: 'confirmed',
		})

		const facts = nubeAndinaNotificationFacts(snapshot(), ATTEMPT)
		const first = mergeNotificationFacts([], facts, {
			now: '2026-10-20T11:10:00Z',
			seedAllSeen: true,
			resolvePrefixes: NUBEANDINA_RESOLVED_PREFIXES,
		})
		const reload = mergeNotificationFacts(first.records, facts, {
			now: '2026-10-20T11:20:00Z',
			seedAllSeen: true,
			resolvePrefixes: NUBEANDINA_RESOLVED_PREFIXES,
		})
		expect(reload.changed).toBe(false)
	})

	it('stays silent without an attempt scope and exposes historical resolution', () => {
		expect(
			nubeAndinaNotificationFacts(snapshot(), { attemptId: null }),
		).toEqual([])
		expect(NUBEANDINA_RESOLVED_PREFIXES).toEqual(
			expect.arrayContaining([
				'nd:guidance:',
				'nd:revision-pending:',
				'nd:stale-selection:',
				'nd:exec:',
				'nd:pending-checks:',
				'nd:reopened:',
				'nd:change-saved:',
			]),
		)
		expect(NUBEANDINA_RESOLVED_IDS).toEqual(
			expect.arrayContaining([
				'nd:save-pending',
				'nd:delivery-pending',
				'nd:guidance:resources',
				'nd:guidance:diagnosis',
				'nd:report-requested',
				'nd:technical-received',
			]),
		)
	})

	it('keeps the new mail, attachment summary and incident material data', () => {
		const incident = ND_MAIL.find((mail) => mail.id === ND_INCIDENT_MAIL_ID)
		expect(incident).toMatchObject({
			sender: 'Camila Torres · Operaciones',
			subject: 'Cambio de permisos al abrir un evento',
			date: '2026-10-20T09:40:00Z',
			preview: 'Se registró un cambio de rol que Operaciones no reconoce.',
		})
		expect(incident?.paragraphs).toEqual([
			'Hola, equipo:',
			'Esta mañana, al abrir un evento, se registró un cambio en los permisos de una cuenta de organizador. La cuenta pasó a tener acceso de administrador y el equipo no reconoce haber realizado ese cambio.',
			'El cambio ocurrió mientras el servicio recuperaba la vista de trabajo guardada para ese evento. Conservamos la solicitud y los registros disponibles para que puedan revisarlos.',
			'Por favor, investiguen qué ocurrió y revisen el servicio. Los organizadores necesitan seguir abriendo sus eventos con sus preferencias de visualización.',
			'Gracias,\nEquipo de Operaciones',
		])
		expect(ND_SUMMARY_ATTACHMENT).toBe(`Servicio: gestión de eventos.
Operación afectada: recuperación de la vista de trabajo de un evento.
Evento: EVT-204.
Observación: se registró un cambio de rol durante la recuperación de la vista.
Cuenta afectada: organizador@empresa.ec.
Material conservado: solicitud asociada al incidente y registros del servicio.
Identidad de quien alteró la solicitud: no determinada.
Los registros completos se consultan en Despliegue.`)
		expect(ND_INCIDENT_VIEW_MATERIAL_LINES[0]).toBe(
			'Nombre: Vista guardada del incidente',
		)
		expect(ND_INCIDENT_VIEW_MATERIAL_LINES[1]).toBe(
			'Descripción: Datos recibidos al recuperar la vista de trabajo del evento EVT-204.',
		)
		expect(ND_SERVICE_CONTEXT_LINES).toEqual([
			'Cuenta de servicio: nubeandina-api',
			'Acceso a datos: lectura de eventos y actualización de datos de usuarios.',
		])
		expect(ND_NOTICE_TITLE).toBe('Nuevo mensaje de Operaciones')
		expect(ND_NOTICE_BODY).toBe(
			'Operaciones informó de un cambio de permisos. Puedes leer el aviso en Correo.',
		)
	})
})
