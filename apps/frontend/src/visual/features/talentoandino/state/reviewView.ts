import {
	sameTaDocumentState,
	TA_FIXTURES,
	TA_FIXTURES_VERSION,
	TA_LEGACY,
	TA_REVIEW_VERSION,
	type TaExecution,
	type TalentoAndinoCaseState,
	type TaReview,
} from '@cybersim/exercises'

import type { TalentoAndinoSnapshot } from './caseProgress'

export const TA_VISIBLE_REVIEW_CONDITIONS = [
	{ id: 'deployment', statement: 'Cambios en uso' },
	{ id: 'reception', statement: 'Recepción de documentos' },
	{ id: 'incident_files', statement: 'Archivos del incidente' },
] as const

export type TaVisibleReviewConditionId =
	(typeof TA_VISIBLE_REVIEW_CONDITIONS)[number]['id']
export type TaVisibleReviewStatus = 'unchecked' | 'met' | 'not_met'

export interface TaVisibleReviewConditionResult {
	readonly conditionId: TaVisibleReviewConditionId
	readonly status: TaVisibleReviewStatus
	readonly summary: string
}

export interface TaIncidentDocumentEntry {
	readonly id: string
	readonly name: string
}

export interface TaIncidentDocumentState {
	readonly pending: readonly TaIncidentDocumentEntry[]
	readonly isolated: readonly TaIncidentDocumentEntry[]
	readonly deleted: readonly TaIncidentDocumentEntry[]
	readonly lostLegitimate: readonly TaIncidentDocumentEntry[]
	readonly allIncidentRetired: boolean
}

export type TaReviewStaleness = 'service' | 'inventory' | null

export const TA_CONTEXTUAL_PORTAL_UPLOAD_MESSAGE =
	'Aún no hay un envío del Portal con los cambios en uso. Puedes enviar un documento de ejemplo desde Portal TalentoAndino.'
export const TA_SERVICE_STOPPED_MESSAGE =
	'El servicio está detenido. Puedes iniciarlo desde Despliegue.'
export const TA_CHECK_FAILED_MESSAGE =
	'No se pudo ejecutar la comprobación. Inténtalo de nuevo.'
export const TA_STALE_SERVICE_MESSAGE =
	'El servicio cambió después de la comprobación. Puedes comprobarlo de nuevo.'
export const TA_STALE_INVENTORY_MESSAGE =
	'La comprobación anterior se invalidó porque cambió el tratamiento de los archivos del incidente. Puedes comprobarlo de nuevo.'
export const TA_TECHNICAL_SCOPE_NOTE =
	'La comprobación confirma lo observado en los casos evaluados del catálogo; no demuestra que el portal carezca de otras vulnerabilidades.'

export interface TaVisibleReviewView {
	readonly conditions: readonly TaVisibleReviewConditionResult[]
	readonly automaticObservation: string | null
	readonly stale: TaReviewStaleness
	readonly studentUpload: TaExecution | null
	readonly incidentDocuments: TaIncidentDocumentState
}

function fixtureOf(execution: TaExecution) {
	return execution.fixtureId
		? TA_FIXTURES.find((entry) => entry.id === execution.fixtureId)
		: undefined
}

function storedExecutions(state: TalentoAndinoCaseState) {
	const latest = new Map<string, TaExecution>()
	for (const execution of state.executions) latest.set(execution.id, execution)
	return [...latest.values()].filter(
		(execution) =>
			(execution.operation === 'upload_form' ||
				execution.operation === 'upload_direct' ||
				execution.operation === 'analysis') &&
			execution.observed.admitted === true &&
			Boolean(execution.observed.objectReference),
	)
}

function executionName(execution: TaExecution): string {
	const fixture = fixtureOf(execution)
	return (
		execution.observed.originalName ??
		fixture?.originalName ??
		execution.observed.objectReference ??
		execution.id
	)
}

function isStudentPortalUpload(execution: TaExecution): boolean {
	return (
		execution.origin === 'student' &&
		(execution.operation === 'upload_form' ||
			execution.operation === 'upload_direct') &&
		execution.observed.technicalError !== true &&
		execution.observed.admitted === true &&
		execution.observed.rejected !== true &&
		Boolean(execution.observed.objectReference)
	)
}

