import {
	createNubeAndinaCaseState,
	emptyNubeAndinaWork,
} from '@cybersim/exercises'
import { describe, expect, it } from 'vitest'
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
	it('emits only the initial Operaciones notice with its literal text', () => {
		const facts = nubeAndinaNotificationFacts(snapshot(), ATTEMPT)
		expect(ids(facts)).toEqual(['nd:notice'])
		expect(facts[0]).toMatchObject({
			title: 'Nuevo mensaje de Operaciones',
			text: 'Hay un aviso sobre cambios al retomar sesiones. Puedes leerlo en Correo, en el PC de NubeAndina.',
			tone: 'pending',
			pending: true,
		})
	})

	it('emits only the read confirmation after the notice is read', () => {
		const facts = nubeAndinaNotificationFacts(
			snapshot({ noticeRead: true }),
			ATTEMPT,
		)
		expect(ids(facts)).toEqual(['nd:mail-read'])
		expect(facts[0]).toMatchObject({
			title: 'Aviso consultado',
			text: 'Ya consultaste el aviso.',
			tone: 'confirmed',
			pending: false,
		})
	})

	it('does not emit automatic notices for reviews, executions or delivery', () => {
		const facts = nubeAndinaNotificationFacts(
			snapshot(
				{
					noticeRead: true,
					reviews: [],
					artifactSubmitted: true,
					reportSubmitted: true,
				},
				{
					diagnosisDraft: 'Diagnóstico.',
					decision: 'Decisión.',
					reportDraft: 'Informe.',
					closure: null,
				},
				{
					activityAttemptId: 'act-1',
					attemptId: 'nd-attempt-1',
					serverRevision: 2,
					contentHash: 'sha256:abc',
					status: 'synchronized',
					message: null,
					receipts: [],
					pendingCheckpoint: null,
					finalReceipt: { id: 'delivery-1', contentHash: 'sha256:abc' },
				},
			),
			{ attemptId: ATTEMPT.attemptId, explored: true },
		)
		expect(ids(facts)).toEqual(['nd:mail-read'])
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
			subject: 'Cambios inesperados al retomar sesiones de trabajo',
			date: '2026-10-20T09:40:00Z',
			preview:
				'Operaciones reportó reinicios y cambios de permisos al retomar sesiones.',
			attachments: [
				{
					name: 'Resumen de operaciones.txt',
					reference: 'resumen-operaciones',
				},
			],
			paragraphs: [
				'Reportamos reinicios del servicio y cambios de permisos al retomar sesiones. También encontramos un cambio en el espacio de trabajo que el equipo no reconoce.',
				'Conservamos las peticiones reportadas y los registros del servicio. Todavía no sabemos quién las originó ni qué explica todos los síntomas.',
				'El equipo necesita seguir guardando y retomando sus filtros, plantillas y preferencias. El portal y el proyecto están disponibles en el PC de análisis.',
			],
		})
		expect(ND_NOTICE_TITLE).toBe('Nuevo mensaje de Operaciones')
		expect(ND_NOTICE_BODY).toBe(
			'Hay un aviso sobre cambios al retomar sesiones. Puedes leerlo en Correo, en el PC de NubeAndina.',
		)
	})
})
