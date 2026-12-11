/**
 * Contratos del registro de actuaciones y anotaciones del estudiante.
 *
 * Este módulo no depende de React, Three.js ni Prisma: describe qué se puede
 * registrar, cómo se valida y cómo se exporta. El registro de acciones
 * (`ActivityEvent`) es deliberadamente distinto de una nota (`ActivityNote`) y
 * del estado evaluativo del intento (`AttemptRecord`).
 */

import { computeScenarioContentHash } from './hash.js'

export const ACTIVITY_SCHEMA_VERSION = 1 as const
export const ACTIVITY_EXPORT_SCHEMA_VERSION = 1 as const

/** Estados de ciclo de vida del intento de registro. */
export const ACTIVITY_ATTEMPT_STATUSES = [
	'initializing',
	'active',
	'paused',
	'finalizing',
	'delivered',
	'abandoned',
	'technical-incident',
] as const

export type ActivityAttemptStatus = (typeof ACTIVITY_ATTEMPT_STATUSES)[number]

/** La modalidad nunca se mezcla con el estado del intento. */
export const ACTIVITY_MODALITIES = ['evaluation', 'practice'] as const
export type ActivityModality = (typeof ACTIVITY_MODALITIES)[number]

export const ACTIVITY_SYNC_STATES = [
	'synchronized',
	'pending',
	'offline',
	'blocked',
	'conflict',
] as const
export type ActivitySyncState = (typeof ACTIVITY_SYNC_STATES)[number]

export const ACTIVITY_EDITOR_STATES = [
	'clean',
	'draft',
	'saving',
	'saved',
	'error',
	'conflict',
] as const
export type ActivityEditorState = (typeof ACTIVITY_EDITOR_STATES)[number]

export const ACTIVITY_EVENT_ORIGINS = [
	'client-observation',
	'server-confirmed',
	'system-generated',
] as const
export type ActivityEventOrigin = (typeof ACTIVITY_EVENT_ORIGINS)[number]

export const ACTIVITY_EVENT_OUTCOMES = [
	'success',
	'failure',
	'denied',
	'cancelled',
	'unknown',
] as const
export type ActivityEventOutcome = (typeof ACTIVITY_EVENT_OUTCOMES)[number]

export const ACTIVITY_RESOURCE_KINDS = [
	'scene',
	'device',
	'tool',
	'document',
	'mail',
	'conversation',
	'file',
	'repository-revision',
	'configuration',
	'case-record',
	'test-run',
	'phase',
	'attempt',
] as const
export type ActivityResourceKind = (typeof ACTIVITY_RESOURCE_KINDS)[number]

/** Límites públicos del registro. Deben coincidir con backend y cliente. */
/** Dos únicas etiquetas de nota; no son estados de aprobación. */
export const ACTIVITY_NOTE_TYPES = ['observation', 'action'] as const
export type ActivityNoteType = (typeof ACTIVITY_NOTE_TYPES)[number]

export const ACTIVITY_LIMITS = {
	maxEventsPerBatch: 50,
	maxBatchBytes: 512 * 1024,
	maxEventBytes: 64 * 1024,
	maxNoteChars: 10_000,
	maxReferencesPerNote: 30,
	maxActivityPage: 100,
	maxPayloadStringChars: 4_000,
	maxExportEventsPerPage: 2_000,
} as const

export interface ActivityResourceLocator {
	readonly filePath?: string
	readonly startLine?: number
	readonly endLine?: number
	readonly section?: string
	readonly url?: string
}

/**
 * Referencia estable a un recurso. `resourceId` proviene de un manifiesto o del
 * dominio (nunca de un índice de array ni de un id generado en cada render).
 */
export interface ActivityResourceRef {
	readonly resourceId: string
	readonly resourceKind: ActivityResourceKind
	readonly scenarioRevisionId: string
	readonly parentResourceId?: string
	readonly artifactVersion?: string
	readonly label: string
	readonly locator?: ActivityResourceLocator
}

export type ActivityPayloadValue =
	| string
	| number
	| boolean
	| null
	| readonly string[]

export type ActivityEventPayload = Readonly<
	Record<string, ActivityPayloadValue>
>

/**
 * Catálogo cerrado de eventos. Cada entrada declara los campos obligatorios y
 * los permitidos; cualquier campo adicional invalida el evento.
 */