/** True when the service is already running a revision after the initial one. */
export function taHasAppliedChange(state: TalentoAndinoCaseState): boolean {
	const applied = state.appliedRevision
	return applied.number > 0 || applied.appliedAt !== null
}

export function taHasAppliedReceptionChange(
	state: TalentoAndinoCaseState,
): boolean {
	return (
		state.appliedRevision.reception !== undefined && taHasAppliedChange(state)
	)
}

export function taStudentValidPortalUpload(
	state: TalentoAndinoCaseState,
): TaExecution | null {
	if (!taHasAppliedChange(state)) return null
	const applied = state.appliedRevision
	for (let index = state.executions.length - 1; index >= 0; index -= 1) {
		const execution = state.executions[index]
		if (!execution || execution.revisionId !== applied.id) continue
		if (!isStudentPortalUpload(execution)) continue
		const fixture = fixtureOf(execution)
		if (!fixture || fixture.active || fixture.contract !== 'accept') continue
		return execution
	}
	return null
}

export function taIncidentDocumentState(
	state: TalentoAndinoCaseState,
): TaIncidentDocumentState {
	const incident = new Map<string, string>()
	const legitimate = new Map<string, string>()
	for (const entry of TA_LEGACY) {
		if (entry.active) incident.set(entry.id, entry.name)
		else legitimate.set(entry.id, entry.name)
	}
	for (const execution of storedExecutions(state)) {
		const fixture = fixtureOf(execution)
		if (!fixture) continue
		if (fixture.active) incident.set(execution.id, executionName(execution))
		else if (fixture.contract === 'accept') {
			legitimate.set(execution.id, executionName(execution))
		}
	}
	const deleted = new Set(state.documentState.deleted)
	const isolated = new Set(state.documentState.isolated)
	for (const event of state.documentEvents) {
		if (event.action === 'delete') deleted.add(event.documentId)
		if (event.action === 'isolate') isolated.add(event.documentId)
	}
	const entries = (map: Map<string, string>) =>
		[...map.entries()].map(([id, name]) => ({ id, name }))
	const pending = entries(incident).filter(
		(entry) => !deleted.has(entry.id) && !isolated.has(entry.id),
	)
	const isolatedEntries = entries(incident).filter(
		(entry) => isolated.has(entry.id) && !deleted.has(entry.id),
	)
	const deletedEntries = entries(incident).filter((entry) =>
		deleted.has(entry.id),
	)
	const lostLegitimate = entries(legitimate).filter((entry) =>
		deleted.has(entry.id),
	)
	return {
		pending,
		isolated: isolatedEntries,
		deleted: deletedEntries,
		lostLegitimate,
		allIncidentRetired:
			incident.size > 0 &&
			pending.length === 0 &&
			isolatedEntries.length === 0 &&
			deletedEntries.length === incident.size,
	}
}

export function taHasIncidentFilePreview(
	state: TalentoAndinoCaseState,
): boolean {
	const legacyIncidentIds = new Set(
		TA_LEGACY.filter((entry) => entry.active).map(
			(entry) => `legacy:${entry.id}`,
		),
	)
	if (state.materialsSeen.some((id) => legacyIncidentIds.has(id))) return true
	const activeFixtureIds = new Set(
		TA_FIXTURES.filter((entry) => entry.active).map((entry) => entry.id),
	)
	return state.executions.some(
		(execution) =>
			Boolean(execution.fixtureId) &&
			activeFixtureIds.has(String(execution.fixtureId)) &&
			state.materialsSeen.includes(`upload:${execution.id}`),
	)
}

export function taReviewStaleness(
	state: TalentoAndinoCaseState,
	latestReview: TaReview | null,
	presented: boolean,
): TaReviewStaleness {
	if (presented || !latestReview) return null
	const applied = state.appliedRevision
	if (
		latestReview.appliedRevisionId !== applied.id ||
		latestReview.appliedRevisionNumber !== applied.number ||
		latestReview.verifierVersion !== TA_REVIEW_VERSION ||
		latestReview.dataVersion !== TA_FIXTURES_VERSION
	)
		return 'service'
	if (!sameTaDocumentState(latestReview.documentState, state.documentState))
		return 'inventory'
	return null
}

