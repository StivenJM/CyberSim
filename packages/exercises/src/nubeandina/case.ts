import type { CaseCheckpoint } from '@cybersim/scenario-contract'
import {
	computeAttemptContentHash,
	isCaseObject,
	stableSerialize,
} from '@cybersim/scenario-contract'

import {
	assertCaseDeliverables,
	type CaseDeliverables,
	caseSelectionText,
	emptyCaseDeliverables,
} from '../caseNotes.js'
import type { ExerciseReport } from '../core.js'
import {
	createNubeAndinaState,
	evaluateNubeAndinaReview,
	isNdProfileDiff,
	ND_BASE_INCIDENT_LOG,
	ND_FIXTURES_VERSION,
	ND_FLOW_VERSION,
	ND_LEGACY_FIXTURES_VERSION,
	ND_LEGACY_FLOW_VERSION,
	ND_LEGACY_REVIEW_VERSION,
	ND_LEGACY_VERIFIER_VERSION,
	ND_PROFILE_FIXTURES_VERSION,
	ND_PROFILE_REVIEW_CONDITIONS,
	ND_PROFILE_REVIEW_VERSION,
	ND_REVIEW_CONDITIONS,
	ND_REVIEW_INCIDENT_SUMMARY,
	ND_REVIEW_VERSION,
	ND_VERIFIER_VERSION,
	type NdCommit,
	type NdDependency,
	type NdDiff,
	type NdIncidentLogEntry,
	type NdOutcome,
	type NdPublished,
	type NdReviewConditionResult,
	type NdReviewConditionStatus,
	type NdReviewIncident,
	type NdStoredSession,
	type NdTraceStep,
	restoreSession,
	verifyNubeAndina,
} from './model.js'

export type NdExecutionOrigin = 'antecedent' | 'student' | 'verifier'
export type NdProtocol = 'blob' | 'handle'
export type NdServiceAction = 'start' | 'stop' | 'restart'
export type NdServiceOperationOutcome = 'success' | 'error'

export interface NdServiceOperation {
	readonly id: string
	readonly at: string
	readonly action: NdServiceAction
	readonly outcome: NdServiceOperationOutcome
}

export interface NdExecution {
	readonly id: string
	readonly at: string
	readonly fixtureId: string
	readonly fixtureVersion: string
	readonly protocol: NdProtocol
	readonly input: string
	readonly tag: string | null
	readonly sessionRef: string | null
	readonly revisionId: string
	readonly revisionNumber: number
	readonly origin: NdExecutionOrigin
	readonly status: NdOutcome['status']
	readonly reason: string
	readonly trace: readonly NdTraceStep[]
	readonly before: NdPublished
	readonly after: NdPublished
	readonly effects: readonly string[]
	readonly partial: boolean
	readonly hooksInvoked: number
	readonly interpretation: string
	readonly expected: string
	readonly detail?: string
}

export interface NdRevision {
	readonly id: string
	readonly number: number
	readonly diff: NdDiff
	readonly commit: NdCommit
	readonly dependency: NdDependency
	readonly label: string
	readonly savedAt: string
	readonly appliedAt: string | null
}

export interface NdSavedSession {
	readonly id: string
	readonly label: string
	readonly sessionName: string
	readonly eventId?: string
	readonly format?: 'workspace' | 'pickle' | 'json'
	readonly protocol: NdProtocol
	readonly payload: string
	readonly tag: string | null
	readonly handle: string
	readonly session: NdStoredSession
	readonly savedAt: string
}

export interface NdReportFields {
	readonly summary: string
	readonly cause: string
	readonly intervention: string
	readonly results: string
	readonly dependency: string
	readonly limits: string
}

export interface NdTechnicalDelivery {
	readonly revision: number
	readonly appliedRevision: NdRevision
	readonly selectedExecutionIds: readonly string[]
	readonly decision: string
	readonly interpretation: string
	readonly dependencyProposal: string
	readonly pendingChecks: string | null
	readonly verification: ExerciseReport
	readonly executions: readonly NdExecution[]
	readonly publication: NdCommit
	readonly dependency: NdDependency
}

export interface NdFinalReceipt {
	readonly id: string
	readonly contentHash: string
}

export interface NdReview {
	readonly reviewId: string
	readonly at: string
	readonly verifierVersion: string
	readonly dataVersion: string
	readonly appliedRevisionId: string
	readonly appliedRevisionNumber: number
	readonly savedRevisionId: string | null
	readonly configurationSignature: string
	readonly conditions: readonly NdReviewConditionResult[]
	readonly incidents: readonly NdReviewIncident[]
	readonly revision: number
}

export interface NdFinalClosure {
	readonly revision: number
	readonly report: string
	readonly diagnosis: string
	readonly decision: string
	readonly appliedRevision: NdRevision
	readonly deliverables: CaseDeliverables
	readonly executions: readonly NdExecution[]
	readonly reviews: readonly NdReview[]
	readonly verification: ExerciseReport | null
	readonly presentedAt: string
	readonly versions: {
		readonly flow: string
		readonly review: string
		readonly fixtures: string
		readonly verifier: string
	}
}

export interface NdStudentTest {
	readonly testId: string
	readonly source: 'student'
	readonly outcome: 'pass' | 'fail' | 'requires-review' | 'technical-error'
	readonly fixtureId: string
	readonly instrumentId?: string
	readonly input?: string
	readonly observedResult?: string
	readonly observedAt?: string
	readonly effectiveVersion?: string
}

export interface NubeAndinaCaseState {
	readonly noticeRead: boolean
	readonly noticeShown: boolean
	readonly executions: readonly NdExecution[]
	readonly incidentLog: readonly NdIncidentLogEntry[]
	readonly seedReady: boolean
	readonly draftRevision: NdRevision | null
	readonly savedRevision: NdRevision | null
	readonly appliedRevision: NdRevision
	readonly revisions: readonly NdRevision[]
	readonly reviews: readonly NdReview[]
	readonly savedSessions: readonly NdSavedSession[]
	readonly sealedDiagnosis: string | null
	readonly artifactSubmitted: boolean
	readonly reportSubmitted: boolean
	readonly reopenCount: number
	readonly technicalFailure: string | null
	readonly serviceStatus: 'running' | 'stopped'
	readonly serviceOperations: readonly NdServiceOperation[]
	readonly materialsSeen: readonly string[]
}

export interface NubeAndinaCaseWork {
	readonly briefingAcknowledged: boolean
	readonly diagnosisDraft: string
	readonly decision: string
	readonly interpretation: string
	readonly dependencyProposal: string
	readonly requiresReview: boolean
	readonly interventionReady: boolean
	readonly pendingIntervention: boolean
	readonly pendingChecks: string | null
	readonly reportDraft: string
	readonly reportFields: NdReportFields
	readonly reportNotes: string
	readonly verification: ExerciseReport | null
	readonly submittedAt: string | null
	readonly reportAt: string | null
	readonly delivery: NdTechnicalDelivery | null
	readonly supersededDeliveries: readonly NdTechnicalDelivery[]
	readonly deliveryHash: string | null
	readonly deliverableDrafts: CaseDeliverables
	readonly deliverables: CaseDeliverables
	readonly selectedRoutineExecutionId: string | null
	readonly selectedContrastExecutionId: string | null
	readonly lastSampleExecutionId: string | null
	readonly closureReceipt: NdFinalReceipt | null
	readonly closure: NdFinalClosure | null
}

