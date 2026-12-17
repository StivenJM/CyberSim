import {
	type CaseCheckpoint,
	computeAttemptContentHash,
	isCaseObject,
} from '@cybersim/scenario-contract'
import {
	assertCaseDeliverables,
	type CaseDeliverableKind,
	type CaseDeliverableSelection,
	type CaseDeliverables,
	type CaseDiagnosisSelection,
	type CaseNoteRevisionCopy,
	type CaseNoteSelection,
	caseDiagnosisSelectionReady,
	caseDiagnosisWithoutNotes,
	caseSelectionNotes,
	caseSelectionText,
	emptyCaseDeliverables,
} from '../caseNotes.js'
import type { ExerciseReport } from '../core.js'
import { type AndinaPayKeyId, envelopeFor } from './fixtures.js'
import {
	ANDINAPAY_CASE_VERSIONS,
	ANDINAPAY_CHECKS,
	ANDINAPAY_EVIDENCE,
	ANDINAPAY_REVIEW_LIMIT,
	type AndinaPayEffectiveState,
	type AndinaPayInstrumentId,
	type AndinaPayObservation,
	type AndinaPayPlanSnapshot,
	type AndinaPayReview,
	type AndinaPayState,
	andinaPayConfigSignature,
	andinaPayReviewConditions,
	appliedToken,
	replayAndinaPayObservation,
	replayAndinaPayReview,
	restoreAndinaPayState,
	verifyAndinaPay,
} from './model.js'
import {
	ANDINAPAY_ARTIFACTS,
	ANDINAPAY_ENV_VARIABLES,
	revisionById,
} from './repository.js'

export type {
	AndinaPayEffectiveState,
	AndinaPayInstrumentId,
	AndinaPayObservation,
	AndinaPayPlanSnapshot,
	AndinaPayReview,
}
export { ANDINAPAY_CASE_VERSIONS }

export interface LegacyAndinaPayTestObservation {
	readonly checkId: string
	readonly expected: string
	readonly passed: boolean
	readonly revision: number
	readonly at: string
	readonly state?: AndinaPayState
	readonly replayedPassed?: boolean | null
}

export type AndinaPayTestObservation =
	| AndinaPayObservation
	| LegacyAndinaPayTestObservation

export type AndinaPayAidLevel =
	| 'uso'
	| 'proceso'
	| 'foco'
	| 'explicacion'
	| 'resolucion'

export interface AndinaPayAidRecord {
	readonly aidId: string
	readonly version: string
	readonly level: AndinaPayAidLevel
	readonly title: string
	readonly criterion: string
	readonly context: string
	readonly text: string
	readonly offeredAt: string
	readonly requestedAt: string | null
	readonly shownAt: string | null
	readonly effectiveVersion: string
}

export interface AndinaPayTestPlan extends AndinaPayPlanSnapshot {
	readonly updatedAt: string
}

export interface AndinaPayObservationReplay {
	readonly observationId: string
	readonly outcome: 'completed' | 'instrument_failure'
	readonly result: string
	readonly matchesOriginal: boolean
}

export interface AndinaPayPresentationVersions
	extends Readonly<Record<string, string>> {
	readonly task: string
	readonly form: string
	readonly fixtures: string
	readonly engine: string
	readonly verifier: string
	readonly rubric: string
	readonly aids: string
	readonly batteryId: string
	readonly instruments: string
	readonly review: string
}

export interface AndinaPayTechnicalDelivery {
	readonly revision: number
	readonly state: AndinaPayState
	readonly decision: string
	readonly currentConclusion: string
	readonly plan: AndinaPayTestPlan | null
	readonly interpretation: string
	readonly report: string
	readonly review: ExerciseReport | null
	readonly tests: readonly AndinaPayObservation[]
	readonly observationReplays: readonly AndinaPayObservationReplay[]
	readonly aids: readonly AndinaPayAidRecord[]
	readonly versions: AndinaPayPresentationVersions
	readonly presentedAt: string
	/** Legacy field retained for old snapshots; never required for new deliveries. */
	readonly expected?: Readonly<Record<string, string>>
}

export type AndinaPayNoteRevisionCopy = CaseNoteRevisionCopy
export type AndinaPayDeliverableKind = CaseDeliverableKind
export type AndinaPayDeliverableSelection = CaseDeliverableSelection
export type AndinaPayDiagnosisSelection = CaseDiagnosisSelection
export type AndinaPayNoteSelection = CaseNoteSelection
export type AndinaPayDeliverables = CaseDeliverables

export const emptyAndinaPayDeliverables = emptyCaseDeliverables
export const selectionText = caseSelectionText
export const selectionNotes = caseSelectionNotes
export const diagnosisSelectionReady = caseDiagnosisSelectionReady
export const diagnosisWithoutNotes = caseDiagnosisWithoutNotes

