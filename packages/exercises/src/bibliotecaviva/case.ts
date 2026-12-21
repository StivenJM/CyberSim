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
	BV_CODE_INITIAL,
	BV_FLOW_VERSION,
	BV_INITIAL_CONFIG,
	BV_PREVIOUS_REVIEW_VERSION,
	BV_REPORT_TITLE,
	BV_REVIEW_CONDITIONS,
	BV_REVIEW_VERSION,
	BV_SIMPLIFIED_FIXTURES,
	BV_SIMPLIFIED_VERIFIER,
	type BvConstructor,
	type BvLoanRow,
	type BvQueryConfig,
	type BvReviewConditionResult,
	type BvReviewIncident,
	type BvSearchStatus,
	type BvSqlParams,
	type BvSqlPortFactory,
	evaluateBibliotecaVivaReview,
	runBvSearch,
	verifyBibliotecaVivaSimplified,
} from './simplified.js'

export type BvExecutionOrigin = 'seed' | 'student' | 'verifier'

export interface BvExecution {
	readonly id: string
	readonly at: string
	readonly session: string | null
	readonly title: string
	readonly revisionId: string
	readonly revisionNumber: number
	readonly origin: BvExecutionOrigin
	readonly sql: string | null
	readonly params: BvSqlParams | null
	readonly rows: readonly BvLoanRow[]
	readonly status: BvSearchStatus
	readonly detail?: string
}

export interface BvRevision {
	readonly id: string
	readonly number: number
	readonly config: BvQueryConfig
	readonly code: string
	readonly label: string
	readonly savedAt: string
	readonly appliedAt: string | null
}

export interface BvTechnicalDelivery {
	readonly revision: number
	readonly appliedRevision: BvRevision
	readonly selectedRoutineExecutionId: string
	readonly selectedReportExecutionId: string
	readonly decision: string
	readonly interpretation: string
	readonly verification: ExerciseReport
	readonly executions: readonly BvExecution[]
}

export interface BvFinalReceipt {
	readonly id: string
	readonly contentHash: string
}

export interface BvReview {
	readonly reviewId: string
	readonly at: string
	readonly verifierVersion: string
	readonly dataVersion: string
	readonly appliedRevisionId: string
	readonly appliedRevisionNumber: number
	readonly savedRevisionId: string | null
	readonly configurationSignature: string
	readonly conditions: readonly BvReviewConditionResult[]
	readonly incidents: readonly BvReviewIncident[]
	readonly revision: number
}

export interface BvFinalClosure {
	readonly revision: number
	readonly report: string
	readonly diagnosis: string
	readonly decision: string
	readonly appliedRevision: BvRevision
	readonly deliverables: CaseDeliverables
	readonly executions: readonly BvExecution[]
	readonly reviews: readonly BvReview[]
	readonly verification: ExerciseReport | null
	readonly presentedAt: string
	readonly versions: {
		readonly flow: string
		readonly review: string
		readonly fixtures: string
		readonly verifier: string
	}
}

export interface BibliotecaVivaCaseState {
	readonly noticeRead: boolean
	readonly noticeShown: boolean
	readonly sessionId: string | null
	readonly executions: readonly BvExecution[]
	readonly seedReady: boolean
	readonly serviceStatus: 'running' | 'stopped'
	readonly draftRevision: BvRevision | null
	readonly savedRevision: BvRevision | null
	readonly appliedRevision: BvRevision
	readonly revisions: readonly BvRevision[]
	readonly reviews: readonly BvReview[]
	readonly sealedDiagnosis: string | null
	readonly artifactSubmitted: boolean
	readonly reportSubmitted: boolean
	readonly technicalFailure: string | null
}

export interface BibliotecaVivaCaseWork {
	readonly briefingAcknowledged: boolean
	readonly diagnosisDraft: string
	readonly decision: string
	readonly interpretation: string
	readonly reportDraft: string
	readonly interventionReady: boolean
	readonly verification: ExerciseReport | null
	readonly submittedAt: string | null
	readonly reportAt: string | null
	readonly delivery: BvTechnicalDelivery | null
	readonly deliveryHash: string | null
	readonly deliverableDrafts: CaseDeliverables
	readonly deliverables: CaseDeliverables
	readonly selectedRoutineExecutionId: string | null
	readonly selectedReportExecutionId: string | null
	readonly closureReceipt: BvFinalReceipt | null
	readonly closure: BvFinalClosure | null
}

