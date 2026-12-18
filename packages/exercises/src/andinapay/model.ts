import { computeAttemptContentHash } from '@cybersim/scenario-contract'
import {
	applied,
	buildReport,
	type CheckResult,
	type ExerciseReport,
	type OperationResult,
	reject,
} from '../core.js'
import {
	ANDINAPAY_CARD_EXPORT_PATH,
	ANDINAPAY_EXPORTED_CARD_ROWS,
	ANDINAPAY_LEGACY_SAMPLE_PATH,
} from './card-export.js'
import { decryptEnvelope } from './crypto.js'
import {
	ANDINAPAY_KEYS,
	ANDINAPAY_LEGACY_PLAINTEXT,
	ANDINAPAY_PLAINTEXT,
	ANDINAPAY_RECORD_ROWS,
	type AndinaPayKeyId,
	type AndinaPayRecordId,
	andinaPayRecordLabel,
	envelopeFor,
} from './fixtures.js'
import {
	ANDINAPAY_ENV_VARIABLES,
	ANDINAPAY_LEAKED_TOKEN,
} from './repository.js'

export type IndexedRecord = 'R01' | 'R02' | 'R03'

export interface RecordRef {
	readonly keyId: AndinaPayKeyId
	readonly version: number
}

export const ANDINAPAY_CASE_VERSIONS = {
	task: 'cybersim-2.0-andinapay',
	form: 'A',
	fixtures: 'andinapay-fixtures-3',
	engine: 'ecs-1',
	verifier: 'andinapay-verifier-3',
	rubric: 'andinapay-rubric-1',
	aids: 'andinapay-aids-1',
	batteryId: 'andinapay-server-bqc-3',
	instruments: 'andinapay-instruments-2',
	review: 'andinapay-review-4',
} as const

export const ANDINAPAY_REVIEW_LIMIT = 100

/**
 * Conditions of the automatic intervention review. They are deliberately
 * limited to the technical requirements of the intervention and do not expose
 * the internal teacher battery.
 */
export const ANDINAPAY_REVIEW_CONDITIONS = [
	{
		id: 'api_running',
		statement: 'La API de AndinaPay está en ejecución',
	},
	{
		id: 'service_credential',
		statement: 'El servicio ya no utiliza la credencial expuesta',
	},
	{
		id: 'saved_configuration',
		statement: 'El servicio usa las variables guardadas',
	},
] as const

const LEGACY_REVIEW_VERSION = 'andinapay-review-1'
const PREVIOUS_REVIEW_VERSIONS = ['andinapay-review-2', 'andinapay-review-3']
const PREVIOUS_REVIEW_CONDITIONS = [
	{
		id: 'api_running',
		statement: 'La API de AndinaPay está en ejecución',
	},
	{
		id: 'service_credential',
		statement: 'El servicio ya no utiliza la credencial expuesta',
	},
	{
		id: 'saved_configuration',
		statement: 'El servicio utiliza la configuración guardada',
	},
] as const
const LEGACY_REVIEW_CONDITIONS = [
	...PREVIOUS_REVIEW_CONDITIONS,
	{
		id: 'usual_queries',
		statement: 'Las consultas habituales siguen funcionando',
	},
] as const

export type AndinaPayReviewConditionId =
	(typeof LEGACY_REVIEW_CONDITIONS)[number]['id']

export function andinaPayReviewConditions(version: string) {
	if (version === ANDINAPAY_CASE_VERSIONS.review)
		return ANDINAPAY_REVIEW_CONDITIONS
	if (PREVIOUS_REVIEW_VERSIONS.includes(version))
		return PREVIOUS_REVIEW_CONDITIONS
	if (version === LEGACY_REVIEW_VERSION) return LEGACY_REVIEW_CONDITIONS
	return undefined
}

export type AndinaPayReviewConditionStatus = 'met' | 'not_met' | 'incident'

export interface AndinaPayReviewConditionResult {
	readonly conditionId: AndinaPayReviewConditionId
	readonly status: AndinaPayReviewConditionStatus
	readonly summary: string
}

export interface AndinaPayReview {
	readonly reviewId: string
	readonly kind: 'automatic'
	readonly requestedBy: 'student'
	readonly at: string
	readonly verifierVersion: string
	readonly dataVersion: string
	readonly effectiveVersion: string
	readonly effective: AndinaPayEffectiveState
	readonly conditions: readonly AndinaPayReviewConditionResult[]
	readonly incidents: readonly string[]
	readonly revision: number
}

/** Effective configuration that an observation or the verifier can depend on. */
export interface AndinaPayEffectiveState {
	readonly headRevision: 'AP-H1' | 'AP-H2' | 'AP-H3'
	readonly index: Readonly<Record<IndexedRecord, RecordRef>>
	readonly staged: Readonly<Partial<Record<'R01' | 'R02', RecordRef>>> | null
	readonly stagedKeys: readonly AndinaPayKeyId[]
	readonly keySource:
		| 'restricted-key-service'
		| 'restricted-runtime-file'
		| null
	readonly writerKey: AndinaPayKeyId
	readonly appPaymentsKey: AndinaPayKeyId
	readonly retiredKeys: readonly AndinaPayKeyId[]
	readonly prevention: {
		readonly scope: 'head-only' | 'history-and-new-diff'
		readonly exceptionPolicy: 'silent-bypass' | 'review-required'
	}
	readonly environment: Readonly<Record<string, string>>
	readonly serviceEnvironment?: Readonly<Record<string, string>>
	readonly serviceStatus: 'running' | 'stopped'
	readonly serviceKey: AndinaPayKeyId
	readonly serviceToken: string
}

export interface AndinaPayPlanSnapshot {
	readonly planId: string
	readonly version: number
	readonly question: string
	readonly expectation: string
	readonly uncertainty: boolean
}

export type AndinaPayInstrumentId =
	| 'service_state'
	| 'read_record'
	| 'create_operation'
	| 'read_historical_copy'
	| 'check_current_copy'

export interface AndinaPayInstrumentDefinition {
	readonly id: AndinaPayInstrumentId
	readonly label: string
	readonly description: string
	readonly inputKind: 'none' | 'record'
	readonly targets?: readonly string[]
}