export interface AndinaPayCaseWork {
	readonly briefingAcknowledged: boolean
	readonly diagnosisDraft: string
	readonly diagnosisEvidence: readonly string[]
	readonly currentConclusion: string
	readonly decision: string
	/** Legacy per-check predictions kept only for old snapshots. */
	readonly expected: Readonly<Record<string, string>>
	readonly testPlan: AndinaPayTestPlan | null
	readonly aids: readonly AndinaPayAidRecord[]
	readonly interpretation: string
	readonly reportDraft: string
	/** Legacy flag retained for old snapshots; new navigation never gates on it. */
	readonly interventionReady: boolean
	readonly review: ExerciseReport | null
	readonly submittedAt: string | null
	readonly reportAt: string | null
	readonly testHistory: readonly AndinaPayTestObservation[]
	readonly delivery: AndinaPayTechnicalDelivery | null
	readonly deliveryHash: string | null
	readonly deliverableDrafts: AndinaPayDeliverables
	readonly deliverables: AndinaPayDeliverables
	readonly environment: Readonly<Record<string, string>>
}

export interface AndinaPayCaseSnapshot {
	readonly schemaVersion?: 1 | 2
	readonly versions?: AndinaPayPresentationVersions
	readonly state: AndinaPayState
	readonly work: AndinaPayCaseWork
	readonly noticeRead: boolean
	readonly revision: number
	readonly storageError: string | null
	readonly artifacts?: readonly {
		readonly reference: string
		readonly version: string
		readonly contentHash: string
		readonly content: unknown
	}[]
}

export function emptyAndinaPayWork(): AndinaPayCaseWork {
	return {
		briefingAcknowledged: false,
		diagnosisDraft: '',
		diagnosisEvidence: [],
		currentConclusion: '',
		decision: '',
		expected: {},
		testPlan: null,
		aids: [],
		interpretation: '',
		reportDraft: '',
		interventionReady: false,
		review: null,
		submittedAt: null,
		reportAt: null,
		testHistory: [],
		delivery: null,
		deliveryHash: null,
		deliverableDrafts: emptyAndinaPayDeliverables(),
		deliverables: emptyAndinaPayDeliverables(),
		environment: Object.fromEntries(
			ANDINAPAY_ENV_VARIABLES.map((variable) => [
				variable.name,
				variable.value,
			]),
		),
	}
}

function assert(condition: unknown, message: string): asserts condition {
	if (!condition) throw new Error(message)
}

const keyIds = ['legacy-demo', 'recovery-v2', 'archive-independent']
function knownKey(value: unknown): value is AndinaPayKeyId {
	return typeof value === 'string' && keyIds.includes(value)
}
function strings(value: unknown, max: number, size: number): value is string[] {
	return (
		Array.isArray(value) &&
		value.length <= max &&
		value.every((entry) => typeof entry === 'string' && entry.length <= size)
	)
}

const aidLevels = ['uso', 'proceso', 'foco', 'explicacion', 'resolucion']
const instrumentIds = [
	'service_state',
	'read_record',
	'create_operation',
	'read_historical_copy',
	'check_current_copy',
]

function assertPlanSnapshot(
	value: unknown,
	label: string,
): asserts value is AndinaPayPlanSnapshot {
	assert(isCaseObject(value), `${label}: plan inválido.`)
	assert(
		typeof value.planId === 'string' &&
			value.planId.trim().length > 0 &&
			value.planId.length <= 100 &&
			Number.isSafeInteger(value.version) &&
			Number(value.version) >= 1 &&
			typeof value.question === 'string' &&
			value.question.length <= 5000 &&
			typeof value.expectation === 'string' &&
			value.expectation.length <= 5000 &&
			typeof value.uncertainty === 'boolean',
		`${label}: plan de comprobación inválido.`,
	)
}

function isAndinaPayEnvironment(
	value: unknown,
): value is Record<string, string> {
	return (
		isCaseObject(value) &&
		Object.entries(value).every(
			([name, entry]) =>
				ANDINAPAY_ENV_VARIABLES.some((variable) => variable.name === name) &&
				typeof entry === 'string' &&
				entry.length <= 500,
		)
	)
}

function assertServiceEnvironment(
	value: Record<string, unknown>,
	label: string,
) {
	if (!Object.hasOwn(value, 'serviceEnvironment')) return
	const environment = value.serviceEnvironment
	assert(
		isAndinaPayEnvironment(environment) &&
			appliedToken({ environment }) === value.serviceToken,
		`${label}: variables cargadas por el servicio inválidas.`,
	)
}