export const ACTIVITY_EVENT_CATALOG = {
	'attempt.started': {
		required: ['modality'],
		allowed: ['modality', 'scenarioSlug', 'detail'],
	},
	'session.started': {
		required: ['resumed'],
		allowed: ['resumed', 'detail'],
	},
	'session.resumed': {
		required: [],
		allowed: ['detail'],
	},
	'session.paused': {
		required: ['reason'],
		allowed: ['reason', 'detail'],
	},
	'session.ended': {
		required: ['reason'],
		allowed: ['reason', 'detail'],
	},
	'attempt.abandoned': {
		required: ['reason'],
		allowed: ['reason', 'detail'],
	},
	'delivery.confirmed': {
		required: ['deliveryId'],
		allowed: ['deliveryId', 'detail'],
	},
	'technical.incident': {
		required: ['code'],
		allowed: ['code', 'detail'],
	},
	'tab.visibility.changed': {
		required: ['state'],
		allowed: ['state', 'detail'],
	},
	'window.focus.changed': {
		required: ['state'],
		allowed: ['state', 'detail'],
	},
	'interface.screen.entered': {
		required: ['route'],
		allowed: ['route', 'detail'],
	},
	'interface.zone.entered': {
		required: ['zoneId'],
		allowed: ['zoneId', 'detail'],
	},
	'interface.desktop.entered': {
		required: [],
		allowed: ['deviceId', 'detail'],
	},
	'interface.desktop.left': {
		required: [],
		allowed: ['deviceId', 'detail'],
	},
	'interface.control.activated': {
		required: ['controlId'],
		allowed: ['controlId', 'label', 'detail'],
	},
	'entity.selected': {
		required: ['entityId', 'entityType'],
		allowed: ['entityId', 'entityType', 'detail'],
	},
	'resource.selected': {
		required: ['resourceId'],
		allowed: ['resourceId', 'detail'],
	},
	'entity.context-menu.opened': {
		required: ['entityId'],
		allowed: ['entityId', 'detail'],
	},
	'entity.action.chosen': {
		required: ['actionId'],
		allowed: ['actionId', 'detail'],
	},
	'resource.denied': {
		required: ['reason'],
		allowed: ['reason', 'detail'],
	},
	'tool.opened': {
		required: ['toolId'],
		allowed: ['toolId', 'detail'],
	},
	'tool.closed': {
		required: ['toolId'],
		allowed: ['toolId', 'detail'],
	},
	'tool.activated': {
		required: ['toolId'],
		allowed: ['toolId', 'previousToolId', 'detail'],
	},
	'tool.load.failed': {
		required: ['toolId', 'code'],
		allowed: ['toolId', 'code', 'detail'],
	},
	'material.open.requested': {
		required: ['materialId'],
		allowed: ['materialId', 'detail'],
	},
	'material.shown': {
		required: ['materialId'],
		allowed: ['materialId', 'revision', 'detail'],
	},
	'material.show.failed': {
		required: ['materialId', 'code'],
		allowed: ['materialId', 'code', 'detail'],
	},
	'material.changed': {
		required: ['fromMaterialId', 'toMaterialId'],
		allowed: ['fromMaterialId', 'toMaterialId', 'detail'],
	},
	'action.requested': {
		required: ['actionId'],
		allowed: ['actionId', 'detail'],
	},
	'action.result': {
		required: ['actionId', 'outcome'],
		allowed: ['actionId', 'outcome', 'detail'],
	},
	'change.applied': {
		required: ['changeId'],
		allowed: ['changeId', 'revision', 'detail'],
	},
	'revision.saved': {
		required: ['revisionId'],
		allowed: ['revisionId', 'detail'],
	},
	'revision.applied': {
		required: ['revisionId'],
		allowed: ['revisionId', 'detail'],
	},
	'test.executed': {
		required: ['testId', 'source', 'outcome'],
		allowed: [
			'testId',
			'source',
			'outcome',
			'fixtureId',
			'expectedRevision',
			'inputDigest',
			'outputDigest',
			'detail',
		],
	},
	'aid.shown': {
		required: ['aidId'],
		allowed: ['aidId', 'level', 'detail'],
	},
	'feedback.shown': {
		required: ['feedbackId'],
		allowed: ['feedbackId', 'detail'],
	},
	'note.saved': {
		required: ['noteId', 'revision'],
		allowed: ['noteId', 'revision', 'noteType', 'detail'],
	},
	'note.revised': {
		required: ['noteId', 'revision'],
		allowed: ['noteId', 'revision', 'noteType', 'detail'],
	},
	'note.archived': {
		required: ['noteId'],
		allowed: ['noteId', 'detail'],
	},
	'note.restored': {
		required: ['noteId'],
		allowed: ['noteId', 'detail'],
	},
	'diagnosis.sealed': {
		required: ['diagnosisId'],
		allowed: ['diagnosisId', 'detail'],
	},
	'diagnosis.amended': {
		required: ['diagnosisId'],
		allowed: ['diagnosisId', 'detail'],
	},
	'explanation.recorded': {
		required: ['explanationId'],
		allowed: ['explanationId', 'detail'],
	},
} as const satisfies Record<
	string,
	{ readonly required: readonly string[]; readonly allowed: readonly string[] }
