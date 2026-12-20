import type { AlExecution } from '@cybersim/exercises'

import { AL_INCIDENT_LOG_CODE } from '../data/project'
import { AL_ACTOR_LABELS, AL_OPERATION_LABELS } from '../engine'

const DATE_FORMAT = new Intl.DateTimeFormat('es-EC', {
	timeZone: 'America/Guayaquil',
	day: '2-digit',
	month: 'short',
	year: 'numeric',
	hour: '2-digit',
	minute: '2-digit',
	hour12: false,
})

export function alTimelineDate(at: string | null): string {
	if (!at) return 'Sin fecha'
	const timestamp = Date.parse(at)
	if (!Number.isFinite(timestamp)) return 'Sin fecha'
	return DATE_FORMAT.format(new Date(timestamp))
}

export interface AlTimelineRecord {
	readonly key: string
	readonly at: string | null
	readonly title: string
	readonly detail: string | null
	readonly shipment: string | null
	readonly technical: string
	readonly order: number
	readonly facts: readonly string[]
}

function statusLabel(status: string | null | undefined): string | null {
	if (!status) return null
	if (status === 'cancelled') return 'Cancelado'
	if (status === 'pending') return 'Pendiente'
	if (status === 'in_transit') return 'En tránsito'
	return status
}

function parseLogLine(line: string): {
	readonly at: string | null
	readonly fields: ReadonlyMap<string, string>
} {
	const firstSpace = line.indexOf(' ')
	const at = firstSpace > 0 ? line.slice(0, firstSpace) : null
	const fields = new Map<string, string>()
	const rest = firstSpace > 0 ? line.slice(firstSpace + 1) : line
	for (const token of rest.split(/\s+/)) {
		const separator = token.indexOf('=')
		if (separator <= 0) continue
		fields.set(token.slice(0, separator), token.slice(separator + 1))
	}
	return { at, fields }
}

function resultFact(fields: ReadonlyMap<string, string>): string {
	const response = fields.get('response')
	if (!response) return 'Resultado del servicio · Sin información del servicio'
	if (response === '200') return 'Resultado del servicio · Operación aceptada'
	return `Resultado del servicio · Código ${response}`
}

function sessionFact(fields: ReadonlyMap<string, string>): string {
	if (!fields.has('session')) return 'Sin información de sesión'
	const session = fields.get('session')
	return session === 'absent'
		? 'Sesión asociada · Ninguna'
		: `Sesión asociada · ${session ?? 'Sin información de sesión'}`
}

function historicalRecords(logCode: string): AlTimelineRecord[] {
	return logCode
		.split('\n')
		.filter(Boolean)
		.map((line, index) => {
			const { at, fields } = parseLogLine(line)
			const action = fields.get('action')
			const event = fields.get('event')
			if (action === 'cancel') {
				const state = statusLabel(fields.get('state'))
				const facts = [
					resultFact(fields),
					...(state ? [`Estado registrado · ${state}`] : []),
					sessionFact(fields),
				]
				return {
					key: `historical:${index}`,
					at,
					title: 'Envío cancelado',
					detail: null,
					shipment: fields.get('shipment') ?? null,
					technical: line,
					order: index,
					facts,
				}
			}
			if (event === 'login' && fields.get('result') === 'success') {
				const subject = fields.get('subject')
				return {
					key: `historical:${index}`,
					at,
					title: 'Inicio de sesión registrado',
					detail: subject
						? `Cuenta registrada · ${subject}`
						: 'Cuenta registrada',
					shipment: null,
					technical: line,
					order: index,
					facts: [],
				}
			}
			return {
				key: `historical:${index}`,
				at,
				title: 'Evento registrado',
				detail: null,
				shipment: fields.get('shipment') ?? null,
				technical: line,
				order: index,
				facts: [resultFact(fields), sessionFact(fields)],
			}
		})
}

