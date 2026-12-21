import {
	isNdProfileDiff,
	isNdReviewCurrent,
	ND_PROFILE_REVIEW_CONDITIONS,
	type NdExecution,
	type NdReview,
	type NdRevision,
	type NdSavedSession,
} from '@cybersim/exercises'

import type { NubeAndinaSnapshot } from './caseProgress'

export const ND_PROFILE_VISIBLE_REVIEW_CONDITIONS =
	ND_PROFILE_REVIEW_CONDITIONS.map((condition) => ({
		id: condition.id,
		statement: condition.statement,
	}))

export const ND_PROFILE_STALE_MESSAGE =
	'Hay cambios desde la última comprobación. Vuelve a comprobar la intervención.'

export const ND_VISIBLE_REVIEW_CONDITIONS = [
	{ id: 'deployment', statement: 'Cambios en uso' },
	{
		id: 'own_session',
		statement: 'Una vista de trabajo legítima se recupera correctamente',
	},
	{
		id: 'restoration_valid',
		statement: 'Recuperación de una vista legítima',
	},
	{
		id: 'restoration_invalid',
		statement: 'Rechazo de datos no válidos sin cambios',
	},
	{
		id: 'restoration_interrupt',
		statement: 'Conservación del espacio ante una interrupción',
	},
] as const

export type NdVisibleReviewConditionId =
	| (typeof ND_VISIBLE_REVIEW_CONDITIONS)[number]['id']
	| (typeof ND_PROFILE_VISIBLE_REVIEW_CONDITIONS)[number]['id']
export type NdVisibleReviewStatus = 'unchecked' | 'met' | 'not_met' | 'incident'

export interface NdVisibleReviewConditionResult {
	readonly conditionId: NdVisibleReviewConditionId
	readonly status: NdVisibleReviewStatus
	readonly summary: string
}

export const ND_GUIDANCE_SESSION =
	'Después de aplicar tus cambios, abre un evento y comprueba si puedes continuar trabajando con la vista que habías elegido.'
export const ND_CHECK_GUIDANCE = ND_GUIDANCE_SESSION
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
	readonly staleMessage?: string | null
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
	if (execution.fixtureId === 'S01') return 'Vista de trabajo válida'
	if (execution.fixtureId === 'S02') return 'Vista de trabajo con otra área'
	return execution.fixtureId
}

interface AutomaticPart {
	readonly status: NdVisibleReviewStatus
	readonly summary: string
	readonly failedText: string
}

function automaticPart(
	review: NdReview | null,
	conditionId: 'valid_sessions' | 'invalid_sessions' | 'interrupted_restore',
	copy: {
		readonly met: string
		readonly notMet: string
		readonly failedText: string
	},
	interruptedSummary?: string,
): AutomaticPart {
	if (!review) {
		return {
			status: 'unchecked',
			summary: 'Sin comprobación automática registrada.',
			failedText: copy.failedText,
		}
	}
	if ((review.incidents?.length ?? 0) > 0) {
		return {
			status: 'unchecked',
			summary: ND_CHECK_FAILED_MESSAGE,
			failedText: copy.failedText,
		}
	}
	const result = review.conditions.find(
		(condition) => condition.conditionId === conditionId,
	)
	if (!result || result.status === 'incident') {
		return {
			status: 'unchecked',
			summary: ND_CHECK_FAILED_MESSAGE,
			failedText: copy.failedText,
		}
	}
	if (result.status === 'met') {
		return {
			status: 'met',
			summary: interruptedSummary
				? `Comprobación automática: ${interruptedSummary}`
				: `Comprobación automática: ${copy.met}`,
			failedText: copy.failedText,
		}
	}
	return {
		status: 'not_met',
		summary: `Comprobación automática: ${copy.notMet}`,
		failedText: copy.failedText,
	}
}

function automaticParts(review: NdReview | null) {
	return {
		valid: automaticPart(review, 'valid_sessions', {
			met: 'la vista legítima recuperó sus datos sin cambios inesperados.',
			notMet: 'la vista legítima no recuperó todos sus datos.',
			failedText: 'la vista legítima no recuperó todos sus datos',
		}),
		invalid: automaticPart(review, 'invalid_sessions', {
			met: 'los datos no válidos se rechazaron sin cambios en el espacio.',
			notMet:
				'los datos no válidos produjeron cambios o recibieron permisos indebidos.',
			failedText: 'los datos no válidos produjeron cambios en el espacio',
		}),
		interrupt: automaticPart(
			review,
			'interrupted_restore',
			{
				met: 'el espacio conservó sus datos al interrumpirse la comprobación.',
				notMet: 'la interrupción dejó cambios parciales en el espacio.',
				failedText: 'la interrupción dejó cambios parciales en el espacio',
			},
			ND_INTERRUPTED_PRESERVED_MESSAGE.toLowerCase(),
		),
	}
}

