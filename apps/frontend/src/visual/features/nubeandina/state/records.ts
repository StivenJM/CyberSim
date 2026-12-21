import {
	ND_INCIDENT_ACCOUNT,
	ND_INCIDENT_CHANGED_BY,
	ND_INCIDENT_EVENT_ID,
	ND_INCIDENT_ROLE_AFTER,
	ND_INCIDENT_ROLE_BEFORE,
	type NdExecution,
	type NdIncidentLogEntry,
	type NdPublished,
	type NdSavedSession,
	type NdServiceOperation,
	type NubeAndinaCaseState,
	ndReasonLabel,
} from '@cybersim/exercises'
import { stableSerialize } from '@cybersim/scenario-contract'

import { ndEventById } from '../data/events'

export type NdRecordCategory = 'service' | 'views' | 'permissions' | 'errors'

export type NdRecordTypeFilter = 'all' | NdRecordCategory
export type NdRecordResult =
	| 'completed'
	| 'rejected'
	| 'error'
	| 'interrupted'
	| 'received'
	| 'in_progress'
	| 'changed'

export const ND_RECORD_TYPE_OPTIONS: readonly {
	readonly value: NdRecordTypeFilter
	readonly label: string
}[] = [
	{ value: 'all', label: 'Todos' },
	{ value: 'service', label: 'Servicio' },
	{ value: 'views', label: 'Vistas de trabajo' },
	{ value: 'permissions', label: 'Permisos' },
	{ value: 'errors', label: 'Errores' },
]

export const ND_RECORD_RESULT_LABELS: Readonly<Record<NdRecordResult, string>> =
	{
		completed: 'Completado',
		rejected: 'Rechazado',
		error: 'Error',
		interrupted: 'Interrumpido',
		received: 'Solicitud recibida',
		in_progress: 'En proceso',
		changed: 'Cambio registrado',
	}

export interface NdRecordDetailItem {
	readonly label: string
	readonly value: string
}

export interface NdRecordComparisonRow {
	readonly label: string
	readonly before: string
	readonly after: string
}

export interface NdRecordTechnical {
	readonly revisionLabel: string | null
	readonly reason: string | null
	readonly trace: readonly { readonly step: string; readonly detail: string }[]
}

export interface NdRecord {
	readonly key: string
	readonly at: string | null
	readonly timestamp: number
	readonly order: number
	readonly title: string
	readonly result: NdRecordResult
	readonly categories: readonly NdRecordCategory[]
	readonly organization: string | null
	readonly eventName: string | null
	readonly operation: string
	readonly observedChanges: readonly string[]
	readonly note: string | null
	readonly details: readonly NdRecordDetailItem[]
	readonly beforeAfter: readonly NdRecordComparisonRow[]
	readonly unchangedNote: string | null
	readonly technical: NdRecordTechnical | null
	readonly searchText: string
}

function areaLabel(value: unknown): string {
	if (value === 'security') return 'Seguridad'
	if (value === 'design') return 'Diseño'
	if (value === 'infra') return 'Infraestructura'
	return 'Sin definir'
}

function templateLabel(value: unknown): string {
	if (value === 'basic') return 'Básica'
	if (value === 'report') return 'Informe'
	return 'Sin definir'
}

function themeLabel(value: unknown): string {
	if (value === 'light') return 'Claro'
	if (value === 'dark') return 'Oscuro'
	return 'Sin definir'
}

function permissionLabel(role: NdPublished['role']): string {
	return role === 'admin' ? 'Administrador' : 'Organizador'
}

function configLabel(value: boolean): string {
	return value ? 'Modificada' : 'Sin cambios'
}

function organizationLabel(owner: string | null | undefined): string {
	return owner === 'org-8' ? 'Otra organización' : 'Organización principal'
}

function revisionLabel(number: number): string {
	return number === 0 ? 'Versión inicial' : `Versión ${number}`
}