function incidentSummary(documents: TaIncidentDocumentState): string {
	const names = (entries: readonly TaIncidentDocumentEntry[]) =>
		entries.map((entry) => entry.name).join(', ')
	const parts: string[] = []
	if (documents.pending.length > 0)
		parts.push(`Pendientes de tratar: ${names(documents.pending)}.`)
	if (documents.isolated.length > 0)
		parts.push(
			`Aislados: ${names(documents.isolated)}. Se conservan como medida de contención.`,
		)
	if (documents.deleted.length > 0)
		parts.push(`Eliminados: ${names(documents.deleted)}.`)
	if (documents.lostLegitimate.length > 0)
		parts.push(
			`Se perdió una parte del funcionamiento que había que conservar: ${names(documents.lostLegitimate)}.`,
		)
	if (parts.length === 0)
		parts.push('No hay archivos del incidente pendientes de tratar.')
	return parts.join(' ')
}

function automaticObservationFor(review: TaReview | null): {
	readonly status: 'unchecked' | 'met' | 'not_met'
	readonly summary: string | null
} {
	if (!review) return { status: 'unchecked', summary: null }
	if ((review.incidents?.length ?? 0) > 0)
		return { status: 'unchecked', summary: TA_CHECK_FAILED_MESSAGE }
	const valid = review.conditions.find(
		(condition) => condition.conditionId === 'valid_documents',
	)
	const rejects = review.conditions.find(
		(condition) => condition.conditionId === 'rejects_invalid',
	)
	if (valid?.status === 'incident' || rejects?.status === 'incident')
		return { status: 'unchecked', summary: TA_CHECK_FAILED_MESSAGE }
	if (valid?.status === 'met' && rejects?.status === 'met')
		return {
			status: 'met',
			summary:
				'Comprobación automática: con los casos inertes evaluados, el servicio admitió los documentos válidos y rechazó los archivos fuera de las reglas.',
		}
	if (valid?.status === 'not_met' || rejects?.status === 'not_met')
		return {
			status: 'not_met',
			summary:
				'Comprobación automática: los casos inertes evaluados no cumplieron todas las reglas de recepción.',
		}
	return { status: 'unchecked', summary: null }
}

export function buildTaVisibleReview(
	snapshot: TalentoAndinoSnapshot,
	reviewOverride: TaReview | null = null,
): TaVisibleReviewView {
	const { state } = snapshot
	const presented = state.reportSubmitted
	const latestReview = state.reviews.at(-1) ?? null
	const stale = taReviewStaleness(state, latestReview, presented)
	const currentReview = presented
		? (reviewOverride ?? latestReview)
		: stale === null
			? latestReview
			: null
	const savedPending = state.savedRevision !== null
	const appliedChange = taHasAppliedChange(state)
	const deployment: TaVisibleReviewConditionResult = savedPending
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
			: appliedChange
				? {
						conditionId: 'deployment',
						status: 'met',
						summary: 'El servicio ya usa los cambios guardados.',
					}
				: {
						conditionId: 'deployment',
						status: 'not_met',
						summary: 'Todavía no hay un cambio de recepción aplicado.',
					}
	const studentUpload = taStudentValidPortalUpload(state)
	const automatic = automaticObservationFor(currentReview)
	const receptionStatus: TaVisibleReviewStatus =
		stale !== null
			? 'unchecked'
			: automatic.status === 'met'
				? studentUpload
					? 'met'
					: 'not_met'
				: automatic.status
	const receptionSummary = studentUpload
		? `Tu envío por el Portal: ${executionName(studentUpload)} fue recibido y quedó disponible.`
		: TA_CONTEXTUAL_PORTAL_UPLOAD_MESSAGE
	const reception: TaVisibleReviewConditionResult = {
		conditionId: 'reception',
		status: receptionStatus,
		summary: receptionSummary,
	}
	const documents = taIncidentDocumentState(state)
	const incident: TaVisibleReviewConditionResult = {
		conditionId: 'incident_files',
		status:
			documents.lostLegitimate.length > 0 || documents.pending.length > 0
				? 'not_met'
				: documents.isolated.length > 0 || documents.allIncidentRetired
					? 'met'
					: 'not_met',
		summary: incidentSummary(documents),
	}
	const automaticObservation =
		stale === 'service' || stale === 'inventory' ? null : automatic.summary
	return {
		conditions: [deployment, reception, incident],
		automaticObservation,
		stale,
		studentUpload,
		incidentDocuments: documents,
	}
}
