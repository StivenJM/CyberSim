import type { CaseCheckpoint } from '@cybersim/scenario-contract'
import {
	computeAttemptContentHash,
	isCaseObject,
} from '@cybersim/scenario-contract'

import {
	assertCaseDeliverables,
	type CaseDeliverables,
	caseSelectionText,
	emptyCaseDeliverables,
} from '../caseNotes.js'
import type { ExerciseReport } from '../core.js'
import {
	AL_ADMIN_ACTIONS,
	AL_CONFIG_INITIAL,
	AL_FIXTURES_VERSION,
	AL_FLOW_VERSION,
	AL_LEGACY_FLOW_VERSION,
	AL_OPERATION_METHOD,
	AL_OPERATION_PATH,
	AL_OPERATION_TARGET,
	AL_REVIEW_CONDITIONS,
	AL_REVIEW_VERSION,
	AL_VERIFIER_VERSION,
	type AlAction,
	type AlActor,
	type AlBusinessState,
	type AlConfig,
	type AlDecision,
	type AlMethod,
	type AlNetwork,
	type AlRequest,
	type AlReviewConditionId,
	type AlReviewConditionResult,
	type AlReviewIncident,
	type AlState,
	alBusiness,
	alChangedFields,
	createAndeanLogixState,
	dispatchAndeanLogix,
	evaluateAndeanLogixReview,
	verifyAndeanLogix,
} from './model.js'

export const AL_CASE_VERSIONS = {
	task: 'cybersim-2.0-andeanlogix',
	form: 'A',
	fixtures: AL_FIXTURES_VERSION,
	engine: 'ecs-1',
	verifier: AL_VERIFIER_VERSION,
	rubric: 'andeanlogix-rubric-1',
	aids: 'A0-A3',
	flow: AL_FLOW_VERSION,
} as const

export type AlExecutionOrigin = 'student' | 'panel'
export type AlPrecondition = 'clean' | 'cancelled-sh301'

export interface AlExecutionOutcome {
	readonly status: number
	readonly reason: string
	readonly reachedService: boolean
	readonly identityChecked: boolean
	readonly before: AlBusinessState
	readonly after: AlBusinessState
	readonly changedFields: readonly string[]
}

export interface AlExecution {
	readonly id: string
	readonly at: string
	readonly origin: AlExecutionOrigin
	readonly revisionId: string
	readonly revisionNumber: number
	readonly action: AlAction
	readonly method: AlMethod
	readonly network: AlNetwork
	readonly actor: AlActor
	readonly target: string
	readonly payload: Readonly<Record<string, unknown>> | null
	readonly headers: Readonly<Record<string, string>> | null
	readonly maintenance: boolean
	readonly precondition: AlPrecondition
	readonly expectation: string
	readonly expectationRecordedAfterRun: boolean
	readonly interpretation: string
	readonly outcome: AlExecutionOutcome
}

export interface AlRevision {
	readonly id: string
	readonly number: number
	readonly config: AlConfig
	readonly label: string
	readonly savedAt: string
	readonly appliedAt: string | null
}

export interface AlDecisionRecord {
	readonly change: string
	readonly discarded: string
	readonly preserve: string
	readonly declaredEmpty: boolean
}

export interface AlReportFields {
	readonly occurred: string
	readonly impact: string
	readonly cause: string
	readonly intervention: string
	readonly checks: string
	readonly pending: string
	readonly pendingDeclared: readonly string[]
}

export interface AlTechnicalDelivery {
	readonly revision: number
	readonly appliedRevision: AlRevision
	readonly selectedExecutionIds: readonly string[]
	readonly decision: string
	readonly interpretation: string
	readonly verification: ExerciseReport
	readonly executions: readonly AlExecution[]
	readonly evidencePendingDeclared: boolean
}

export interface AlFinalReceipt {
	readonly id: string
	readonly contentHash: string
}

export interface AlReview {
	readonly reviewId: string
	readonly at: string
	readonly verifierVersion: string
	readonly dataVersion: string
	readonly appliedRevisionId: string
	readonly appliedRevisionNumber: number
	readonly savedRevisionId: string | null
	readonly configurationSignature: string
	readonly conditions: readonly AlReviewConditionResult[]
	readonly incidents: readonly AlReviewIncident[]
	readonly revision: number
}

export interface AlFinalClosure {
	readonly revision: number
	readonly report: string
	readonly diagnosis: string
	readonly decision: string
	readonly appliedRevision: AlRevision
	readonly deliverables: CaseDeliverables
	readonly executions: readonly AlExecution[]
	readonly reviews: readonly AlReview[]
	readonly verification: ExerciseReport | null
	readonly presentedAt: string
	readonly versions: {
		readonly flow: string
		readonly review: string
		readonly fixtures: string
		readonly verifier: string
	}
}

export interface AlCaseState {
	readonly noticeRead: boolean
	readonly noticeShown: boolean
	readonly executions: readonly AlExecution[]
	readonly draftRevision: AlRevision | null
	readonly savedRevision: AlRevision | null
	readonly appliedRevision: AlRevision
	readonly revisions: readonly AlRevision[]
	readonly reviews: readonly AlReview[]
	readonly sealedDiagnosis: string | null
	readonly artifactSubmitted: boolean
	readonly reportSubmitted: boolean
	readonly technicalFailure: string | null
	readonly serviceStatus: 'running' | 'stopped'
	readonly materialsSeen: readonly string[]
}

