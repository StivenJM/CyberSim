import {
	type AlExecution,
	type AlReview,
	type AlRevision,
	isAlReviewCurrent,
} from '@cybersim/exercises'

import type { AndeanLogixSnapshot } from './caseProgress'

export const AL_INTERVENTION_CONDITIONS = [
	{
		id: 'saved_configuration',
		statement: 'El servicio usa los cambios guardados',
	},
	{
		id: 'panel_permissions',
		statement: 'Las operaciones administrativas están protegidas',
	},
	{
		id: 'authorized_work',
		statement: 'El personal autorizado puede seguir trabajando',
	},
] as const

export function alInterventionReview(review: AlReview | null) {
	if (!review) return null
	const summaries = {
		saved_configuration: {
			met: 'El servicio está en ejecución y usa los cambios guardados.',
			not_met: 'Hay cambios guardados que el servicio todavía no está usando.',
		},
		panel_permissions: {
			met: 'El servicio rechazó las operaciones administrativas no autorizadas en los casos comprobados.',
			not_met:
				'No se cumplieron todas las comprobaciones de acceso administrativo.',
		},
		authorized_work: {
			met: 'El personal autorizado pudo realizar las operaciones comprobadas.',
			not_met:
				'Al menos una operación del personal autorizado no pudo completarse.',
		},
	} as const
	const conditions = AL_INTERVENTION_CONDITIONS.map(({ id }) => {
		const result = review.conditions.find(
			(condition) => condition.conditionId === id,
		)
		const status = result?.status ?? 'incident'
		const initialConfiguration =
			id === 'saved_configuration' &&
			status === 'met' &&
			review.appliedRevisionNumber === 0 &&
			review.savedRevisionId === null
		return {
			conditionId: id,
			status,
			summary: initialConfiguration
				? 'El servicio está en ejecución y usa la configuración inicial.'
				: status === 'incident'
					? AL_CHECK_FAILED_MESSAGE
					: summaries[id][status],
		}
	})
	return {
		conditions,
		incidents: conditions.filter(
			(condition) => condition.status === 'incident',
		),
	}
}

export const AL_VISIBLE_REVIEW_CONDITIONS = [
	{ id: 'deployment', statement: 'Cambios en uso' },
	{ id: 'operations', statement: 'Permisos y trabajo de Operaciones' },
	{ id: 'tracking', statement: 'Seguimiento de envíos' },
] as const

export type AlVisibleReviewConditionId =
	(typeof AL_VISIBLE_REVIEW_CONDITIONS)[number]['id']
export type AlVisibleReviewStatus = 'unchecked' | 'met' | 'not_met'

export interface AlVisibleReviewConditionResult {
	readonly conditionId: AlVisibleReviewConditionId
	readonly status: AlVisibleReviewStatus
	readonly summary: string
}

export type AlReviewStaleness = 'service' | null

export const AL_GUIDANCE_EVIDENCE =
	'Puedes consultar un envío en el Portal y probar una operación autorizada en Administración.'
export const AL_NO_EVIDENCE_MESSAGE =
	'Todavía no hay operaciones ni consultas registradas para esta revisión.'
export const AL_SERVICE_STOPPED_MESSAGE =
	'El servicio está detenido. Puedes iniciarlo desde Despliegue.'
export const AL_CHECK_FAILED_MESSAGE =
	'No se pudo realizar la comprobación. Inténtalo de nuevo.'
export const AL_STALE_MESSAGE =
	'Este resultado corresponde a una versión anterior del servicio.'
export const AL_PREVIOUS_REVISION_MESSAGE =
	'Este resultado corresponde a una versión anterior del servicio.'
export const AL_TECHNICAL_SCOPE_NOTE =
	'La comprobación describe el comportamiento observado en los casos evaluados; no demuestra que el servicio carezca de otras debilidades.'

const ADMIN_ACTIONS = new Set(['cancel', 'reassign', 'reset'])

export function alHasAppliedChange(state: {
	readonly appliedRevision: AlRevision
}): boolean {
	return (
		state.appliedRevision.number > 0 || state.appliedRevision.appliedAt !== null
	)
}

export function alHasIncidentConsult(state: {
	readonly materialsSeen: readonly string[]
}): boolean {
	return state.materialsSeen.some(
		(id) =>
			id === 'al:admin:envios' ||
			id === 'al:admin:registros' ||
			id === 'al:despliegue:registros',
	)
}

export function alReviewStaleness(
	state: AndeanLogixSnapshot['state'],
	latestReview: AlReview | null,
	presented: boolean,
): AlReviewStaleness {
	if (presented || !latestReview) return null
	if (
		latestReview.appliedRevisionId !== state.appliedRevision.id ||
		latestReview.appliedRevisionNumber !== state.appliedRevision.number
	)
		return 'service'
	if (
		latestReview.verifierVersion !== undefined &&
		latestReview.appliedRevisionId !== state.appliedRevision.id
	)
		return 'service'
	return null
}