function assertEffectiveState(
	value: unknown,
	label: string,
): asserts value is AndinaPayEffectiveState {
	assert(isCaseObject(value), `${label}: configuración efectiva inválida.`)
	const fields = [
		'headRevision',
		'index',
		'staged',
		'stagedKeys',
		'keySource',
		'writerKey',
		'appPaymentsKey',
		'retiredKeys',
		'prevention',
		'environment',
		'serviceStatus',
		'serviceKey',
		'serviceToken',
	]
	if (Object.hasOwn(value, 'serviceEnvironment'))
		fields.push('serviceEnvironment')
	assert(
		Object.keys(value).length === fields.length &&
			Object.keys(value).every((key) => fields.includes(key)),
		`${label}: configuración efectiva con campos desconocidos o incompletos.`,
	)
	assert(
		['AP-H1', 'AP-H2', 'AP-H3'].includes(String(value.headRevision)),
		`${label}: revisión inválida.`,
	)
	assert(
		isCaseObject(value.index) &&
			Object.keys(value.index).sort().join(',') === 'R01,R02,R03' &&
			Object.values(value.index).every(
				(reference) =>
					isCaseObject(reference) &&
					knownKey(reference.keyId) &&
					Number.isInteger(reference.version),
			),
		`${label}: índice inválido.`,
	)
	assert(
		Array.isArray(value.stagedKeys) && value.stagedKeys.every(knownKey),
		`${label}: claves preparadas inválidas.`,
	)
	assert(
		Array.isArray(value.retiredKeys) && value.retiredKeys.every(knownKey),
		`${label}: claves retiradas inválidas.`,
	)
	assert(
		isCaseObject(value.prevention) &&
			['head-only', 'history-and-new-diff'].includes(
				String(value.prevention.scope),
			) &&
			['silent-bypass', 'review-required'].includes(
				String(value.prevention.exceptionPolicy),
			),
		`${label}: política preventiva inválida.`,
	)
	assert(
		isAndinaPayEnvironment(value.environment),
		`${label}: configuración de entorno inválida.`,
	)
	assert(
		knownKey(value.writerKey) &&
			knownKey(value.appPaymentsKey) &&
			knownKey(value.serviceKey) &&
			['running', 'stopped'].includes(String(value.serviceStatus)) &&
			typeof value.serviceToken === 'string' &&
			value.serviceToken.length <= 500,
		`${label}: estado operativo inválido.`,
	)
	assertServiceEnvironment(value, label)
}

function assertObservation(
	value: unknown,
	label: string,
): asserts value is AndinaPayObservation {
	assert(isCaseObject(value), `${label}: observación inválida.`)
	const fields = [
		'observationId',
		'instrumentId',
		'instrumentVersion',
		'input',
		'outcome',
		'result',
		'summary',
		'at',
		'revision',
		'effectiveVersion',
		'effective',
		'plan',
	]
	assert(
		Object.keys(value).length === fields.length &&
			Object.keys(value).every((key) => fields.includes(key)),
		`${label}: observación con campos desconocidos o incompletos.`,
	)
	assert(
		typeof value.observationId === 'string' &&
			value.observationId.trim().length > 0 &&
			value.observationId.length <= 100 &&
			typeof value.instrumentId === 'string' &&
			instrumentIds.includes(value.instrumentId) &&
			typeof value.instrumentVersion === 'string' &&
			value.instrumentVersion.length <= 100 &&
			isCaseObject(value.input) &&
			Object.entries(value.input).every(
				([key, entry]) =>
					typeof key === 'string' &&
					typeof entry === 'string' &&
					entry.length <= 200,
			) &&
			(value.outcome === 'completed' ||
				value.outcome === 'instrument_failure') &&
			typeof value.result === 'string' &&
			value.result.length <= 200 &&
			typeof value.summary === 'string' &&
			value.summary.length <= 1000 &&
			typeof value.at === 'string' &&
			Number.isFinite(Date.parse(value.at)) &&
			Number.isSafeInteger(value.revision) &&
			Number(value.revision) >= 1 &&
			typeof value.effectiveVersion === 'string' &&
			value.effectiveVersion.length > 0 &&
			value.effectiveVersion.length <= 128,
		`${label}: datos de observación inválidos.`,
	)
	if (value.plan !== null) assertPlanSnapshot(value.plan, `${label}.plan`)
	assertEffectiveState(value.effective, `${label}.effective`)
	assert(
		value.effectiveVersion ===
			andinaPayConfigSignature(value.effective as AndinaPayEffectiveState),
		`${label}: la versión efectiva no coincide con su configuración.`,
	)
}

const reviewStatuses = ['met', 'not_met', 'incident']