function comparisonRows(
	before: NdPublished,
	after: NdPublished,
): NdRecordComparisonRow[] {
	const rows: NdRecordComparisonRow[] = []
	const push = (label: string, left: string, right: string) => {
		if (left !== right) rows.push({ label, before: left, after: right })
	}
	push(
		'Área',
		areaLabel(before.filters?.track),
		areaLabel(after.filters?.track),
	)
	push(
		'Resultados por página',
		before.filters ? String(before.filters.pageSize) : 'Sin definir',
		after.filters ? String(after.filters.pageSize) : 'Sin definir',
	)
	push(
		'Plantilla',
		templateLabel(before.template),
		templateLabel(after.template),
	)
	push('Tema', themeLabel(before.theme), themeLabel(after.theme))
	push(
		'Permisos del espacio',
		permissionLabel(before.role),
		permissionLabel(after.role),
	)
	push('Reinicios', String(before.restarts), String(after.restarts))
	push(
		'Configuración',
		configLabel(before.configDirty),
		configLabel(after.configDirty),
	)
	return rows
}

function recoveredDetails(after: NdPublished): NdRecordDetailItem[] {
	const details: NdRecordDetailItem[] = []
	if (after.filters) {
		details.push({
			label: 'Área',
			value: areaLabel(after.filters.track),
		})
		details.push({
			label: 'Resultados por página',
			value: String(after.filters.pageSize),
		})
	}
	if (after.template) {
		details.push({ label: 'Plantilla', value: templateLabel(after.template) })
	}
	if (after.theme) {
		details.push({ label: 'Tema', value: themeLabel(after.theme) })
	}
	details.push({
		label: 'Permisos del espacio',
		value: permissionLabel(after.role),
	})
	return details
}

function savedSessionDetails(session: NdSavedSession): NdRecordDetailItem[] {
	const data = session.session.data as {
		readonly area?: unknown
		readonly resultados_por_pagina?: unknown
		readonly plantilla?: unknown
		readonly tema?: unknown
		readonly filters?: { readonly track?: unknown; readonly pageSize?: unknown }
		readonly template?: unknown
		readonly preferences?: { readonly theme?: unknown }
	}
	const details: NdRecordDetailItem[] = []
	if (session.format === 'pickle' || session.format === 'json') {
		if (data.area !== undefined) {
			details.push({ label: 'Área', value: areaLabel(data.area) })
		}
		if (data.resultados_por_pagina !== undefined) {
			details.push({
				label: 'Resultados por página',
				value: String(data.resultados_por_pagina),
			})
		}
		if (data.plantilla !== undefined) {
			details.push({
				label: 'Plantilla',
				value: templateLabel(data.plantilla),
			})
		}
		if (data.tema !== undefined) {
			details.push({ label: 'Tema', value: themeLabel(data.tema) })
		}
		return details
	}
	const filters = data.filters
	if (filters) {
		details.push({ label: 'Área', value: areaLabel(filters.track) })
		if (
			typeof filters.pageSize === 'number' ||
			typeof filters.pageSize === 'string'
		) {
			details.push({
				label: 'Resultados por página',
				value: String(filters.pageSize),
			})
		}
	}
	if (data.template !== undefined) {
		details.push({ label: 'Plantilla', value: templateLabel(data.template) })
	}
	if (data.preferences?.theme !== undefined) {
		details.push({
			label: 'Tema',
			value: themeLabel(data.preferences.theme),
		})
	}
	return details
}

function relatedSavedSession(
	execution: NdExecution,
	savedSessions: readonly NdSavedSession[],
): NdSavedSession | undefined {
	return savedSessions.find(
		(entry) =>
			entry.id === execution.sessionRef || entry.id === execution.fixtureId,
	)
}

function eventNameOf(
	execution: NdExecution,
	savedSessions: readonly NdSavedSession[],
): string | null {
	const saved = relatedSavedSession(execution, savedSessions)
	if (!saved) return null
	if (saved.eventId) {
		return ndEventById(saved.eventId)?.name ?? saved.sessionName
	}
	return saved.sessionName.trim() || saved.label
}