>

export type ActivityEventType = keyof typeof ACTIVITY_EVENT_CATALOG

export const ACTIVITY_EVENT_TYPES = Object.keys(
	ACTIVITY_EVENT_CATALOG,
) as readonly ActivityEventType[]

/** Sufijos que una exportación nunca debe contener. */
const FORBIDDEN_EXPORT_KEYS = new Set([
	'password',
	'contrasenia',
	'contrasenia_hash',
	'token',
	'auth_token',
	'authorization',
	'cookie',
	'cookies',
	'secret',
	'api_key',
	'apikey',
	'private_key',
	'system_prompt',
])

export interface ActivityEventInput {
	readonly eventId: string
	readonly sessionId: string
	readonly clientSequence: number
	readonly type: ActivityEventType
	readonly schemaVersion: typeof ACTIVITY_SCHEMA_VERSION
	readonly resourceRefs: readonly ActivityResourceRef[]
	readonly correlationId?: string
	readonly occurredAtClient: string
	readonly elapsedMonotonicMs?: number
	readonly origin: ActivityEventOrigin
	readonly outcome?: ActivityEventOutcome
	readonly phaseId?: string
	readonly payload: ActivityEventPayload
}

export interface ActivityEventRecord extends ActivityEventInput {
	readonly attemptId: string
	readonly receivedAtServer: string
	readonly serverSequence: number
	readonly actorRole: 'student' | 'system'
	readonly late: boolean
}

export interface ActivityValidationResult {
	readonly ok: boolean
	readonly errors: readonly string[]
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return !!value && typeof value === 'object' && !Array.isArray(value)
}

function isNonEmptyString(value: unknown): value is string {
	return typeof value === 'string' && value.trim().length > 0
}

function isIsoDate(value: unknown): value is string {
	return (
		typeof value === 'string' &&
		/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/.test(value) &&
		!Number.isNaN(Date.parse(value))
	)
}

function byteLength(value: unknown): number {
	return new TextEncoder().encode(JSON.stringify(value)).length
}

function utf8Length(value: string): number {
	return new TextEncoder().encode(value).length
}

export function computeActivityHash(value: unknown): string {
	return computeScenarioContentHash(value)
}

export function validateActivityResourceRef(
	value: unknown,
	path = 'resourceRef',
): readonly string[] {
	const errors: string[] = []
	if (!isRecord(value)) return [`${path}: must be an object`]
	if (!isNonEmptyString(value.resourceId)) {
		errors.push(`${path}.resourceId: must be a non-empty string`)
	} else if (value.resourceId.length > 200) {
		errors.push(`${path}.resourceId: exceeds 200 characters`)
	}
	if (
		typeof value.resourceKind !== 'string' ||
		!(ACTIVITY_RESOURCE_KINDS as readonly string[]).includes(value.resourceKind)
	) {
		errors.push(`${path}.resourceKind: unsupported kind`)
	}
	if (!isNonEmptyString(value.scenarioRevisionId)) {
		errors.push(`${path}.scenarioRevisionId: must be a non-empty string`)
	}
	if (!isNonEmptyString(value.label)) {
		errors.push(`${path}.label: must be a non-empty string`)
	} else if (value.label.length > 300) {
		errors.push(`${path}.label: exceeds 300 characters`)
	}
	if (
		value.parentResourceId !== undefined &&
		!isNonEmptyString(value.parentResourceId)
	) {
		errors.push(`${path}.parentResourceId: must be a non-empty string`)
	}
	if (
		value.artifactVersion !== undefined &&
		typeof value.artifactVersion !== 'string'
	) {
		errors.push(`${path}.artifactVersion: must be a string`)
	}
	if (value.locator !== undefined) {
		if (!isRecord(value.locator)) {
			errors.push(`${path}.locator: must be an object`)
		} else {
			const locator = value.locator
			if (
				locator.startLine !== undefined &&
				(!Number.isInteger(locator.startLine) || Number(locator.startLine) < 1)
			) {
				errors.push(`${path}.locator.startLine: must be a positive integer`)
			}
			if (
				locator.endLine !== undefined &&
				(!Number.isInteger(locator.endLine) || Number(locator.endLine) < 1)
			) {
				errors.push(`${path}.locator.endLine: must be a positive integer`)
			}
			if (
				Number.isInteger(locator.startLine) &&
				Number.isInteger(locator.endLine) &&
				Number(locator.endLine) < Number(locator.startLine)
			) {
				errors.push(`${path}.locator: endLine precedes startLine`)
			}
		}
	}
	return errors
}

