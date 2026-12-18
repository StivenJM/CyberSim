import {
	AL_OPERATION_METHOD,
	AL_OPERATION_PATH,
	type AlAction,
	type AlExecution,
	type AlRevision,
} from '@cybersim/exercises'

export const AL_OPERATION_LABELS: Readonly<Record<AlAction, string>> = {
	cancel: 'Cancelar envío',
	reassign: 'Cambiar ruta',
	reset: 'Restablecer acceso',
	tracking: 'Consultar seguimiento',
}

export const AL_METHOD_LABELS: Readonly<Record<'GET' | 'POST', string>> = {
	GET: 'GET',
	POST: 'POST',
}

export const AL_NETWORK_LABELS: Readonly<Record<'public' | 'ops', string>> = {
	public: 'Red pública',
	ops: 'Red de Operaciones',
}

export const AL_ACTOR_LABELS: Readonly<
	Record<
		| 'anonymous'
		| 'expired'
		| 'tampered'
		| 'customer'
		| 'dispatcher'
		| 'support',
		string
	>
> = {
	anonymous: 'Sin sesión',
	expired: 'Sesión expirada',
	tampered: 'Sesión no registrada',
	customer: 'Cliente',
	dispatcher: 'Operaciones',
	support: 'Soporte',
}

export const AL_HEADER_LABELS = {
	none: 'Sin encabezado',
	dispatcher: 'X-Role: dispatcher',
	support: 'X-Role: support',
} as const

export type AlHeaderChoice = keyof typeof AL_HEADER_LABELS

export const AL_BODY_TEMPLATES: Readonly<
	Record<AlAction, readonly { readonly id: string; readonly label: string }[]>
> = {
	cancel: [
		{ id: 'valid', label: 'Motivo válido de la política' },
		{ id: 'empty', label: 'Motivo vacío' },
		{ id: 'spaces', label: 'Motivo solo con espacios' },
		{ id: 'missing', label: 'Sin campo obligatorio' },
		{ id: 'extra', label: 'Clave extra en el cuerpo' },
		{ id: 'long', label: 'Motivo de 121 caracteres' },
	],
	reassign: [
		{ id: 'valid', label: 'Ruta válida R3' },
		{ id: 'invalid', label: 'Ruta inexistente R9' },
		{ id: 'missing', label: 'Sin campo obligatorio' },
		{ id: 'extra', label: 'Clave extra en el cuerpo' },
	],
	reset: [
		{ id: 'valid', label: 'Motivo válido de la política' },
		{ id: 'empty', label: 'Motivo vacío' },
		{ id: 'spaces', label: 'Motivo solo con espacios' },
		{ id: 'missing', label: 'Sin campo obligatorio' },
		{ id: 'extra', label: 'Clave extra role' },
		{ id: 'long', label: 'Motivo de 121 caracteres' },
	],
	tracking: [{ id: 'valid', label: 'Sin cuerpo' }],
}

export function alDefaultBody(
	action: AlAction,
): Record<string, unknown> | null {
	if (action === 'tracking') return null
	if (action === 'reassign') return { route: 'R3' }
	return { reason: 'Prueba autorizada' }
}

export function alBodyFromTemplate(
	action: AlAction,
	template: string,
	reason: string,
	route: string,
): Record<string, unknown> | null {
	if (action === 'tracking') return null
	if (action === 'reassign') {
		if (template === 'invalid') return { route: 'R9' }
		if (template === 'missing') return {}
		if (template === 'extra') return { route, extra: true }
		return { route }
	}
	if (template === 'empty') return { reason: '' }
	if (template === 'spaces') return { reason: '   ' }
	if (template === 'missing') return {}
	if (template === 'extra')
		return { reason: 'Prueba autorizada', role: 'admin' }
	if (template === 'long') return { reason: 'a'.repeat(121) }
	return { reason }
}

export function alRequestPath(execution: {
	readonly action: AlAction
}): string {
	return AL_OPERATION_PATH[execution.action]
}

export function alRequestSummary(execution: AlExecution): string {
	return `${execution.method} ${AL_OPERATION_PATH[execution.action]} · ${
		AL_NETWORK_LABELS[execution.network]
	} · ${AL_ACTOR_LABELS[execution.actor]}`
}

function statusLabel(status: number): string {
	if (status >= 500) return `Petición no procesada (${status})`
	if (status === 200) return 'Solicitud admitida (200)'
	if (status === 401) return 'Sin sesión válida (401)'
	if (status === 403) return 'Permiso insuficiente (403)'
	if (status === 405) return 'Método no admitido (405)'
	if (status === 422) return 'Cuerpo rechazado (422)'
	if (status === 404) return 'Recurso no encontrado (404)'
	if (status === 409) return 'Conflicto de estado (409)'
	return `Respuesta ${status}`
}