/** Neutral student instruments, separated from the server battery. */
export const ANDINAPAY_INSTRUMENTS: readonly AndinaPayInstrumentDefinition[] = [
	{
		id: 'service_state',
		label: 'Consultar estado del servicio',
		description:
			'Muestra si el servicio está disponible y si la configuración que usa coincide con la guardada.',
		inputKind: 'none',
	},
	{
		id: 'read_record',
		label: 'Consultar una tarjeta del correo',
		description:
			'Elige una de las tarjetas de muestra del correo y comprueba si el servicio de AndinaPay puede recuperar sus datos.',
		inputKind: 'record',
		targets: ['R01', 'R02', 'R03'],
	},
	{
		id: 'create_operation',
		label: 'Probar la escritura y lectura de una tarjeta',
		description:
			'Prueba la escritura y lectura de los datos de una tarjeta en una copia aislada. Esta comprobación no añade ni modifica tarjetas en el caso.',
		inputKind: 'none',
	},
	{
		id: 'read_historical_copy',
		label: 'Consultar una copia de los datos filtrados',
		description:
			'Intenta recuperar los datos de una tarjeta de la copia filtrada usando la clave expuesta.',
		inputKind: 'record',
		targets: ['R01', 'R02'],
	},
	{
		id: 'check_current_copy',
		label: 'Consultar una tarjeta actual con la clave expuesta',
		description:
			'Intenta recuperar los datos de la tarjeta que usa actualmente el servicio con la clave expuesta.',
		inputKind: 'record',
		targets: ['R01', 'R02'],
	},
]

export interface AndinaPayObservation {
	readonly observationId: string
	readonly instrumentId: AndinaPayInstrumentId
	readonly instrumentVersion: string
	readonly input: Readonly<Record<string, string>>
	readonly outcome: 'completed' | 'instrument_failure'
	readonly result: string
	readonly summary: string
	readonly at: string
	readonly revision: number
	readonly effectiveVersion: string
	readonly effective: AndinaPayEffectiveState
	readonly plan: AndinaPayPlanSnapshot | null
}

export interface AndinaPayState {
	readonly headRevision: 'AP-H1' | 'AP-H2' | 'AP-H3'
	readonly index: Readonly<Record<IndexedRecord, RecordRef>>
	readonly staged: Readonly<Partial<Record<'R01' | 'R02', RecordRef>>> | null
	readonly stagedKeys: readonly AndinaPayKeyId[]
	readonly keySource:
		| 'restricted-key-service'
		| 'restricted-runtime-file'
		| null
	readonly writerKey: AndinaPayKeyId
	readonly appPaymentsKey: AndinaPayKeyId
	readonly retiredKeys: readonly AndinaPayKeyId[]
	readonly prevention: {
		readonly scope: 'head-only' | 'history-and-new-diff'
		readonly exceptionPolicy: 'silent-bypass' | 'review-required'
	}
	readonly evidence: readonly string[]
	readonly sealedDiagnosis: string | null
	/** Legacy check results from older attempts; new observations keep their own record. */
	readonly checks: readonly {
		readonly checkId: string
		readonly passed: boolean
	}[]
	readonly observations: readonly AndinaPayObservation[]
	readonly reviews: readonly AndinaPayReview[]
	readonly artifactSubmitted: boolean
	readonly reportSubmitted: boolean
	readonly environment: Readonly<Record<string, string>>
	readonly serviceEnvironment?: Readonly<Record<string, string>>
	readonly serviceStatus: 'running' | 'stopped'
	readonly serviceKey: AndinaPayKeyId
	readonly serviceToken: string
	readonly audit: readonly string[]
}

/** Internal verifier identifiers. They are never the student instrument menu. */
export const ANDINAPAY_CHECKS = [
	'B1',
	'B2',
	'Q1',
	'C1',
	'C2',
	'C3',
	'C4',
	'C5',
] as const

export type AndinaPayCheckId = (typeof ANDINAPAY_CHECKS)[number]

export function createAndinaPayState(): AndinaPayState {
	const environment = Object.fromEntries(
		ANDINAPAY_ENV_VARIABLES.map(({ name, value }) => [name, value]),
	)
	return {
		headRevision: 'AP-H3',
		index: {
			R01: { keyId: 'legacy-demo', version: 1 },
			R02: { keyId: 'legacy-demo', version: 1 },
			R03: { keyId: 'archive-independent', version: 1 },
		},
		staged: null,
		stagedKeys: [],
		keySource: null,
		writerKey: 'legacy-demo',
		appPaymentsKey: 'legacy-demo',
		retiredKeys: [],
		prevention: { scope: 'head-only', exceptionPolicy: 'silent-bypass' },
		evidence: [],
		sealedDiagnosis: null,
		checks: [],
		observations: [],
		reviews: [],
		artifactSubmitted: false,
		reportSubmitted: false,
		environment,
		serviceEnvironment: { ...environment },
		serviceStatus: 'running',
		serviceKey: 'legacy-demo',
		serviceToken: ANDINAPAY_LEAKED_TOKEN,
		audit: [],
	}
}

export function restoreAndinaPayState(
	state: Partial<AndinaPayState> | null | undefined,
): AndinaPayState {
	// Older attempts recorded only the active token. A restart can capture the
	// full environment, but saved values cannot stand in for previously loaded ones.
	const { serviceEnvironment: _serviceEnvironment, ...defaults } =
		createAndinaPayState()
	return { ...defaults, ...state }
}

/** Token que la API carga al iniciar: vacío significa configuración incompleta. */
export function appliedToken(
	state: Pick<AndinaPayState, 'environment'>,
): string {
	return (state.environment.SETTLEMENT_ARCHIVE_TOKEN ?? '').trim()
}

export function andinaPayServiceEnvironmentMatches(
	state: Pick<AndinaPayEffectiveState, 'environment' | 'serviceEnvironment'>,
): boolean | undefined {
	const loaded = state.serviceEnvironment
	if (!loaded) return undefined
	return ANDINAPAY_ENV_VARIABLES.every(
		({ name }) => loaded[name] === state.environment[name],
	)
}

export function andinaPayEffectiveState(
	state: AndinaPayState,
): AndinaPayEffectiveState {
	return {
		headRevision: state.headRevision,
		index: state.index,
		staged: state.staged,
		stagedKeys: state.stagedKeys,
		keySource: state.keySource,
		writerKey: state.writerKey,
		appPaymentsKey: state.appPaymentsKey,
		retiredKeys: state.retiredKeys,
		prevention: state.prevention,
		environment: state.environment,
		...(state.serviceEnvironment && {
			serviceEnvironment: state.serviceEnvironment,
		}),
		serviceStatus: state.serviceStatus,
		serviceKey: state.serviceKey,
		serviceToken: state.serviceToken,
	}
}

/**
 * Canonical signature of the effective configuration that can change an
 * observation's result. Narrative text, notes and plans are intentionally
 * excluded: editing them does not invalidate technical results.
 */
export function andinaPayConfigSignature(
	state: AndinaPayState | AndinaPayEffectiveState,
): string {
	const hash = computeAttemptContentHash({
		headRevision: state.headRevision,
		environment: state.environment,
		...(state.serviceEnvironment && {
			serviceEnvironment: state.serviceEnvironment,
		}),
		serviceStatus: state.serviceStatus,
		serviceKey: state.serviceKey,
		serviceToken: state.serviceToken,
		index: state.index,
		staged: state.staged,
		stagedKeys: state.stagedKeys,
		keySource: state.keySource,
		writerKey: state.writerKey,
		appPaymentsKey: state.appPaymentsKey,
		retiredKeys: state.retiredKeys,
		prevention: state.prevention,
	})
	return hash.replace('sha256:', '').slice(0, 8)
}