function observedChangesFor(execution: NdExecution): string[] {
	const changes: string[] = []
	if (execution.effects.includes('role_change')) {
		changes.push(
			`La cuenta ${ND_INCIDENT_ACCOUNT} pasó del rol ${ND_INCIDENT_ROLE_BEFORE} al rol ${ND_INCIDENT_ROLE_AFTER}.`,
		)
	}
	if (execution.effects.includes('role_admin')) {
		changes.push(
			'Los permisos del espacio cambiaron durante la recuperación de una vista de trabajo.',
		)
	}
	if (execution.effects.includes('config_dirty')) {
		changes.push('La configuración del espacio quedó marcada como modificada.')
	}
	if (execution.effects.includes('restart')) {
		changes.push('Se registró un reinicio del servicio durante la operación.')
	}
	return changes
}

function executionResult(execution: NdExecution): NdRecordResult {
	if (execution.status === 'ok') return 'completed'
	if (execution.status === 'technical_error') return 'error'
	if (execution.reason === 'fault') return 'interrupted'
	return 'rejected'
}

function executionTitle(execution: NdExecution): string {
	if (execution.effects.includes('role_change')) return 'Cambio de permisos'
	if (execution.effects.includes('role_admin')) return 'Permisos modificados'
	if (
		execution.effects.includes('config_dirty') ||
		execution.effects.includes('restart')
	)
		return 'Preferencias modificadas'
	if (execution.status === 'ok') return 'Vista de trabajo recuperada'
	return 'No se pudo recuperar una vista'
}

function executionCategories(execution: NdExecution): NdRecordCategory[] {
	const categories = new Set<NdRecordCategory>(['views'])
	if (execution.status !== 'ok') categories.add('errors')
	if (
		execution.effects.includes('role_admin') ||
		execution.effects.includes('role_change') ||
		execution.before.role !== execution.after.role
	) {
		categories.add('permissions')
	}
	return [...categories]
}

function serviceTitle(operation: NdServiceOperation): string {
	const action =
		operation.action === 'start'
			? 'iniciar'
			: operation.action === 'stop'
				? 'detener'
				: 'reiniciar'
	if (operation.outcome === 'error') {
		return `No se pudo ${action} el servicio`
	}
	return operation.action === 'start'
		? 'Servicio iniciado'
		: operation.action === 'stop'
			? 'Servicio detenido'
			: 'Servicio reiniciado'
}

function serviceOperationLabel(action: NdServiceOperation['action']): string {
	return action === 'start'
		? 'Iniciar servicio'
		: action === 'stop'
			? 'Detener servicio'
			: 'Reiniciar servicio'
}

function categoryLabels(categories: readonly NdRecordCategory[]): string {
	return categories
		.map(
			(category) =>
				ND_RECORD_TYPE_OPTIONS.find((option) => option.value === category)
					?.label ?? category,
		)
		.join(' ')
}

function buildExecutionRecord(
	execution: NdExecution,
	order: number,
	savedSessions: readonly NdSavedSession[],
): NdRecord {
	const result = executionResult(execution)
	const observedChanges = observedChangesFor(execution)
	const beforeAfter = comparisonRows(execution.before, execution.after)
	const changed =
		stableSerialize(execution.before) !== stableSerialize(execution.after)
	if (
		execution.status !== 'ok' &&
		execution.status !== 'technical_error' &&
		changed &&
		observedChanges.length === 0
	) {
		observedChanges.push(
			'Se observaron cambios en el espacio antes de completarse el rechazo.',
		)
	}
	const unchangedNote =
		!changed && execution.status !== 'technical_error'
			? 'El espacio conservó sus datos y permisos.'
			: null
	const revision = revisionLabel(execution.revisionNumber)
	const reason =
		execution.status === 'ok' ? null : ndReasonLabel(execution.reason)
	const technical: NdRecordTechnical = {
		revisionLabel: revision,
		reason,
		trace: execution.trace,
	}
	const organization = organizationLabel(
		execution.after.sessionOwner ?? execution.before.sessionOwner ?? 'org-7',
	)
	const eventName = eventNameOf(execution, savedSessions)
	const details =
		execution.status === 'ok' ? recoveredDetails(execution.after) : []
	const title = executionTitle(execution)
	const categories = executionCategories(execution)
	const resultLabel = ND_RECORD_RESULT_LABELS[result]
	const searchText = [
		title,
		resultLabel,
		'Recuperar vista de trabajo',
		organization,
		eventName ?? '',
		...observedChanges,
		...details.flatMap((item) => [item.label, item.value]),
		...beforeAfter.flatMap((row) => [row.label, row.before, row.after]),
		unchangedNote ?? '',
		reason ?? '',
		revision,
		...execution.trace.flatMap((step) => [step.step, step.detail]),
		categoryLabels(categories),
		execution.at,
	]
		.join(' ')
		.toLowerCase()
	return {
		key: `execution:${execution.id}`,
		at: execution.at || null,
		timestamp: Number.isFinite(Date.parse(execution.at))
			? Date.parse(execution.at)
			: Number.NaN,
		order,
		title,
		result,
		categories,
		organization,
		eventName,
		operation: 'Recuperar vista de trabajo',
		observedChanges,
		note: null,
		details,
		beforeAfter,
		unchangedNote,
		technical,
		searchText,
	}
}