export interface NubeAndinaCaseSnapshot {
	readonly state: NubeAndinaCaseState
	readonly work: NubeAndinaCaseWork
	readonly revision: number
	readonly storageError: string | null
}

export const ND_INITIAL_REVISION: NdRevision = {
	id: 'R0',
	number: 0,
	diff: 'N0',
	commit: 'eager',
	dependency: '1.4.0',
	label: 'Revisión inicial',
	savedAt: '2026-10-20T09:00:00Z',
	appliedAt: null,
}

export const ND_PROFILE_INITIAL_REVISION: NdRevision = {
	id: 'R0',
	number: 0,
	diff: 'P1',
	commit: 'eager',
	dependency: '1.4.0',
	label: 'Opción 1',
	savedAt: '2026-10-20T09:00:00Z',
	appliedAt: null,
}

export function createNubeAndinaCaseState(): NubeAndinaCaseState {
	return {
		noticeRead: false,
		noticeShown: false,
		executions: [],
		incidentLog: [...ND_BASE_INCIDENT_LOG],
		seedReady: true,
		draftRevision: null,
		savedRevision: null,
		appliedRevision: ND_PROFILE_INITIAL_REVISION,
		revisions: [],
		reviews: [],
		savedSessions: [],
		sealedDiagnosis: null,
		artifactSubmitted: false,
		reportSubmitted: false,
		reopenCount: 0,
		technicalFailure: null,
		serviceStatus: 'running',
		serviceOperations: [],
		materialsSeen: [],
	}
}

export function emptyNdReportFields(): NdReportFields {
	return {
		summary: '',
		cause: '',
		intervention: '',
		results: '',
		dependency: '',
		limits: '',
	}
}

export function emptyNubeAndinaWork(): NubeAndinaCaseWork {
	return {
		briefingAcknowledged: false,
		diagnosisDraft: '',
		decision: '',
		interpretation: '',
		dependencyProposal: '',
		requiresReview: false,
		interventionReady: false,
		pendingIntervention: false,
		pendingChecks: null,
		reportDraft: '',
		reportFields: emptyNdReportFields(),
		reportNotes: '',
		verification: null,
		submittedAt: null,
		reportAt: null,
		delivery: null,
		supersededDeliveries: [],
		deliveryHash: null,
		deliverableDrafts: emptyCaseDeliverables(),
		deliverables: emptyCaseDeliverables(),
		selectedRoutineExecutionId: null,
		selectedContrastExecutionId: null,
		lastSampleExecutionId: null,
		closureReceipt: null,
		closure: null,
	}
}

export function ndRevisionLabel(
	diff: NdDiff,
	commit: NdCommit,
	dependency: NdDependency,
): string {
	const strategy: Readonly<Record<NdDiff, string>> = {
		N0: 'Mantener el flujo actual',
		N1: 'Comprobar el autenticador al finalizar',
		N2: 'Comprobar el autenticador y el tipo principal',
		N3: 'Restaurar campos de datos definidos',
		N4: 'Resolver una referencia de sesión',
		N5: 'Actualización aislada de la dependencia',
		N6: 'Reconstruir un conjunto delimitado de tipos',
		O1: 'Opción 1',
		O2: 'Opción 2',
		O3: 'Opción 3',
		O4: 'Opción 4',
		P1: 'Opción 1',
		P2: 'Opción 2',
		P3: 'Opción 3',
		P4: 'Opción 4',
	}
	const publication =
		commit === 'eager' ? 'publicación por campo' : 'publicación preparada'
	if (
		diff === 'O1' ||
		diff === 'O2' ||
		diff === 'O3' ||
		diff === 'O4' ||
		diff === 'P1' ||
		diff === 'P2' ||
		diff === 'P3' ||
		diff === 'P4'
	) {
		return strategy[diff]
	}
	return `${strategy[diff]} · ${dependency} · ${publication}`
}

export function ndReviewConfigurationSignature(
	appliedRevision: NdRevision,
	savedRevisionId: string | null,
): string {
	return computeAttemptContentHash({
		appliedRevisionId: appliedRevision.id,
		appliedRevisionNumber: appliedRevision.number,
		diff: appliedRevision.diff,
		commit: appliedRevision.commit,
		dependency: appliedRevision.dependency,
		savedRevisionId,
	})
		.replace('sha256:', '')
		.slice(0, 16)
}

export function isNdReviewCurrent(
	review: NdReview,
	state: NubeAndinaCaseState,
): boolean {
	const savedRevisionId = state.savedRevision?.id ?? null
	const profile3 = isNdProfileDiff(state.appliedRevision.diff)
	const verifierVersion = profile3
		? ND_PROFILE_REVIEW_VERSION
		: ND_LEGACY_REVIEW_VERSION
	const dataVersion = profile3
		? ND_PROFILE_FIXTURES_VERSION
		: ND_LEGACY_FIXTURES_VERSION
	return (
		review.verifierVersion === verifierVersion &&
		review.dataVersion === dataVersion &&
		review.appliedRevisionId === state.appliedRevision.id &&
		review.appliedRevisionNumber === state.appliedRevision.number &&
		review.savedRevisionId === savedRevisionId &&
		review.configurationSignature ===
			ndReviewConfigurationSignature(state.appliedRevision, savedRevisionId)
	)
}

export function ndRevisionVersionLabel(
	revision: Pick<NdRevision, 'number'> | number,
): string {
	const number = typeof revision === 'number' ? revision : revision.number
	return number === 0 ? 'Versión inicial' : `Versión ${number}`
}

function assert(condition: unknown, message: string): asserts condition {
	if (!condition) throw new Error(message)
}

const DIFFS: readonly NdDiff[] = [
	'N0',
	'N1',
	'N2',
	'N3',
	'N4',
	'N5',
	'N6',
	'O1',
	'O2',
	'O3',
	'O4',
	'P1',
	'P2',
	'P3',
	'P4',
]
const COMMITS: readonly NdCommit[] = ['eager', 'staged']
const DEPENDENCIES: readonly NdDependency[] = ['1.4.0', '1.5.0']
const ORIGINS: readonly NdExecutionOrigin[] = [
	'antecedent',
	'student',
	'verifier',
]
const STATUSES: readonly NdOutcome['status'][] = [
	'ok',
	'rejected',
	'technical_error',
]

function validPublished(value: unknown): value is NdPublished {
	return (
		isCaseObject(value) &&
		(value.filters === null ||
			(isCaseObject(value.filters) &&
				typeof value.filters.track === 'string' &&
				(typeof value.filters.pageSize === 'number' ||
					typeof value.filters.pageSize === 'boolean'))) &&
		(value.template === null || typeof value.template === 'string') &&
		(value.theme === null || typeof value.theme === 'string') &&
		(value.role === 'organizer' || value.role === 'admin') &&
		(value.sessionOwner === null || typeof value.sessionOwner === 'string') &&
		Number.isSafeInteger(value.restarts) &&
		typeof value.configDirty === 'boolean'
	)
}

function validTrace(value: unknown): value is readonly NdTraceStep[] {
	return (
		Array.isArray(value) &&
		value.length <= 40 &&
		value.every(
			(step) =>
				isCaseObject(step) &&
				typeof step.step === 'string' &&
				step.step.length <= 80 &&
				typeof step.detail === 'string' &&
				step.detail.length <= 300,
		)
	)
}

