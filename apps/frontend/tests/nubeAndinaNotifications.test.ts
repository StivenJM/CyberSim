import {
	createNubeAndinaCaseState,
	emptyNubeAndinaWork,
	ND_FIXTURES_VERSION,
	ND_INITIAL_REVISION,
	ND_REVIEW_CONDITIONS,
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
	ND_MAIL,
	ND_NOTICE_BODY,
	ND_NOTICE_TITLE,
} from '../src/visual/features/nubeandina/data/mailbox'
import type { NubeAndinaSnapshot } from '../src/visual/features/nubeandina/state/caseProgress'

const ATTEMPT = { attemptId: 'nd-attempt-1', explored: false }

const APPLIED: NdRevision = {
	...ND_INITIAL_REVISION,
	id: 'R1',
	number: 1,
	diff: 'N3',
	commit: 'staged',
	dependency: '1.4.0',
	label: 'Restaurar campos de datos definidos',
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
	it('emits the exact initial Operaciones notice and mail confirmation', () => {
		const unread = nubeAndinaNotificationFacts(snapshot(), ATTEMPT)
		expect(ids(unread)).toEqual(['nd:notice'])
		expect(unread[0]).toMatchObject({
			title: 'Nuevo mensaje de Operaciones',
			text: 'Operaciones dejó un aviso sobre cambios inesperados al recuperar vistas de trabajo. Puedes leerlo en Correo, en el PC de NubeAndina.',
			tone: 'pending',
			pending: true,
		})
		const read = nubeAndinaNotificationFacts(
			snapshot({ noticeRead: true }),
			ATTEMPT,
		)
		expect(ids(read)).toEqual(['nd:mail-read'])
		expect(read[0]).toMatchObject({
			title: 'Aviso consultado',
			text: 'Ya abriste el mensaje. En Administración NubeAndina puedes revisar las evidencias y los registros.',
			tone: 'confirmed',
			pending: false,
		})
	})

	it('emits tools after evidence consult and avoids late guidance after progress', () => {
		const consulted = snapshot({
			noticeRead: true,
			materialsSeen: ['nd:evidence:S04'],
		})
		expect(
			nubeAndinaNotificationFacts(consulted, ATTEMPT).find(
				(fact) => fact.id === 'nd:case-tools',
			),
		).toMatchObject({
			title: 'Herramientas del caso',
			text: 'Puedes comparar los registros del incidente con lo que ocurre al abrir un evento y recuperar su vista de trabajo. El código del servicio está en Visual Studio Code.',
			tone: 'pending',
		})
		const routine = snapshot({
			noticeRead: true,
			materialsSeen: ['nd:evidence:S01'],
		})
		expect(
			nubeAndinaNotificationFacts(routine, ATTEMPT).some(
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

	it('emits saved, applied, review result and delivery with exact copy and reload dedupe', () => {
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
			text: 'Tu cambio está guardado. Puedes ponerlo en uso desde Despliegue.',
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
			text: 'El servicio ya usa tus cambios. Puedes volver a abrir un evento y comprobar si se conserva tu vista de trabajo.',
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
			conditions: ND_REVIEW_CONDITIONS.map((definition) => ({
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
			withReview.find((fact) => fact.id === 'nd:result-available:review-1'),
		).toMatchObject({
			title: 'Resultado disponible',
			text: 'Revisa qué datos se conservaron y qué cambios observaste. Puedes usar ese resultado en tu informe.',
			tone: 'pending',
		})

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
			text: 'Tu trabajo quedó guardado. La valoración queda pendiente del docente.',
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

	it('keeps the literal S7 mail, preview and reference data', () => {
		const incident = ND_MAIL.find((mail) => mail.id === ND_INCIDENT_MAIL_ID)
		expect(incident).toMatchObject({
			sender: 'Camila Torres · Operaciones',
			subject: 'Cambios inesperados al recuperar vistas de trabajo',
			date: '2026-10-20T09:40:00Z',
			preview:
				'Operaciones reportó reinicios y cambios de permisos al recuperar vistas de trabajo.',
			attachments: [
				{
					name: 'Resumen de operaciones.txt',
					reference: 'resumen-operaciones',
				},
			],
		})
		expect(ND_NOTICE_TITLE).toBe('Nuevo mensaje de Operaciones')
		expect(ND_NOTICE_BODY).toBe(
			'Operaciones dejó un aviso sobre cambios inesperados al recuperar vistas de trabajo. Puedes leerlo en Correo, en el PC de NubeAndina.',
		)
	})
})