export interface AlCaseWork {
	readonly briefingAcknowledged: boolean
	readonly diagnosisDraft: string
	readonly decision: string
	readonly decisionRecord: AlDecisionRecord
	readonly keepInitialRevision: boolean
	readonly interventionReady: boolean
	readonly verification: ExerciseReport | null
	readonly selectedExecutionIds: readonly string[]
	readonly interpretation: string
	readonly interpretationSealedAt: string | null
	readonly evidencePendingDeclared: boolean
	readonly submittedAt: string | null
	readonly reportAt: string | null
	readonly delivery: AlTechnicalDelivery | null
	readonly deliveryHash: string | null
	readonly deliverableDrafts: CaseDeliverables
	readonly deliverables: CaseDeliverables
	readonly reportDraft: string
	readonly reportFields: AlReportFields
	readonly closureReceipt: AlFinalReceipt | null
	readonly closure: AlFinalClosure | null
}

export interface AlCaseSnapshot {
	readonly state: AlCaseState
	readonly work: AlCaseWork
	readonly revision: number
	readonly storageError: string | null
}

export const AL_INITIAL_REVISION: AlRevision = {
	id: 'R0',
	number: 0,
	config: AL_CONFIG_INITIAL,
	label: 'Revisión inicial',
	savedAt: '2026-03-02T09:00:00Z',
	appliedAt: null,
}

export const AL_REPORT_FIELD_LABELS = {
	occurred: 'Qué ocurrió según la evidencia',
	impact: 'Qué impacto pudiste comprobar',
	cause: 'Qué causa propones y por qué',
	intervention: 'Qué intervención entregaste',
	checks: 'Qué muestran tus comprobaciones',
	pending: 'Qué queda pendiente y qué recomiendas',
} as const

export function createAndeanLogixCaseState(): AlCaseState {
	return {
		noticeRead: false,
		noticeShown: false,
		executions: [],
		draftRevision: null,
		savedRevision: null,
		appliedRevision: AL_INITIAL_REVISION,
		revisions: [],
		reviews: [],
		sealedDiagnosis: null,
		artifactSubmitted: false,
		reportSubmitted: false,
		technicalFailure: null,
		serviceStatus: 'running',
		materialsSeen: [],
	}
}

export function emptyAndeanLogixWork(): AlCaseWork {
	return {
		briefingAcknowledged: false,
		diagnosisDraft: '',
		decision: '',
		decisionRecord: {
			change: '',
			discarded: '',
			preserve: '',
			declaredEmpty: false,
		},
		keepInitialRevision: false,
		interventionReady: false,
		verification: null,
		selectedExecutionIds: [],
		interpretation: '',
		interpretationSealedAt: null,
		evidencePendingDeclared: false,
		submittedAt: null,
		reportAt: null,
		delivery: null,
		deliveryHash: null,
		deliverableDrafts: emptyCaseDeliverables(),
		deliverables: emptyCaseDeliverables(),
		reportDraft: '',
		reportFields: {
			occurred: '',
			impact: '',
			cause: '',
			intervention: '',
			checks: '',
			pending: '',
			pendingDeclared: [],
		},
		closureReceipt: null,
		closure: null,
	}
}

export function alReviewConfigurationSignature(
	appliedRevision: Pick<AlRevision, 'id' | 'number' | 'config'>,
	savedRevisionId: string | null,
): string {
	return computeAttemptContentHash({
		appliedRevisionId: appliedRevision.id,
		appliedRevisionNumber: appliedRevision.number,
		appliedConfig: appliedRevision.config,
		savedRevisionId,
	})
		.replace('sha256:', '')
		.slice(0, 16)
}

export function isAlReviewCurrent(
	review: AlReview,
	state: AlCaseState,
): boolean {
	const savedRevisionId = state.savedRevision?.id ?? null
	return (
		review.verifierVersion === AL_REVIEW_VERSION &&
		review.dataVersion === AL_FIXTURES_VERSION &&
		review.appliedRevisionId === state.appliedRevision.id &&
		review.appliedRevisionNumber === state.appliedRevision.number &&
		review.savedRevisionId === savedRevisionId &&
		review.configurationSignature ===
			alReviewConfigurationSignature(state.appliedRevision, savedRevisionId)
	)
}

export function alInitialState(
	config: AlConfig,
	maintenance = false,
	precondition: AlPrecondition = 'clean',
): AlState {
	const state: AlState = {
		...createAndeanLogixState(config),
		maintenance,
	}
	if (precondition !== 'cancelled-sh301') return state
	return {
		...state,
		shipments: state.shipments.map((shipment) =>
			shipment.id === 'SH-301'
				? { ...shipment, status: 'cancelled' as const }
				: shipment,
		),
	}
}

function outcomeOf(base: AlState, decision: AlDecision): AlExecutionOutcome {
	return {
		status: decision.status,
		reason: decision.reason,
		reachedService: decision.reachedHandler,
		identityChecked: decision.identityChecked,
		before: alBusiness(base),
		after: alBusiness(decision.state),
		changedFields: alChangedFields(base, decision.state),
	}
}