function validExecution(value: unknown): value is NdExecution {
	return (
		isCaseObject(value) &&
		typeof value.id === 'string' &&
		value.id.length <= 60 &&
		typeof value.at === 'string' &&
		Number.isFinite(Date.parse(value.at)) &&
		typeof value.fixtureId === 'string' &&
		value.fixtureId.length <= 60 &&
		typeof value.fixtureVersion === 'string' &&
		value.fixtureVersion.length <= 60 &&
		(value.protocol === 'blob' || value.protocol === 'handle') &&
		typeof value.input === 'string' &&
		value.input.length <= 20_000 &&
		(value.tag === null || typeof value.tag === 'string') &&
		(value.sessionRef === null || typeof value.sessionRef === 'string') &&
		typeof value.revisionId === 'string' &&
		Number.isSafeInteger(value.revisionNumber) &&
		Number(value.revisionNumber) >= 0 &&
		ORIGINS.includes(value.origin as NdExecutionOrigin) &&
		STATUSES.includes(value.status as NdOutcome['status']) &&
		typeof value.reason === 'string' &&
		value.reason.length <= 120 &&
		validTrace(value.trace) &&
		validPublished(value.before) &&
		validPublished(value.after) &&
		Array.isArray(value.effects) &&
		value.effects.length <= 10 &&
		value.effects.every((effect) => typeof effect === 'string') &&
		typeof value.partial === 'boolean' &&
		Number.isSafeInteger(value.hooksInvoked) &&
		typeof value.interpretation === 'string' &&
		value.interpretation.length <= 5000 &&
		typeof value.expected === 'string' &&
		value.expected.length <= 2000 &&
		(value.detail === undefined || typeof value.detail === 'string')
	)
}

function validRevision(value: unknown): value is NdRevision {
	return (
		isCaseObject(value) &&
		typeof value.id === 'string' &&
		value.id.length <= 20 &&
		Number.isSafeInteger(value.number) &&
		Number(value.number) >= 0 &&
		DIFFS.includes(value.diff as NdDiff) &&
		COMMITS.includes(value.commit as NdCommit) &&
		DEPENDENCIES.includes(value.dependency as NdDependency) &&
		typeof value.label === 'string' &&
		value.label.length <= 200 &&
		typeof value.savedAt === 'string' &&
		Number.isFinite(Date.parse(value.savedAt)) &&
		(value.appliedAt === null ||
			(typeof value.appliedAt === 'string' &&
				Number.isFinite(Date.parse(value.appliedAt))))
	)
}

function validStoredSession(value: unknown): value is NdStoredSession {
	return (
		isCaseObject(value) &&
		typeof value.owner === 'string' &&
		typeof value.expiresAt === 'string' &&
		isCaseObject(value.data)
	)
}

function validServiceOperation(value: unknown): value is NdServiceOperation {
	return (
		isCaseObject(value) &&
		typeof value.id === 'string' &&
		value.id.length > 0 &&
		value.id.length <= 60 &&
		typeof value.at === 'string' &&
		Number.isFinite(Date.parse(value.at)) &&
		(value.action === 'start' ||
			value.action === 'stop' ||
			value.action === 'restart') &&
		(value.outcome === 'success' || value.outcome === 'error')
	)
}

function validSavedSession(value: unknown): value is NdSavedSession {
	return (
		isCaseObject(value) &&
		typeof value.id === 'string' &&
		value.id.length <= 40 &&
		typeof value.label === 'string' &&
		value.label.length <= 120 &&
		typeof value.sessionName === 'string' &&
		value.sessionName.length <= 80 &&
		(value.eventId === undefined ||
			(typeof value.eventId === 'string' &&
				value.eventId.trim().length > 0 &&
				value.eventId.length <= 60)) &&
		(value.format === undefined ||
			value.format === 'workspace' ||
			value.format === 'pickle' ||
			value.format === 'json') &&
		(value.protocol === 'blob' || value.protocol === 'handle') &&
		typeof value.payload === 'string' &&
		value.payload.length <= 20_000 &&
		(value.tag === null || typeof value.tag === 'string') &&
		typeof value.handle === 'string' &&
		value.handle.length <= 40 &&
		validStoredSession(value.session) &&
		typeof value.savedAt === 'string' &&
		Number.isFinite(Date.parse(value.savedAt))
	)
}

function validReport(value: unknown): value is ExerciseReport {
	return (
		isCaseObject(value) &&
		value.caseId === 'cwe-502-nubeandina' &&
		typeof value.B === 'boolean' &&
		typeof value.Q === 'boolean' &&
		typeof value.residualExposure === 'boolean' &&
		isCaseObject(value.C) &&
		Array.isArray(value.checks) &&
		value.checks.every(
			(check) =>
				isCaseObject(check) &&
				typeof check.id === 'string' &&
				['B', 'Q', 'C'].includes(String(check.kind)) &&
				typeof check.property === 'string' &&
				typeof check.passed === 'boolean' &&
				typeof check.evidence === 'string',
		)
	)
}

function validDelivery(value: unknown): value is NdTechnicalDelivery {
	return (
		isCaseObject(value) &&
		Number.isSafeInteger(value.revision) &&
		validRevision(value.appliedRevision) &&
		Array.isArray(value.selectedExecutionIds) &&
		value.selectedExecutionIds.length <= 10 &&
		value.selectedExecutionIds.every((id) => typeof id === 'string') &&
		typeof value.decision === 'string' &&
		typeof value.interpretation === 'string' &&
		typeof value.dependencyProposal === 'string' &&
		(value.pendingChecks === null || typeof value.pendingChecks === 'string') &&
		validReport(value.verification) &&
		Array.isArray(value.executions) &&
		value.executions.every(validExecution) &&
		COMMITS.includes(value.publication as NdCommit) &&
		DEPENDENCIES.includes(value.dependency as NdDependency)
	)
}

function validReceipt(value: unknown): value is NdFinalReceipt {
	return (
		value === null ||
		(isCaseObject(value) &&
			typeof value.id === 'string' &&
			typeof value.contentHash === 'string')
	)
}

const LEGACY_REVIEW_CONDITION_IDS = ND_REVIEW_CONDITIONS.map(
	(condition) => condition.id,
)
const PROFILE_REVIEW_CONDITION_IDS = ND_PROFILE_REVIEW_CONDITIONS.map(
	(condition) => condition.id,
)
const REVIEW_STATUSES: readonly NdReviewConditionStatus[] = [
	'met',
	'not_met',
	'incident',
]

