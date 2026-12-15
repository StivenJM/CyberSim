import { RegistryApiError } from './api'

const FRIENDLY_MESSAGES: Record<string, string> = {
	SCENARIO_REVISION_NOT_FOUND:
		'No se pudo iniciar la actividad porque el escenario no está actualizado en el servidor.',
	SCENARIO_REVISION_MISMATCH:
		'La versión del escenario cambió mientras cargaba. Recarga la página e inténtalo de nuevo.',
	WRITER_CONFLICT:
		'Otra sesión está usando este intento. Recarga la página o elige «Continuar aquí» para seguir en esta sesión.',
	ATTEMPT_CLOSED: 'Este intento ya está cerrado y no admite cambios.',
	ATTEMPT_ABANDONED: 'Este intento fue abandonado y ya no admite cambios.',
	LEDGER_NOT_DELIVERED:
		'Primero debes completar la entrega técnica del caso antes de cerrar el registro.',
	LEDGER_DIAGNOSIS_REQUIRED:
		'Primero debes presentar el diagnóstico del caso antes de continuar.',
	DIAGNOSIS_ALREADY_SEALED:
		'El diagnóstico inicial ya fue presentado y no se puede reemplazar.',
	DIAGNOSIS_REQUIRED:
		'Debes escribir o presentar un diagnóstico antes de continuar.',
	VERSION_CONFLICT:
		'Otra sesión actualizó este contenido. Recarga la página e inténtalo de nuevo.',
	IDEMPOTENCY_CONFLICT:
		'La operación ya fue enviada con datos distintos. Recarga la página e inténtalo de nuevo.',
	INVALID_NOTE:
		'La nota no es válida. Revisa su contenido e inténtalo de nuevo.',
	NOTE_ARCHIVED: 'La nota está archivada. Restáurala antes de editarla.',
	TOO_MANY_REFERENCES: 'La nota tiene demasiadas referencias asociadas.',
	INVALID_DRAFT: 'El borrador no es válido. Revisa su contenido.',
	EXPECTED_REVISION_REQUIRED:
		'La nota cambió desde que la abriste. Recarga la página e inténtalo de nuevo.',
	LEDGER_ALREADY_LINKED: 'Este registro ya está vinculado a otro intento.',
	LEDGER_CASE_MISMATCH: 'El intento pertenece a otro caso.',
	FORBIDDEN: 'No tienes permisos para realizar esta acción.',
	NOT_FOUND: 'No se encontró la información solicitada.',
}

const DEFAULT_ERROR =
	'No se pudo completar la acción. Revisa tu conexión e inténtalo de nuevo.'

export function registryErrorMessage(
	cause: unknown,
	fallback = DEFAULT_ERROR,
): string {
	if (cause instanceof RegistryApiError) {
		const mapped = FRIENDLY_MESSAGES[cause.code]
		if (mapped) return mapped
		const message = cause.message?.trim()
		if (
			message &&
			message !== cause.code &&
			message !== 'AUTH_REQUIRED' &&
			!/^HTTP \d+$/.test(message)
		) {
			return message
		}
		return fallback
	}
	if (cause instanceof Error && cause.message.trim()) {
		const message = cause.message.trim()
		if (!/^(HTTP \d+|AUTH_REQUIRED|[A-Z][A-Z0-9_]+)$/.test(message))
			return message
	}
	return fallback
}