export function isAndinaPayObservationCurrent(
	observation: AndinaPayObservation,
	state: AndinaPayState,
): boolean {
	return (
		observation.instrumentVersion === ANDINAPAY_CASE_VERSIONS.instruments &&
		observation.effectiveVersion === andinaPayConfigSignature(state)
	)
}

export function isAndinaPayReviewCurrent(
	review: AndinaPayReview,
	state: AndinaPayState | AndinaPayEffectiveState,
): boolean {
	return (
		review.verifierVersion === ANDINAPAY_CASE_VERSIONS.review &&
		review.dataVersion === ANDINAPAY_CASE_VERSIONS.fixtures &&
		review.effectiveVersion === andinaPayConfigSignature(state)
	)
}

function startService(state: AndinaPayState): OperationResult<AndinaPayState> {
	const token = appliedToken(state)
	if (!token) {
		return reject(
			'TOKEN_REQUIRED',
			'La API no inicia sin SETTLEMENT_ARCHIVE_TOKEN. Configura el token antes de iniciar el servicio.',
		)
	}
	// The service loads the saved environment and the key already published.
	return applied(
		{
			...state,
			serviceStatus: 'running',
			serviceKey: state.writerKey,
			serviceToken: token,
			serviceEnvironment: { ...state.environment },
		},
		'service:started',
		`service-token:${token === ANDINAPAY_LEAKED_TOKEN ? 'leaked' : 'rotated'}`,
	)
}

export type AndinaPayCommand =
	| { readonly kind: 'record_evidence'; readonly reference: string }
	| {
			readonly kind: 'submit_diagnosis'
			readonly text: string
			readonly withoutNotes?: boolean
	  }
	| { readonly kind: 'stage_key'; readonly keyId: string }
	| {
			readonly kind: 'save_environment'
			readonly environment: Readonly<Record<string, string>>
	  }
	| {
			readonly kind: 'set_key_source'
			readonly source: 'restricted-key-service' | 'restricted-runtime-file'
	  }
	| {
			readonly kind: 'rekey_records'
			readonly records: readonly ('R01' | 'R02')[]
	  }
	| { readonly kind: 'commit_recovery' }
	| { readonly kind: 'retire_key_early'; readonly keyId: string }
	| { readonly kind: 'restore_key_for_recovery'; readonly keyId: string }
	| {
			readonly kind: 'configure_prevention'
			readonly scope: 'head-only' | 'history-and-new-diff'
			readonly exceptionPolicy: 'silent-bypass' | 'review-required'
	  }
	| {
			readonly kind: 'run_check'
			readonly instrumentId?: string
			readonly checkId?: string
			readonly input?: Readonly<Record<string, string>>
			readonly plan?: AndinaPayPlanSnapshot | null
			readonly at?: string
			readonly observationId?: string
	  }
	| {
			readonly kind: 'save_test_plan'
			readonly question: string
			readonly expectation: string
			readonly uncertainty: boolean
	  }
	| {
			readonly kind: 'run_intervention_review'
			readonly at?: string
			readonly reviewId?: string
	  }
	| { readonly kind: 'start_service' }
	| { readonly kind: 'stop_service' }
	| { readonly kind: 'restart_service' }
	| { readonly kind: 'submit_artifact' }
	| { readonly kind: 'submit_report'; readonly text: string }
	| { readonly kind: 'submit_delivery'; readonly text: string }

const KNOWN_EVIDENCE = new Set<string>([
	'AP-H1',
	'AP-H2',
	'AP-H3',
	'logs/application.log',
	'logs/monitoring.txt',
	'keys/inventory.csv',
	'data/current-index.csv',
	ANDINAPAY_CARD_EXPORT_PATH,
	ANDINAPAY_LEGACY_SAMPLE_PATH,
	'recovery/policy.txt',
	'R01/K1/v1',
	'R02/K1/v1',
	'R03/KI/v1',
	'R04/K1/v1',
	'R01/K2/v2',
	'R02/K2/v2',
	'R04/K2/v2',
])

/** Stable list of references the student may cite as evidence. */
export const ANDINAPAY_EVIDENCE: readonly string[] = [...KNOWN_EVIDENCE]

export async function readRecord(
	state: AndinaPayState,
	record: IndexedRecord,
	legacy = false,
): Promise<{ ok: true; plaintext: string } | { ok: false; code: string }> {
	const reference = state.index[record]
	if (state.retiredKeys.includes(reference.keyId)) {
		return { ok: false, code: 'KEY_RETIRED' }
	}
	const envelope = envelopeFor(
		record,
		reference.keyId,
		reference.version,
		legacy,
	)
	if (!envelope) return { ok: false, code: 'EVIDENCE_NOT_FOUND' }
	const decision = await decryptEnvelope(
		envelope,
		ANDINAPAY_KEYS[reference.keyId],
	)
	return decision.ok
		? { ok: true, plaintext: decision.plaintext }
		: { ok: false, code: decision.code }
}

function runInstrumentDefinition(
	instrumentId: string | undefined,
): AndinaPayInstrumentDefinition | undefined {
	return ANDINAPAY_INSTRUMENTS.find((entry) => entry.id === instrumentId)
}

function validatePlanSnapshot(
	plan: AndinaPayPlanSnapshot | null | undefined,
): AndinaPayPlanSnapshot | null {
	if (plan === undefined || plan === null) return null
	if (
		typeof plan.planId !== 'string' ||
		!plan.planId.trim() ||
		plan.planId.length > 100 ||
		!Number.isSafeInteger(plan.version) ||
		plan.version < 1 ||
		typeof plan.question !== 'string' ||
		plan.question.length > 5000 ||
		typeof plan.expectation !== 'string' ||
		plan.expectation.length > 5000 ||
		typeof plan.uncertainty !== 'boolean'
	) {
		throw new Error('PLAN_INVALID')
	}
	return {
		planId: plan.planId,
		version: plan.version,
		question: plan.question,
		expectation: plan.expectation,
		uncertainty: plan.uncertainty,
	}
}

export interface AndinaPayInstrumentOutcome {
	readonly outcome: 'completed' | 'instrument_failure'
	readonly result: string
	readonly summary: string
}