export interface BibliotecaVivaCaseSnapshot {
	readonly state: BibliotecaVivaCaseState
	readonly work: BibliotecaVivaCaseWork
	readonly revision: number
	readonly storageError: string | null
}

export const BV_INITIAL_REVISION: BvRevision = {
	id: 'R0',
	number: 0,
	config: BV_INITIAL_CONFIG,
	code: BV_CODE_INITIAL,
	label: 'Revisión inicial',
	savedAt: '2026-10-26T08:00:00-05:00',
	appliedAt: null,
}

export function createBibliotecaVivaCaseState(): BibliotecaVivaCaseState {
	return {
		noticeRead: false,
		noticeShown: false,
		sessionId: 'S101',
		executions: [],
		seedReady: false,
		serviceStatus: 'running',
		draftRevision: null,
		savedRevision: null,
		appliedRevision: BV_INITIAL_REVISION,
		revisions: [],
		reviews: [],
		sealedDiagnosis: null,
		artifactSubmitted: false,
		reportSubmitted: false,
		technicalFailure: null,
	}
}

export function emptyBibliotecaVivaWork(): BibliotecaVivaCaseWork {
	return {
		briefingAcknowledged: false,
		diagnosisDraft: '',
		decision: '',
		interpretation: '',
		reportDraft: '',
		interventionReady: false,
		verification: null,
		submittedAt: null,
		reportAt: null,
		delivery: null,
		deliveryHash: null,
		deliverableDrafts: emptyCaseDeliverables(),
		deliverables: emptyCaseDeliverables(),
		selectedRoutineExecutionId: null,
		selectedReportExecutionId: null,
		closureReceipt: null,
		closure: null,
	}
}

export function bvRevisionLabel(revision: Pick<BvRevision, 'number'>): string {
	return revision.number === 0
		? 'Versión inicial'
		: `Versión ${revision.number}`
}