function assertReview(
	value: unknown,
	label: string,
): asserts value is AndinaPayReview {
	assert(isCaseObject(value), `${label}: revisión inválida.`)
	const fields = [
		'reviewId',
		'kind',
		'requestedBy',
		'at',
		'verifierVersion',
		'dataVersion',
		'effectiveVersion',
		'effective',
		'conditions',
		'incidents',
		'revision',
	]
	assert(
		Object.keys(value).length === fields.length &&
			Object.keys(value).every((key) => fields.includes(key)),
		`${label}: revisión con campos desconocidos o incompletos.`,
	)
	assert(
		typeof value.reviewId === 'string' &&
			value.reviewId.trim().length > 0 &&
			value.reviewId.length <= 100 &&
			value.kind === 'automatic' &&
			value.requestedBy === 'student' &&
			typeof value.at === 'string' &&
			Number.isFinite(Date.parse(value.at)) &&
			typeof value.verifierVersion === 'string' &&
			value.verifierVersion.length > 0 &&
			value.verifierVersion.length <= 100 &&
			typeof value.dataVersion === 'string' &&
			value.dataVersion.length > 0 &&
			value.dataVersion.length <= 100 &&
			typeof value.effectiveVersion === 'string' &&
			value.effectiveVersion.length > 0 &&
			value.effectiveVersion.length <= 128 &&
			Number.isSafeInteger(value.revision) &&
			Number(value.revision) >= 1,
		`${label}: datos de revisión inválidos.`,
	)
	const definitions = andinaPayReviewConditions(value.verifierVersion)
	assert(definitions, `${label}: versión de revisión no admitida.`)
	assertEffectiveState(value.effective, `${label}.effective`)
	assert(
		value.effectiveVersion ===
			andinaPayConfigSignature(value.effective as AndinaPayEffectiveState),
		`${label}: la identificación de la configuración revisada no coincide.`,
	)
	assert(
		Array.isArray(value.conditions) &&
			value.conditions.length === definitions.length &&
			value.conditions.every(
				(entry, index) =>
					isCaseObject(entry) &&
					Object.keys(entry).length === 3 &&
					entry.conditionId === definitions[index]?.id &&
					typeof entry.status === 'string' &&
					reviewStatuses.includes(entry.status) &&
					typeof entry.summary === 'string' &&
					entry.summary.length > 0 &&
					entry.summary.length <= 500,
			),
		`${label}: resultados de condición inválidos.`,
	)
	assert(
		Array.isArray(value.incidents) &&
			value.incidents.length <= definitions.length &&
			value.incidents.every(
				(entry) => typeof entry === 'string' && entry.length <= 500,
			),
		`${label}: incidencias de revisión inválidas.`,
	)
}

function assertAidRecord(
	value: unknown,
	label: string,
): asserts value is AndinaPayAidRecord {
	assert(isCaseObject(value), `${label}: registro de ayuda inválido.`)
	assert(
		typeof value.aidId === 'string' &&
			value.aidId.trim().length > 0 &&
			value.aidId.length <= 100 &&
			typeof value.version === 'string' &&
			value.version.length > 0 &&
			value.version.length <= 100 &&
			typeof value.level === 'string' &&
			aidLevels.includes(value.level) &&
			typeof value.title === 'string' &&
			value.title.length <= 300 &&
			typeof value.criterion === 'string' &&
			value.criterion.length <= 300 &&
			typeof value.context === 'string' &&
			value.context.length <= 200 &&
			typeof value.text === 'string' &&
			value.text.length <= 10_000 &&
			typeof value.offeredAt === 'string' &&
			Number.isFinite(Date.parse(value.offeredAt)) &&
			(value.requestedAt === null ||
				(typeof value.requestedAt === 'string' &&
					Number.isFinite(Date.parse(value.requestedAt)))) &&
			(value.shownAt === null ||
				(typeof value.shownAt === 'string' &&
					Number.isFinite(Date.parse(value.shownAt)))) &&
			typeof value.effectiveVersion === 'string' &&
			value.effectiveVersion.length <= 128,
		`${label}: ayuda con datos inválidos.`,
	)
}