export interface AlReplayRequest {
	readonly action: AlAction
	readonly method: AlMethod
	readonly network: AlNetwork
	readonly actor: AlActor
	readonly target?: string
	readonly payload?: Readonly<Record<string, unknown>> | null
	readonly headers?: Readonly<Record<string, string>> | null
	readonly maintenance: boolean
	readonly precondition: AlPrecondition
}

export function replayAndeanLogixExecution(
	config: AlConfig,
	execution: AlReplayRequest,
): AlExecutionOutcome {
	const base = alInitialState(
		config,
		execution.maintenance,
		execution.precondition,
	)
	const decision = dispatchAndeanLogix(base, {
		action: execution.action,
		method: execution.method,
		network: execution.network,
		actor: execution.actor,
		...(execution.target ? { target: execution.target } : {}),
		...(execution.payload ? { payload: execution.payload } : {}),
		...(execution.headers ? { headers: execution.headers } : {}),
	})
	return outcomeOf(base, decision)
}

export function runAndeanLogixExecution(input: {
	readonly at: string
	readonly id: string
	readonly origin: AlExecutionOrigin
	readonly revision: AlRevision
	readonly request: Pick<
		AlRequest,
		'action' | 'method' | 'network' | 'actor' | 'target' | 'payload' | 'headers'
	>
	readonly maintenance: boolean
	readonly precondition: AlPrecondition
	readonly expectation: string
	readonly expectationRecordedAfterRun: boolean
}): AlExecution {
	const outcome = replayAndeanLogixExecution(input.revision.config, {
		...input.request,
		maintenance: input.maintenance,
		precondition: input.precondition,
	})
	return {
		id: input.id,
		at: input.at,
		origin: input.origin,
		revisionId: input.revision.id,
		revisionNumber: input.revision.number,
		action: input.request.action,
		method: input.request.method,
		network: input.request.network,
		actor: input.request.actor,
		target: input.request.target ?? AL_OPERATION_TARGET[input.request.action],
		payload: input.request.payload ?? null,
		headers: input.request.headers ?? null,
		maintenance: input.maintenance,
		precondition: input.precondition,
		expectation: input.expectation,
		expectationRecordedAfterRun: input.expectationRecordedAfterRun,
		interpretation: '',
		outcome,
	}
}

const ACTORS: readonly AlActor[] = [
	'anonymous',
	'expired',
	'tampered',
	'customer',
	'dispatcher',
	'support',
]
const ACTIONS: readonly AlAction[] = ['cancel', 'reassign', 'reset', 'tracking']
const METHODS: readonly AlMethod[] = ['GET', 'POST']
const NETWORKS: readonly AlNetwork[] = ['public', 'ops']
const ORIGINS: readonly AlExecutionOrigin[] = ['student', 'panel']
const PRECONDITIONS: readonly AlPrecondition[] = ['clean', 'cancelled-sh301']
const GUARDS: readonly AlConfig['guard'][] = [
	'ui_only',
	'cancel_only',
	'session_only',
	'request_roles',
	'server_roles',
]
const INGRESSES: readonly AlConfig['adminIngress'][] = [
	'public_and_ops',
	'ops_only',
	'closed',
]

function assert(condition: unknown, message: string): asserts condition {
	if (!condition) throw new Error(message)
}

function validConfig(value: unknown): value is AlConfig {
	return (
		isCaseObject(value) &&
		GUARDS.includes(value.guard as AlConfig['guard']) &&
		typeof value.maintenanceBypass === 'boolean' &&
		INGRESSES.includes(value.adminIngress as AlConfig['adminIngress']) &&
		typeof value.adminService === 'boolean' &&
		typeof value.publicTracking === 'boolean'
	)
}

function validRevision(value: unknown): value is AlRevision {
	return (
		isCaseObject(value) &&
		typeof value.id === 'string' &&
		value.id.length <= 20 &&
		Number.isSafeInteger(value.number) &&
		Number(value.number) >= 0 &&
		validConfig(value.config) &&
		typeof value.label === 'string' &&
		value.label.length <= 120 &&
		typeof value.savedAt === 'string' &&
		Number.isFinite(Date.parse(value.savedAt)) &&
		(value.appliedAt === null ||
			(typeof value.appliedAt === 'string' &&
				Number.isFinite(Date.parse(value.appliedAt))))
	)
}

function validOutcome(value: unknown): value is AlExecutionOutcome {
	return (
		isCaseObject(value) &&
		Number.isSafeInteger(value.status) &&
		typeof value.reason === 'string' &&
		typeof value.reachedService === 'boolean' &&
		typeof value.identityChecked === 'boolean' &&
		isCaseObject(value.before) &&
		Array.isArray(value.before.shipments) &&
		Array.isArray(value.before.drivers) &&
		isCaseObject(value.after) &&
		Array.isArray(value.after.shipments) &&
		Array.isArray(value.after.drivers) &&
		Array.isArray(value.changedFields) &&
		value.changedFields.every((entry) => typeof entry === 'string')
	)
}