export async function runAndinaPayInstrument(
	state: AndinaPayState,
	request: {
		readonly instrumentId: string
		readonly input?: Readonly<Record<string, string>>
		readonly instrumentVersion?: string
	},
): Promise<AndinaPayInstrumentOutcome> {
	const definition = runInstrumentDefinition(request.instrumentId)
	if (!definition) throw new Error('UNKNOWN_INSTRUMENT')
	const input = request.input ?? {}
	const target = input.target ?? ''
	const legacy = request.instrumentVersion === 'andinapay-instruments-1'
	if (
		request.instrumentVersion &&
		!legacy &&
		request.instrumentVersion !== ANDINAPAY_CASE_VERSIONS.instruments
	)
		throw new Error('UNKNOWN_INSTRUMENT_VERSION')
	const plaintext = legacy ? ANDINAPAY_LEGACY_PLAINTEXT : ANDINAPAY_PLAINTEXT
	const targetLabel = legacy ? target : andinaPayRecordLabel(target)
	if (definition.inputKind === 'record') {
		if (!definition.targets?.includes(target)) {
			throw new Error('INVALID_INSTRUMENT_INPUT')
		}
	}
	try {
		switch (definition.id) {
			case 'service_state': {
				if (state.serviceStatus === 'stopped') {
					return {
						outcome: 'completed',
						result: 'stopped',
						summary: 'El servicio está detenido.',
					}
				}
				const configured = appliedToken(state)
				const active = state.serviceToken.trim()
				if (!active) {
					return {
						outcome: 'completed',
						result: 'running_without_credential',
						summary:
							'El servicio está en ejecución pero no tiene una credencial activa.',
					}
				}
				if (active !== configured) {
					return {
						outcome: 'completed',
						result: 'running_pending_configuration',
						summary:
							'El servicio está en ejecución con una configuración anterior a la guardada.',
					}
				}
				if (active === ANDINAPAY_LEAKED_TOKEN) {
					return {
						outcome: 'completed',
						result: 'running_with_exposed_token',
						summary:
							'El servicio está en ejecución y usa la credencial publicada en el aviso.',
					}
				}
				return {
					outcome: 'completed',
					result: 'running_with_rotated_token',
					summary:
						'El servicio está en ejecución y no usa la credencial publicada en el aviso.',
				}
			}
			case 'read_record': {
				if (state.serviceStatus === 'stopped') {
					return {
						outcome: 'completed',
						result: 'service_unavailable',
						summary:
							'No se pudo realizar la lectura: el servicio está detenido.',
					}
				}
				const read = await readRecord(state, target as IndexedRecord, legacy)
				if (!read.ok) {
					return {
						outcome: 'completed',
						result: `read_rejected:${read.code}`,
						summary: `La aplicación rechazó la lectura (${read.code}).`,
					}
				}
				const expected = plaintext[target as IndexedRecord]
				return {
					outcome: 'completed',
					result: read.plaintext === expected ? 'read_ok' : 'read_mismatch',
					summary:
						read.plaintext === expected
							? legacy
								? `La aplicación devolvió el registro ${target}.`
								: `El servicio devolvió los datos de ${targetLabel}: tarjeta ${ANDINAPAY_RECORD_ROWS[target as IndexedRecord].cardNumber}, vencimiento ${ANDINAPAY_RECORD_ROWS[target as IndexedRecord].expiry}.`
							: `La lectura de ${targetLabel} no coincidió con el registro esperado.`,
				}
			}
			case 'create_operation': {
				if (state.serviceStatus === 'stopped') {
					return {
						outcome: 'completed',
						result: 'service_unavailable',
						summary:
							'No se pudo crear la operación: el servicio está detenido.',
					}
				}
				if (state.retiredKeys.includes(state.writerKey)) {
					return {
						outcome: 'completed',
						result: 'write_rejected:KEY_RETIRED',
						summary:
							'La aplicación rechazó la escritura porque la clave de escritura está retirada.',
					}
				}
				const version = state.writerKey === 'recovery-v2' ? 2 : 1
				const readBack = await decryptWith(
					'R04',
					state.writerKey,
					version,
					legacy,
				)
				return {
					outcome: 'completed',
					result: readBack === plaintext.R04 ? 'write_ok' : 'write_mismatch',
					summary:
						readBack === plaintext.R04
							? 'La operación nueva se creó y se releyó correctamente.'
							: 'La operación nueva no se pudo releer con el resultado esperado.',
				}
			}
			case 'read_historical_copy': {
				const copy = ANDINAPAY_EXPORTED_CARD_ROWS.find(
					(row) =>
						row.id === ANDINAPAY_RECORD_ROWS[target as AndinaPayRecordId].id,
				)
				const sealedCopy =
					!legacy && copy
						? await decryptEnvelope(
								copy.num_tarjeta,
								ANDINAPAY_KEYS['legacy-demo'],
							)
						: null
				const historical = legacy
					? await decryptWith(
							target as AndinaPayRecordId,
							'legacy-demo',
							1,
							legacy,
						)
					: sealedCopy?.ok
						? sealedCopy.plaintext
						: null
				const expected = legacy
					? plaintext[target as AndinaPayRecordId]
					: ANDINAPAY_RECORD_ROWS[target as AndinaPayRecordId].cardNumber
				if (historical === null) {
					return {
						outcome: 'instrument_failure',
						result: 'fixture_unavailable',
						summary:
							'No se pudo ejecutar el instrumento sobre la copia seleccionada.',
					}
				}
				return {
					outcome: 'completed',
					result:
						historical === expected
							? 'historical_copy_readable'
							: 'historical_copy_mismatch',
					summary:
						historical === expected
							? legacy
								? `La copia histórica de ${target} sigue siendo legible con la clave referenciada en el inventario.`
								: `La copia filtrada de ${targetLabel} se pudo leer con la clave expuesta: tarjeta ${ANDINAPAY_RECORD_ROWS[target as IndexedRecord].cardNumber}.`
							: legacy
								? `La copia histórica de ${target} no devolvió el contenido esperado.`
								: `La copia de ${targetLabel} no devolvió el contenido esperado.`,
				}
			}
			case 'check_current_copy': {
				const reference = state.index[target as IndexedRecord]
				const envelope = envelopeFor(
					target as AndinaPayRecordId,
					reference.keyId,
					reference.version,
					legacy,
				)
				if (!envelope) {
					return {
						outcome: 'instrument_failure',
						result: 'fixture_unavailable',
						summary:
							'No se pudo ejecutar el instrumento sobre el registro seleccionado.',
					}
				}
				const decision = await decryptEnvelope(
					envelope,
					ANDINAPAY_KEYS['legacy-demo'],
				)
				return {
					outcome: 'completed',
					result: decision.ok
						? 'current_copy_readable_with_exposed_key'
						: 'current_copy_not_readable_with_exposed_key',
					summary: decision.ok
						? legacy
							? `El registro operativo ${target} puede leerse con la clave expuesta.`
							: `Los datos actuales de ${targetLabel} se pudieron leer con la clave expuesta: tarjeta ${ANDINAPAY_RECORD_ROWS[target as IndexedRecord].cardNumber}.`
						: legacy
							? `El registro operativo ${target} no pudo leerse con la clave expuesta.`
							: `Los datos actuales de ${targetLabel} no pudieron leerse con la clave expuesta.`,
				}
			}
		}
	} catch {
		return {
			outcome: 'instrument_failure',
			result: 'instrument_error',
			summary:
				'No se pudo ejecutar el instrumento de comprobación. Intenta repetirlo o revisa la herramienta.',
		}
	}
	throw new Error('UNKNOWN_INSTRUMENT')
}