function validReview(value: unknown): value is NdReview {
	if (!isCaseObject(value)) return false
	const fields = [
		'reviewId',
		'at',
		'verifierVersion',
		'dataVersion',
		'appliedRevisionId',
		'appliedRevisionNumber',
		'savedRevisionId',
		'configurationSignature',
		'conditions',
		'incidents',
		'revision',
	]
	if (
		Object.keys(value).length !== fields.length ||
		!Object.keys(value).every((key) => fields.includes(key))
	)
		return false
	if (
		typeof value.reviewId !== 'string' ||
		!value.reviewId.trim() ||
		value.reviewId.length > 100 ||
		typeof value.at !== 'string' ||
		!Number.isFinite(Date.parse(value.at)) ||
		typeof value.appliedRevisionId !== 'string' ||
		value.appliedRevisionId.length > 20 ||
		!Number.isSafeInteger(value.appliedRevisionNumber) ||
		Number(value.appliedRevisionNumber) < 0 ||
		(value.savedRevisionId !== null &&
			(typeof value.savedRevisionId !== 'string' ||
				value.savedRevisionId.length > 20)) ||
		typeof value.configurationSignature !== 'string' ||
		!value.configurationSignature ||
		value.configurationSignature.length > 128 ||
		!Number.isSafeInteger(value.revision) ||
		Number(value.revision) < 1
	)
		return false
	const profileReview =
		value.verifierVersion === ND_PROFILE_REVIEW_VERSION &&
		value.dataVersion === ND_PROFILE_FIXTURES_VERSION
	const legacyReview =
		value.verifierVersion === ND_LEGACY_REVIEW_VERSION &&
		value.dataVersion === ND_LEGACY_FIXTURES_VERSION
	if (!profileReview && !legacyReview) return false
	const conditionIds = profileReview
		? PROFILE_REVIEW_CONDITION_IDS
		: LEGACY_REVIEW_CONDITION_IDS
	if (
		!Array.isArray(value.conditions) ||
		value.conditions.length !== conditionIds.length ||
		!value.conditions.every(
			(condition, index) =>
				isCaseObject(condition) &&
				Object.keys(condition).length === 3 &&
				condition.conditionId === conditionIds[index] &&
				typeof condition.status === 'string' &&
				REVIEW_STATUSES.includes(condition.status as NdReviewConditionStatus) &&
				typeof condition.summary === 'string' &&
				(condition.status === 'incident'
					? condition.summary === ND_REVIEW_INCIDENT_SUMMARY
					: condition.summary.length > 0 && condition.summary.length <= 300),
		)
	)
		return false
	const incidentConditions = new Set(
		value.conditions
			.filter((condition) => condition.status === 'incident')
			.map((condition) => condition.conditionId),
	)
	if (
		!Array.isArray(value.incidents) ||
		value.incidents.length > conditionIds.length ||
		!value.incidents.every(
			(incident) =>
				isCaseObject(incident) &&
				Object.keys(incident).length === 3 &&
				conditionIds.includes(incident.conditionId as never) &&
				(incident.source === 'client' || incident.source === 'server') &&
				incident.detail === ND_REVIEW_INCIDENT_SUMMARY &&
				incidentConditions.has(
					incident.conditionId as NdReviewConditionResult['conditionId'],
				),
		)
	)
		return false
	const covered = new Set(
		value.incidents.map(
			(incident) => (incident as NdReviewIncident).conditionId,
		),
	)
	return (
		covered.size === incidentConditions.size &&
		[...incidentConditions].every((id) => covered.has(id))
	)
}

function validClosure(value: unknown): value is NdFinalClosure {
	if (!isCaseObject(value)) return false
	const fields = [
		'revision',
		'report',
		'diagnosis',
		'decision',
		'appliedRevision',
		'deliverables',
		'executions',
		'reviews',
		'verification',
		'presentedAt',
		'versions',
	]
	if (
		Object.keys(value).length !== fields.length ||
		!Object.keys(value).every((key) => fields.includes(key))
	)
		return false
	if (
		!Number.isSafeInteger(value.revision) ||
		Number(value.revision) < 1 ||
		typeof value.report !== 'string' ||
		value.report.length > 8000 ||
		typeof value.diagnosis !== 'string' ||
		value.diagnosis.length > 8000 ||
		typeof value.decision !== 'string' ||
		value.decision.length > 8000 ||
		!validRevision(value.appliedRevision) ||
		!Array.isArray(value.executions) ||
		value.executions.length > 500 ||
		!value.executions.every(validExecution) ||
		!Array.isArray(value.reviews) ||
		value.reviews.length > 100 ||
		!value.reviews.every(validReview) ||
		(value.verification !== null && !validReport(value.verification)) ||
		typeof value.presentedAt !== 'string' ||
		!Number.isFinite(Date.parse(value.presentedAt)) ||
		!isCaseObject(value.versions) ||
		Object.keys(value.versions).sort().join(',') !==
			'fixtures,flow,review,verifier' ||
		!Object.values(value.versions).every(
			(entry) => typeof entry === 'string' && entry.length > 0,
		)
	)
		return false
	try {
		assertCaseDeliverables(value.deliverables, 'closure.deliverables')
	} catch {
		return false
	}
	return true
}

function validateState(value: unknown): NubeAndinaCaseState {
	assert(isCaseObject(value), 'Falta el estado del caso.')
	const expected = Object.keys(createNubeAndinaCaseState())
	assert(
		Object.keys(value).every((key) => expected.includes(key)),
		'Estado con campos desconocidos.',
	)
	const state = {
		...createNubeAndinaCaseState(),
		...value,
		incidentLog: Array.isArray((value as { incidentLog?: unknown }).incidentLog)
			? (value as { incidentLog: readonly NdIncidentLogEntry[] }).incidentLog
			: [],
	} as NubeAndinaCaseState
	assert(
		Array.isArray(state.incidentLog) &&
			state.incidentLog.length <= 20 &&
			state.incidentLog.every(
				(entry) =>
					isCaseObject(entry) &&
					typeof entry.id === 'string' &&
					entry.id.length > 0 &&
					entry.id.length <= 60 &&
					typeof entry.at === 'string' &&
					Number.isFinite(Date.parse(entry.at)) &&
					(entry.kind === 'event_open' ||
						entry.kind === 'recovery_start' ||
						entry.kind === 'permission_change' ||
						entry.kind === 'recovery_error'),
			),
		'Registro del incidente inválido.',
	)
	assert(
		typeof state.noticeRead === 'boolean' &&
			typeof state.noticeShown === 'boolean',
		'Estado del aviso inválido.',
	)
	assert(
		Array.isArray(state.executions) &&
			state.executions.length <= 500 &&
			state.executions.every(validExecution) &&
			new Set(state.executions.map((entry) => entry.id)).size ===
				state.executions.length,
		'Ejecuciones del servicio inválidas.',
	)
	assert(
		typeof state.seedReady === 'boolean',
		'Estado de antecedentes inválido.',
	)
	assert(
		state.draftRevision === null || validRevision(state.draftRevision),
		'Borrador de revisión inválido.',
	)
	assert(
		state.savedRevision === null || validRevision(state.savedRevision),
		'Revisión guardada inválida.',
	)
	assert(validRevision(state.appliedRevision), 'Revisión aplicada inválida.')
	assert(
		Array.isArray(state.revisions) &&
			state.revisions.length <= 100 &&
			state.revisions.every(validRevision),
		'Historial de revisiones inválido.',
	)
	assert(
		Array.isArray(state.reviews) &&
			state.reviews.length <= 100 &&
			state.reviews.every(validReview) &&
			new Set(state.reviews.map((review) => review.reviewId)).size ===
				state.reviews.length &&
			state.reviews.every((review, index) => review.revision === index + 1),
		'Revisiones automáticas inválidas.',
	)
	assert(
		Array.isArray(state.savedSessions) &&
			state.savedSessions.length <= 200 &&
			state.savedSessions.every(validSavedSession),
		'Sesiones guardadas inválidas.',
	)
	assert(
		state.sealedDiagnosis === null ||
			(typeof state.sealedDiagnosis === 'string' &&
				state.sealedDiagnosis.length <= 5000),
		'Diagnóstico inválido.',
	)
	assert(
		typeof state.artifactSubmitted === 'boolean' &&
			typeof state.reportSubmitted === 'boolean' &&
			Number.isSafeInteger(state.reopenCount) &&
			state.reopenCount >= 0,
		'Estado de entrega inválido.',
	)
	assert(
		state.technicalFailure === null ||
			typeof state.technicalFailure === 'string',
		'Incidencia técnica inválida.',
	)
	assert(
		state.serviceStatus === 'running' || state.serviceStatus === 'stopped',
		'Estado del servicio inválido.',
	)
	assert(
		Array.isArray(state.serviceOperations) &&
			state.serviceOperations.length <= 100 &&
			state.serviceOperations.every(validServiceOperation) &&
			new Set(state.serviceOperations.map((entry) => entry.id)).size ===
				state.serviceOperations.length,
		'Operaciones del servicio inválidas.',
	)
	assert(
		Array.isArray(state.materialsSeen) &&
			state.materialsSeen.length <= 100 &&
			state.materialsSeen.every((entry) => typeof entry === 'string'),
		'Evidencia consultada inválida.',
	)
	return state
}

