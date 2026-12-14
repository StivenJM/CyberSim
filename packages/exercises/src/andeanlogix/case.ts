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
	AL_OPERATION_METHOD,
	AL_OPERATION_PATH,
	AL_OPERATION_TARGET,
	AL_VERIFIER_VERSION,
	type AlAction,
	type AlActor,
	type AlBusinessState,
	type AlConfig,
	type AlDecision,
	type AlMethod,
	type AlNetwork,
	type AlRequest,
	type AlState,
	alBusiness,
	alChangedFields,
	createAndeanLogixState,
	dispatchAndeanLogix,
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

export interface AlCaseState {
	readonly noticeRead: boolean
	readonly noticeShown: boolean
	readonly executions: readonly AlExecution[]
	readonly draftRevision: AlRevision | null
	readonly savedRevision: AlRevision | null
	readonly appliedRevision: AlRevision
	readonly revisions: readonly AlRevision[]
	readonly sealedDiagnosis: string | null
	readonly artifactSubmitted: boolean
	readonly reportSubmitted: boolean
	readonly technicalFailure: string | null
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
		sealedDiagnosis: null,
		artifactSubmitted: false,
		reportSubmitted: false,
		technicalFailure: null,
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
	}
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
	return work
}

export function parseAndeanLogixSnapshot(value: unknown): AlCaseSnapshot {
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

/**
 * Server-side normalization for AndeanLogix.
 *
 * The browser sends a candidate snapshot; the server validates it, re-executes
 * every selected request against the applied revision on a clean fixture and
 * rebuilds the B/Q/C report. A declared technical delivery freezes the exact
 * revision and the selected executions.
 */
export function prepareAndeanLogixSnapshot(input: {
	readonly snapshot: unknown
	readonly previous?: AlCaseSnapshot
	readonly checkpoint: CaseCheckpoint
	readonly serverRevision: number
	readonly storedAt: string
	readonly legacyDiagnosis?: string
}): {
	readonly snapshot: AlCaseSnapshot
	readonly report: ExerciseReport | null
} {
	const candidate = parseAndeanLogixSnapshot(input.snapshot)
	const previous = input.previous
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
					work.deliverables.decision ?? work.deliverableDrafts.decision ?? null,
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

/** Kept for adapters and the backend that need the closed identifiers. */
export const AL_OPERATION_IDS = AL_ADMIN_ACTIONS