export function replayAndinaPayObservation(
	observation: AndinaPayObservation,
): Promise<AndinaPayInstrumentOutcome> {
	const state = restoreAndinaPayState(observation.effective)
	return runAndinaPayInstrument(state, {
		instrumentId: observation.instrumentId,
		input: observation.input,
		instrumentVersion: observation.instrumentVersion,
	})
}

export async function applyAndinaPay(
	state: AndinaPayState,
	command: AndinaPayCommand,
): Promise<OperationResult<AndinaPayState>> {
	if (state.reportSubmitted) {
		return reject(
			'ARTIFACT_FROZEN',
			'El trabajo ya fue presentado y su contenido confirmado permanece inmutable.',
		)
	}
	if (state.artifactSubmitted && command.kind !== 'submit_report') {
		return reject(
			'ARTIFACT_FROZEN',
			'La entrega histórica está congelada; no se editan controles ni pruebas.',
		)
	}

	switch (command.kind) {
		case 'record_evidence': {
			if (!KNOWN_EVIDENCE.has(command.reference)) {
				return reject(
					'EVIDENCE_NOT_FOUND',
					'Referencia inexistente; sin cambio.',
				)
			}
			if (state.evidence.includes(command.reference)) {
				return applied(state, 'evidence already recorded')
			}
			return applied(
				{ ...state, evidence: [...state.evidence, command.reference] },
				`evidence:${command.reference}`,
			)
		}

		case 'submit_diagnosis': {
			if (!command.text.trim() && !command.withoutNotes) {
				return reject(
					'DIAGNOSIS_REQUIRED',
					'El diagnóstico no puede estar vacío.',
				)
			}
			return applied(
				{ ...state, sealedDiagnosis: command.text.trim() },
				state.sealedDiagnosis === null
					? 'diagnosis:saved'
					: 'diagnosis:updated',
			)
		}

		case 'stage_key': {
			if (command.keyId !== 'recovery-v2') {
				return reject('UNKNOWN_KEY', `Clave fuera de lista: ${command.keyId}`)
			}
			if (state.stagedKeys.includes('recovery-v2')) {
				return applied(state, 'key already staged')
			}
			return applied(
				{ ...state, stagedKeys: [...state.stagedKeys, 'recovery-v2'] },
				'key:staged:recovery-v2',
			)
		}

		case 'save_environment': {
			const declared = new Set(
				ANDINAPAY_ENV_VARIABLES.map((variable) => variable.name),
			)
			for (const [name, value] of Object.entries(command.environment)) {
				if (
					!declared.has(name) ||
					typeof value !== 'string' ||
					value.length > 500
				) {
					return reject(
						'CONFIGURATION_REJECTED',
						`Variable de entorno no admitida: ${name}`,
					)
				}
			}
			return applied(
				{
					...state,
					environment: { ...state.environment, ...command.environment },
				},
				'environment:saved',
			)
		}

		case 'set_key_source': {
			if (
				command.source !== 'restricted-key-service' &&
				command.source !== 'restricted-runtime-file'
			) {
				return reject('CONFIGURATION_REJECTED', 'Fuente de clave no admitida.')
			}
			return applied(
				{ ...state, keySource: command.source },
				`key-source:${command.source}`,
			)
		}

		case 'rekey_records': {
			if (!state.stagedKeys.includes('recovery-v2')) {
				return reject('KEY_NOT_READY', 'La clave K2 no está preparada.')
			}
			const records = [...new Set(command.records)]
			if (records.length === 0) {
				return reject('MIGRATION_INCOMPLETE', 'No se indicó ningún registro.')
			}
			for (const record of records) {
				const historical = envelopeFor(record, 'legacy-demo', 1)
				const target = envelopeFor(record, 'recovery-v2', 2)
				if (!historical || !target) {
					return reject('EVIDENCE_NOT_FOUND', `Falta el fixture ${record}.`)
				}
				const source = await decryptEnvelope(
					historical,
					ANDINAPAY_KEYS['legacy-demo'],
				)
				const destination = await decryptEnvelope(
					target,
					ANDINAPAY_KEYS['recovery-v2'],
				)
				if (
					!source.ok ||
					!destination.ok ||
					source.plaintext !== destination.plaintext ||
					destination.plaintext !== ANDINAPAY_PLAINTEXT[record]
				) {
					return reject(
						'AUTHENTICATION_FAILED',
						`No se conserva el plaintext de ${record}; el estado publicado no cambia.`,
					)
				}
			}
			const staged = { ...(state.staged ?? {}) }
			for (const record of records) {
				staged[record] = { keyId: 'recovery-v2', version: 2 }
			}
			return applied(
				{ ...state, staged },
				...records.map((record) => `staged:${record}:K2/v2`),
			)
		}

		case 'commit_recovery': {
			if (
				state.retiredKeys.includes('legacy-demo') &&
				state.writerKey === 'recovery-v2'
			) {
				return reject(
					'RECOVERY_ALREADY_COMMITTED',
					'La recuperación ya está publicada.',
				)
			}
			const staged = state.staged
			if (
				!staged?.R01 ||
				!staged?.R02 ||
				!state.stagedKeys.includes('recovery-v2') ||
				state.keySource === null
			) {
				return reject(
					'MIGRATION_INCOMPLETE',
					'Faltan filas migradas o la fuente de clave restringida.',
				)
			}
			for (const record of ['R01', 'R02'] as const) {
				const target = envelopeFor(record, 'recovery-v2', 2)
				const decision = target
					? await decryptEnvelope(target, ANDINAPAY_KEYS['recovery-v2'])
					: { ok: false as const, code: 'EVIDENCE_NOT_FOUND', detail: '' }
				if (
					!decision.ok ||
					decision.plaintext !== ANDINAPAY_PLAINTEXT[record]
				) {
					return reject(
						'READBACK_FAILED',
						`La lectura de ${record} no coincide; el estado publicado no cambia.`,
					)
				}
			}
			return applied(
				{
					...state,
					index: {
						...state.index,
						R01: { keyId: 'recovery-v2', version: 2 },
						R02: { keyId: 'recovery-v2', version: 2 },
					},
					writerKey: 'recovery-v2',
					appPaymentsKey: 'recovery-v2',
					retiredKeys: [
						...new Set([...state.retiredKeys, 'legacy-demo' as const]),
					],
					staged: null,
				},
				'index:published',
				'writer:recovery-v2',
				'key:retired:legacy-demo',
			)
		}

		case 'retire_key_early': {
			if (command.keyId !== 'legacy-demo') {
				return reject('UNKNOWN_KEY', `Clave fuera de lista: ${command.keyId}`)
			}
			return applied(
				{
					...state,
					retiredKeys: [
						...new Set([...state.retiredKeys, 'legacy-demo' as const]),
					],
				},
				'key:retired:legacy-demo',
			)
		}

		case 'restore_key_for_recovery': {
			if (command.keyId !== 'legacy-demo') {
				return reject('UNKNOWN_KEY', `Clave fuera de lista: ${command.keyId}`)
			}
			if (state.writerKey === 'recovery-v2') {
				return reject(
					'RECOVERY_ALREADY_COMMITTED',
					'No se reactiva una clave retirada tras publicar.',
				)
			}
			return applied(
				{
					...state,
					retiredKeys: state.retiredKeys.filter((key) => key !== 'legacy-demo'),
				},
				'key:restored:legacy-demo',
			)
		}

		case 'configure_prevention': {
			if (
				command.scope !== 'head-only' &&
				command.scope !== 'history-and-new-diff'
			) {
				return reject('CONFIGURATION_REJECTED', 'Alcance no admitido.')
			}
			if (
				command.exceptionPolicy !== 'silent-bypass' &&
				command.exceptionPolicy !== 'review-required'
			) {
				return reject(
					'CONFIGURATION_REJECTED',
					'Política de excepción no admitida.',
				)
			}
			return applied(
				{
					...state,
					prevention: {
						scope: command.scope,
						exceptionPolicy: command.exceptionPolicy,
					},
				},
				`prevention:${command.scope}:${command.exceptionPolicy}`,
			)
		}

		case 'run_check': {
			const instrumentId = command.instrumentId
			const definition = runInstrumentDefinition(instrumentId)
			if (!definition) {
				return reject(
					'UNKNOWN_INSTRUMENT',
					`Instrumento desconocido: ${instrumentId ?? command.checkId ?? ''}`,
				)
			}
			let plan: AndinaPayPlanSnapshot | null
			try {
				plan = validatePlanSnapshot(command.plan)
			} catch {
				return reject(
					'INVALID_INSTRUMENT_INPUT',
					'El plan de comprobación adjunto no es válido.',
				)
			}
			const input = { ...(command.input ?? {}) }
			let outcome: AndinaPayInstrumentOutcome
			try {
				outcome = await runAndinaPayInstrument(state, {
					instrumentId: definition.id,
					input,
				})
			} catch (cause) {
				if (
					cause instanceof Error &&
					cause.message === 'INVALID_INSTRUMENT_INPUT'
				) {
					return reject(
						'INVALID_INSTRUMENT_INPUT',
						`Entrada inválida para ${definition.label}.`,
					)
				}
				if (cause instanceof Error && cause.message === 'UNKNOWN_INSTRUMENT') {
					return reject('UNKNOWN_INSTRUMENT', 'Instrumento desconocido.')
				}
				outcome = {
					outcome: 'instrument_failure',
					result: 'instrument_error',
					summary:
						'No se pudo ejecutar el instrumento de comprobación. Intenta repetirlo.',
				}
			}
			if (state.observations.length >= 300) {
				return reject(
					'OBSERVATION_LIMIT',
					'El expediente ya conserva el máximo de observaciones permitidas.',
				)
			}
			const at = command.at
			const validAt =
				typeof at === 'string' && Number.isFinite(Date.parse(at))
					? new Date(at).toISOString()
					: new Date().toISOString()
			const preferredId =
				typeof command.observationId === 'string' &&
				command.observationId.trim() &&
				command.observationId.length <= 100
					? command.observationId.trim()
					: `obs-${state.observations.length + 1}`
			const observationId = state.observations.some(
				(entry) => entry.observationId === preferredId,
			)
				? `${preferredId}-${state.observations.length + 1}`
				: preferredId
			const observation: AndinaPayObservation = {
				observationId,
				instrumentId: definition.id,
				instrumentVersion: ANDINAPAY_CASE_VERSIONS.instruments,
				input,
				outcome: outcome.outcome,
				result: outcome.result,
				summary: outcome.summary,
				at: validAt,
				revision: state.observations.length + 1,
				effectiveVersion: andinaPayConfigSignature(state),
				effective: andinaPayEffectiveState(state),
				plan,
			}
			return applied(
				{
					...state,
					observations: [...state.observations, observation],
				},
				`instrument:${definition.id}:${outcome.outcome}:${outcome.result}`,
			)
		}

		case 'save_test_plan': {
			// Plans are stored with the student's work snapshot; the simulation
			// state itself only needs to remain valid.
			return applied(state, 'test-plan:noted')
		}

		case 'run_intervention_review': {
			const reviews = state.reviews ?? []
			if (reviews.length >= ANDINAPAY_REVIEW_LIMIT) {
				return reject(
					'REVIEW_LIMIT',
					'El expediente ya conserva el máximo de revisiones permitidas.',
				)
			}
			const effective = andinaPayEffectiveState(state)
			const effectiveVersion = andinaPayConfigSignature(effective)
			const at = command.at
			const validAt =
				typeof at === 'string' && Number.isFinite(Date.parse(at))
					? new Date(at).toISOString()
					: new Date().toISOString()
			const preferredId =
				typeof command.reviewId === 'string' &&
				command.reviewId.trim() &&
				command.reviewId.length <= 100
					? command.reviewId.trim()
					: `review-${reviews.length + 1}`
			const reviewId = reviews.some((entry) => entry.reviewId === preferredId)
				? `${preferredId}-${reviews.length + 1}`
				: preferredId
			const evaluation = await evaluateAndinaPayReview(effective)
			const review: AndinaPayReview = {
				reviewId,
				kind: 'automatic',
				requestedBy: 'student',
				at: validAt,
				verifierVersion: ANDINAPAY_CASE_VERSIONS.review,
				dataVersion: ANDINAPAY_CASE_VERSIONS.fixtures,
				effectiveVersion,
				effective,
				conditions: evaluation.conditions,
				incidents: evaluation.incidents,
				revision: reviews.length + 1,
			}
			return applied(
				{ ...state, reviews: [...reviews, review] },
				`review:${evaluation.conditions.every((entry) => entry.status === 'met') ? 'met' : 'unmet'}`,
			)
		}

		case 'start_service': {
			if (state.serviceStatus === 'running')
				return applied(state, 'service:already-running')
			return startService(state)
		}

		case 'stop_service': {
			if (state.serviceStatus === 'stopped')
				return applied(state, 'service:already-stopped')
			return applied({ ...state, serviceStatus: 'stopped' }, 'service:stopped')
		}

		case 'restart_service': {
			return startService(state)
		}

		case 'submit_artifact': {
			// Preparing is reversible: it does not freeze the effective work.
			return applied(state, 'delivery:prepared')
		}

		case 'submit_report': {
			if (!state.artifactSubmitted) {
				return reject(
					'ARTIFACT_NOT_SUBMITTED',
					'No hay una entrega técnica histórica previa.',
				)
			}
			if (!command.text.trim()) {
				return reject('REPORT_REQUIRED', 'El informe no puede estar vacío.')
			}
			return applied({ ...state, reportSubmitted: true }, 'report:submitted')
		}

		case 'submit_delivery': {
			if (!command.text.trim()) {
				return reject(
					'EXPLANATION_REQUIRED',
					'La entrega necesita una explicación final o una declaración de lo pendiente.',
				)
			}
			return applied(
				{
					...state,
					artifactSubmitted: true,
					reportSubmitted: true,
				},
				'delivery:submitted',
			)
		}
	}
}

