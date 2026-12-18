import {
	isNdReviewCurrent,
	type NdExecution,
	type NdReview,
	type NdRevision,
	type NdSavedSession,
} from '@cybersim/exercises'

import type { NubeAndinaSnapshot } from './caseProgress'

export const ND_VISIBLE_REVIEW_CONDITIONS = [
	{ id: 'deployment', statement: 'Cambios en uso' },
	{ id: 'own_session', statement: 'Una sesión propia conserva sus datos' },
	{ id: 'restoration_check', statement: 'Comprobación de la restauración' },
] as const

export type NdVisibleReviewConditionId =
	(typeof ND_VISIBLE_REVIEW_CONDITIONS)[number]['id']
export type NdVisibleReviewStatus = 'unchecked' | 'met' | 'not_met'

export interface NdVisibleReviewConditionResult {
	readonly conditionId: NdVisibleReviewConditionId
	readonly status: NdVisibleReviewStatus
	readonly summary: string
}

export const ND_GUIDANCE_SESSION =
	'Retoma una sesión de ejemplo en NubeAndina para ver qué datos recupera.'
export const ND_SERVICE_STOPPED_MESSAGE =
	'El servicio está detenido. Puedes iniciarlo desde Despliegue.'
export const ND_CHECK_FAILED_MESSAGE =
	'No se pudo realizar la comprobación. Inténtalo de nuevo.'
export const ND_STALE_MESSAGE =
	'El servicio cambió después de la comprobación. Puedes comprobarlo de nuevo.'
export const ND_INTERRUPTED_PRESERVED_MESSAGE =
	'El espacio conservó sus datos al interrumpirse la comprobación.'
export const ND_TECHNICAL_SCOPE_NOTE =
	'La comprobación describe el comportamiento observado en esos casos; no demuestra que el servicio carezca de otras debilidades.'

export interface NdVisibleReviewView {
	readonly conditions: readonly NdVisibleReviewConditionResult[]
	readonly automaticObservation: string | null
	readonly stale: boolean
	readonly studentSession: NdExecution | null
	readonly guidance: string | null
}

export function ndHasAppliedChange(state: {
	readonly appliedRevision: NdRevision
}): boolean {
	return (
		state.appliedRevision.number > 0 || state.appliedRevision.appliedAt !== null
	)
}

export function ndHasEvidenceConsult(state: {
	readonly materialsSeen: readonly string[]
}): boolean {
	return state.materialsSeen.some((id) => /^nd:evidence:S0[3-9]$/.test(id))
}

export function ndLatestAppliedReview(
	state: NubeAndinaSnapshot['state'],
): NdReview | null {
	const latest = state.reviews.at(-1) ?? null
	if (!latest) return null
	return latest.appliedRevisionId === state.appliedRevision.id &&
		latest.appliedRevisionNumber === state.appliedRevision.number
		? latest
		: null
}

export function ndReviewStaleness(
	state: NubeAndinaSnapshot['state'],
	presented: boolean,
): boolean {
	if (presented) return false
	const latest = state.reviews.at(-1)
	if (!latest) return false
	return (
		latest.appliedRevisionId !== state.appliedRevision.id ||
		latest.appliedRevisionNumber !== state.appliedRevision.number
	)
}

export function ndStudentSessionExecution(
	state: NubeAndinaSnapshot['state'],
): NdExecution | null {
	if (!ndHasAppliedChange(state)) return null
	for (let index = state.executions.length - 1; index >= 0; index -= 1) {
		const execution = state.executions[index]
		if (!execution) continue
		if (execution.origin !== 'student' || !execution.sessionRef) continue
		if (execution.status !== 'ok') continue
		if (execution.revisionId !== state.appliedRevision.id) continue
		return execution
	}
	return null
}

function sessionName(
	execution: NdExecution,
	savedSessions: readonly NdSavedSession[],
): string {
	const saved = savedSessions.find(
		(entry) =>
			entry.id === execution.sessionRef || entry.id === execution.fixtureId,
	)
	if (saved) return saved.sessionName?.trim() || saved.label
	if (execution.fixtureId === 'S01') return 'Programa del encuentro'
	if (execution.fixtureId === 'S02') return 'Sesión con otra área y plantilla'
	return execution.fixtureId
}