function validatePayload(
	type: ActivityEventType,
	value: unknown,
): readonly string[] {
	const errors: string[] = []
	if (!isRecord(value)) return ['payload: must be an object']
	const schema = ACTIVITY_EVENT_CATALOG[type]
	const allowed = new Set<string>(schema.allowed)
	for (const key of Object.keys(value)) {
		if (!allowed.has(key)) errors.push(`payload.${key}: unknown field`)
	}
	for (const key of schema.required) {
		if (!(key in value)) {
			errors.push(`payload.${key}: required`)
			continue
		}
		const entry = value[key]
		const valid =
			typeof entry === 'string' ||
			typeof entry === 'number' ||
			typeof entry === 'boolean' ||
			entry === null ||
			(Array.isArray(entry) && entry.every((item) => typeof item === 'string'))
		if (!valid) {
			errors.push(`payload.${key}: unsupported value`)
		}
		if (typeof entry === 'string' && entry.length > 4_000) {
			errors.push(`payload.${key}: exceeds ${4_000} characters`)
		}
	}
	return errors
}

export function validateActivityEvent(
	value: unknown,
): ActivityValidationResult {
	const errors: string[] = []
	if (!isRecord(value)) {
		return { ok: false, errors: ['event: must be an object'] }
	}
	if (!isNonEmptyString(value.eventId)) {
		errors.push('eventId: must be a non-empty string')
	} else if (value.eventId.length > 64) {
		errors.push('eventId: exceeds 64 characters')
	}
	if (!isNonEmptyString(value.sessionId)) {
		errors.push('sessionId: must be a non-empty string')
	}
	if (
		!Number.isInteger(value.clientSequence) ||
		Number(value.clientSequence) < 0
	) {
		errors.push('clientSequence: must be a non-negative integer')
	}
	if (
		typeof value.type !== 'string' ||
		!(ACTIVITY_EVENT_TYPES as readonly string[]).includes(value.type)
	) {
		errors.push('type: unsupported event type')
	}
	if (value.schemaVersion !== ACTIVITY_SCHEMA_VERSION) {
		errors.push(`schemaVersion: expected ${ACTIVITY_SCHEMA_VERSION}`)
	}
	if (!Array.isArray(value.resourceRefs)) {
		errors.push('resourceRefs: must be an array')
	} else if (value.resourceRefs.length > ACTIVITY_LIMITS.maxReferencesPerNote) {
		errors.push(
			`resourceRefs: at most ${ACTIVITY_LIMITS.maxReferencesPerNote} references`,
		)
	} else {
		value.resourceRefs.forEach((ref, index) => {
			errors.push(...validateActivityResourceRef(ref, `resourceRefs[${index}]`))
		})
	}
	if (
		value.correlationId !== undefined &&
		!isNonEmptyString(value.correlationId)
	) {
		errors.push('correlationId: must be a non-empty string')
	}
	if (!isIsoDate(value.occurredAtClient)) {
		errors.push('occurredAtClient: must be a UTC ISO 8601 date')
	}
	if (
		value.elapsedMonotonicMs !== undefined &&
		(typeof value.elapsedMonotonicMs !== 'number' ||
			!Number.isFinite(value.elapsedMonotonicMs) ||
			value.elapsedMonotonicMs < 0)
	) {
		errors.push('elapsedMonotonicMs: must be a non-negative number')
	}
	if (
		typeof value.origin !== 'string' ||
		!(ACTIVITY_EVENT_ORIGINS as readonly string[]).includes(value.origin)
	) {
		errors.push('origin: unsupported origin')
	}
	if (
		value.outcome !== undefined &&
		(typeof value.outcome !== 'string' ||
			!(ACTIVITY_EVENT_OUTCOMES as readonly string[]).includes(value.outcome))
	) {
		errors.push('outcome: unsupported outcome')
	}
	if (value.phaseId !== undefined && !isNonEmptyString(value.phaseId)) {
		errors.push('phaseId: must be a non-empty string')
	}
	if (typeof value.type === 'string') {
		errors.push(
			...validatePayload(value.type as ActivityEventType, value.payload),
		)
	}
	if (byteLength(value) > ACTIVITY_LIMITS.maxEventBytes) {
		errors.push(
			`event: exceeds ${ACTIVITY_LIMITS.maxEventBytes} bytes when encoded`,
		)
	}
	return { ok: errors.length === 0, errors }
}