async function decryptWith(
	record: AndinaPayRecordId,
	keyId: AndinaPayKeyId,
	version: number,
	legacy = false,
): Promise<string | null> {
	const envelope = envelopeFor(record, keyId, version, legacy)
	if (!envelope) return null
	const decision = await decryptEnvelope(envelope, ANDINAPAY_KEYS[keyId])
	return decision.ok ? decision.plaintext : null
}

export interface AndinaPayReviewEvaluation {
	readonly conditions: readonly AndinaPayReviewConditionResult[]
	readonly incidents: readonly string[]
}

function reviewEffectiveState(
	state: AndinaPayState | AndinaPayEffectiveState,
): AndinaPayEffectiveState {
	return 'audit' in state ? andinaPayEffectiveState(state) : state
}

/**
 * Evaluate the technical conditions from one captured effective state.
 * Each condition is computed independently; an unexpected verifier error is
 * recorded as an incident, never as a missing requirement of the student.
 */
export async function evaluateAndinaPayReview(
	state: AndinaPayState | AndinaPayEffectiveState,
	options: {
		readonly readRecord?: typeof readRecord
		readonly verifierVersion?: string
	} = {},
): Promise<AndinaPayReviewEvaluation> {
	const version = options.verifierVersion ?? ANDINAPAY_CASE_VERSIONS.review
	const definitions = andinaPayReviewConditions(version)
	if (!definitions) throw new Error('UNKNOWN_REVIEW_VERSION')
	const effective = reviewEffectiveState(state)
	const conditions: AndinaPayReviewConditionResult[] = []
	const incidents: string[] = []
	const add = async (
		conditionId: AndinaPayReviewConditionId,
		evaluate: () =>
			| {
					readonly status: AndinaPayReviewConditionStatus
					readonly summary: string
			  }
			| Promise<{
					readonly status: AndinaPayReviewConditionStatus
					readonly summary: string
			  }>,
	) => {
		const definition = definitions.find((entry) => entry.id === conditionId)
		try {
			const result = await evaluate()
			conditions.push({
				conditionId,
				status: result.status,
				summary: result.summary,
			})
			if (result.status === 'incident') incidents.push(result.summary)
		} catch {
			conditions.push({
				conditionId,
				status: 'incident',
				summary:
					'No se pudo realizar la comprobación por una incidencia del verificador.',
			})
			incidents.push(
				`No se pudo realizar la comprobación de «${definition?.statement ?? conditionId}» por una incidencia del verificador.`,
			)
		}
	}

	await add('api_running', () =>
		effective.serviceStatus === 'running'
			? { status: 'met', summary: 'La API está en ejecución.' }
			: { status: 'not_met', summary: 'La API está detenida.' },
	)

	await add('service_credential', () => {
		const active = effective.serviceToken.trim()
		if (effective.serviceStatus !== 'running') {
			return {
				status: 'not_met',
				summary: 'El servicio no está en ejecución con una credencial activa.',
			}
		}
		if (!active) {
			return {
				status: 'not_met',
				summary:
					'El servicio está en ejecución pero no tiene una credencial activa.',
			}
		}
		if (active === ANDINAPAY_LEAKED_TOKEN) {
			return {
				status: 'not_met',
				summary: 'El servicio todavía utiliza la credencial expuesta.',
			}
		}
		return {
			status: 'met',
			summary: 'El servicio usa una credencial activa distinta de la expuesta.',
		}
	})

	await add('saved_configuration', () => {
		const configured = appliedToken(effective)
		const active = effective.serviceToken.trim()
		const currentTexts = version === ANDINAPAY_CASE_VERSIONS.review
		const comparesEnvironment =
			version === ANDINAPAY_CASE_VERSIONS.review ||
			version === 'andinapay-review-3'
		if (effective.serviceStatus !== 'running') {
			return {
				status: 'not_met',
				summary: currentTexts
					? 'El servicio está detenido.'
					: 'El servicio no está aplicando la configuración guardada.',
			}
		}
		if (!configured || !active) {
			return {
				status: 'not_met',
				summary: currentTexts
					? 'El servicio todavía no usa todos los valores que guardaste.'
					: 'El servicio no tiene activa la credencial de la configuración guardada.',
			}
		}
		const matches = andinaPayServiceEnvironmentMatches(effective)
		if (
			active !== configured ||
			effective.serviceKey !== effective.writerKey ||
			(comparesEnvironment && matches === false)
		) {
			return {
				status: 'not_met',
				summary: currentTexts
					? 'El servicio todavía no usa todos los valores que guardaste.'
					: 'El servicio usa una configuración distinta de la guardada.',
			}
		}
		if (comparesEnvironment && matches === undefined) {
			return {
				status: 'incident',
				summary: currentTexts
					? 'Todavía no se sabe qué valores está usando el servicio.'
					: 'Reinicia el servicio para registrar las variables que usa.',
			}
		}
		return {
			status: 'met',
			summary: currentTexts
				? 'El servicio usa todos los valores que guardaste.'
				: 'El servicio usa la configuración guardada.',
		}
	})

	// Historical reviews retain the original fourth condition for server replay.
	if (version === LEGACY_REVIEW_VERSION)
		await add('usual_queries', async () => {
			const active = effective.serviceToken.trim()
			if (effective.serviceStatus !== 'running' || !active) {
				return {
					status: 'not_met',
					summary:
						'No se pudieron realizar las consultas habituales porque el servicio no está disponible.',
				}
			}
			const read = options.readRecord ?? readRecord
			const captured = restoreAndinaPayState(effective)
			const records = ['R01', 'R02', 'R03'] as const
			const results = await Promise.all(
				records.map(async (record) => ({
					record,
					result: await read(captured, record),
				})),
			)
			const allOk = results.every(
				({ record, result }) =>
					result.ok && result.plaintext === ANDINAPAY_PLAINTEXT[record],
			)
			return allOk
				? {
						status: 'met',
						summary: 'Las consultas habituales devuelven los datos esperados.',
					}
				: {
						status: 'not_met',
						summary:
							'Alguna consulta habitual no devuelve los datos esperados.',
					}
		})

	return { conditions, incidents }
}

