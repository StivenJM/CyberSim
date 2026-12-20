import {
	AL_INITIAL_REVISION,
	type AlRevision,
	runAndeanLogixExecution,
} from '@cybersim/exercises'
import { describe, expect, it } from 'vitest'

import { ANDEANLOGIX_MAIL } from '../src/visual/features/andeanlogix/data/mailbox'
import { buildAlTimeline } from '../src/visual/features/andeanlogix/state/timeline'

const REFERENCE: AlRevision = {
	...AL_INITIAL_REVISION,
	id: 'R1',
	number: 1,
	config: {
		guard: 'server_roles',
		maintenanceBypass: false,
		adminIngress: 'ops_only',
		adminService: true,
		publicTracking: true,
	},
	label: 'Sesión y política del servicio',
	savedAt: '2026-03-02T09:05:00Z',
	appliedAt: '2026-03-02T09:06:00Z',
}

describe('AndeanLogix incident narrative and timeline', () => {
	it('adds the containment paragraph in order and preserves the incident attachments', () => {
		const mail = ANDEANLOGIX_MAIL.find(
			(entry) => entry.id === 'al-mail-incident-v1',
		)
		expect(mail?.paragraphs).toEqual([
			'Hola, equipo:',
			'Esta mañana encontramos que los envíos SH-299 y SH-300 aparecen como cancelados. El equipo de Operaciones nos confirmó que no reconoce esas cancelaciones y, por ahora, no sabemos quién las realizó.',
			'Como medida inicial, a las 08:18 UTC, Infraestructura limitó el acceso al servicio de administración a la red de Operaciones. El seguimiento de envíos para los clientes continúa disponible.',
			'Necesitamos investigar qué ocurrió y revisar cómo evitar que se repita. Durante la revisión, tengamos en cuenta que el personal de Operaciones debe poder seguir gestionando los envíos y que los clientes necesitan consultar su estado.',
			'Gracias,',
			'Equipo de Soporte',
		])
		expect(mail?.attachments.map((entry) => entry.name)).toEqual([
			'access.log',
			'incident-shipments.json',
		])
	})

	it('formats historical events with explicit session evidence and no invented prior state', () => {
		const timeline = buildAlTimeline([])
		const canceled = timeline.find((entry) =>
			entry.technical.includes('shipment=SH-299'),
		)
		expect(canceled?.title).toBe('Envío cancelado')
		expect(canceled?.facts).toEqual([
			'Resultado del servicio · Operación aceptada',
			'Estado registrado · Cancelado',
			'Sesión asociada · Ninguna',
		])
		expect(canceled?.facts.join(' ')).not.toContain('in_transit')
		const login = timeline.find((entry) =>
			entry.technical.includes('event=login'),
		)
		expect(login?.title).toBe('Inicio de sesión registrado')
		expect(login?.detail).toContain('d1')
		expect(login?.facts).toEqual([])
		const missingSession = buildAlTimeline(
			[],
			'2026-03-02T08:11:00Z request=h2 network=public method=POST action=cancel shipment=SH-300 response=200 state=cancelled',
		)[0]
		expect(missingSession?.facts).toEqual([
			'Resultado del servicio · Operación aceptada',
			'Estado registrado · Cancelado',
			'Sin información de sesión',
		])
	})

	it('keeps the revision of an execution from before a later restart', () => {
		const execution = runAndeanLogixExecution({
			at: '2026-03-02T10:00:00Z',
			id: 'EX-OLD',
			origin: 'panel',
			revision: REFERENCE,
			request: {
				action: 'tracking',
				method: 'GET',
				network: 'public',
				actor: 'anonymous',
				target: 'SH-302',
			},
			maintenance: false,
			precondition: 'clean',
			expectation: '',
			expectationRecordedAfterRun: false,
		})
		const row = buildAlTimeline([execution]).find(
			(entry) => entry.key === 'execution:EX-OLD',
		)
		expect(row?.facts).toContain(
			'Operación observada · Consultar seguimiento en SH-302',
		)
		expect(row?.facts).toContain('Resultado del servicio · Operación aceptada')
		expect(row?.facts).toContain('Revisión aplicada · R1')
		expect(row?.facts).toContain('Estado registrado · Pendiente')
	})
})