/** Validate the closed simulation state before passing it to cryptographic code. */
export function assertAndinaPayState(
	value: unknown,
): asserts value is AndinaPayState {
	assert(isCaseObject(value), 'La configuración debe ser un objeto.')
	const fields = Object.keys(restoreAndinaPayState(undefined))
	if (Object.hasOwn(value, 'serviceEnvironment'))
		fields.push('serviceEnvironment')
	assert(
		Object.keys(value).length === fields.length &&
			Object.keys(value).every((key) => fields.includes(key)),
		'Configuración con campos desconocidos o incompletos.',
	)
	assert(
		['AP-H1', 'AP-H2', 'AP-H3'].includes(String(value.headRevision)),
		'Revisión del repositorio inválida.',
	)
	assert(
		isCaseObject(value.index) &&
			Object.keys(value.index).sort().join(',') === 'R01,R02,R03',
		'Índice inválido.',
	)
	for (const record of ['R01', 'R02', 'R03'] as const) {
		const reference = value.index[record]
		assert(
			isCaseObject(reference) &&
				Object.keys(reference).sort().join(',') === 'keyId,version' &&
				knownKey(reference.keyId) &&
				Number.isInteger(reference.version) &&
				envelopeFor(record, reference.keyId, Number(reference.version)),
			'Referencia de registro desconocida.',
		)
	}
	assert(
		value.staged === null || isCaseObject(value.staged),
		'Migración preparada inválida.',
	)
	if (isCaseObject(value.staged))
		for (const [record, ref] of Object.entries(value.staged))
			assert(
				['R01', 'R02'].includes(record) &&
					isCaseObject(ref) &&
					ref.keyId === 'recovery-v2' &&
					ref.version === 2 &&
					Object.keys(ref).length === 2,
				'Registro preparado inválido.',
			)
	assert(
		Array.isArray(value.stagedKeys) &&
			value.stagedKeys.length <= 3 &&
			value.stagedKeys.every(knownKey),
		'Claves preparadas inválidas.',
	)
	assert(
		value.keySource === null ||
			['restricted-key-service', 'restricted-runtime-file'].includes(
				String(value.keySource),
			),
		'Fuente de claves inválida.',
	)
	assert(
		knownKey(value.writerKey) && knownKey(value.appPaymentsKey),
		'Referencia operativa inválida.',
	)
	assert(
		Array.isArray(value.retiredKeys) &&
			value.retiredKeys.length <= 3 &&
			value.retiredKeys.every(knownKey),
		'Claves retiradas inválidas.',
	)
	assert(
		isCaseObject(value.prevention) &&
			Object.keys(value.prevention).length === 2 &&
			['head-only', 'history-and-new-diff'].includes(
				String(value.prevention.scope),
			) &&
			['silent-bypass', 'review-required'].includes(
				String(value.prevention.exceptionPolicy),
			),
		'Política preventiva inválida.',
	)
	assert(
		strings(value.evidence, 100, 200) &&
			value.evidence.every((ref) => ANDINAPAY_EVIDENCE.includes(ref)) &&
			new Set(value.evidence).size === value.evidence.length,
		'Referencias de evidencia desconocidas o duplicadas.',
	)
	assert(
		value.sealedDiagnosis === null ||
			(typeof value.sealedDiagnosis === 'string' &&
				value.sealedDiagnosis.length <= 5000),
		'Diagnóstico inválido.',
	)
	assert(
		typeof value.artifactSubmitted === 'boolean' &&
			typeof value.reportSubmitted === 'boolean',
		'Estado de entrega inválido.',
	)
	assert(
		['running', 'stopped'].includes(String(value.serviceStatus)) &&
			knownKey(value.serviceKey),
		'Estado del servicio inválido.',
	)
	assert(
		isAndinaPayEnvironment(value.environment),
		'Configuración de entorno inválida.',
	)
	assert(
		typeof value.serviceToken === 'string' && value.serviceToken.length <= 500,
		'Token del servicio inválido.',
	)
	assertServiceEnvironment(value, 'Estado del servicio')
	assert(
		Array.isArray(value.checks) &&
			value.checks.length <= ANDINAPAY_CHECKS.length &&
			value.checks.every(
				(entry) =>
					isCaseObject(entry) &&
					Object.keys(entry).length === 2 &&
					(ANDINAPAY_CHECKS as readonly unknown[]).includes(entry.checkId) &&
					typeof entry.passed === 'boolean',
			) &&
			new Set(value.checks.map((entry) => entry.checkId)).size ===
				value.checks.length,
		'Pruebas heredadas inválidas.',
	)
	assert(
		Array.isArray(value.observations) && value.observations.length <= 300,
		'Observaciones del expediente inválidas.',
	)
	value.observations.forEach((observation, index) => {
		assertObservation(observation, `state.observations[${index}]`)
	})
	assert(
		value.observations.every(
			(observation, index) => observation.revision === index + 1,
		),
		'Las observaciones deben conservar su orden de ejecución.',
	)
	assert(
		Array.isArray(value.reviews) &&
			value.reviews.length <= ANDINAPAY_REVIEW_LIMIT,
		'Revisiones de la intervención inválidas.',
	)
	value.reviews.forEach((review, index) => {
		assertReview(review, `state.reviews[${index}]`)
	})
	assert(
		value.reviews.every((review, index) => review.revision === index + 1),
		'Las revisiones deben conservar su orden de ejecución.',
	)
	assert(strings(value.audit, 5000, 500), 'Historial de operaciones inválido.')
}