function automaticObservationFor(review: NdReview | null): {
	readonly status: 'unchecked' | 'met' | 'not_met'
	readonly summary: string | null
	readonly interruptedSummary: string | null
} {
	if (!review)
		return { status: 'unchecked', summary: null, interruptedSummary: null }
	if ((review.incidents?.length ?? 0) > 0)
		return {
			status: 'unchecked',
			summary: ND_CHECK_FAILED_MESSAGE,
			interruptedSummary: null,
		}
	const valid = review.conditions.find(
		(condition) => condition.conditionId === 'valid_sessions',
	)
	const invalid = review.conditions.find(
		(condition) => condition.conditionId === 'invalid_sessions',
	)
	const interrupted = review.conditions.find(
		(condition) => condition.conditionId === 'interrupted_restore',
	)
	if (
		valid?.status === 'incident' ||
		invalid?.status === 'incident' ||
		interrupted?.status === 'incident'
	)
		return {
			status: 'unchecked',
			summary: ND_CHECK_FAILED_MESSAGE,
			interruptedSummary: null,
		}
	if (
		valid?.status === 'met' &&
		invalid?.status === 'met' &&
		interrupted?.status === 'met'
	)
		return {
			status: 'met',
			summary:
				'Comprobación automática: las sesiones válidas recuperaron sus datos, las inválidas se rechazaron y la interrupción conservó el espacio.',
			interruptedSummary: ND_INTERRUPTED_PRESERVED_MESSAGE,
		}
	if (
		valid?.status === 'not_met' ||
		invalid?.status === 'not_met' ||
		interrupted?.status === 'not_met'
	)
		return {
			status: 'not_met',
			summary:
				'Comprobación automática: en el caso evaluado no se cumplió una de las condiciones de restauración.',
			interruptedSummary: null,
		}
	return { status: 'unchecked', summary: null, interruptedSummary: null }
}

export function buildNdVisibleReview(
	snapshot: NubeAndinaSnapshot,
	reviewOverride: NdReview | null = null,
): NdVisibleReviewView {
	const { state } = snapshot
	const presented = state.reportSubmitted
	const latest = state.reviews.at(-1) ?? null
	const stale = ndReviewStaleness(state, presented)
	const review = presented
		? (reviewOverride ?? ndLatestAppliedReview(state) ?? latest)
		: stale
			? null
			: ndLatestAppliedReview(state)
	const savedPending = state.savedRevision !== null
	const applied = ndHasAppliedChange(state)
	const deployment: NdVisibleReviewConditionResult = savedPending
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
	const student = ndStudentSessionExecution(state)
	const automatic = automaticObservationFor(review)
	const ownStatus: NdVisibleReviewStatus = stale
		? 'unchecked'
		: student
			? 'met'
			: automatic.status === 'met'
				? 'not_met'
				: automatic.status
	const ownSession: NdVisibleReviewConditionResult = {
		conditionId: 'own_session',
		status: ownStatus,
		summary: student
			? `Tu sesión retomada: ${sessionName(student, state.savedSessions)} conservó sus datos.`
			: ND_GUIDANCE_SESSION,
	}
	const restorationStatus: NdVisibleReviewStatus = stale
		? 'unchecked'
		: automatic.status
	const restorationCheck: NdVisibleReviewConditionResult = {
		conditionId: 'restoration_check',
		status: restorationStatus,
		summary:
			automatic.status === 'met'
				? `Comprobación automática: ${ND_INTERRUPTED_PRESERVED_MESSAGE}`
				: automatic.status === 'not_met'
					? 'Comprobación automática: no se cumplió una condición de restauración.'
					: 'Sin comprobación automática registrada.',
	}
	const guidance =
		!presented && stale === false && automatic.status === 'met' && !student
			? ND_GUIDANCE_SESSION
			: null
	return {
		conditions: [deployment, ownSession, restorationCheck],
		automaticObservation: stale ? null : automatic.summary,
		stale,
		studentSession: student,
		guidance,
	}
}

export function ndCurrentTechnicalReview(
	state: NubeAndinaSnapshot['state'],
): NdReview | null {
	const review = ndLatestAppliedReview(state)
	if (!review) return null
	if (review.appliedRevisionNumber <= 0) return null
	if ((review.incidents?.length ?? 0) > 0) return null
	if (review.conditions.some((condition) => condition.status === 'incident'))
		return null
	return isNdReviewCurrent(review, state) ? review : null
}