export function bvReviewConfigurationSignature(
	appliedRevision: BvRevision,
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

export function isBvReviewCurrent(
	review: BvReview,
	state: BibliotecaVivaCaseState,
): boolean {
	const savedRevisionId = state.savedRevision?.id ?? null
	return (
		state.serviceStatus === 'running' &&
		review.verifierVersion === BV_REVIEW_VERSION &&
		review.dataVersion === BV_SIMPLIFIED_FIXTURES &&
		review.appliedRevisionId === state.appliedRevision.id &&
		review.appliedRevisionNumber === state.appliedRevision.number &&
		review.savedRevisionId === savedRevisionId &&
		review.configurationSignature ===
			bvReviewConfigurationSignature(state.appliedRevision, savedRevisionId)
	)
}

function assert(condition: unknown, message: string): asserts condition {
	if (!condition) throw new Error(message)
}

const CONSTRUCTORS: readonly BvConstructor[] = [
	'concat',
	'positional',
	'strip_apostrophes',
	'truncate',
]
const STATUSES: readonly BvSearchStatus[] = [
	'ok',
	'query_error',
	'unauthenticated',
	'technical_error',
]
const ORIGINS: readonly BvExecutionOrigin[] = ['seed', 'student', 'verifier']

function validParams(value: unknown): value is BvSqlParams {
	return (
		Array.isArray(value) &&
		value.length <= 20 &&
		value.every(
			(entry) =>
				entry === null ||
				typeof entry === 'string' ||
				typeof entry === 'number',
		)
	)
}

function validRows(value: unknown): value is readonly BvLoanRow[] {
	return (
		Array.isArray(value) &&
		value.length <= 100 &&
		value.every(
			(row) =>
				isCaseObject(row) &&
				typeof row.loan_id === 'number' &&
				typeof row.student_id === 'string' &&
				typeof row.title === 'string' &&
				typeof row.author === 'string' &&
				typeof row.loan_date === 'string',
		)
	)
}

function validRevision(value: unknown): value is BvRevision {
	const config =
		isCaseObject(value) && isCaseObject(value.config)
			? (value.config as { constructor?: unknown })
			: null
	return (
		isCaseObject(value) &&
		typeof value.id === 'string' &&
		value.id.length <= 20 &&
		Number.isSafeInteger(value.number) &&
		Number(value.number) >= 0 &&
		config !== null &&
		CONSTRUCTORS.includes(config.constructor as BvConstructor) &&
		typeof value.code === 'string' &&
		value.code.length <= 8000 &&
		typeof value.label === 'string' &&
		value.label.length <= 120 &&
		typeof value.savedAt === 'string' &&
		Number.isFinite(Date.parse(value.savedAt)) &&
		(value.appliedAt === null ||
			(typeof value.appliedAt === 'string' &&
				Number.isFinite(Date.parse(value.appliedAt))))
	)
}

function validExecution(value: unknown): value is BvExecution {
	return (
		isCaseObject(value) &&
		typeof value.id === 'string' &&
		value.id.length <= 40 &&
		typeof value.at === 'string' &&
		Number.isFinite(Date.parse(value.at)) &&
		(value.session === null || typeof value.session === 'string') &&
		typeof value.title === 'string' &&
		value.title.length <= 2000 &&
		typeof value.revisionId === 'string' &&
		Number.isSafeInteger(value.revisionNumber) &&
		Number(value.revisionNumber) >= 0 &&
		ORIGINS.includes(value.origin as BvExecutionOrigin) &&
		(value.sql === null || typeof value.sql === 'string') &&
		(value.params === null || validParams(value.params)) &&
		validRows(value.rows) &&
		STATUSES.includes(value.status as BvSearchStatus) &&
		(value.detail === undefined || typeof value.detail === 'string')
	)
}

function validReport(value: unknown): value is ExerciseReport {
	return (
		isCaseObject(value) &&
		value.caseId === 'cwe-89-bibliotecaviva' &&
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

function validReceipt(value: unknown): value is BvFinalReceipt {
	return (
		value === null ||
		(isCaseObject(value) &&
			typeof value.id === 'string' &&
			typeof value.contentHash === 'string')
	)
}

const REVIEW_CONDITION_IDS = BV_REVIEW_CONDITIONS.map(
	(condition) => condition.id,
)
const REVIEW_STATUSES = ['met', 'not_met', 'incident']

function validReview(value: unknown): value is BvReview {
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
		(value.verifierVersion !== BV_REVIEW_VERSION &&
			value.verifierVersion !== BV_PREVIOUS_REVIEW_VERSION) ||
		value.dataVersion !== BV_SIMPLIFIED_FIXTURES ||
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
					incident.conditionId as BvReviewConditionResult['conditionId'],
				) &&
				(incident.source === 'client' || incident.source === 'server') &&
				typeof incident.detail === 'string' &&
				incident.detail.length > 0 &&
				incident.detail.length <= 300 &&
				incidentConditions.has(
					incident.conditionId as BvReviewConditionResult['conditionId'],
				),
		)
	)
		return false
	const covered = new Set(
		value.incidents.map(
			(incident) => (incident as BvReviewIncident).conditionId,
		),
	)
	return [...incidentConditions].every((id) => covered.has(id))
}