function buildSavedSessionRecord(
	session: NdSavedSession,
	order: number,
): NdRecord {
	const event = session.eventId ? ndEventById(session.eventId) : undefined
	const eventName = session.eventId
		? (event?.name ?? session.sessionName)
		: null
	const organization = organizationLabel(session.session.owner)
	const details = savedSessionDetails(session)
	const note = session.eventId
		? null
		: 'Registro anterior al rediseño; sin evento asociado.'
	const title = 'Vista de trabajo guardada'
	const result: NdRecordResult = 'completed'
	const resultLabel = ND_RECORD_RESULT_LABELS[result]
	const searchText = [
		title,
		resultLabel,
		'Guardar vista de trabajo',
		organization,
		eventName ?? session.sessionName,
		note ?? '',
		...details.flatMap((item) => [item.label, item.value]),
		session.savedAt,
	]
		.join(' ')
		.toLowerCase()
	return {
		key: `saved:${session.id}`,
		at: session.savedAt || null,
		timestamp: Number.isFinite(Date.parse(session.savedAt))
			? Date.parse(session.savedAt)
			: Number.NaN,
		order,
		title,
		result,
		categories: ['views'],
		organization,
		eventName,
		operation: 'Guardar vista de trabajo',
		observedChanges: [],
		note,
		details,
		beforeAfter: [],
		unchangedNote: null,
		technical: null,
		searchText,
	}
}

function buildServiceRecord(
	operation: NdServiceOperation,
	order: number,
): NdRecord {
	const title = serviceTitle(operation)
	const result: NdRecordResult =
		operation.outcome === 'success' ? 'completed' : 'error'
	const resultLabel = ND_RECORD_RESULT_LABELS[result]
	const categories: NdRecordCategory[] =
		operation.outcome === 'success' ? ['service'] : ['service', 'errors']
	const operationLabel = serviceOperationLabel(operation.action)
	const observedChanges =
		operation.outcome === 'success'
			? []
			: ['No se pudo completar la operación solicitada.']
	const searchText = [
		title,
		resultLabel,
		operationLabel,
		...observedChanges,
		categoryLabels(categories),
		operation.at,
	]
		.join(' ')
		.toLowerCase()
	return {
		key: `service:${operation.id}`,
		at: operation.at || null,
		timestamp: Number.isFinite(Date.parse(operation.at))
			? Date.parse(operation.at)
			: Number.NaN,
		order,
		title,
		result,
		categories,
		organization: null,
		eventName: null,
		operation: operationLabel,
		observedChanges,
		note: null,
		details: [],
		beforeAfter: [],
		unchangedNote: null,
		technical: null,
		searchText,
	}
}