export function parseAndinaPaySnapshot(value: unknown): AndinaPayCaseSnapshot {
	assert(isCaseObject(value), 'Falta el expediente completo.')
	assert(
		Object.keys(value).every((key) =>
			[
				'schemaVersion',
				'versions',
				'state',
				'work',
				'noticeRead',
				'revision',
				'storageError',
				'artifacts',
			].includes(key),
		),
		'Expediente con campos desconocidos.',
	)
	const stateValue = restoreAndinaPayState(
		isCaseObject(value.state) ? value.state : undefined,
	)
	assertAndinaPayState(stateValue)
	assert(isCaseObject(value.work), 'Faltan los productos del expediente.')
	const allowedWorkKeys = Object.keys(emptyAndinaPayWork())
	assert(
		Object.keys(value.work).every((key) => allowedWorkKeys.includes(key)),
		'Productos con campos desconocidos.',
	)
	const rawWork = value.work as unknown as Partial<AndinaPayCaseWork>
	const work: AndinaPayCaseWork = {
		...emptyAndinaPayWork(),
		...rawWork,
		environment: {
			...emptyAndinaPayWork().environment,
			...(isCaseObject(rawWork.environment) ? rawWork.environment : {}),
		},
	}
	for (const key of [
		'diagnosisDraft',
		'currentConclusion',
		'decision',
		'interpretation',
		'reportDraft',
	] as const)
		assert(
			typeof work[key] === 'string' && work[key].length <= 5000,
			'Cada texto admite hasta 5000 caracteres.',
		)
	assert(
		typeof work.briefingAcknowledged === 'boolean' &&
			typeof work.interventionReady === 'boolean',
		'Estado de preparación inválido.',
	)
	assertCaseDeliverables(work.deliverableDrafts, 'deliverableDrafts')
	assertCaseDeliverables(work.deliverables, 'deliverables')
	const environmentNames = new Set(
		ANDINAPAY_ENV_VARIABLES.map((variable) => variable.name),
	)
	assert(
		isCaseObject(work.environment) &&
			Object.entries(work.environment).every(
				([name, value]) =>
					environmentNames.has(name) &&
					typeof value === 'string' &&
					value.length <= 500,
			),
		'Variables de entorno inválidas.',
	)
	assert(
		strings(work.diagnosisEvidence, 100, 200) &&
			work.diagnosisEvidence.every((ref) => ANDINAPAY_EVIDENCE.includes(ref)),
		'Citas del diagnóstico inválidas.',
	)
	assert(
		isCaseObject(work.expected) &&
			Object.keys(work.expected).length <= 10 &&
			Object.entries(work.expected).every(
				([, text]) => typeof text === 'string' && text.length <= 5000,
			),
		'Predicciones heredadas inválidas.',
	)
	assert(
		work.testPlan === null ||
			(isCaseObject(work.testPlan) &&
				(() => {
					assertPlanSnapshot(work.testPlan, 'work.testPlan')
					assert(
						typeof (work.testPlan as AndinaPayTestPlan).updatedAt ===
							'string' &&
							Number.isFinite(
								Date.parse((work.testPlan as AndinaPayTestPlan).updatedAt),
							),
						'Plan de comprobación sin fecha válida.',
					)
					return true
				})()),
		'Plan de comprobación inválido.',
	)
	assert(
		Array.isArray(work.aids) && work.aids.length <= 500,
		'Registro de ayudas inválido.',
	)
	work.aids.forEach((aid, index) => {
		assertAidRecord(aid, `work.aids[${index}]`)
	})
	assert(
		Array.isArray(work.testHistory) && work.testHistory.length <= 300,
		'Se admiten hasta 300 ejecuciones conservadas por expediente.',
	)
	work.testHistory.forEach((test, index) => {
		if (isCaseObject(test) && 'instrumentId' in test) {
			assertObservation(test, `work.testHistory[${index}]`)
			return
		}
		assert(
			isCaseObject(test) &&
				Object.keys(test).every((key) =>
					[
						'checkId',
						'expected',
						'passed',
						'revision',
						'at',
						'state',
						'replayedPassed',
					].includes(key),
				) &&
				(ANDINAPAY_CHECKS as readonly unknown[]).includes(test.checkId) &&
				typeof test.expected === 'string' &&
				test.expected.length <= 5000 &&
				typeof test.passed === 'boolean' &&
				Number.isSafeInteger(test.revision) &&
				Number(test.revision) >= 0 &&
				typeof test.at === 'string' &&
				Number.isFinite(Date.parse(test.at)),
			'Ejecución de prueba heredada inválida.',
		)
		if (test.state !== undefined) {
			const legacyState = restoreAndinaPayState(
				isCaseObject(test.state) ? test.state : undefined,
			)
			assertAndinaPayState(legacyState)
		}
	})
	assert(
		typeof value.noticeRead === 'boolean' &&
			Number.isSafeInteger(value.revision) &&
			Number(value.revision) >= 0 &&
			(value.storageError === null || typeof value.storageError === 'string'),
		'Metadatos del expediente inválidos.',
	)
	if (value.schemaVersion !== undefined)
		assert(
			value.schemaVersion === 1 || value.schemaVersion === 2,
			'Versión de expediente desconocida.',
		)
	assert(
		new TextEncoder().encode(JSON.stringify(value)).length <= 1_500_000,
		'El expediente supera 1,5 MB. Exporta la copia local y registra una incidencia.',
	)
	// Structured technical snapshots and server feedback are always rebuilt below.
	return JSON.parse(
		JSON.stringify({ ...value, state: stateValue, work }),
	) as AndinaPayCaseSnapshot
}

function configuration(state: AndinaPayState) {
	return {
		...state,
		sealedDiagnosis: null,
		artifactSubmitted: false,
		reportSubmitted: false,
	}
}

function mergeAids(
	previous: readonly AndinaPayAidRecord[],
	candidate: readonly AndinaPayAidRecord[],
): AndinaPayAidRecord[] {
	const byKey = new Map<string, AndinaPayAidRecord>()
	for (const aid of previous) {
		byKey.set(`${aid.aidId}:${aid.version}:${aid.offeredAt}`, aid)
	}
	for (const aid of candidate) {
		const key = `${aid.aidId}:${aid.version}:${aid.offeredAt}`
		const existing = byKey.get(key)
		if (!existing) {
			byKey.set(key, aid)
			continue
		}
		// A later snapshot may convert an offer into a shown exposure. Never
		// erase a previous showing timestamp.
		byKey.set(key, {
			...existing,
			...aid,
			requestedAt: aid.requestedAt ?? existing.requestedAt,
			shownAt: aid.shownAt ?? existing.shownAt,
			text: aid.shownAt !== null || aid.text.trim() ? aid.text : existing.text,
		})
	}
	return [...byKey.values()]
}