function validClosure(value: unknown): value is BvFinalClosure {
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
		value.report.length > 5000 ||
		typeof value.diagnosis !== 'string' ||
		value.diagnosis.length > 5000 ||
		typeof value.decision !== 'string' ||
		value.decision.length > 5000 ||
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

function validateState(value: unknown): BibliotecaVivaCaseState {
	assert(isCaseObject(value), 'Falta el estado del caso.')
	const expected = Object.keys(createBibliotecaVivaCaseState())
	assert(
		Object.keys(value).every((key) => expected.includes(key)),
		'Estado con campos desconocidos.',
	)
	const state = {
		...createBibliotecaVivaCaseState(),
		...value,
	} as BibliotecaVivaCaseState
	assert(
		typeof state.noticeRead === 'boolean' &&
			typeof state.noticeShown === 'boolean',
		'Estado del aviso inválido.',
	)
	assert(
		state.sessionId === null ||
			state.sessionId === 'S101' ||
			state.sessionId === 'S102',
		'Sesión de prueba inválida.',
	)
	assert(
		Array.isArray(state.executions) &&
			state.executions.length <= 500 &&
			state.executions.every(validExecution) &&
			new Set(state.executions.map((entry) => entry.id)).size ===
				state.executions.length,
		'Ejecuciones del buscador inválidas.',
	)
	assert(typeof state.seedReady === 'boolean', 'Estado de registros inválido.')
	assert(
		state.serviceStatus === 'running' || state.serviceStatus === 'stopped',
		'Estado del servicio web inválido.',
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
	return state
}

function validateWork(value: unknown): BibliotecaVivaCaseWork {
	assert(isCaseObject(value), 'Faltan los productos de las fases.')
	const expected = Object.keys(emptyBibliotecaVivaWork())
	assert(
		Object.keys(value).every((key) => expected.includes(key)),
		'Productos con campos desconocidos.',
	)
	const work = {
		...emptyBibliotecaVivaWork(),
		...value,
	} as BibliotecaVivaCaseWork
	for (const key of [
		'diagnosisDraft',
		'decision',
		'interpretation',
		'reportDraft',
	] as const) {
		assert(
			typeof work[key] === 'string' && work[key].length <= 5000,
			'Cada texto admite hasta 5000 caracteres.',
		)
	}
	assert(
		typeof work.briefingAcknowledged === 'boolean' &&
			typeof work.interventionReady === 'boolean',
		'Estado de preparación inválido.',
	)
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
		work.delivery === null ||
			(isCaseObject(work.delivery) &&
				Number.isSafeInteger(work.delivery.revision) &&
				validRevision(work.delivery.appliedRevision) &&
				typeof work.delivery.selectedRoutineExecutionId === 'string' &&
				typeof work.delivery.selectedReportExecutionId === 'string' &&
				typeof work.delivery.decision === 'string' &&
				typeof work.delivery.interpretation === 'string' &&
				validReport(work.delivery.verification) &&
				Array.isArray(work.delivery.executions) &&
				work.delivery.executions.every(validExecution)),
		'Entrega técnica inválida.',
	)
	assert(
		work.deliveryHash === null || typeof work.deliveryHash === 'string',
		'Hash de entrega inválido.',
	)
	assert(
		work.selectedRoutineExecutionId === null ||
			typeof work.selectedRoutineExecutionId === 'string',
		'Prueba habitual inválida.',
	)
	assert(
		work.selectedReportExecutionId === null ||
			typeof work.selectedReportExecutionId === 'string',
		'Prueba del reporte inválida.',
	)
	assert(validReceipt(work.closureReceipt), 'Recibo de cierre inválido.')
	assert(
		work.closure === null || validClosure(work.closure),
		'Cierre final inválido.',
	)
	return work
}

export function parseBibliotecaVivaSnapshot(
	value: unknown,
): BibliotecaVivaCaseSnapshot {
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
	executions: readonly BvExecution[],
	id: string | null,
): BvExecution | undefined {
	return id === null ? undefined : executions.find((entry) => entry.id === id)
}

function verifyExecution(
	execution: BvExecution,
	revision: BvRevision,
	createPort: BvSqlPortFactory,
): { readonly ok: boolean; readonly detail: string } {
	const port = createPort()
	try {
		const result = runBvSearch(port, {
			config: revision.config,
			title: execution.title,
			principal: execution.session,
		})
		const expected = execution.rows.map((row) => row.loan_id)
		const actual = result.rows.map((row) => row.loan_id)
		const same =
			result.status === execution.status &&
			result.sql === execution.sql &&
			JSON.stringify(result.params) === JSON.stringify(execution.params) &&
			expected.length === actual.length &&
			expected.every((value, index) => value === actual[index])
		return {
			ok: same,
			detail: `${execution.id}: ${result.status}/${actual.join(',') || 'vacío'}`,
		}
	} finally {
		port.close()
	}
}

function stable(value: unknown): string {
	return computeAttemptContentHash(value)
}

function knownRevision(
	state: BibliotecaVivaCaseState,
	id: string,
	number?: number,
): BvRevision | undefined {
	return [
		state.appliedRevision,
		...(state.savedRevision ? [state.savedRevision] : []),
		...state.revisions,
		BV_INITIAL_REVISION,
	].find(
		(revision) =>
			revision.id === id &&
			(number === undefined || revision.number === number),
	)
}

function validateBvReviews(
	reviews: readonly BvReview[],
	state: BibliotecaVivaCaseState,
	createPort: BvSqlPortFactory,
): void {
	const evaluations = new Map<
		string,
		ReturnType<typeof evaluateBibliotecaVivaReview>
	>()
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
		assert(
			review.configurationSignature ===
				bvReviewConfigurationSignature(applied, review.savedRevisionId),
			'La identidad de la configuración revisada no coincide.',
		)
		const cacheKey = [
			applied.id,
			review.savedRevisionId ?? '',
			review.verifierVersion,
			review.configurationSignature,
		].join('\u0000')
		let expected = evaluations.get(cacheKey)
		if (!expected) {
			expected = evaluateBibliotecaVivaReview(
				applied.config,
				review.appliedRevisionId,
				review.savedRevisionId,
				createPort,
				'server',
				review.verifierVersion,
			)
			evaluations.set(cacheKey, expected)
		}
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

function validateBvExecutions(
	state: BibliotecaVivaCaseState,
	createPort: BvSqlPortFactory,
): void {
	for (const execution of state.executions) {
		const revision = knownRevision(
			state,
			execution.revisionId,
			execution.revisionNumber,
		)
		assert(
			revision,
			'Una búsqueda conservada referencia una revisión conocida inexistente.',
		)
		if (execution.status === 'technical_error') continue
		const replay = verifyExecution(execution, revision, createPort)
		assert(
			replay.ok,
			`Una búsqueda conservada no coincide con la revisión usada. ${replay.detail}`,
		)
	}
}

/**
 * Server-side normalization for the simplified BibliotecaViva case.
 *
 * The new flow closes once with the final report, validates automatic reviews
 * and saved searches against their known revisions, and generates the teacher
 * battery from the applied configuration. The legacy flow keeps its frozen
 * technical checkpoint behavior.
 */
export function prepareBibliotecaVivaSnapshot(input: {
	readonly snapshot: unknown
	readonly previous?: BibliotecaVivaCaseSnapshot
	readonly checkpoint: CaseCheckpoint
	readonly serverRevision: number
	readonly storedAt: string
	readonly createPort: BvSqlPortFactory
	readonly flow?: string
}): {
	readonly snapshot: BibliotecaVivaCaseSnapshot
	readonly report: ExerciseReport | null
} {
	const candidate = parseBibliotecaVivaSnapshot(input.snapshot)
	const previous = input.previous
	assert(
		!previous?.state.reportSubmitted,
		'El expediente final está cerrado y no puede modificarse.',
	)
	const newFlow = input.flow === BV_FLOW_VERSION
	assert(
		previous === undefined ||
			(candidate.state.reviews.length >= previous.state.reviews.length &&
				previous.state.reviews.every(
					(review, index) =>
						stable(review) === stable(candidate.state.reviews[index]),
				)),
		'Las revisiones automáticas anteriores deben conservarse.',
	)
	validateBvReviews(candidate.state.reviews, candidate.state, input.createPort)
	if (newFlow) validateBvExecutions(candidate.state, input.createPort)
	const diagnosis =
		previous?.state.sealedDiagnosis ?? candidate.state.sealedDiagnosis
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

	let state: BibliotecaVivaCaseState = {
		...candidate.state,
		sealedDiagnosis: previous?.state.sealedDiagnosis ?? diagnosis,
		artifactSubmitted: previous?.state.artifactSubmitted ?? false,
		reportSubmitted: previous?.state.reportSubmitted ?? false,
		technicalFailure: previous?.state.technicalFailure ?? null,
	}
	let work: BibliotecaVivaCaseWork = {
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
			report = verifyBibliotecaVivaSimplified(
				state.appliedRevision.config,
				input.createPort,
			)
			const closure: BvFinalClosure = {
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
				versions: {
					flow: BV_FLOW_VERSION,
					review: BV_REVIEW_VERSION,
					fixtures: BV_SIMPLIFIED_FIXTURES,
					verifier: BV_SIMPLIFIED_VERIFIER,
				},
			}
			state = {
				...state,
				artifactSubmitted: true,
				reportSubmitted: true,
			}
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
			assert(
				diagnosis !== null &&
					work.decision.trim() &&
					work.interventionReady &&
					work.interpretation.trim(),
				'Conserva diagnóstico, decisión, pruebas e interpretación antes de entregar.',
			)
			assert(
				state.appliedRevision.number >= 1,
				'Aplica un cambio en la consulta antes de entregar.',
			)
			const routine = executionById(
				state.executions,
				work.selectedRoutineExecutionId,
			)
			const reported = executionById(
				state.executions,
				work.selectedReportExecutionId,
			)
			assert(routine, 'Selecciona una búsqueda habitual ejecutada.')
			assert(reported, 'Selecciona una ejecución de la búsqueda del reporte.')
			assert(
				routine.revisionId === state.appliedRevision.id &&
					reported.revisionId === state.appliedRevision.id,
				'Las pruebas seleccionadas deben corresponder a los cambios aplicados.',
			)
			assert(
				routine.title.trim() !== BV_REPORT_TITLE,
				'La búsqueda habitual no puede ser la búsqueda del reporte.',
			)
			assert(
				reported.title.trim() === BV_REPORT_TITLE,
				'La segunda ejecución debe ser la búsqueda del reporte.',
			)
			const replayRoutine = verifyExecution(
				routine,
				state.appliedRevision,
				input.createPort,
			)
			const replayReport = verifyExecution(
				reported,
				state.appliedRevision,
				input.createPort,
			)
			assert(
				replayRoutine.ok && replayReport.ok,
				`Las ejecuciones seleccionadas no coinciden con los cambios aplicados. ${replayRoutine.detail}; ${replayReport.detail}`,
			)
			report = verifyBibliotecaVivaSimplified(
				state.appliedRevision.config,
				input.createPort,
			)
			state = { ...state, artifactSubmitted: true }
			const delivery: BvTechnicalDelivery = {
				revision: input.serverRevision,
				appliedRevision: state.appliedRevision,
				selectedRoutineExecutionId: routine.id,
				selectedReportExecutionId: reported.id,
				decision: work.decision,
				interpretation: work.interpretation,
				verification: report,
				executions: [routine, reported],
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
					routine: candidate.work.selectedRoutineExecutionId,
					report: candidate.work.selectedReportExecutionId,
				}) ===
					stable({
						revision: previous.state.appliedRevision,
						decision: previous.work.decision,
						interpretation: previous.work.interpretation,
						routine: previous.work.selectedRoutineExecutionId,
						report: previous.work.selectedReportExecutionId,
					}),
				'La entrega técnica está congelada.',
			)
			state = previous.state
			work = {
				...previous.work,
				reportDraft: candidate.work.reportDraft,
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
				'Primero entrega el trabajo técnico y después el informe.',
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

export function bvExecutionSummary(execution: BvExecution): string {
	return `${execution.id} · ${execution.title.trim() || 'historial completo'} · ${execution.rows.length} préstamo(s)`
}

export function bvClosureMessages(
	verification: ExerciseReport | null,
): readonly string[] {
	if (!verification)
		return [
			'No fue posible completar las comprobaciones técnicas. El resultado de la intervención queda pendiente de verificación.',
		]
	const messages: string[] = []
	const bFailed = verification.checks.some(
		(check) => check.kind === 'B' && !check.passed,
	)
	const qFailed = verification.checks.some(
		(check) => check.kind === 'Q' && !check.passed,
	)
	const exposurePersists = verification.residualExposure
	if (exposurePersists) {
		messages.push(
			'En las comprobaciones realizadas, la entrega todavía permitió consultar préstamos de otras personas.',
		)
	}
	if (bFailed) {
		messages.push(
			'La entrega interrumpe parte del funcionamiento esperado del historial. Revisa los resultados de las comprobaciones para identificar el alcance.',
		)
	}
	if (qFailed) {
		messages.push(
			'Las comprobaciones muestran que la entrega no cumple todas las propiedades declaradas para la consulta del historial. Revisa los hechos registrados.',
		)
	}
	if (messages.length === 0 && !bFailed && !qFailed && !exposurePersists) {
		messages.push(
			'En las comprobaciones realizadas, el historial conservó las búsquedas habituales y la entrada del reporte no permitió consultar préstamos de otras personas.',
		)
	}
	if (messages.length === 0)
		messages.push(
			'Las comprobaciones automáticas no permiten concluir un resultado único. Revisa los hechos registrados antes de comunicar el cierre.',
		)
	return messages
}

/** Kept for adapters that need the exact profile version identifiers. */
export const BV_CASE_VERSIONS = {
	task: 'cybersim-2.0-bibliotecaviva',
	form: 'A',
	fixtures: BV_SIMPLIFIED_FIXTURES,
	engine: 'ecs-1',
	verifier: BV_SIMPLIFIED_VERIFIER,
	rubric: 'bibliotecaviva-rubric-1',
	aids: 'A0-A3',
	flow: BV_FLOW_VERSION,
	review: BV_REVIEW_VERSION,
} as const