function buildIncidentRecord(
	entry: NdIncidentLogEntry,
	order: number,
): NdRecord {
	const detail =
		entry.kind === 'event_open'
			? `Se recibió una solicitud para abrir el evento ${ND_INCIDENT_EVENT_ID}.`
			: entry.kind === 'recovery_start'
				? 'El servicio inició la recuperación de la vista de trabajo guardada.'
				: entry.kind === 'permission_change'
					? `La cuenta ${ND_INCIDENT_ACCOUNT} pasó del rol ${ND_INCIDENT_ROLE_BEFORE} al rol ${ND_INCIDENT_ROLE_AFTER}.`
					: 'La solicitud terminó con un error después del cambio de permisos.'
	const title =
		entry.kind === 'event_open'
			? 'Apertura de evento'
			: entry.kind === 'permission_change'
				? 'Cambio de permisos'
				: 'Recuperación de vista'
	const result: NdRecordResult =
		entry.kind === 'event_open'
			? 'received'
			: entry.kind === 'recovery_start'
				? 'in_progress'
				: entry.kind === 'permission_change'
					? 'changed'
					: 'error'
	const categories: readonly NdRecordCategory[] =
		entry.kind === 'permission_change'
			? ['views', 'permissions']
			: entry.kind === 'recovery_error'
				? ['views', 'errors']
				: ['views']
	const details: readonly NdRecordDetailItem[] =
		entry.kind === 'permission_change'
			? [
					{ label: 'Cuenta afectada', value: ND_INCIDENT_ACCOUNT },
					{ label: 'Rol anterior', value: ND_INCIDENT_ROLE_BEFORE },
					{ label: 'Nuevo rol', value: ND_INCIDENT_ROLE_AFTER },
					{ label: 'Cambio realizado por', value: ND_INCIDENT_CHANGED_BY },
					{
						label: 'Operación relacionada',
						value: `apertura del evento ${ND_INCIDENT_EVENT_ID}`,
					},
				]
			: []
	const resultLabel = ND_RECORD_RESULT_LABELS[result]
	const operation =
		entry.kind === 'event_open'
			? 'Abrir evento'
			: entry.kind === 'permission_change'
				? 'Cambio de permisos'
				: 'Recuperar vista de trabajo'
	const searchText = [
		title,
		resultLabel,
		detail,
		operation,
		ND_INCIDENT_EVENT_ID,
		...details.flatMap((item) => [item.label, item.value]),
		entry.at,
	]
		.join(' ')
		.toLowerCase()
	return {
		key: `incident:${entry.id}`,
		at: entry.at,
		timestamp: Number.isFinite(Date.parse(entry.at))
			? Date.parse(entry.at)
			: Number.NaN,
		order,
		title,
		result,
		categories,
		organization: 'NubeAndina',
		eventName: ND_INCIDENT_EVENT_ID,
		operation,
		observedChanges: [],
		note: detail,
		details,
		beforeAfter: [],
		unchangedNote: null,
		technical: null,
		searchText,
	}
}

export function buildNdRecords(state: NubeAndinaCaseState): NdRecord[] {
	const records: NdRecord[] = []
	let order = 0
	for (const entry of state.incidentLog ?? []) {
		records.push(buildIncidentRecord(entry, order))
		order += 1
	}
	for (const execution of state.executions) {
		records.push(buildExecutionRecord(execution, order, state.savedSessions))
		order += 1
	}
	for (const session of state.savedSessions) {
		records.push(buildSavedSessionRecord(session, order))
		order += 1
	}
	for (const operation of state.serviceOperations) {
		records.push(buildServiceRecord(operation, order))
		order += 1
	}
	return records.sort((left, right) => {
		const leftValid = Number.isFinite(left.timestamp)
		const rightValid = Number.isFinite(right.timestamp)
		if (!leftValid && !rightValid) return left.order - right.order
		if (!leftValid) return 1
		if (!rightValid) return -1
		if (right.timestamp !== left.timestamp)
			return right.timestamp - left.timestamp
		return left.order - right.order
	})
}

export function filterNdRecords(
	records: readonly NdRecord[],
	filter: { readonly query: string; readonly type: NdRecordTypeFilter },
): NdRecord[] {
	const term = filter.query.trim().toLowerCase()
	return records.filter((record) => {
		if (filter.type !== 'all' && !record.categories.includes(filter.type))
			return false
		if (term && !record.searchText.includes(term)) return false
		return true
	})
}