export function alResultReason(execution: AlExecution): string {
	const { outcome, target, payload } = execution
	switch (outcome.reason) {
		case 'cancelled':
			return `El servicio canceló ${target} en esta prueba.`
		case 'reassigned':
			return `El servicio cambió la ruta de ${target} a ${String(
				payload?.route ?? 'la ruta solicitada',
			)} en esta prueba.`
		case 'reset_queued': {
			const before = outcome.before.drivers.find((entry) => entry.id === target)
			const after = outcome.after.drivers.find((entry) => entry.id === target)
			return `El servicio registró el restablecimiento de ${target}; la revisión de credencial pasó de ${
				before?.credentialRevision ?? 7
			} a ${after?.credentialRevision ?? 8}.`
		}
		case 'tracking:in_transit':
		case 'tracking:pending':
		case 'tracking:cancelled':
			return `El seguimiento devolvió el estado de ${target} sin modificar los datos.`
		case 'unauthenticated':
			return 'El servicio rechazó la petición porque no obtuvo una sesión válida.'
		case 'forbidden':
			return 'El servicio rechazó la petición porque la identidad comprobada no tiene permiso para esta función.'
		case 'method_not_allowed':
			return 'El servicio no admite este método para la función solicitada.'
		case 'invalid_payload':
			return 'El servicio rechazó el cuerpo de la petición por su formato o contenido.'
		case 'not_found':
			return 'El servicio no encontró el recurso solicitado.'
		case 'conflict':
			return 'La operación no se aplicó porque el recurso ya estaba en ese estado.'
		case 'connection_blocked':
			return 'La petición no llegó al servicio administrativo porque el acceso desde esa red está bloqueado. Este resultado no comprueba la validación de identidad del servicio.'
		case 'unavailable':
			return 'El servicio está detenido y no procesó la petición. Este resultado no demuestra un control de identidad o de permisos.'
		case 'not_supported':
			return 'Esta operación no forma parte del laboratorio. No se ejecutó ninguna petición.'
		case 'maintenance_bypass':
			return 'La comprobación de identidad y permiso se omitió por la excepción de mantenimiento.'
		case 'ui_only':
			return 'La función no comprobó una sesión en el servidor antes de aplicar el efecto.'
		case 'session_only':
			return 'La función comprobó una sesión válida, sin contrastar el permiso por acción.'
		case 'role_checked':
			return 'La función comprobó una sesión válida y el permiso de la acción.'
		case 'technical_error':
			return 'No se pudo ejecutar la comprobación por un problema técnico. No se interpretará este resultado como una defensa del servicio.'
		default:
			return `El servicio respondió con el motivo ${outcome.reason}.`
	}
}

export function alMutationNote(execution: AlExecution): string | null {
	const mutated = execution.outcome.changedFields.length > 0
	if (execution.outcome.status === 200) {
		return mutated
			? null
			: 'La solicitud se admitió sin cambios de negocio observados.'
	}
	return mutated
		? 'Aunque la respuesta indica rechazo, los datos cambiaron. Revisa el detalle de los efectos observados.'
		: 'Los datos de envíos y credenciales permanecieron sin cambios.'
}

export function alResultTitle(execution: AlExecution): string {
	return statusLabel(execution.outcome.status)
}

export function alStatusIsSuccess(status: number): boolean {
	return status === 200
}

export function alSelectedExecutions(
	executions: readonly AlExecution[],
	revision: AlRevision,
): readonly AlExecution[] {
	return executions.filter((execution) => execution.revisionId === revision.id)
}

export function alVersionLabel(revision: Pick<AlRevision, 'number'>): string {
	return revision.number === 0
		? 'Versión inicial'
		: `Versión ${revision.number}`
}

export function alCurrentRevisionLabel(revision: AlRevision): string {
	return alVersionLabel(revision)
}

export function alRevisionLabel(revision: AlRevision): string {
	return `${alVersionLabel(revision)} · ${revision.label}`
}

export function alResultOrigin(execution: AlExecution): string {
	return execution.origin === 'panel' ? 'Administración' : 'Comprobaciones'
}

/**
 * The Inspector's restriction contrast evaluates an unauthorized account
 * against a harmless, closed target. It never selects a real mutation.
 */
export function alIsRestrictionCheck(execution: AlExecution): boolean {
	return execution.action === 'reassign' && execution.actor === 'customer'
}

export function alMethodForAction(action: AlAction): 'GET' | 'POST' {
	return AL_OPERATION_METHOD[action]
}