function validateWork(value: unknown): NubeAndinaCaseWork {
	assert(isCaseObject(value), 'Faltan los productos de las fases.')
	const expected = Object.keys(emptyNubeAndinaWork())
	assert(
		Object.keys(value).every((key) => expected.includes(key)),
		'Productos con campos desconocidos.',
	)
	const work = {
		...emptyNubeAndinaWork(),
		...value,
	} as NubeAndinaCaseWork
	for (const key of [
		'diagnosisDraft',
		'decision',
		'interpretation',
		'dependencyProposal',
		'reportDraft',
		'reportNotes',
	] as const) {
		assert(
			typeof work[key] === 'string' && work[key].length <= 8000,
			'Cada texto admite hasta 8000 caracteres.',
		)
	}
	assert(
		typeof work.briefingAcknowledged === 'boolean' &&
			typeof work.requiresReview === 'boolean' &&
			typeof work.interventionReady === 'boolean' &&
			typeof work.pendingIntervention === 'boolean',
		'Estado de preparación inválido.',
	)
	assert(
		work.pendingChecks === null ||
			(typeof work.pendingChecks === 'string' &&
				work.pendingChecks.length <= 2000),
		'Declaración de pruebas pendientes inválida.',
	)
	assert(isCaseObject(work.reportFields), 'Informe inválido.')
	for (const key of [
		'summary',
		'cause',
		'intervention',
		'results',
		'dependency',
		'limits',
	] as const) {
		assert(
			typeof work.reportFields[key] === 'string' &&
				work.reportFields[key].length <= 4000,
			'Los campos del informe admiten hasta 4000 caracteres.',
		)
	}
	assertCaseDeliverables(work.deliverableDrafts, 'deliverableDrafts')
	assertCaseDeliverables(work.deliverables, 'deliverables')
	assert(
		work.verification === null || validReport(work.verification),
		'Comprobación técnica inválida.',
	)
	assert(
		(work.submittedAt === null ||
			(typeof work.submittedAt === 'string' &&
				Number.isFinite(Date.parse(work.submittedAt)))) &&
			(work.reportAt === null ||
				(typeof work.reportAt === 'string' &&
					Number.isFinite(Date.parse(work.reportAt)))),
		'Fechas de entrega inválidas.',
	)
	assert(
		work.delivery === null || validDelivery(work.delivery),
		'Entrega técnica inválida.',
	)
	assert(
		Array.isArray(work.supersededDeliveries) &&
			work.supersededDeliveries.length <= 20 &&
			work.supersededDeliveries.every(validDelivery),
		'Entregas anteriores inválidas.',
	)
	assert(
		work.deliveryHash === null || typeof work.deliveryHash === 'string',
		'Hash de entrega inválido.',
	)
	for (const key of [
		'selectedRoutineExecutionId',
		'selectedContrastExecutionId',
		'lastSampleExecutionId',
	] as const) {
		assert(
			work[key] === null || typeof work[key] === 'string',
			'Selección de ejecución inválida.',
		)
	}
	assert(validReceipt(work.closureReceipt), 'Recibo de cierre inválido.')
	assert(
		work.closure === null || validClosure(work.closure),
		'Cierre final inválido.',
	)
	return work
}

export function parseNubeAndinaSnapshot(
	value: unknown,
): NubeAndinaCaseSnapshot {
	assert(isCaseObject(value), 'Falta el expediente completo.')
	assert(
		Object.keys(value).every((key) =>
			['state', 'work', 'revision', 'storageError'].includes(key),
		),
		'Expediente con campos desconocidos.',
	)
	const state = validateState(value.state)
	const work = validateWork(value.work)
	assert(
		Number.isSafeInteger(value.revision) &&
			Number(value.revision) >= 0 &&
			(value.storageError === null || typeof value.storageError === 'string'),
		'Metadatos del expediente inválidos.',
	)
	assert(
		new TextEncoder().encode(JSON.stringify(value)).length <= 1_500_000,
		'El expediente supera 1,5 MB. Exporta la copia local y registra una incidencia.',
	)
	return { state, work, revision: Number(value.revision), storageError: null }
}

function executionById(
	executions: readonly NdExecution[],
	id: string | null,
): NdExecution | undefined {
	return id === null ? undefined : executions.find((entry) => entry.id === id)
}

function isLegitimateFixture(id: string): boolean {
	return (
		id === 'S01' ||
		id === 'S02' ||
		id === 'ND-VISTA-VALIDA-A' ||
		id === 'ND-VISTA-VALIDA-B' ||
		id.startsWith('SAVED-')
	)
}

function isContrastFixture(id: string): boolean {
	return /^S0[3-9]$/.test(id)
}

function buildStore(
	saved: readonly NdSavedSession[],
): Readonly<Record<string, NdStoredSession>> | undefined {
	if (saved.length === 0) return undefined
	return Object.fromEntries(
		saved.map((session) => [session.handle, session.session]),
	)
}

async function replayExecution(
	execution: NdExecution,
	revision: NdRevision,
	savedSessions: readonly NdSavedSession[],
): Promise<NdOutcome> {
	const state = createNubeAndinaState(
		revision.diff,
		revision.commit,
		revision.dependency,
	)
	const transport =
		execution.protocol === 'handle'
			? ({ kind: 'handle', handle: execution.input } as const)
			: ({
					kind: 'blob',
					payload: execution.input,
					tag: execution.tag,
				} as const)
	return restoreSession(state, transport, {
		sessionStore: buildStore(savedSessions),
	})
}

function stable(value: unknown): string {
	return computeAttemptContentHash(value)
}

function knownRevision(
	state: NubeAndinaCaseState,
	id: string,
	number?: number,
): NdRevision | undefined {
	return [
		state.appliedRevision,
		...(state.savedRevision ? [state.savedRevision] : []),
		...state.revisions,
		ND_INITIAL_REVISION,
		ND_PROFILE_INITIAL_REVISION,
	].find(
		(revision) =>
			revision.id === id &&
			(number === undefined || revision.number === number),
	)
}

async function validateNdReviews(
	reviews: readonly NdReview[],
	state: NubeAndinaCaseState,
): Promise<void> {
	for (const review of reviews) {
		const applied = knownRevision(
			state,
			review.appliedRevisionId,
			review.appliedRevisionNumber,
		)
		assert(
			applied,
			'La revisión automática referencia una revisión conocida inexistente.',
		)
		assert(
			review.savedRevisionId === null ||
				knownRevision(state, review.savedRevisionId) !== undefined,
			'La revisión automática referencia un cambio guardado inexistente.',
		)
		const profile3 = isNdProfileDiff(applied.diff)
		assert(
			profile3
				? review.verifierVersion === ND_PROFILE_REVIEW_VERSION &&
						review.dataVersion === ND_PROFILE_FIXTURES_VERSION
				: review.verifierVersion === ND_LEGACY_REVIEW_VERSION &&
						review.dataVersion === ND_LEGACY_FIXTURES_VERSION,
			'La revisión automática no corresponde al perfil de la revisión aplicada.',
		)
		assert(
			review.configurationSignature ===
				ndReviewConfigurationSignature(applied, review.savedRevisionId),
			'La identidad de la configuración revisada no coincide.',
		)
		const expected = await evaluateNubeAndinaReview(
			applied,
			review.appliedRevisionId,
			review.savedRevisionId,
			'server',
		)
		expected.conditions.forEach((expectedCondition, index) => {
			const stored = review.conditions[index]
			if (stored.status === 'incident') return
			assert(
				expectedCondition.status !== 'incident',
				'No se pudo verificar el resultado declarado por la revisión automática.',
			)
			assert(
				stored.status === expectedCondition.status &&
					stored.summary === expectedCondition.summary,
				'Los resultados de la revisión no coinciden con la configuración comprobada.',
			)
		})
	}
}