function latestAppliedReview(
	state: AndeanLogixSnapshot['state'],
): AlReview | null {
	const latest = state.reviews.at(-1) ?? null
	if (!latest) return null
	return latest.appliedRevisionId === state.appliedRevision.id &&
		latest.appliedRevisionNumber === state.appliedRevision.number
		? latest
		: null
}

export function alUserOperationExecution(
	state: AndeanLogixSnapshot['state'],
	predicate: (execution: AlExecution) => boolean,
): AlExecution | null {
	for (let index = state.executions.length - 1; index >= 0; index -= 1) {
		const execution = state.executions[index]
		if (!execution) continue
		if (execution.origin !== 'student' && execution.origin !== 'panel') continue
		if (execution.revisionId !== state.appliedRevision.id) continue
		if (!predicate(execution)) continue
		return execution
	}
	return null
}

export function alOperationsEvidence(
	state: AndeanLogixSnapshot['state'],
): AlExecution | null {
	return alUserOperationExecution(
		state,
		(execution) =>
			ADMIN_ACTIONS.has(execution.action) &&
			execution.outcome.status === 200 &&
			execution.outcome.changedFields.length > 0 &&
			execution.outcome.reachedService &&
			execution.outcome.identityChecked,
	)
}

export function alTrackingEvidence(
	state: AndeanLogixSnapshot['state'],
): AlExecution | null {
	return alUserOperationExecution(
		state,
		(execution) =>
			execution.action === 'tracking' &&
			execution.outcome.status === 200 &&
			execution.outcome.reason.startsWith('tracking:'),
	)
}

function automaticObservationFor(review: AlReview | null): {
	readonly status: 'unchecked' | 'met' | 'not_met'
	readonly summary: string | null
} {
	if (!review) return { status: 'unchecked', summary: null }
	if ((review.incidents?.length ?? 0) > 0)
		return { status: 'unchecked', summary: AL_CHECK_FAILED_MESSAGE }
	const relevant = review.conditions.filter((condition) =>
		[
			'panel_permissions',
			'panel_network',
			'authorized_work',
			'public_tracking',
		].includes(condition.conditionId),
	)
	if (relevant.some((condition) => condition.status === 'incident'))
		return { status: 'unchecked', summary: AL_CHECK_FAILED_MESSAGE }
	if (relevant.every((condition) => condition.status === 'met'))
		return {
			status: 'met',
			summary:
				'Comprobación automática: con la configuración aplicada, el panel respetó los permisos, el personal autorizado conservó su trabajo y el seguimiento público respondió.',
		}
	return {
		status: 'not_met',
		summary:
			'Comprobación automática: con la configuración aplicada, alguna condición revisada del panel o del seguimiento no se cumplió.',
	}
}

export interface AlVisibleReviewView {
	readonly conditions: readonly AlVisibleReviewConditionResult[]
	readonly automaticObservation: string | null
	readonly stale: AlReviewStaleness
	readonly needsEvidenceGuidance: boolean
	readonly hasStudentEvidence: boolean
}

export function buildAlVisibleReview(
	snapshot: AndeanLogixSnapshot,
	reviewOverride: AlReview | null = null,
): AlVisibleReviewView {
	const { state } = snapshot
	const presented = state.reportSubmitted
	const latest = state.reviews.at(-1) ?? null
	const stale = alReviewStaleness(state, latest, presented)
	const review = presented
		? (reviewOverride ?? latestAppliedReview(state) ?? latest)
		: stale === null
			? latestAppliedReview(state)
			: null
	const savedPending = state.savedRevision !== null
	const applied = alHasAppliedChange(state)
	const deployment: AlVisibleReviewConditionResult = savedPending
		? {
				conditionId: 'deployment',
				status: 'not_met',
				summary: 'Hay cambios guardados pendientes de aplicar.',
			}
		: state.serviceStatus === 'stopped' && !presented
			? {
					conditionId: 'deployment',
					status: 'not_met',
					summary: 'El servicio está detenido.',
				}
			: applied
				? {
						conditionId: 'deployment',
						status: 'met',
						summary: 'El servicio ya usa los cambios guardados.',
					}
				: {
						conditionId: 'deployment',
						status: 'not_met',
						summary: 'Todavía no hay un cambio aplicado.',
					}
	const operation = alOperationsEvidence(state)
	const tracking = alTrackingEvidence(state)
	const automatic = automaticObservationFor(review)
	const operationsStatus: AlVisibleReviewStatus =
		stale !== null
			? 'unchecked'
			: operation
				? 'met'
				: automatic.status === 'met'
					? 'not_met'
					: automatic.status
	const operations: AlVisibleReviewConditionResult = {
		conditionId: 'operations',
		status: operationsStatus,
		summary: operation
			? `La operación autorizada se completó: ${operation.target}.`
			: 'Sin operación autorizada registrada.',
	}
	const trackingStatus: AlVisibleReviewStatus =
		stale !== null
			? 'unchecked'
			: tracking
				? 'met'
				: automatic.status === 'met'
					? 'not_met'
					: automatic.status
	const trackingCondition: AlVisibleReviewConditionResult = {
		conditionId: 'tracking',
		status: trackingStatus,
		summary: tracking
			? `Tu consulta de seguimiento: ${tracking.target} respondió correctamente.`
			: 'Sin consulta de seguimiento registrada.',
	}
	const automaticObservation = stale === null ? automatic.summary : null
	return {
		conditions: [deployment, operations, trackingCondition],
		automaticObservation,
		stale,
		needsEvidenceGuidance: !operation && !tracking,
		hasStudentEvidence: Boolean(operation || tracking),
	}
}

