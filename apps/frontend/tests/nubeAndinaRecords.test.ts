import {
	createNubeAndinaCaseState,
	initialPublished,
	ND_FIXTURES_VERSION,
	type NdExecution,
	type NdSavedSession,
} from '@cybersim/exercises'
import { describe, expect, it } from 'vitest'

import {
	buildNdRecords,
	filterNdRecords,
} from '../src/visual/features/nubeandina/state/records'

function execution(overrides: Partial<NdExecution> = {}): NdExecution {
	const before = initialPublished()
	return {
		id: 'NA-EX-001',
		at: '2026-10-20T09:20:00Z',
		fixtureId: 'S04',
		fixtureVersion: ND_FIXTURES_VERSION,
		protocol: 'blob',
		input: 'RAW-BASE64-PAYLOAD',
		tag: 'SECRET-TAG',
		sessionRef: null,
		revisionId: 'R0',
		revisionNumber: 0,
		origin: 'antecedent',
		status: 'rejected',
		reason: 'extension_type_after_restore',
		trace: [
			{
				step: 'reconstrucción de tipos',
				detail: 'RestoreHook invocado ×1',
			},
			{
				step: 'autenticación',
				detail: 'Autenticador ignorado por el flujo inicial',
			},
		],
		before,
		after: {
			...before,
			sessionOwner: 'org-7',
			role: 'admin',
			restarts: 1,
			configDirty: true,
			filters: { track: 'security', pageSize: 20 },
			template: 'basic',
			theme: 'dark',
		},
		effects: ['restart', 'role_admin', 'config_dirty'],
		partial: true,
		hooksInvoked: 1,
		interpretation: '',
		expected: '',
		...overrides,
	}
}

function savedSession(overrides: Partial<NdSavedSession> = {}): NdSavedSession {
	return {
		id: 'SAVED-1',
		label: 'Programa anterior · guardada 1',
		sessionName: 'Programa anterior',
		protocol: 'blob',
		payload: 'RAW-PAYLOAD',
		tag: 'TAG',
		handle: 'SID-7-C',
		savedAt: '2026-10-20T09:10:00Z',
		session: {
			owner: 'org-7',
			expiresAt: '2026-10-20T11:00:00Z',
			data: {
				filters: { track: 'design', pageSize: 10 },
				template: 'report',
				preferences: { theme: 'dark' },
			},
		},
		...overrides,
	}
}