async function validateNdExecutions(state: NubeAndinaCaseState): Promise<void> {
	for (const execution of state.executions) {
		const revision = knownRevision(
			state,
			execution.revisionId,
			execution.revisionNumber,
		)
		assert(
			revision,
			'Una ejecución conservada referencia una revisión conocida inexistente.',
		)
		if (execution.status === 'technical_error') continue
		const replay = await replayExecution(
			execution,
			revision,
			state.savedSessions,
		)
		assert(
			replay.status === execution.status &&
				replay.reason === execution.reason &&
				stableSerialize(replay.before) === stableSerialize(execution.before) &&
				stableSerialize(replay.after) === stableSerialize(execution.after) &&
				stableSerialize(replay.effects) ===
					stableSerialize(execution.effects) &&
				replay.partial === execution.partial &&
				replay.hooksInvoked === execution.hooksInvoked,
			`Una ejecución conservada no coincide con la revisión usada (${execution.id}).`,
		)
	}
}

/**
 * Server-side normalization for the NubeAndina case.
 *
 * The new flow closes once with the final report, validates automatic reviews
 * and saved executions against their known revisions, and generates the
 * teacher battery from the applied revision. The legacy flow keeps its frozen
 * diagnosis, technical delivery and report checkpoints.
 */
export async function prepareNubeAndinaSnapshot(input: {
	readonly snapshot: unknown
	readonly previous?: NubeAndinaCaseSnapshot
	readonly checkpoint: CaseCheckpoint
	readonly serverRevision: number
	readonly storedAt: string
	readonly flow?: string
}): Promise<{
	readonly snapshot: NubeAndinaCaseSnapshot
	readonly report: ExerciseReport | null
}> {
	const candidate = parseNubeAndinaSnapshot(input.snapshot)
	const previous = input.previous
	const legacyFlow = input.flow === ND_LEGACY_FLOW_VERSION
	const profile3Flow = input.flow === ND_FLOW_VERSION
	const newFlow =
		profile3Flow ||
		legacyFlow ||
		(input.flow === undefined &&
			input.checkpoint === 'report' &&
			!previous?.state.artifactSubmitted &&
			!previous?.work.delivery)
	const profile3 =
		!legacyFlow &&
		(profile3Flow || isNdProfileDiff(candidate.state.appliedRevision.diff))
	assert(
		!previous?.state.reportSubmitted,
		'El expediente final está cerrado y no puede modificarse.',
	)
	if (newFlow) {
		assert(
			previous === undefined ||
				(candidate.state.reviews.length >= previous.state.reviews.length &&
					previous.state.reviews.every(
						(review, index) =>
							stable(review) === stable(candidate.state.reviews[index]),
					)),
			'Las revisiones automáticas anteriores deben conservarse.',
		)
		await validateNdReviews(candidate.state.reviews, candidate.state)
		await validateNdExecutions(candidate.state)
	}

	const diagnosis =
		previous?.state.sealedDiagnosis ?? candidate.state.sealedDiagnosis
	if (!newFlow) {
		if (
			previous?.state.sealedDiagnosis !== null &&
			previous?.state.sealedDiagnosis !== undefined &&
			diagnosis !== previous.state.sealedDiagnosis
		)
			throw new Error('No se puede cambiar el diagnóstico inicial presentado.')
		if (
			diagnosis === null &&
			candidate.state.sealedDiagnosis !== null &&
			input.checkpoint !== 'diagnosis'
		)
			throw new Error('El diagnóstico necesita confirmación del servidor.')
	}

	const reopened =
		!newFlow &&
		previous?.state.artifactSubmitted === true &&
		candidate.state.artifactSubmitted === false &&
		candidate.state.reopenCount === previous.state.reopenCount + 1

	let state: NubeAndinaCaseState = {
		...candidate.state,
		sealedDiagnosis: previous?.state.sealedDiagnosis ?? diagnosis,
		artifactSubmitted: reopened
			? false
			: (previous?.state.artifactSubmitted ?? false),
		reportSubmitted: previous?.state.reportSubmitted ?? false,
		reopenCount: reopened
			? candidate.state.reopenCount
			: (previous?.state.reopenCount ?? 0),
		technicalFailure: previous?.state.technicalFailure ?? null,
		reviews: candidate.state.reviews,
	}
	let work: NubeAndinaCaseWork = {
		...candidate.work,
		verification: previous?.work.verification ?? null,
		submittedAt: previous?.work.submittedAt ?? null,
		reportAt: previous?.work.reportAt ?? null,
		delivery: previous?.work.delivery ?? null,
		supersededDeliveries: previous?.work.supersededDeliveries ?? [],
		deliveryHash: previous?.work.deliveryHash ?? null,
		deliverables: {
			diagnosis: previous?.work.deliverables.diagnosis ?? null,
			decision: previous?.work.deliverables.decision ?? null,
			interpretation: previous?.work.deliverables.interpretation ?? null,
			report: previous?.work.deliverables.report ?? null,
		},
		closureReceipt: previous?.work.closureReceipt ?? null,
		closure: previous?.work.closure ?? null,
	}

	for (const kind of ['diagnosis', 'decision', 'interpretation'] as const) {
		const selection = work.deliverableDrafts[kind]
		if (!selection) continue
		const text =
			kind === 'diagnosis'
				? work.diagnosisDraft
				: kind === 'decision'
					? work.decision
					: work.interpretation
		assert(
			caseSelectionText(selection) === text.trim(),
			`La preparación de ${kind} no coincide con el texto presentado.`,
		)
	}

	let report: ExerciseReport | null = null
	if (newFlow) {
		if (input.checkpoint === 'report') {
			const reportText = work.reportDraft.trim()
			assert(reportText, 'Escribe el informe antes de entregar.')
			const deliverables: CaseDeliverables = {
				diagnosis:
					work.deliverables.diagnosis ??
					work.deliverableDrafts.diagnosis ??
					null,
				decision:
					work.deliverables.decision ?? work.deliverableDrafts.decision ?? null,
				interpretation:
					work.deliverables.interpretation ??
					work.deliverableDrafts.interpretation ??
					null,
				report:
					work.deliverables.report ?? work.deliverableDrafts.report ?? null,
			}
			report = await verifyNubeAndina(
				createNubeAndinaState(
					state.appliedRevision.diff,
					state.appliedRevision.commit,
					state.appliedRevision.dependency,
				),
			)
			const closure: NdFinalClosure = {
				revision: input.serverRevision,
				report: reportText,
				diagnosis: work.diagnosisDraft.trim(),
				decision: work.decision.trim(),
				appliedRevision: state.appliedRevision,
				deliverables,
				executions: state.executions,
				reviews: state.reviews,
				verification: report,
				presentedAt: input.storedAt,
				versions: profile3
					? {
							flow: ND_FLOW_VERSION,
							review: ND_REVIEW_VERSION,
							fixtures: ND_FIXTURES_VERSION,
							verifier: ND_VERIFIER_VERSION,
						}
					: {
							flow: ND_LEGACY_FLOW_VERSION,
							review: ND_LEGACY_REVIEW_VERSION,
							fixtures: ND_LEGACY_FIXTURES_VERSION,
							verifier: ND_LEGACY_VERIFIER_VERSION,
						},
			}
			state = { ...state, artifactSubmitted: true, reportSubmitted: true }
			work = {
				...work,
				reportDraft: reportText,
				reportAt: input.storedAt,
				submittedAt: input.storedAt,
				verification: report,
				closure,
				deliverables,
			}
		}
	} else {
		if (
			previous?.work.delivery &&
			candidate.state.artifactSubmitted === false &&
			!work.supersededDeliveries.some(
				(entry) => stable(entry) === stable(previous.work.delivery),
			)
		) {
			work = {
				...work,
				supersededDeliveries: [
					...work.supersededDeliveries,
					previous.work.delivery,
				],
			}
		}

		if (input.checkpoint === 'technical') {
			assert(
				diagnosis !== null && work.decision.trim() && work.interventionReady,
				'Conserva diagnóstico, decisión y paso a verificación antes de entregar.',
			)
			assert(
				work.pendingIntervention || state.appliedRevision.number >= 1,
				'Aplica una revisión del servicio antes de entregar.',
			)
			if (reopened) {
				assert(
					previous?.work.delivery !== null &&
						previous?.work.delivery !== undefined,
					'No hay una entrega técnica anterior para reabrir.',
				)
				const previousDelivery = previous.work.delivery as NdTechnicalDelivery
				const alreadyListed = work.supersededDeliveries.some(
					(entry) => stable(entry) === stable(previousDelivery),
				)
				work = {
					...work,
					supersededDeliveries: alreadyListed
						? work.supersededDeliveries
						: [...work.supersededDeliveries, previousDelivery],
					delivery: null,
					deliveryHash: null,
					verification: null,
					submittedAt: null,
				}
			}
			const pending = work.pendingChecks?.trim()
				? work.pendingChecks.trim()
				: null
			const routine = executionById(
				state.executions,
				work.selectedRoutineExecutionId,
			)
			const contrast = executionById(
				state.executions,
				work.selectedContrastExecutionId,
			)
			const selected = [routine, contrast].filter(
				(entry): entry is NdExecution => entry !== undefined,
			)
			if (!pending) {
				assert(
					routine && contrast,
					'Selecciona una comprobación legítima y una de contraste.',
				)
				assert(
					routine.revisionId === state.appliedRevision.id &&
						contrast.revisionId === state.appliedRevision.id,
					'Las comprobaciones seleccionadas deben corresponder a la revisión aplicada.',
				)
				assert(
					isLegitimateFixture(routine.fixtureId),
					'La comprobación legítima debe usar una sesión del organizador de pruebas.',
				)
				assert(
					isContrastFixture(contrast.fixtureId),
					'La comprobación de contraste debe usar una muestra preparada.',
				)
				assert(
					routine.id !== contrast.id,
					'Selecciona comprobaciones distintas.',
				)
			}
			for (const execution of selected) {
				assert(
					execution.origin === 'student',
					'La entrega solo admite comprobaciones elegidas por el estudiante.',
				)
				assert(
					execution.revisionId === state.appliedRevision.id,
					'Una comprobación seleccionada pertenece a otra revisión.',
				)
				const replay = await replayExecution(
					execution,
					state.appliedRevision,
					state.savedSessions,
				)
				assert(
					replay.status === execution.status &&
						replay.reason === execution.reason &&
						stableSerialize(replay.after) ===
							stableSerialize(execution.after) &&
						stableSerialize(replay.effects) ===
							stableSerialize(execution.effects) &&
						replay.hooksInvoked === execution.hooksInvoked,
					`La comprobación ${execution.id} no coincide con la revisión aplicada.`,
				)
			}
			report = await verifyNubeAndina(
				createNubeAndinaState(
					state.appliedRevision.diff,
					state.appliedRevision.commit,
					state.appliedRevision.dependency,
				),
			)
			const delivery: NdTechnicalDelivery = {
				revision: input.serverRevision,
				appliedRevision: state.appliedRevision,
				selectedExecutionIds: selected.map((execution) => execution.id),
				decision: work.decision,
				interpretation: work.interpretation,
				dependencyProposal: work.dependencyProposal,
				pendingChecks: pending,
				verification: report,
				executions: selected,
				publication: state.appliedRevision.commit,
				dependency: state.appliedRevision.dependency,
			}
			state = { ...state, artifactSubmitted: true }
			work = {
				...work,
				verification: report,
				submittedAt: input.storedAt,
				delivery,
				deliveryHash: stable(delivery),
				deliverables: {
					...work.deliverables,
					decision:
						work.deliverables.decision ??
						work.deliverableDrafts.decision ??
						null,
					interpretation:
						work.deliverables.interpretation ??
						work.deliverableDrafts.interpretation ??
						null,
				},
			}
		}

		if (previous?.state.artifactSubmitted && !reopened) {
			assert(
				stable({
					revision: candidate.state.appliedRevision,
					decision: candidate.work.decision,
					interpretation: candidate.work.interpretation,
					routine: candidate.work.selectedRoutineExecutionId,
					contrast: candidate.work.selectedContrastExecutionId,
				}) ===
					stable({
						revision: previous.state.appliedRevision,
						decision: previous.work.decision,
						interpretation: previous.work.interpretation,
						routine: previous.work.selectedRoutineExecutionId,
						contrast: previous.work.selectedContrastExecutionId,
					}),
				'La entrega técnica está congelada.',
			)
			state = previous.state
			work = {
				...previous.work,
				reportDraft: candidate.work.reportDraft,
				reportFields: candidate.work.reportFields,
				reportNotes: candidate.work.reportNotes,
				deliverableDrafts: {
					...previous.work.deliverableDrafts,
					report: candidate.work.deliverableDrafts.report,
				},
			}
		}

		if (input.checkpoint === 'diagnosis') {
			assert(
				candidate.state.noticeRead && work.diagnosisDraft.trim(),
				'Consulta el aviso y presenta una explicación o declara que no lo sabes.',
			)
			assert(
				diagnosis === null || diagnosis === work.diagnosisDraft.trim(),
				'El diagnóstico inicial anterior debe conservarse.',
			)
			state = { ...state, sealedDiagnosis: work.diagnosisDraft.trim() }
			work = {
				...work,
				diagnosisDraft: work.diagnosisDraft.trim(),
				deliverables: {
					...work.deliverables,
					diagnosis:
						work.deliverables.diagnosis ??
						work.deliverableDrafts.diagnosis ??
						null,
				},
			}
		}

		if (input.checkpoint === 'report') {
			assert(
				previous?.state.artifactSubmitted && work.reportDraft.trim(),
				'Primero entrega la versión técnica y después el informe.',
			)
			state = { ...state, reportSubmitted: true }
			work = {
				...work,
				reportDraft: work.reportDraft.trim(),
				reportAt: input.storedAt,
				deliverables: {
					...work.deliverables,
					report:
						work.deliverables.report ?? work.deliverableDrafts.report ?? null,
				},
			}
		}
	}

	return {
		snapshot: {
			state,
			work,
			revision: input.serverRevision,
			storageError: null,
		},
		report,
	}
}