export function alCurrentTechnicalReview(
	state: AndeanLogixSnapshot['state'],
): AlReview | null {
	const review = latestAppliedReview(state)
	if (!review) return null
	if (review.appliedRevisionNumber <= 0) return null
	if ((review.incidents?.length ?? 0) > 0) return null
	if (review.conditions.some((condition) => condition.status === 'incident'))
		return null
	return isAlReviewCurrent(review, state) ? review : null
}

export interface AlEvidenceEntry {
	readonly id: string
	readonly title: string
	readonly detail: string
	readonly revisionId: string
}

export interface AlEvidenceView {
	readonly revisionId: string
	readonly serviceSummary: string
	readonly savedPending: boolean
	readonly draftPending: boolean
	readonly applied: boolean
	readonly stopped: boolean
	readonly admin: readonly AlEvidenceEntry[]
	readonly portal: readonly AlEvidenceEntry[]
	readonly previous: readonly AlEvidenceEntry[]
	readonly emptyCurrent: boolean
	readonly activitySummary: string
}

function evidenceEntry(execution: AlExecution): AlEvidenceEntry {
	if (execution.action === 'tracking') {
		return {
			id: execution.id,
			title: `Consulta de seguimiento de ${execution.target}`,
			detail: `Tu consulta de seguimiento: ${execution.target} respondió correctamente.`,
			revisionId: execution.revisionId,
		}
	}
	if (execution.action === 'cancel') {
		return {
			id: execution.id,
			title: `Cancelación de envío de ${execution.target}`,
			detail:
				execution.outcome.status === 200
					? 'El envío fue cancelado.'
					: 'La cancelación no se completó.',
			revisionId: execution.revisionId,
		}
	}
	if (execution.action === 'reassign') {
		return {
			id: execution.id,
			title: `Cambio de ruta de ${execution.target}`,
			detail:
				execution.outcome.status === 200
					? 'Repartidor actualizado.'
					: 'La operación autorizada no se completó.',
			revisionId: execution.revisionId,
		}
	}
	return {
		id: execution.id,
		title: `Restablecimiento de acceso de ${execution.target}`,
		detail:
			execution.outcome.status === 200
				? 'Acceso restablecido.'
				: 'El acceso no se restableció.',
		revisionId: execution.revisionId,
	}
}

export function buildAlEvidenceView(
	snapshot: AndeanLogixSnapshot,
): AlEvidenceView {
	const { state } = snapshot
	const draftPending = state.draftRevision !== null
	const savedPending = state.savedRevision !== null
	const applied = alHasAppliedChange(state)
	const stopped = state.serviceStatus === 'stopped'
	const currentRevision = state.appliedRevision.id
	const relevant = state.executions.filter(
		(execution) =>
			execution.origin === 'student' || execution.origin === 'panel',
	)
	const current = relevant.filter(
		(execution) => execution.revisionId === currentRevision,
	)
	const previous = relevant.filter(
		(execution) => execution.revisionId !== currentRevision,
	)
	const admin = current
		.filter((execution) => execution.action !== 'tracking')
		.map(evidenceEntry)
	const portal = current
		.filter((execution) => execution.action === 'tracking')
		.map(evidenceEntry)
	const previousEntries = previous.map(evidenceEntry)
	const serviceSummary = stopped
		? AL_SERVICE_STOPPED_MESSAGE
		: draftPending
			? 'Hay cambios sin guardar.'
			: savedPending
				? 'Hay cambios guardados pendientes de aplicar.'
				: applied
					? 'El servicio ya usa los cambios guardados.'
					: 'El servicio usa la revisión inicial.'
	const activitySummary = stopped
		? 'Servicio detenido'
		: draftPending
			? 'Cambios sin guardar'
			: savedPending
				? 'Cambios guardados sin aplicar'
				: admin.length > 0 || portal.length > 0
					? 'Evidencias registradas'
					: previousEntries.length > 0
						? 'Evidencia de una versión anterior'
						: 'Sin evidencias registradas'
	return {
		revisionId: currentRevision,
		serviceSummary,
		savedPending,
		draftPending,
		applied,
		stopped,
		admin,
		portal,
		previous: previousEntries,
		emptyCurrent: admin.length === 0 && portal.length === 0,
		activitySummary,
	}
}