function presentationVersions(): AndinaPayPresentationVersions {
	return { ...ANDINAPAY_CASE_VERSIONS }
}

async function validateReviewResults(
	reviews: readonly AndinaPayReview[],
): Promise<void> {
	for (const review of reviews) {
		assert(
			review.dataVersion === ANDINAPAY_CASE_VERSIONS.fixtures,
			'La revisión usa una versión de verificador o datos no admitida.',
		)
		const replay = await replayAndinaPayReview(review)
		assert(
			computeAttemptContentHash({
				conditions: replay.conditions,
				incidents: replay.incidents,
			}) ===
				computeAttemptContentHash({
					conditions: review.conditions,
					incidents: review.incidents,
				}),
			'Los resultados de la revisión no coinciden con la configuración registrada.',
		)
	}
}

/** Normalize confirmations on the server; text quality remains a human judgment. */
export async function prepareAndinaPaySnapshot(input: {
	readonly snapshot: unknown
	readonly previous?: AndinaPayCaseSnapshot
	readonly checkpoint: CaseCheckpoint
	readonly serverRevision: number
	readonly storedAt: string
	readonly legacyDiagnosis?: string
}): Promise<{
	snapshot: AndinaPayCaseSnapshot
	report: ExerciseReport | null
}> {
	const candidate = parseAndinaPaySnapshot(input.snapshot)
	await validateReviewResults(candidate.state.reviews)
	const previous = input.previous
	// Older rows predate newer fields; backfill them before comparing so a
	// historical delivery remains readable and resubmittable.
	const previousState: AndinaPayState | null = previous
		? restoreAndinaPayState(previous.state)
		: null
	const storedDiagnosis =
		previousState?.sealedDiagnosis ?? input.legacyDiagnosis ?? null
	let state: AndinaPayState = {
		...candidate.state,
		sealedDiagnosis: storedDiagnosis,
		artifactSubmitted: previousState?.artifactSubmitted ?? false,
		reportSubmitted: previousState?.reportSubmitted ?? false,
	}
	let work: AndinaPayCaseWork = {
		...candidate.work,
		diagnosisEvidence: previous?.work.diagnosisEvidence ?? [],
		submittedAt: previous?.work.submittedAt ?? null,
		reportAt: previous?.work.reportAt ?? null,
		delivery: previous?.work.delivery ?? null,
		deliveryHash: previous?.work.deliveryHash ?? null,
		aids: mergeAids(previous?.work.aids ?? [], candidate.work.aids),
		deliverables: {
			diagnosis: previous?.work.deliverables.diagnosis ?? null,
			decision: previous?.work.deliverables.decision ?? null,
			interpretation: previous?.work.deliverables.interpretation ?? null,
			report: previous?.work.deliverables.report ?? null,
		},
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
			selectionText(selection) === text.trim(),
			`La preparación de ${kind} no coincide con el texto presentado.`,
		)
	}
	let report: ExerciseReport | null = null
	if (!previousState?.artifactSubmitted) {
		work = {
			...work,
			testHistory: candidate.state.observations,
			review: work.review === null ? null : await verifyAndinaPay(state),
		}
	}
	if (
		previous &&
		previousState?.artifactSubmitted &&
		!previousState.reportSubmitted
	) {
		// Historical attempts frozen at the former technical checkpoint keep
		// their old immutability contract; only the pending final report can be
		// added, and its stored bytes are never rewritten.
		assert(
			computeAttemptContentHash(configuration(candidate.state)) ===
				computeAttemptContentHash(configuration(previousState)),
			'La entrega técnica histórica está congelada.',
		)
		for (const field of [
			'decision',
			'expected',
			'interpretation',
			'testHistory',
		] as const)
			assert(
				computeAttemptContentHash(candidate.work[field]) ===
					computeAttemptContentHash(previous.work[field]),
				'No se pueden sustituir productos de la entrega técnica histórica.',
			)
		state = previousState
		work = {
			...previous.work,
			aids: mergeAids(previous.work.aids, candidate.work.aids),
			reportDraft: candidate.work.reportDraft,
			deliverableDrafts: {
				...previous.work.deliverableDrafts,
				report: candidate.work.deliverableDrafts.report,
			},
		}
	}
	if (input.checkpoint === 'diagnosis') {
		const selection = work.deliverableDrafts.diagnosis
		assert(
			candidate.noticeRead &&
				(selection
					? diagnosisSelectionReady(selection)
					: work.diagnosisDraft.trim()),
			'Consulta el aviso y selecciona al menos una nota o indica que no usarás notas.',
		)
		state = { ...state, sealedDiagnosis: work.diagnosisDraft.trim() }
		work = {
			...work,
			diagnosisDraft: work.diagnosisDraft.trim(),
			diagnosisEvidence: [...state.evidence],
			deliverables: {
				...work.deliverables,
				diagnosis:
					work.deliverables.diagnosis ??
					work.deliverableDrafts.diagnosis ??
					null,
			},
		}
	}
	if (input.checkpoint === 'technical') {
		// Preview/preparation checkpoint: it records the current work without
		// freezing configuration, observations or explanation.
		state = {
			...state,
			artifactSubmitted: previousState?.artifactSubmitted ?? false,
			reportSubmitted: previousState?.reportSubmitted ?? false,
		}
		work = {
			...work,
			testHistory: state.observations,
		}
	}
	if (input.checkpoint === 'report') {
		if (previousState?.artifactSubmitted && !previousState.reportSubmitted) {
			// Legacy report after a historical frozen technical delivery.
			assert(
				work.reportDraft.trim(),
				'Primero entrega la versión técnica histórica y después el informe.',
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
		} else {
			// Single final closure: the student presents the set only after
			// previewing it. The diagnosis is a single editable product; its
			// latest revision is captured here without requiring an earlier seal.
			const finalDiagnosis =
				work.diagnosisDraft.trim() ||
				(work.deliverables.diagnosis
					? selectionText(work.deliverables.diagnosis).trim()
					: '') ||
				(work.deliverableDrafts.diagnosis
					? selectionText(work.deliverableDrafts.diagnosis).trim()
					: '') ||
				(work.currentConclusion.trim() || storedDiagnosis || '').trim()
			const finalText =
				work.reportDraft.trim() || work.interpretation.trim() || finalDiagnosis
			assert(
				finalText,
				'La entrega necesita una explicación final o una declaración de lo conseguido y lo pendiente.',
			)
			const currentConclusion = finalDiagnosis || finalText
			report = await verifyAndinaPay(state)
			const observationReplays: AndinaPayObservationReplay[] = []
			for (const observation of state.observations) {
				const replay = await replayAndinaPayObservation(observation)
				observationReplays.push({
					observationId: observation.observationId,
					outcome: replay.outcome,
					result: replay.result,
					matchesOriginal:
						replay.outcome === observation.outcome &&
						replay.result === observation.result,
				})
			}
			state = {
				...state,
				sealedDiagnosis: finalDiagnosis,
				artifactSubmitted: true,
				reportSubmitted: true,
			}
			const delivery: AndinaPayTechnicalDelivery = {
				revision: input.serverRevision,
				state,
				decision: work.decision,
				currentConclusion,
				plan: work.testPlan,
				interpretation: work.interpretation,
				report: finalText,
				review: report,
				tests: state.observations,
				observationReplays,
				aids: work.aids,
				versions: presentationVersions(),
				presentedAt: input.storedAt,
				expected: work.expected,
			}
			work = {
				...work,
				diagnosisDraft: finalDiagnosis,
				diagnosisEvidence: [...state.evidence],
				reportDraft: finalText,
				currentConclusion,
				testHistory: state.observations,
				review: report,
				submittedAt: input.storedAt,
				reportAt: input.storedAt,
				delivery,
				deliveryHash: computeAttemptContentHash(delivery),
				deliverables: {
					...work.deliverables,
					diagnosis:
						work.deliverableDrafts.diagnosis ??
						work.deliverables.diagnosis ??
						null,
					decision:
						work.deliverables.decision ??
						work.deliverableDrafts.decision ??
						null,
					interpretation:
						work.deliverables.interpretation ??
						work.deliverableDrafts.interpretation ??
						null,
					report:
						work.deliverables.report ?? work.deliverableDrafts.report ?? null,
				},
			}
		}
	}
	return {
		snapshot: {
			schemaVersion: 2,
			versions: presentationVersions(),
			state,
			work,
			noticeRead: candidate.noticeRead,
			revision: input.serverRevision,
			storageError: null,
			artifacts: state.evidence.map((reference) => {
				const revision = revisionById(
					reference as Parameters<typeof revisionById>[0],
				)
				const file = ANDINAPAY_ARTIFACTS.find(
					(entry) => entry.path === reference,
				)
				const envelopeRef = /^(R0[1-4])\/(K1|K2|KI)\/v(\d+)$/.exec(reference)
				const aliases = {
					K1: 'legacy-demo',
					K2: 'recovery-v2',
					KI: 'archive-independent',
				} as const
				const content =
					revision ??
					file ??
					(envelopeRef
						? envelopeFor(
								envelopeRef[1] as 'R01' | 'R02' | 'R03' | 'R04',
								aliases[envelopeRef[2] as keyof typeof aliases],
								Number(envelopeRef[3]),
							)
						: null)
				assert(content, 'No se pudo recuperar el contenido de una referencia.')
				return {
					reference,
					version: revision?.hash ?? ANDINAPAY_CASE_VERSIONS.fixtures,
					contentHash: computeAttemptContentHash(content),
					content,
				}
			}),
		},
		report,
	}
}