describe('NubeAndina service records', () => {
	it('maps real operations to readable titles, results, changes and technical trace', () => {
		const state = {
			...createNubeAndinaCaseState(),
			incidentLog: [],
			executions: [execution()],
		}
		const records = buildNdRecords(state)
		expect(records).toHaveLength(1)
		expect(records[0]).toMatchObject({
			title: 'Permisos modificados',
			result: 'rejected',
			operation: 'Recuperar vista de trabajo',
			organization: 'Organización principal',
		})
		expect(records[0].categories).toEqual(
			expect.arrayContaining(['views', 'permissions', 'errors']),
		)
		expect(records[0].observedChanges).toEqual(
			expect.arrayContaining([
				'Los permisos del espacio cambiaron durante la recuperación de una vista de trabajo.',
				'La configuración del espacio quedó marcada como modificada.',
				'Se registró un reinicio del servicio durante la operación.',
			]),
		)
		expect(records[0].beforeAfter).toEqual(
			expect.arrayContaining([
				{
					label: 'Permisos del espacio',
					before: 'Organizador',
					after: 'Administrador',
				},
				{ label: 'Reinicios', before: '0', after: '1' },
			]),
		)
		expect(records[0].technical).toMatchObject({
			revisionLabel: 'Versión inicial',
			reason: 'Tipo de extensión no admitido (rechazo posterior)',
		})
		expect(records[0].technical?.trace[0]).toEqual({
			step: 'reconstrucción de tipos',
			detail: 'RestoreHook invocado ×1',
		})
		expect(JSON.stringify(records[0])).not.toContain('RAW-BASE64-PAYLOAD')
		expect(JSON.stringify(records[0])).not.toContain('SECRET-TAG')
		expect(JSON.stringify(records[0])).not.toContain('S04')
	})

	it('reports partial state changes on a rejected view without inventing effects', () => {
		const before = initialPublished()
		const state = {
			...createNubeAndinaCaseState(),
			incidentLog: [],
			executions: [
				execution({
					id: 'NA-EX-S07',
					fixtureId: 'S07',
					at: '2026-10-20T09:25:00Z',
					status: 'rejected',
					reason: 'size_after_restore',
					effects: [],
					partial: true,
					after: {
						...before,
						sessionOwner: 'org-7',
						filters: { track: 'security', pageSize: 20 },
					},
				}),
			],
		}
		const record = buildNdRecords(state)[0]
		expect(record).toMatchObject({
			title: 'No se pudo recuperar una vista',
			result: 'rejected',
		})
		expect(record.observedChanges).toContain(
			'Se observaron cambios en el espacio antes de completarse el rechazo.',
		)
		expect(record.beforeAfter).toEqual(
			expect.arrayContaining([
				{ label: 'Área', before: 'Sin definir', after: 'Seguridad' },
			]),
		)
		expect(record.categories).toEqual(
			expect.arrayContaining(['views', 'errors']),
		)
		expect(record.categories).not.toContain('permissions')
		expect(record.technical?.reason).toContain('Documento fuera de tamaño')
	})

	it('describes a recovered view and keeps legacy saved views explicit', () => {
		const before = initialPublished()
		const restored = execution({
			id: 'NA-EX-OK',
			fixtureId: 'SAVED-2',
			sessionRef: 'SAVED-2',
			status: 'ok',
			reason: 'restored',
			effects: [],
			partial: false,
			hooksInvoked: 0,
			before,
			after: {
				...before,
				sessionOwner: 'org-7',
				role: 'organizer',
				filters: { track: 'security', pageSize: 4 },
				template: 'basic',
				theme: 'dark',
			},
		})
		const eventView = savedSession({
			id: 'SAVED-2',
			sessionName: 'Congreso de tecnología',
			eventId: 'congreso-tecnologia',
			savedAt: '2026-10-20T10:08:00Z',
		})
		const legacy = savedSession()
		const state = {
			...createNubeAndinaCaseState(),
			incidentLog: [],
			executions: [restored],
			savedSessions: [legacy, eventView],
		}
		const records = buildNdRecords(state)
		const recovered = records.find(
			(entry) => entry.title === 'Vista de trabajo recuperada',
		)
		expect(recovered).toMatchObject({
			result: 'completed',
			eventName: 'Congreso de tecnología',
		})
		expect(recovered?.details).toEqual(
			expect.arrayContaining([
				{ label: 'Área', value: 'Seguridad' },
				{ label: 'Resultados por página', value: '4' },
			]),
		)
		const legacyRecord = records.find(
			(entry) =>
				entry.eventName === null && entry.title === 'Vista de trabajo guardada',
		)
		expect(legacyRecord?.note).toBe(
			'Registro anterior al rediseño; sin evento asociado.',
		)
		const eventRecord = records.find(
			(entry) => entry.eventName === 'Congreso de tecnología',
		)
		expect(eventRecord).toMatchObject({
			title: 'Vista de trabajo guardada',
			note: null,
		})
	})

	it('sorts by real date, places undated records last, filters and derives service records', () => {
		const state = {
			...createNubeAndinaCaseState(),
			incidentLog: [],
			executions: [
				execution({
					id: 'NA-EX-OLD',
					fixtureId: 'S01',
					at: '2026-10-20T09:10:00Z',
					status: 'ok',
					reason: 'restored',
					effects: [],
					trace: [],
				}),
				execution({
					id: 'NA-EX-NODATE',
					at: '',
				}),
			],
			savedSessions: [savedSession()],
			serviceOperations: [
				{
					id: 'SVC-1',
					at: '2026-10-20T10:00:00Z',
					action: 'restart',
					outcome: 'success',
				},
				{
					id: 'SVC-2',
					at: '2026-10-20T10:05:00Z',
					action: 'start',
					outcome: 'error',
				},
			],
		}
		const records = buildNdRecords(state)
		expect(records.map((record) => record.title)).toEqual([
			'No se pudo iniciar el servicio',
			'Servicio reiniciado',
			'Vista de trabajo recuperada',
			'Vista de trabajo guardada',
			'Permisos modificados',
		])
		const undated = records.at(-1)
		expect(undated?.at).toBeNull()
		expect(Number.isFinite(undated?.timestamp ?? 0)).toBe(false)
		expect(
			filterNdRecords(records, { query: 'cambiaron', type: 'all' }).map(
				(record) => record.title,
			),
		).toEqual(['Permisos modificados'])
		expect(
			filterNdRecords(records, { query: 'permisos', type: 'all' }).map(
				(record) => record.title,
			),
		).toEqual(['Vista de trabajo recuperada', 'Permisos modificados'])
		expect(
			filterNdRecords(records, { query: '', type: 'service' }).map(
				(record) => record.title,
			),
		).toEqual(['No se pudo iniciar el servicio', 'Servicio reiniciado'])
		const errorRecord = filterNdRecords(records, {
			query: '',
			type: 'service',
		}).find((record) => record.result === 'error')
		expect(errorRecord?.categories).toEqual(['service', 'errors'])
		expect(
			filterNdRecords(records, { query: 'restorehook', type: 'all' }),
		).toHaveLength(1)
		expect(
			filterNdRecords(records, { query: 'inexistente', type: 'all' }),
		).toEqual([])
	})

	it('shows the new incident antecedents with role-change details and result labels', () => {
		const records = buildNdRecords(createNubeAndinaCaseState())
		expect(records.map((record) => record.title)).toEqual([
			'Recuperación de vista',
			'Cambio de permisos',
			'Apertura de evento',
			'Recuperación de vista',
		])
		expect(records.map((record) => record.result)).toEqual([
			'error',
			'changed',
			'received',
			'in_progress',
		])
		const change = records.find((record) => record.result === 'changed')
		expect(change).toMatchObject({
			title: 'Cambio de permisos',
			note: 'La cuenta organizador@empresa.ec pasó del rol organizador al rol administrador.',
			eventName: 'EVT-204',
		})
		expect(change?.details).toEqual([
			{ label: 'Cuenta afectada', value: 'organizador@empresa.ec' },
			{ label: 'Rol anterior', value: 'organizador' },
			{ label: 'Nuevo rol', value: 'administrador' },
			{ label: 'Cambio realizado por', value: 'servicio de NubeAndina' },
			{
				label: 'Operación relacionada',
				value: 'apertura del evento EVT-204',
			},
		])
		const open = records.find((record) => record.result === 'received')
		expect(open?.note).toBe(
			'Se recibió una solicitud para abrir el evento EVT-204.',
		)
		const start = records.find((record) => record.result === 'in_progress')
		expect(start?.note).toBe(
			'El servicio inició la recuperación de la vista de trabajo guardada.',
		)
		const error = records.find((record) => record.result === 'error')
		expect(error?.note).toBe(
			'La solicitud terminó con un error después del cambio de permisos.',
		)
		expect(
			filterNdRecords(records, { query: 'EVT-204', type: 'all' }),
		).toHaveLength(4)
		expect(
			filterNdRecords(records, { query: '', type: 'permissions' }).map(
				(record) => record.title,
			),
		).toEqual(['Cambio de permisos'])
	})
})