export interface ActivityBatchValidationResult {
	readonly ok: boolean
	readonly errors: readonly string[]
}

export function validateActivityEventBatch(
	value: unknown,
): ActivityBatchValidationResult {
	const errors: string[] = []
	if (!Array.isArray(value)) {
		return { ok: false, errors: ['batch: must be an array'] }
	}
	if (value.length === 0) {
		return { ok: false, errors: ['batch: must contain at least one event'] }
	}
	if (value.length > ACTIVITY_LIMITS.maxEventsPerBatch) {
		errors.push(
			`batch: at most ${ACTIVITY_LIMITS.maxEventsPerBatch} events per request`,
		)
	}
	if (byteLength(value) > ACTIVITY_LIMITS.maxBatchBytes) {
		errors.push(
			`batch: exceeds ${ACTIVITY_LIMITS.maxBatchBytes} bytes when encoded`,
		)
	}
	value.forEach((event, index) => {
		const result = validateActivityEvent(event)
		if (!result.ok) {
			errors.push(...result.errors.map((error) => `events[${index}].${error}`))
		}
	})
	return { ok: errors.length === 0, errors }
}

export function validateNoteText(text: unknown): readonly string[] {
	if (typeof text !== 'string') return ['text: must be a string']
	if (utf8Length(text) > ACTIVITY_LIMITS.maxNoteChars) {
		return [`text: exceeds ${ACTIVITY_LIMITS.maxNoteChars} characters`]
	}
	return []
}

export function validateNoteType(value: unknown): readonly string[] {
	return (ACTIVITY_NOTE_TYPES as readonly unknown[]).includes(value)
		? []
		: ['noteType: must be observation or action']
}

export function noteTypeOrDefault(value: unknown): ActivityNoteType {
	return (ACTIVITY_NOTE_TYPES as readonly unknown[]).includes(value)
		? (value as ActivityNoteType)
		: 'observation'
}

/** JSON exportado por el docente: estructura lógica estable. */
export interface ActivityExportDocument {
	readonly export: {
		readonly schemaVersion: typeof ACTIVITY_EXPORT_SCHEMA_VERSION
		readonly exportId: string
		readonly generatedAtServer: string
		readonly exportKind: 'in-progress' | 'delivered'
		readonly consistencyCutoff: {
			readonly serverSequence: number
			readonly noteRevision: number
			readonly deliveredSnapshotVersion: number | null
		}
		readonly hash: string
		readonly hashMethod: 'sha256-stable-json'
		readonly limitations: readonly string[]
	}
	readonly context: Readonly<Record<string, unknown>>
	readonly coverage: Readonly<Record<string, unknown>>
	readonly resources: readonly Readonly<Record<string, unknown>>[]
	readonly sessions: readonly Readonly<Record<string, unknown>>[]
	readonly events: readonly Readonly<Record<string, unknown>>[]
	readonly notes: readonly Readonly<Record<string, unknown>>[]
	readonly diagnosis: readonly Readonly<Record<string, unknown>>[]
	readonly technicalActions: readonly Readonly<Record<string, unknown>>[]
	readonly delivery: Readonly<Record<string, unknown>> | null
	readonly lateSupplement: Readonly<Record<string, unknown>>
	readonly interpretation: readonly string[]
}