function validExecution(value: unknown): value is AlExecution {
	return (
		isCaseObject(value) &&
		typeof value.id === 'string' &&
		value.id.length <= 60 &&
		typeof value.at === 'string' &&
		Number.isFinite(Date.parse(value.at)) &&
		ORIGINS.includes(value.origin as AlExecutionOrigin) &&
		typeof value.revisionId === 'string' &&
		Number.isSafeInteger(value.revisionNumber) &&
		Number(value.revisionNumber) >= 0 &&
		ACTIONS.includes(value.action as AlAction) &&
		METHODS.includes(value.method as AlMethod) &&
		NETWORKS.includes(value.network as AlNetwork) &&
		ACTORS.includes(value.actor as AlActor) &&
		typeof value.target === 'string' &&
		value.target.length <= 40 &&
		(value.payload === null || isCaseObject(value.payload)) &&
		(value.headers === null || isCaseObject(value.headers)) &&
		typeof value.maintenance === 'boolean' &&
		PRECONDITIONS.includes(value.precondition as AlPrecondition) &&
		typeof value.expectation === 'string' &&
		value.expectation.length <= 2000 &&
		typeof value.expectationRecordedAfterRun === 'boolean' &&
		typeof value.interpretation === 'string' &&
		value.interpretation.length <= 5000 &&
		validOutcome(value.outcome)
	)
}

function validReport(value: unknown): value is ExerciseReport {
	return (
		isCaseObject(value) &&
		value.caseId === 'cwe-306-andeanlogix' &&
		typeof value.B === 'boolean' &&
		typeof value.Q === 'boolean' &&
		typeof value.residualExposure === 'boolean' &&
		isCaseObject(value.C) &&
		Array.isArray(value.checks) &&
		value.checks.every(
			(check: unknown) =>
				isCaseObject(check) &&
				typeof check.id === 'string' &&
				['B', 'Q', 'C'].includes(String(check.kind)) &&
				typeof check.property === 'string' &&
				typeof check.passed === 'boolean' &&
				typeof check.evidence === 'string',
		)
	)
}

function validReceipt(value: unknown): value is AlFinalReceipt {
	return (
		value === null ||
		(isCaseObject(value) &&
			typeof value.id === 'string' &&
			typeof value.contentHash === 'string')
	)
}

const REVIEW_CONDITION_IDS = AL_REVIEW_CONDITIONS.map(
	(condition) => condition.id,
)
const REVIEW_STATUSES = ['met', 'not_met', 'incident']