function executionTitle(execution: AlExecution): string {
	const status = execution.outcome.status
	if (status === 401 || status === 403) return 'Acceso denegado'
	if (status === 200) {
		if (execution.action === 'tracking') return 'Seguimiento consultado'
		if (execution.action === 'cancel') return 'Envío cancelado'
		if (execution.action === 'reassign') return 'Ruta de envío actualizada'
		return 'Acceso restablecido'
	}
	if (status === 422) return 'Solicitud rechazada'
	if (status === 409) return 'Operación sin cambios'
	if (status === 503) return 'Servicio no disponible'
	return 'No se pudo realizar la comprobación'
}

function executionResult(execution: AlExecution): string {
	const status = execution.outcome.status
	if (status === 200) return 'Operación aceptada'
	if (status === 401 || status === 403) return 'Acceso denegado'
	if (status === 404) return 'Recurso no encontrado'
	if (status === 405) return 'Método no admitido'
	if (status === 409) return 'Conflicto de estado'
	if (status === 422) return 'Solicitud rechazada'
	if (status === 503) return 'Servicio no disponible'
	return 'Sin información del servicio'
}

function executionDetail(execution: AlExecution): string {
	if (execution.action === 'tracking')
		return `Consulta de seguimiento de ${execution.target}`
	return `${AL_OPERATION_LABELS[execution.action]} de ${execution.target}`
}

function executionFacts(execution: AlExecution): readonly string[] {
	const facts: string[] = [
		`Operación observada · ${AL_OPERATION_LABELS[execution.action]} en ${execution.target}`,
		`Resultado del servicio · ${executionResult(execution)}`,
	]
	if (execution.revisionId)
		facts.push(`Revisión aplicada · ${execution.revisionId}`)
	if (execution.outcome.changedFields.length > 0) {
		facts.push(
			`Cambios registrados · ${execution.outcome.changedFields.join('; ')}`,
		)
	}
	if (execution.action === 'tracking') {
		const shipment = execution.outcome.after.shipments.find(
			(entry) => entry.id === execution.target,
		)
		const state = statusLabel(shipment?.status)
		if (state) facts.push(`Estado registrado · ${state}`)
	}
	return facts
}

function executionRecords(
	executions: readonly AlExecution[],
	historicalCount: number,
): AlTimelineRecord[] {
	const base = historicalCount
	return executions.map((execution, index) => ({
		key: `execution:${execution.id}`,
		at: execution.at,
		title: executionTitle(execution),
		detail: executionDetail(execution),
		shipment: execution.action === 'reset' ? null : execution.target,
		technical: JSON.stringify(
			{
				id: execution.id,
				at: execution.at,
				action: execution.action,
				target: execution.target,
				revisionId: execution.revisionId,
				revisionNumber: execution.revisionNumber,
				status: execution.outcome.status,
				reason: execution.outcome.reason,
				reachedService: execution.outcome.reachedService,
				identityChecked: execution.outcome.identityChecked,
				changedFields: execution.outcome.changedFields,
				actor: AL_ACTOR_LABELS[execution.actor],
			},
			null,
			2,
		),
		order: base + index,
		facts: executionFacts(execution),
	}))
}

export function buildAlTimeline(
	executions: readonly AlExecution[],
	logCode: string = AL_INCIDENT_LOG_CODE,
): readonly AlTimelineRecord[] {
	const historical = historicalRecords(logCode)
	const records = [
		...historical,
		...executionRecords(executions, historical.length),
	]
	return records.sort((left, right) => {
		const leftTime = left.at ? Date.parse(left.at) : Number.NaN
		const rightTime = right.at ? Date.parse(right.at) : Number.NaN
		const leftValid = Number.isFinite(leftTime)
		const rightValid = Number.isFinite(rightTime)
		if (!leftValid && !rightValid) return left.order - right.order
		if (!leftValid) return 1
		if (!rightValid) return -1
		if (rightTime !== leftTime) return rightTime - leftTime
		return left.order - right.order
	})
}