const EXPORT_TOP_LEVEL = new Set([
	'export',
	'context',
	'coverage',
	'resources',
	'sessions',
	'events',
	'notes',
	'diagnosis',
	'technicalActions',
	'delivery',
	'lateSupplement',
	'interpretation',
])

export function validateActivityExportDocument(
	value: unknown,
): ActivityValidationResult {
	const errors: string[] = []
	if (!isRecord(value))
		return { ok: false, errors: ['export: must be an object'] }
	for (const key of Object.keys(value)) {
		if (!EXPORT_TOP_LEVEL.has(key)) errors.push(`${key}: unknown section`)
	}
	if (!isRecord(value.export)) {
		errors.push('export: must be an object')
	} else {
		const meta = value.export
		if (meta.schemaVersion !== ACTIVITY_EXPORT_SCHEMA_VERSION) {
			errors.push(
				`export.schemaVersion: expected ${ACTIVITY_EXPORT_SCHEMA_VERSION}`,
			)
		}
		if (!isNonEmptyString(meta.exportId)) {
			errors.push('export.exportId: required')
		}
		if (!isIsoDate(meta.generatedAtServer)) {
			errors.push('export.generatedAtServer: must be UTC ISO 8601')
		}
		if (meta.exportKind !== 'in-progress' && meta.exportKind !== 'delivered') {
			errors.push('export.exportKind: unsupported kind')
		}
		if (!isRecord(meta.consistencyCutoff)) {
			errors.push('export.consistencyCutoff: required')
		}
		if (
			typeof meta.hash !== 'string' ||
			!/^sha256:[a-f0-9]{64}$/.test(meta.hash)
		) {
			errors.push('export.hash: must use sha256:<64 hex>')
		}
		if (meta.hashMethod !== 'sha256-stable-json') {
			errors.push('export.hashMethod: unsupported method')
		}
		if (!Array.isArray(meta.limitations)) {
			errors.push('export.limitations: must be an array')
		}
	}
	for (const section of ['context', 'coverage', 'lateSupplement'] as const) {
		if (!isRecord(value[section])) {
			errors.push(`${section}: must be an object`)
		}
	}
	for (const section of [
		'resources',
		'sessions',
		'events',
		'notes',
		'diagnosis',
		'interpretation',
	] as const) {
		if (!Array.isArray(value[section])) {
			errors.push(`${section}: must be an array`)
		}
	}
	if (
		!Array.isArray(value.technicalActions) &&
		!isRecord(value.technicalActions)
	) {
		errors.push('technicalActions: must be an object or an array')
	}
	if (value.delivery !== null && !isRecord(value.delivery)) {
		errors.push('delivery: must be an object or null')
	}
	const interpretation = Array.isArray(value.interpretation)
		? value.interpretation
		: []
	if (interpretation.length < 5) {
		errors.push('interpretation: must state the known limitations')
	}
	errors.push(...findForbiddenExportKeys(value))
	return { ok: errors.length === 0, errors }
}

function findForbiddenExportKeys(value: unknown, path = ''): readonly string[] {
	const errors: string[] = []
	if (Array.isArray(value)) {
		value.forEach((entry, index) => {
			errors.push(...findForbiddenExportKeys(entry, `${path}[${index}]`))
		})
		return errors
	}
	if (!isRecord(value)) return errors
	for (const [key, entry] of Object.entries(value)) {
		const normalized = key.toLowerCase().replaceAll('-', '_')
		if (FORBIDDEN_EXPORT_KEYS.has(normalized)) {
			errors.push(`${path}${key}: forbidden in exports`)
		}
		errors.push(...findForbiddenExportKeys(entry, `${path}${key}.`))
	}
	return errors
}

/** Frases que acompañan toda exportación. */
export const ACTIVITY_INTERPRETATION_NOTES = [
	'Abrir o consultar un recurso no acredita que se haya leído ni comprendido.',
	'Una nota expresa lo que el estudiante escribió al guardarla, no todo su razonamiento.',
	'Los tiempos registrados no son una medida directa del pensamiento ni de la atención.',
	'Las trazas de origen cliente son observaciones reportadas por el navegador.',
	'No se otorga puntuación automática por velocidad, número de clics o cantidad de notas.',
] as const