function automaticObservationFor(review: NdReview | null): {
	readonly status: 'unchecked' | 'met' | 'not_met'
	readonly summary: string | null
	readonly interruptedSummary: string | null
} {
	if (!review)
		return { status: 'unchecked', summary: null, interruptedSummary: null }
	const parts = automaticParts(review)
	const statuses = [
		parts.valid.status,
		parts.invalid.status,
		parts.interrupt.status,
	]
	if (statuses.some((status) => status === 'unchecked'))
		return {
			status: 'unchecked',
			summary: ND_CHECK_FAILED_MESSAGE,
			interruptedSummary: null,
		}
	if (statuses.every((status) => status === 'met'))
		return {
			status: 'met',
			summary:
				'Comprobación automática: la vista legítima recuperó sus datos, los datos no válidos se rechazaron sin cambios y la interrupción conservó el espacio.',
			interruptedSummary: ND_INTERRUPTED_PRESERVED_MESSAGE,
		}
	const failed = [parts.valid, parts.invalid, parts.interrupt].filter(
		(part) => part.status === 'not_met',
	)
	return {
		status: 'not_met',
		summary: `Comprobación automática: ${failed.map((part) => part.failedText).join('; ')}.`,
		interruptedSummary: null,
	}
}

function buildProfile3VisibleReview(
	snapshot: NubeAndinaSnapshot,
	reviewOverride: NdReview | null,
): NdVisibleReviewView {
	const { state } = snapshot
	const presented = state.reportSubmitted
	const latest = state.reviews.at(-1) ?? null
	const current =
		latest &&
		latest.appliedRevisionId === state.appliedRevision.id &&
		latest.appliedRevisionNumber === state.appliedRevision.number &&
		latest.savedRevisionId === (state.savedRevision?.id ?? null)
	const stale =
		!presented &&
		latest !== null &&
		(!current || !isNdReviewCurrent(latest, state))
	const latestReview = presented
		? (reviewOverride ?? latest)
		: stale
			? null
			: current
				? latest
				: null
	const savedPending = state.savedRevision !== null
	const applied =
		state.appliedRevision.number > 0 || state.appliedRevision.appliedAt !== null
	const deployment: NdVisibleReviewConditionResult = !latestReview
		? {
				conditionId: 'saved_configuration',
				status: 'unchecked',
				summary: '',
			}
		: savedPending
			? {
					conditionId: 'saved_configuration',
					status: 'not_met',
					summary:
						'Hay cambios guardados que el servicio todavía no está usando.',
				}
			: state.serviceStatus === 'stopped' && !presented
				? {
						conditionId: 'saved_configuration',
						status: 'not_met',
						summary: 'El servicio está detenido.',
					}
				: applied
					? {
							conditionId: 'saved_configuration',
							status: 'met',
							summary: 'El servicio ya usa los cambios guardados.',
						}
					: {
							conditionId: 'saved_configuration',
							status: 'met',
							summary:
								'El servicio está en ejecución y usa la configuración inicial.',
						}
	const fromReview = (
		conditionId: 'safe_processing' | 'valid_views',
	): NdVisibleReviewConditionResult => {
		if (!latestReview) {
			return {
				conditionId,
				status: 'unchecked',
				summary: '',
			}
		}
		const result = latestReview.conditions.find(
			(condition) => condition.conditionId === conditionId,
		)
		if (!result) {
			return {
				conditionId,
				status: 'incident',
				summary: ND_CHECK_FAILED_MESSAGE,
			}
		}
		if (result.status === 'incident') {
			return {
				conditionId,
				status: 'incident',
				summary: ND_CHECK_FAILED_MESSAGE,
			}
		}
		return {
			conditionId,
			status: result.status,
			summary: result.summary,
		}
	}
	const conditions: readonly NdVisibleReviewConditionResult[] = [
		deployment,
		fromReview('safe_processing'),
		fromReview('valid_views'),
	]
	const failed =
		Boolean(latestReview?.incidents.length) ||
		Boolean(
			latestReview?.conditions.some(
				(condition) => condition.status === 'incident',
			),
		)
	return {
		conditions,
		automaticObservation:
			failed && latestReview ? ND_CHECK_FAILED_MESSAGE : null,
		stale,
		studentSession: null,
		guidance: null,
		staleMessage: stale ? ND_PROFILE_STALE_MESSAGE : null,
	}
}

export function buildNdVisibleReview(
	snapshot: NubeAndinaSnapshot,
	reviewOverride: NdReview | null = null,
): NdVisibleReviewView {
	if (isNdProfileDiff(snapshot.state.appliedRevision.diff)) {
		return buildProfile3VisibleReview(snapshot, reviewOverride)
	}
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
	const parts = automaticParts(review)
	const automatic = automaticObservationFor(review)
	const ownStatus: NdVisibleReviewStatus = stale
		? 'unchecked'
		: student
			? 'met'
			: parts.valid.status === 'met'
				? 'not_met'
				: parts.valid.status
	const ownSession: NdVisibleReviewConditionResult = {
		conditionId: 'own_session',
		status: ownStatus,
		summary: student
			? `Tu vista de trabajo recuperada: ${sessionName(student, state.savedSessions)} conservó sus datos.`
			: ND_GUIDANCE_SESSION,
	}
	const restorationCondition = (
		conditionId: NdVisibleReviewConditionId,
		part: AutomaticPart,
	): NdVisibleReviewConditionResult => ({
		conditionId,
		status: stale ? 'unchecked' : part.status,
		summary: stale ? 'Sin comprobación automática registrada.' : part.summary,
	})
	const conditions: readonly NdVisibleReviewConditionResult[] = [
		deployment,
		ownSession,
		restorationCondition('restoration_valid', parts.valid),
		restorationCondition('restoration_invalid', parts.invalid),
		restorationCondition('restoration_interrupt', parts.interrupt),
	]
	const guidance =
		!presented && stale === false && automatic.status === 'met' && !student
			? ND_GUIDANCE_SESSION
			: null
	return {
		conditions,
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