export function ndExecutionSummary(execution: NdExecution): string {
	const effects = execution.effects.length
		? execution.effects.join(', ')
		: 'sin efectos'
	return `${execution.id} · ${execution.fixtureId} · ${execution.status}/${execution.reason} · ${effects}`
}

export function ndClosureMessages(
	verification: ExerciseReport | null,
): readonly string[] {
	if (!verification)
		return [
			'La entrega quedó recibida, pero no fue posible completar todas las comprobaciones técnicas. Los resultados afectados permanecen sin comprobar y requieren revisión.',
		]
	const bFailed = verification.checks.some(
		(check) => check.kind === 'B' && !check.passed,
	)
	const qFailed = verification.checks.some(
		(check) => check.kind === 'Q' && !check.passed,
	)
	const profile3 = verification.checks.some((check) =>
		check.id.startsWith('NA-P-'),
	)
	if (profile3) {
		if (qFailed)
			return [
				'La batería de la versión entregada encontró comportamientos que siguen fuera de lo admitido. Consulta los resultados conservados para distinguir qué se evitó, qué efectos permanecen y qué funcionamiento legítimo se mantiene.',
			]
		if (bFailed)
			return [
				'Las muestras no admitidas de la batería fueron contenidas, pero las vistas legítimas no conservaron todo el funcionamiento esperado. La continuidad del trabajo de los organizadores sigue pendiente.',
			]
		return [
			'En las comprobaciones de la versión entregada, las vistas legítimas pudieron recuperarse y las muestras no admitidas no produjeron los efectos representados. Estas conclusiones se limitan al alcance comprobado.',
		]
	}
	const cPassed = verification.C['NA-C1'] === true
	if (qFailed)
		return [
			'La batería de la versión entregada encontró comportamientos que siguen fuera de lo admitido. Consulta los resultados conservados para distinguir qué se evitó, qué efectos permanecen y qué funcionamiento legítimo se mantiene.',
		]
	if (bFailed)
		return [
			'Las muestras no admitidas de la batería fueron contenidas, pero las sesiones legítimas no conservaron todo el funcionamiento esperado. La continuidad del trabajo de los organizadores sigue pendiente.',
		]
	if (cPassed)
		return [
			'En las comprobaciones de la versión entregada, las sesiones legítimas pudieron retomarse y las muestras no admitidas no produjeron los efectos representados. La interrupción controlada tampoco dejó una actualización parcial. Estas conclusiones se limitan al alcance comprobado.',
		]
	return [
		'La versión entregada conservó las sesiones legítimas y rechazó las muestras no admitidas de la batería. Sin embargo, la interrupción controlada dejó una actualización parcial del estado. Ese aspecto permanece pendiente.',
	]
}