function validReview(value: unknown): value is AlReview {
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
		value.verifierVersion !== AL_REVIEW_VERSION ||
		value.dataVersion !== AL_FIXTURES_VERSION ||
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
	if (
		!Array.isArray(value.conditions) ||
		value.conditions.length !== REVIEW_CONDITION_IDS.length ||
		!value.conditions.every(
			(condition, index) =>
				isCaseObject(condition) &&
				Object.keys(condition).length === 3 &&
				condition.conditionId === REVIEW_CONDITION_IDS[index] &&
				typeof condition.status === 'string' &&
				REVIEW_STATUSES.includes(condition.status) &&
				typeof condition.summary === 'string' &&
				condition.summary.length > 0 &&
				condition.summary.length <= 300,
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
		value.incidents.length > REVIEW_CONDITION_IDS.length ||
		!value.incidents.every(
			(incident) =>
				isCaseObject(incident) &&
				Object.keys(incident).length === 3 &&
				REVIEW_CONDITION_IDS.includes(
					incident.conditionId as AlReviewConditionId,
				) &&
				(incident.source === 'client' || incident.source === 'server') &&
				typeof incident.detail === 'string' &&
				incident.detail.length > 0 &&
				incident.detail.length <= 300 &&
				incidentConditions.has(incident.conditionId as AlReviewConditionId),
		)
	)
		return false
	const covered = new Set(
		value.incidents.map(
			(incident) => (incident as AlReviewIncident).conditionId,
		),
	)
	return [...incidentConditions].every((id) => covered.has(id))
}

function validClosure(value: unknown): value is AlFinalClosure {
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
		value.report.length > 20000 ||
		typeof value.diagnosis !== 'string' ||
		value.diagnosis.length > 20000 ||
		typeof value.decision !== 'string' ||
		value.decision.length > 20000 ||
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

function validateState(value: unknown): AlCaseState {
	assert(isCaseObject(value), 'Falta el estado del caso.')
	const expected = Object.keys(createAndeanLogixCaseState())
	assert(
		Object.keys(value).every((key) => expected.includes(key)),
		'Estado con campos desconocidos.',
	)
	const state = {
		...createAndeanLogixCaseState(),
		...value,
	} as AlCaseState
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
		'Ejecuciones del Inspector inválidas.',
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
		state.sealedDiagnosis === null ||
			(typeof state.sealedDiagnosis === 'string' &&
				state.sealedDiagnosis.length <= 5000),
		'Diagnóstico inválido.',
	)
	assert(
		typeof state.artifactSubmitted === 'boolean' &&
			typeof state.reportSubmitted === 'boolean',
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
		Array.isArray(state.materialsSeen) &&
			state.materialsSeen.length <= 100 &&
			state.materialsSeen.every((entry) => typeof entry === 'string'),
		'Evidencia consultada inválida.',
	)
	return state
}

function validateWork(value: unknown): AlCaseWork {
	assert(isCaseObject(value), 'Faltan los productos de las fases.')
	const expected = Object.keys(emptyAndeanLogixWork())
	assert(
		Object.keys(value).every((key) => expected.includes(key)),
		'Productos con campos desconocidos.',
	)
	const work = {
		...emptyAndeanLogixWork(),
		...value,
	} as AlCaseWork
	for (const key of [
		'diagnosisDraft',
		'decision',
		'interpretation',
		'reportDraft',
	] as const) {
		assert(
			typeof work[key] === 'string' && work[key].length <= 20000,
			'Cada texto admite hasta 20000 caracteres.',
		)
	}
	assert(
		isCaseObject(work.decisionRecord) &&
			typeof work.decisionRecord.change === 'string' &&
			typeof work.decisionRecord.discarded === 'string' &&
			typeof work.decisionRecord.preserve === 'string' &&
			typeof work.decisionRecord.declaredEmpty === 'boolean',
		'Decisión inválida.',
	)
	assert(
		typeof work.briefingAcknowledged === 'boolean' &&
			typeof work.keepInitialRevision === 'boolean' &&
			typeof work.interventionReady === 'boolean' &&
			typeof work.evidencePendingDeclared === 'boolean',
		'Estado de preparación inválido.',
	)
	assertCaseDeliverables(work.deliverableDrafts, 'deliverableDrafts')
	assertCaseDeliverables(work.deliverables, 'deliverables')
	assert(
		work.verification === null || validReport(work.verification),
		'Comprobación técnica inválida.',
	)
	assert(
		Array.isArray(work.selectedExecutionIds) &&
			work.selectedExecutionIds.every((id) => typeof id === 'string'),
		'Selección de pruebas inválida.',
	)
	assert(
		work.interpretationSealedAt === null ||
			(typeof work.interpretationSealedAt === 'string' &&
				Number.isFinite(Date.parse(work.interpretationSealedAt))),
		'Sello de interpretación inválido.',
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
		work.delivery === null ||
			(isCaseObject(work.delivery) &&
				Number.isSafeInteger(work.delivery.revision) &&
				validRevision(work.delivery.appliedRevision) &&
				Array.isArray(work.delivery.selectedExecutionIds) &&
				typeof work.delivery.decision === 'string' &&
				typeof work.delivery.interpretation === 'string' &&
				validReport(work.delivery.verification) &&
				Array.isArray(work.delivery.executions) &&
				work.delivery.executions.every(validExecution) &&
				typeof work.delivery.evidencePendingDeclared === 'boolean'),
		'Entrega técnica inválida.',
	)
	assert(
		work.deliveryHash === null || typeof work.deliveryHash === 'string',
		'Hash de entrega inválido.',
	)
	assert(
		isCaseObject(work.reportFields) &&
			typeof work.reportFields.occurred === 'string' &&
			typeof work.reportFields.impact === 'string' &&
			typeof work.reportFields.cause === 'string' &&
			typeof work.reportFields.intervention === 'string' &&
			typeof work.reportFields.checks === 'string' &&
			typeof work.reportFields.pending === 'string' &&
			Array.isArray(work.reportFields.pendingDeclared),
		'Campos del informe inválidos.',
	)
	assert(validReceipt(work.closureReceipt), 'Recibo de cierre inválido.')
	assert(
		work.closure === null || validClosure(work.closure),
		'Cierre final inválido.',
	)
	return work
}

const LEGACY_DRIVER_RENAMES: readonly [string, string][] = [
	['DR-7', 'Mateo Herrera'],
	['DR-8', 'Camila Salazar'],
]

function migrateLegacyDrivers(value: string): string {
	return LEGACY_DRIVER_RENAMES.reduce(
		(text, [legacy, current]) => text.split(legacy).join(current),
		value,
	)
}

function migrateBusinessState(business: AlBusinessState): AlBusinessState {
	return {
		shipments: business.shipments.map((shipment) => ({
			...shipment,
			driver: migrateLegacyDrivers(shipment.driver),
		})),
		drivers: business.drivers.map((driver) => ({
			...driver,
			id: migrateLegacyDrivers(driver.id),
		})),
	}
}

function migrateExecution(execution: AlExecution): AlExecution {
	return {
		...execution,
		target: migrateLegacyDrivers(execution.target),
		outcome: {
			...execution.outcome,
			before: migrateBusinessState(execution.outcome.before),
			after: migrateBusinessState(execution.outcome.after),
			changedFields: execution.outcome.changedFields.map(migrateLegacyDrivers),
		},
	}
}

function migrateCaseState(state: AlCaseState): AlCaseState {
	return { ...state, executions: state.executions.map(migrateExecution) }
}

function migrateCaseWork(work: AlCaseWork): AlCaseWork {
	return {
		...work,
		delivery: work.delivery
			? {
					...work.delivery,
					executions: work.delivery.executions.map(migrateExecution),
				}
			: null,
		closure: work.closure
			? {
					...work.closure,
					executions: work.closure.executions.map(migrateExecution),
				}
			: null,
	}
}

export function parseAndeanLogixSnapshot(value: unknown): AlCaseSnapshot {
	assert(isCaseObject(value), 'Falta el expediente completo.')
	assert(
		Object.keys(value).every((key) =>
			['state', 'work', 'revision', 'storageError'].includes(key),
		),
		'Expediente con campos desconocidos.',
	)
	const state = migrateCaseState(validateState(value.state))
	const work = migrateCaseWork(validateWork(value.work))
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

function stable(value: unknown): string {
	return computeAttemptContentHash(value)
}

function sameOutcome(
	left: AlExecutionOutcome,
	right: AlExecutionOutcome,
): boolean {
	return JSON.stringify(left) === JSON.stringify(right)
}

function selectedExecutions(
	state: AlCaseState,
	ids: readonly string[],
): readonly AlExecution[] {
	return ids.map((id) => {
		const execution = state.executions.find((entry) => entry.id === id)
		assert(execution, `No se encontró la ejecución ${id}.`)
		return execution
	})
}

function knownRevision(
	state: AlCaseState,
	id: string,
	number?: number,
): AlRevision | undefined {
	return [
		state.appliedRevision,
		...(state.savedRevision ? [state.savedRevision] : []),
		...state.revisions,
		AL_INITIAL_REVISION,
	].find(
		(revision) =>
			revision.id === id &&
			(number === undefined || revision.number === number),
	)
}

function validateAlReviews(
	reviews: readonly AlReview[],
	state: AlCaseState,
): void {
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
		const saved =
			review.savedRevisionId === null
				? null
				: knownRevision(state, review.savedRevisionId)
		assert(
			review.savedRevisionId === null || saved !== undefined,
			'La revisión automática referencia un cambio guardado inexistente.',
		)
		assert(
			review.configurationSignature ===
				alReviewConfigurationSignature(applied, review.savedRevisionId),
			'La identidad de la configuración revisada no coincide.',
		)
		const expected = evaluateAndeanLogixReview({
			config: applied.config,
			appliedRevisionId: applied.id,
			savedRevisionId: review.savedRevisionId,
			savedConfig: saved?.config ?? null,
			source: 'server',
		})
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

function validateAlExecutions(state: AlCaseState): void {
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
		const replay = replayAndeanLogixExecution(revision.config, execution)
		assert(
			sameOutcome(replay, execution.outcome),
			`Una ejecución conservada no coincide con la revisión usada (${execution.id}).`,
		)
	}
}

function diagnosisTextFor(work: AlCaseWork, state: AlCaseState): string {
	return (
		work.diagnosisDraft.trim() ||
		(work.deliverables.diagnosis
			? caseSelectionText(work.deliverables.diagnosis).trim()
			: '') ||
		(work.deliverableDrafts.diagnosis
			? caseSelectionText(work.deliverableDrafts.diagnosis).trim()
			: '') ||
		(state.sealedDiagnosis ?? '').trim()
	)
}

/**
 * Server-side normalization for AndeanLogix.
 *
 * The new flow closes once with the final report: it validates automatic
 * reviews and saved executions against known revisions and generates the
 * teacher battery from the applied revision. The legacy diagnosis, technical
 * delivery and report sequence remains frozen and can still complete its
 * report.
 */
export function prepareAndeanLogixSnapshot(input: {
	readonly snapshot: unknown
	readonly previous?: AlCaseSnapshot
	readonly checkpoint: CaseCheckpoint
	readonly serverRevision: number
	readonly storedAt: string
	readonly legacyDiagnosis?: string
	readonly flow?: string
}): {
	readonly snapshot: AlCaseSnapshot
	readonly report: ExerciseReport | null
} {
	const candidate = parseAndeanLogixSnapshot(input.snapshot)
	const previous = input.previous
		? {
				...input.previous,
				state: migrateCaseState(input.previous.state),
				work: migrateCaseWork(input.previous.work),
			}
		: undefined
	assert(
		!previous?.state.reportSubmitted,
		'El expediente final está cerrado y no puede modificarse.',
	)
	const newFlow =
		input.flow === AL_FLOW_VERSION ||
		input.flow === AL_LEGACY_FLOW_VERSION ||
		(input.flow === undefined &&
			input.checkpoint === 'report' &&
			!previous?.state.artifactSubmitted &&
			!previous?.work.delivery)
	assert(
		previous === undefined ||
			(candidate.state.reviews.length >= previous.state.reviews.length &&
				previous.state.reviews.every(
					(review, index) =>
						stable(review) === stable(candidate.state.reviews[index]),
				)),
		'Las revisiones automáticas anteriores deben conservarse.',
	)
	validateAlReviews(candidate.state.reviews, candidate.state)
	if (newFlow) validateAlExecutions(candidate.state)
	const diagnosis =
		previous?.state.sealedDiagnosis ?? candidate.state.sealedDiagnosis
	if (
		previous?.state.sealedDiagnosis !== null &&
		previous?.state.sealedDiagnosis !== undefined &&
		diagnosis !== previous.state.sealedDiagnosis
	) {
		throw new Error('No se puede cambiar el diagnóstico inicial presentado.')
	}
	if (
		diagnosis === null &&
		candidate.state.sealedDiagnosis !== null &&
		input.checkpoint !== 'diagnosis'
	) {
		throw new Error('El diagnóstico necesita confirmación del servidor.')
	}

	let state: AlCaseState = {
		...candidate.state,
		sealedDiagnosis: previous?.state.sealedDiagnosis ?? diagnosis,
		artifactSubmitted: previous?.state.artifactSubmitted ?? false,
		reportSubmitted: previous?.state.reportSubmitted ?? false,
		technicalFailure: previous?.state.technicalFailure ?? null,
	}
	let work: AlCaseWork = {
		...candidate.work,
		verification: previous?.work.verification ?? null,
		submittedAt: previous?.work.submittedAt ?? null,
		reportAt: previous?.work.reportAt ?? null,
		delivery: previous?.work.delivery ?? null,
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

	for (const kind of [
		'diagnosis',
		'decision',
		'interpretation',
		'report',
	] as const) {
		const selection = work.deliverableDrafts[kind]
		if (!selection) continue
		const text =
			kind === 'diagnosis'
				? work.diagnosisDraft
				: kind === 'decision'
					? work.decision
					: kind === 'interpretation'
						? work.interpretation
						: work.reportDraft
		assert(
			caseSelectionText(selection) === text.trim(),
			`La preparación de ${kind} no coincide con el texto presentado.`,
		)
	}

	let report: ExerciseReport | null = null
	if (newFlow) {
		if (input.checkpoint === 'diagnosis' || input.checkpoint === 'technical')
			throw new Error('El flujo nuevo entrega el informe final directamente.')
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
			report = verifyAndeanLogix({
				...createAndeanLogixState(state.appliedRevision.config),
				maintenance: false,
			})
			const closure: AlFinalClosure = {
				revision: input.serverRevision,
				report: reportText,
				diagnosis: diagnosisTextFor(work, state),
				decision: work.decision.trim(),
				appliedRevision: state.appliedRevision,
				deliverables,
				executions: state.executions,
				reviews: state.reviews,
				verification: report,
				presentedAt: input.storedAt,
				versions: {
					flow:
						input.flow === AL_LEGACY_FLOW_VERSION
							? AL_LEGACY_FLOW_VERSION
							: AL_FLOW_VERSION,
					review: AL_REVIEW_VERSION,
					fixtures: AL_FIXTURES_VERSION,
					verifier: AL_VERIFIER_VERSION,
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
		if (input.checkpoint === 'technical') {
			const applied = state.appliedRevision
			if (applied.number === 0) {
				assert(
					JSON.stringify(applied.config) === JSON.stringify(AL_CONFIG_INITIAL),
					'La revisión inicial no puede modificarse.',
				)
			} else {
				const known = state.revisions.find((entry) => entry.id === applied.id)
				assert(
					known !== undefined &&
						JSON.stringify(known.config) === JSON.stringify(applied.config),
					'La revisión aplicada no pertenece al historial guardado.',
				)
			}
			assert(
				diagnosis !== null &&
					(work.decision.trim() || work.decisionRecord.declaredEmpty),
				'Conserva el diagnóstico y la decisión antes de entregar.',
			)
			assert(
				work.interpretation.trim() || work.evidencePendingDeclared,
				'Presenta tu interpretación o declara la evidencia pendiente.',
			)
			const executions = selectedExecutions(state, work.selectedExecutionIds)
			assert(
				executions.length > 0 || work.evidencePendingDeclared,
				'Selecciona al menos una prueba o declara la evidencia pendiente.',
			)
			for (const execution of executions) {
				assert(
					execution.revisionId === state.appliedRevision.id,
					'Las pruebas seleccionadas deben corresponder a la revisión aplicada.',
				)
				const replay = replayAndeanLogixExecution(
					state.appliedRevision.config,
					execution,
				)
				assert(
					sameOutcome(replay, execution.outcome),
					`La ejecución ${execution.id} no coincide con la revisión aplicada.`,
				)
			}
			report = verifyAndeanLogix({
				...createAndeanLogixState(state.appliedRevision.config),
				maintenance: false,
			})
			state = { ...state, artifactSubmitted: true }
			const delivery: AlTechnicalDelivery = {
				revision: input.serverRevision,
				appliedRevision: state.appliedRevision,
				selectedExecutionIds: work.selectedExecutionIds,
				decision: work.decision,
				interpretation: work.interpretation,
				verification: report,
				executions,
				evidencePendingDeclared: work.evidencePendingDeclared,
			}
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

		if (previous?.state.artifactSubmitted) {
			assert(
				stable({
					revision: candidate.state.appliedRevision,
					decision: candidate.work.decision,
					interpretation: candidate.work.interpretation,
					selected: candidate.work.selectedExecutionIds,
				}) ===
					stable({
						revision: previous.state.appliedRevision,
						decision: previous.work.decision,
						interpretation: previous.work.interpretation,
						selected: previous.work.selectedExecutionIds,
					}),
				'La entrega técnica está congelada.',
			)
			state = previous.state
			work = {
				...previous.work,
				reportDraft: candidate.work.reportDraft,
				reportFields: candidate.work.reportFields,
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

const REPORT_KEYS = [
	'occurred',
	'impact',
	'cause',
	'intervention',
	'checks',
	'pending',
] as const

export function alReportDraft(fields: AlReportFields): string {
	return REPORT_KEYS.map((key) => {
		const pending = fields.pendingDeclared.includes(key)
		return `${AL_REPORT_FIELD_LABELS[key]}: ${
			pending ? 'Pendiente declarado.' : fields[key].trim()
		}`
	}).join('\n\n')
}

export function alClosureMessages(
	verification: ExerciseReport | null,
): readonly string[] {
	if (!verification) {
		return [
			'No fue posible completar una comprobación técnica del expediente. Conservamos lo recibido, pero todavía no hay evidencia suficiente para afirmar el resultado de esa comprobación.',
		]
	}
	const bFailed = verification.checks.some(
		(check) => check.kind === 'B' && !check.passed,
	)
	const qFailed = verification.checks.some(
		(check) => check.kind === 'Q' && !check.passed,
	)
	const cFailed = Object.values(verification.C).some((passed) => !passed)
	if (bFailed) {
		return [
			'La revisión entregada no conserva todas las operaciones legítimas comprobadas. Conservamos los resultados para revisar qué dejó de funcionar y qué protección pudo demostrarse.',
		]
	}
	if (qFailed) {
		return [
			'Las comprobaciones todavía muestran peticiones que no cumplen la política del servicio. El expediente conserva los casos observados y la revisión sobre la que ocurrieron.',
		]
	}
	if (cFailed) {
		return [
			'Las comprobaciones respaldan el control de las funciones y el trabajo autorizado, pero el acceso de red al panel sigue pendiente de revisión. El informe debe considerar esa exposición residual.',
		]
	}
	return [
		'En las comprobaciones del expediente, las funciones administrativas conservaron el acceso autorizado, rechazaron las peticiones no permitidas y el panel quedó limitado a Operaciones. Esta conclusión se limita a la revisión y a las pruebas realizadas.',
	]
}

export function alExecutionSummary(execution: AlExecution): string {
	return `${execution.id} · ${AL_OPERATION_METHOD[execution.action]} ${AL_OPERATION_PATH[execution.action]} · ${execution.outcome.status}`
}

export function alReportChecks(report: ExerciseReport): readonly string[] {
	const messages = alClosureMessages(report)
	return messages
}

function alExecutionDisciplined(execution: AlExecution): boolean {
	const outcome = execution.outcome
	if (outcome.status === 200) {
		return execution.action === 'tracking'
			? outcome.changedFields.length === 0
			: outcome.changedFields.length > 0
	}
	return outcome.changedFields.length === 0
}

function alExecutionTestOutcome(
	execution: AlExecution,
): 'pass' | 'fail' | 'technical-error' {
	if (execution.outcome.reason === 'technical_error') return 'technical-error'
	return alExecutionDisciplined(execution) ? 'pass' : 'fail'
}

function alReviewTestOutcome(
	review: AlReview,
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

export interface AlStudentTest {
	readonly testId: string
	readonly source: 'student'
	readonly outcome: 'pass' | 'fail' | 'technical-error'
	readonly fixtureId: string
	readonly instrumentId?: string
	readonly input?: string
	readonly observedResult?: string
	readonly observedAt?: string
	readonly effectiveVersion?: string
}

/**
 * Student operations and automatic intervention reviews for the attempt
 * record. The teacher battery is produced separately by the server verifier
 * and is never exported here.
 */
export function andeanLogixStudentTests(
	snapshot: AlCaseSnapshot,
): readonly AlStudentTest[] {
	if (snapshot.work.closure === null) {
		return (snapshot.work.delivery?.executions ?? []).map((execution) => ({
			testId: execution.id,
			source: 'student' as const,
			outcome: alExecutionDisciplined(execution)
				? ('pass' as const)
				: ('fail' as const),
			fixtureId: `${AL_CASE_VERSIONS.fixtures}:${execution.revisionId}`,
		}))
	}
	const executions: readonly AlStudentTest[] = snapshot.state.executions.map(
		(execution) => ({
			testId: execution.id,
			source: 'student' as const,
			outcome: alExecutionTestOutcome(execution),
			fixtureId: `${AL_FIXTURES_VERSION}:${execution.revisionId}:${execution.origin}`,
			instrumentId: `andeanlogix_${execution.action}`,
			input: [
				execution.origin,
				execution.action,
				execution.method,
				execution.network,
				execution.actor,
				execution.maintenance ? 'maintenance' : 'normal',
			].join(':'),
			observedResult: `${execution.outcome.status}:${execution.outcome.reason}`,
			observedAt: execution.at,
			effectiveVersion: execution.revisionId,
		}),
	)
	const reviews: readonly AlStudentTest[] = snapshot.state.reviews.map(
		(review) => ({
			testId: `${review.reviewId}:automatic_intervention_review`,
			source: 'student' as const,
			outcome: alReviewTestOutcome(review),
			fixtureId: `${review.dataVersion}:intervention-review:${review.configurationSignature}`,
			instrumentId: 'automatic_intervention_review',
			input: review.appliedRevisionId,
			observedResult: review.conditions
				.map((condition) => `${condition.conditionId}:${condition.status}`)
				.join(','),
			observedAt: review.at,
			effectiveVersion: review.configurationSignature,
		}),
	)
	return [...executions, ...reviews]
}

/** Kept for adapters and the backend that need the closed identifiers. */
export const AL_OPERATION_IDS = AL_ADMIN_ACTIONS