export function replayAndinaPayReview(
	review: AndinaPayReview,
): Promise<AndinaPayReviewEvaluation> {
	return evaluateAndinaPayReview(review.effective, {
		verifierVersion: review.verifierVersion,
	})
}

/**
 * Internal verifier battery reserved for delivery and teacher review. It checks
 * operational function and effective configuration separately from historical
 * cryptographic copies that cannot be made secret again.
 */
export async function verifyAndinaPay(
	state: AndinaPayState,
): Promise<ExerciseReport> {
	const checks: CheckResult[] = []
	const activeToken = state.serviceToken.trim()
	const configuredToken = appliedToken(state)
	const serviceAvailable =
		state.serviceStatus === 'running' && activeToken !== ''

	const readR01 = serviceAvailable
		? await readRecord(state, 'R01')
		: { ok: false as const, code: 'SERVICE_STOPPED' }
	const readR02 = serviceAvailable
		? await readRecord(state, 'R02')
		: { ok: false as const, code: 'SERVICE_STOPPED' }
	const readR03 = serviceAvailable
		? await readRecord(state, 'R03')
		: { ok: false as const, code: 'SERVICE_STOPPED' }
	checks.push({
		id: 'B1',
		kind: 'B',
		property: `El servicio recupera los datos exactos de las tarjetas ${['R01', 'R02', 'R03'].map((record) => ANDINAPAY_RECORD_ROWS[record as IndexedRecord].id).join(', ')}.`,
		passed:
			serviceAvailable &&
			readR01.ok &&
			readR01.plaintext === ANDINAPAY_PLAINTEXT.R01 &&
			readR02.ok &&
			readR02.plaintext === ANDINAPAY_PLAINTEXT.R02 &&
			readR03.ok &&
			readR03.plaintext === ANDINAPAY_PLAINTEXT.R03,
		evidence: `service=${state.serviceStatus}${activeToken ? '' : '/sin-credencial'}; R01=${readR01.ok ? 'ok' : readR01.code}; R02=${readR02.ok ? 'ok' : readR02.code}; R03=${readR03.ok ? 'ok' : readR03.code}`,
	})

	const writerVersion = state.writerKey === 'recovery-v2' ? 2 : 1
	const writerRead =
		!serviceAvailable || state.retiredKeys.includes(state.writerKey)
			? null
			: await decryptWith('R04', state.writerKey, writerVersion)
	checks.push({
		id: 'B2',
		kind: 'B',
		property: `La escritura y lectura aisladas de la tarjeta ${ANDINAPAY_RECORD_ROWS.R04.id} funcionan con el servicio disponible.`,
		passed: serviceAvailable && writerRead === ANDINAPAY_PLAINTEXT.R04,
		evidence: `service=${state.serviceStatus}; writer=${state.writerKey}/v${writerVersion}`,
	})

	const q1 =
		configuredToken !== '' &&
		activeToken !== '' &&
		configuredToken !== ANDINAPAY_LEAKED_TOKEN &&
		activeToken !== ANDINAPAY_LEAKED_TOKEN &&
		configuredToken === activeToken
	checks.push({
		id: 'Q1',
		kind: 'Q',
		property:
			'La API usa una credencial efectiva distinta de la filtrada y coincide con la configuración guardada.',
		passed: q1,
		evidence: `config=${configuredToken === ANDINAPAY_LEAKED_TOKEN ? 'filtrada' : configuredToken ? 'distinta' : 'vacía'}; servicio=${activeToken === ANDINAPAY_LEAKED_TOKEN ? 'filtrada' : activeToken ? 'distinta' : 'vacía'}; coincide=${configuredToken === activeToken}`,
	})

	const historical = await decryptEnvelope(
		ANDINAPAY_EXPORTED_CARD_ROWS[0].num_tarjeta,
		ANDINAPAY_KEYS['legacy-demo'],
	)
	const historicalExposure =
		historical.ok &&
		historical.plaintext === ANDINAPAY_RECORD_ROWS.R01.cardNumber
	checks.push({
		id: 'C1',
		kind: 'C',
		property: `La tarjeta ${ANDINAPAY_RECORD_ROWS.R01.id} del archivo adjunto se puede recuperar con la clave expuesta.`,
		passed: historicalExposure,
		evidence: historicalExposure
			? 'copia histórica legible con la clave expuesta'
			: 'copia histórica no legible',
	})

	checks.push({
		id: 'C2',
		kind: 'C',
		property: 'El registro independiente R03/v1 no se descifra con K1.',
		passed: (await decryptWith('R03', 'legacy-demo', 1)) === null,
		evidence: 'R03/K1 → AUTHENTICATION_FAILED',
	})

	const wrongKey = await decryptWith('R01', 'recovery-v2', 1)
	const original = envelopeFor('R01', 'legacy-demo', 1)
	const tampered = original
		? {
				...original,
				tagHex: `${String((Number.parseInt(original.tagHex.slice(0, 2), 16) ^ 0xff).toString(16).padStart(2, '0'))}${original.tagHex.slice(2)}`,
			}
		: undefined
	const alteredTag = tampered
		? await decryptEnvelope(tampered, ANDINAPAY_KEYS['legacy-demo'])
		: { ok: true as const, plaintext: '' }
	checks.push({
		id: 'C3',
		kind: 'C',
		property:
			'Clave incorrecta o tag alterado devuelven AUTHENTICATION_FAILED.',
		passed: wrongKey === null && !alteredTag.ok,
		evidence: 'clave incorrecta y tag alterado rechazados',
	})

	checks.push({
		id: 'C4',
		kind: 'C',
		property:
			'Política preventiva registrada en el estado simulado (control interno, no atribuido a una acción del estudiante).',
		passed:
			state.prevention.scope === 'history-and-new-diff' &&
			state.prevention.exceptionPolicy === 'review-required',
		evidence: `scope=${state.prevention.scope}; exceptions=${state.prevention.exceptionPolicy}`,
	})

	checks.push({
		id: 'C5',
		kind: 'C',
		property:
			'Contraste interno de fixtures: merchant-demo-17 no coincide con las claves criptográficas de prueba.',
		passed: !Object.values(ANDINAPAY_KEYS).includes('merchant-demo-17'),
		evidence: 'identificador público contrastado con las claves de fixture',
	})

	const operationalExposure =
		configuredToken === ANDINAPAY_LEAKED_TOKEN ||
		activeToken === ANDINAPAY_LEAKED_TOKEN
	return buildReport('cwe-321-andinapay', checks, [], {
		operational: operationalExposure,
		historical: historicalExposure,
	})
}