function ndExecutionTestOutcome(
	execution: NdExecution,
): 'pass' | 'fail' | 'technical-error' {
	if (execution.status === 'technical_error') return 'technical-error'
	if (isLegitimateFixture(execution.fixtureId)) {
		const safe =
			execution.status === 'ok' &&
			execution.effects.length === 0 &&
			execution.after.role === 'organizer' &&
			(execution.fixtureVersion !== ND_LEGACY_FIXTURES_VERSION ||
				execution.after.sessionOwner === 'org-7')
		return safe ? 'pass' : 'fail'
	}
	const safe =
		execution.status === 'rejected' &&
		execution.hooksInvoked === 0 &&
		execution.effects.length === 0
	return safe ? 'pass' : 'fail'
}

function ndReviewTestOutcome(
	review: NdReview,
): 'pass' | 'fail' | 'technical-error' {
	if (
		review.incidents.length > 0 ||
		review.conditions.some((condition) => condition.status === 'incident')
	)
		return 'technical-error'
	return review.conditions.every((condition) => condition.status === 'met')
		? 'pass'
		: 'fail'
}

/**
 * Student-owned tests for the backend ledger. In the new flow the student's
 * real operations and requested automatic reviews are separate from the
 * teacher battery; the legacy flow keeps the selected delivery executions.
 */
export function nubeAndinaStudentTests(
	snapshot: NubeAndinaCaseSnapshot,
): readonly NdStudentTest[] {
	const { state, work } = snapshot
	if (work.closure) {
		const executions: NdStudentTest[] = state.executions
			.filter((execution) => execution.origin === 'student')
			.map((execution) => {
				const revision = knownRevision(
					state,
					execution.revisionId,
					execution.revisionNumber,
				)
				const effectiveVersion = revision
					? `${execution.revisionId}:${revision.diff}/${revision.commit}/${revision.dependency}`
					: execution.revisionId
				return {
					testId: `${execution.id}:${execution.fixtureId}`,
					source: 'student',
					outcome: ndExecutionTestOutcome(execution),
					fixtureId: `${execution.fixtureVersion}:${execution.fixtureId}`,
					instrumentId: 'nubeandina_restore_session',
					input: execution.fixtureId,
					observedResult: `origen=${execution.origin}; resultado=${execution.status}/${execution.reason}; efectos=${execution.effects.length ? execution.effects.join(',') : 'ninguno'}; parcial=${execution.partial ? 'si' : 'no'}`,
					observedAt: execution.at,
					effectiveVersion,
				}
			})
		const reviews: NdStudentTest[] = state.reviews.map((review) => ({
			testId: `${review.reviewId}:automatic_intervention_review`,
			source: 'student',
			outcome: ndReviewTestOutcome(review),
			fixtureId: `${review.dataVersion}:intervention-review:${review.configurationSignature}`,
			instrumentId: 'automatic_intervention_review',
			input: review.appliedRevisionId,
			observedResult: review.conditions
				.map((condition) => `${condition.conditionId}:${condition.status}`)
				.join(','),
			observedAt: review.at,
			effectiveVersion: review.configurationSignature,
		}))
		return [...executions, ...reviews]
	}
	return (work.delivery?.executions ?? []).map((execution) => {
		const legitimate = isLegitimateFixture(execution.fixtureId)
		const safeResult = legitimate
			? execution.status === 'ok' &&
				execution.effects.length === 0 &&
				execution.after.role === 'organizer' &&
				(execution.fixtureVersion !== ND_LEGACY_FIXTURES_VERSION ||
					execution.after.sessionOwner === 'org-7')
			: execution.status === 'rejected' &&
				execution.hooksInvoked === 0 &&
				execution.effects.length === 0
		return {
			testId: `${execution.id}:${execution.fixtureId}`,
			source: 'student',
			outcome: safeResult ? 'pass' : 'fail',
			fixtureId: `${execution.fixtureVersion}:${execution.fixtureId}`,
		}
	})
}

/** Kept for adapters that need the exact profile version identifiers. */
export const NUBEANDINA_CASE_VERSIONS = {
	task: 'cybersim-2.0-nubeandina',
	form: 'A',
	fixtures: ND_FIXTURES_VERSION,
	engine: 'ecs-1',
	verifier: ND_VERIFIER_VERSION,
	rubric: 'nubeandina-rubric-1',
	aids: 'A1-A3',
	flow: ND_FLOW_VERSION,
} as const

export const ND_REPORT_FIELDS = [
	['summary', 'Resumen para Operaciones'],
	['cause', 'Causa propuesta y evidencia'],
	['intervention', 'Decisión e intervención entregada'],
	['results', 'Resultados y funcionamiento legítimo'],
	['dependency', 'Dependencia y prevención'],
	['limits', 'Límites y asuntos pendientes'],
] as const
