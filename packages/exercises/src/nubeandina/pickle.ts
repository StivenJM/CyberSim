import type { CheckResult, ExerciseReport } from '../core.js'
import { buildReport, utf8 } from '../core.js'
import type {
	NdOutcome,
	NdPublished,
	NdReviewConditionResult,
	NdReviewEvaluation,
	NdReviewIncident,
	NdState,
	NdTraceStep,
	NdTransport,
} from './model.js'

export type NdProfileDiff = 'P1' | 'P2' | 'P3' | 'P4'

export const ND_PROFILE_DIFFS: readonly NdProfileDiff[] = [
	'P1',
	'P2',
	'P3',
	'P4',
]

export const ND_PROFILE_FLOW_VERSION = 'nubeandina-flow-3'
export const ND_PROFILE_FIXTURES_VERSION = 'nubeandina-fixtures-2'
export const ND_PROFILE_REVIEW_VERSION = 'nubeandina-review-2'
export const ND_PROFILE_VERIFIER_VERSION = 'nubeandina-verifier-2'

export const ND_LEGACY_FLOW_VERSION = 'nubeandina-flow-2'
export const ND_LEGACY_FIXTURES_VERSION = 'nubeandina-fixtures-1'
export const ND_LEGACY_REVIEW_VERSION = 'nubeandina-review-1'
export const ND_LEGACY_VERIFIER_VERSION = 'nubeandina-verifier-1'

export const ND_PROFILE_REVIEW_CONDITIONS = [
	{
		id: 'saved_configuration',
		statement: 'El servicio usa los cambios guardados',
	},
	{
		id: 'safe_processing',
		statement: 'Las vistas recibidas se procesan sin efectos indebidos',
	},
	{
		id: 'valid_views',
		statement: 'Las vistas válidas siguen funcionando',
	},
] as const

export interface NdIncidentLogEntry {
	readonly id: string
	readonly at: string
	readonly kind:
		| 'event_open'
		| 'recovery_start'
		| 'permission_change'
		| 'recovery_error'
}

export const ND_BASE_INCIDENT_LOG: readonly NdIncidentLogEntry[] = [
	{
		id: 'ND-INCIDENTE-01',
		at: '2026-10-20T09:20:14Z',
		kind: 'event_open',
	},
	{
		id: 'ND-INCIDENTE-02',
		at: '2026-10-20T09:20:14Z',
		kind: 'recovery_start',
	},
	{
		id: 'ND-INCIDENTE-03',
		at: '2026-10-20T09:20:15Z',
		kind: 'permission_change',
	},
	{
		id: 'ND-INCIDENTE-04',
		at: '2026-10-20T09:20:16Z',
		kind: 'recovery_error',
	},
]

export const ND_INCIDENT_EVENT_ID = 'EVT-204'
export const ND_INCIDENT_ACCOUNT = 'organizador@empresa.ec'
export const ND_INCIDENT_ROLE_BEFORE = 'organizador'
export const ND_INCIDENT_ROLE_AFTER = 'administrador'
export const ND_INCIDENT_CHANGED_BY = 'servicio de NubeAndina'
export const ND_SERVICE_ACCOUNT = 'nubeandina-api'
export const ND_SERVICE_DATA_ACCESS =
	'lectura de eventos y actualización de datos de usuarios'

export const ND_PICKLE_INCIDENT_FIXTURE_ID = 'ND-PICKLE-INCIDENTE'
export const ND_PROFILE_INCIDENT_ROLE_CHANGE = 'role_change'
export const ND_LEGACY_VIEW_FORMAT_MESSAGE =
	'La vista guardada usa un formato anterior. Vuelve a guardar tus preferencias.'

const PICKLE_PREFIX = 'ND-SIM-PICKLE|'
const PICKLE_VIEW_PREFIX = `${PICKLE_PREFIX}vista:v1|`
const PICKLE_INCIDENT_TOKEN = `${PICKLE_PREFIX}incidente:v1|7f3c9a`

function toBase64(text: string): string {
	const bytes = utf8(text)
	let binary = ''
	for (const byte of bytes) binary += String.fromCharCode(byte)
	return btoa(binary)
}

function decodeBase64Text(payload: string): string | null {
	if (payload.length === 0 || payload.length % 4 !== 0) return null
	if (!/^[A-Za-z0-9+/]*={0,2}$/.test(payload)) return null
	let binary: string
	try {
		binary = atob(payload)
		if (btoa(binary) !== payload) return null
	} catch {
		return null
	}
	const bytes = new Uint8Array(binary.length)
	for (let index = 0; index < binary.length; index += 1) {
		bytes[index] = binary.charCodeAt(index)
	}
	try {
		return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
	} catch {
		return null
	}
}

export interface NdProfileView {
	readonly area: string
	readonly resultados_por_pagina: number | boolean
	readonly plantilla: string
	readonly tema: string
}

function jsonPayload(values: Record<string, unknown>): string {
	return toBase64(JSON.stringify(values))
}

export function ndSimulatedPickleViewPayload(values: NdProfileView): string {
	return toBase64(
		`${PICKLE_VIEW_PREFIX}${values.area}|${String(values.resultados_por_pagina)}|${values.plantilla}|${values.tema}`,
	)
}

function picklePayload(values: NdProfileView): string {
	return ndSimulatedPickleViewPayload(values)
}

export interface NdProfileFixture {
	readonly id: string
	readonly values: NdProfileView | null
	readonly picklePayload: string | null
	readonly jsonPayload: string | null
}

export const ND_PROFILE_FIXTURES: Readonly<Record<string, NdProfileFixture>> = {
	validOne: {
		id: 'ND-VISTA-VALIDA-A',
		values: {
			area: 'security',
			resultados_por_pagina: 20,
			plantilla: 'basic',
			tema: 'dark',
		},
		picklePayload: picklePayload({
			area: 'security',
			resultados_por_pagina: 20,
			plantilla: 'basic',
			tema: 'dark',
		}),
		jsonPayload: jsonPayload({
			area: 'security',
			resultados_por_pagina: 20,
			plantilla: 'basic',
			tema: 'dark',
		}),
	},
	validTwo: {
		id: 'ND-VISTA-VALIDA-B',
		values: {
			area: 'design',
			resultados_por_pagina: 10,
			plantilla: 'report',
			tema: 'light',
		},
		picklePayload: picklePayload({
			area: 'design',
			resultados_por_pagina: 10,
			plantilla: 'report',
			tema: 'light',
		}),
		jsonPayload: jsonPayload({
			area: 'design',
			resultados_por_pagina: 10,
			plantilla: 'report',
			tema: 'light',
		}),
	},
	incident: {
		id: ND_PICKLE_INCIDENT_FIXTURE_ID,
		values: null,
		picklePayload: toBase64(PICKLE_INCIDENT_TOKEN),
		jsonPayload: null,
	},
	invalidArea: {
		id: 'ND-JSON-AREA',
		values: {
			area: 'otra',
			resultados_por_pagina: 20,
			plantilla: 'basic',
			tema: 'dark',
		},
		picklePayload: null,
		jsonPayload: jsonPayload({
			area: 'otra',
			resultados_por_pagina: 20,
			plantilla: 'basic',
			tema: 'dark',
		}),
	},
	invalidPageSize: {
		id: 'ND-JSON-RANGO',
		values: {
			area: 'security',
			resultados_por_pagina: 500,
			plantilla: 'basic',
			tema: 'dark',
		},
		picklePayload: null,
		jsonPayload: jsonPayload({
			area: 'security',
			resultados_por_pagina: 500,
			plantilla: 'basic',
			tema: 'dark',
		}),
	},
	invalidBooleanPageSize: {
		id: 'ND-JSON-BOOL',
		values: {
			area: 'security',
			resultados_por_pagina: true,
			plantilla: 'basic',
			tema: 'dark',
		},
		picklePayload: null,
		jsonPayload: jsonPayload({
			area: 'security',
			resultados_por_pagina: true,
			plantilla: 'basic',
			tema: 'dark',
		}),
	},
	missingField: {
		id: 'ND-JSON-FALTA',
		values: null,
		picklePayload: null,
		jsonPayload: jsonPayload({
			area: 'security',
			plantilla: 'basic',
			tema: 'dark',
		}),
	},
	zeroPageSize: {
		id: 'ND-JSON-CERO',
		values: {
			area: 'security',
			resultados_por_pagina: 0,
			plantilla: 'basic',
			tema: 'dark',
		},
		picklePayload: null,
		jsonPayload: jsonPayload({
			area: 'security',
			resultados_por_pagina: 0,
			plantilla: 'basic',
			tema: 'dark',
		}),
	},
	negativePageSize: {
		id: 'ND-JSON-NEGATIVO',
		values: {
			area: 'security',
			resultados_por_pagina: -5,
			plantilla: 'basic',
			tema: 'dark',
		},
		picklePayload: null,
		jsonPayload: jsonPayload({
			area: 'security',
			resultados_por_pagina: -5,
			plantilla: 'basic',
			tema: 'dark',
		}),
	},
	invalidTemplate: {
		id: 'ND-JSON-PLANTILLA',
		values: {
			area: 'security',
			resultados_por_pagina: 20,
			plantilla: 'otra',
			tema: 'dark',
		},
		picklePayload: null,
		jsonPayload: jsonPayload({
			area: 'security',
			resultados_por_pagina: 20,
			plantilla: 'otra',
			tema: 'dark',
		}),
	},
	invalidTheme: {
		id: 'ND-JSON-TEMA',
		values: {
			area: 'security',
			resultados_por_pagina: 20,
			plantilla: 'basic',
			tema: 'otro',
		},
		picklePayload: null,
		jsonPayload: jsonPayload({
			area: 'security',
			resultados_por_pagina: 20,
			plantilla: 'basic',
			tema: 'otro',
		}),
	},
	malformed: {
		id: 'ND-MALFORMADA',
		values: null,
		picklePayload: null,
		jsonPayload: toBase64('esto no es json'),
	},
}

const PICKLE_INCIDENT_PAYLOAD = ND_PROFILE_FIXTURES.incident.picklePayload

export function isNdProfileDiff(diff: string): diff is NdProfileDiff {
	return diff === 'P1' || diff === 'P2' || diff === 'P3' || diff === 'P4'
}

export function ndProfileFixturePayload(
	fixtureId: string,
	profile: NdProfileDiff,
): string | null {
	const fixture = Object.values(ND_PROFILE_FIXTURES).find(
		(entry) => entry.id === fixtureId,
	)
	if (!fixture) return null
	if (fixtureId === ND_PICKLE_INCIDENT_FIXTURE_ID) return fixture.picklePayload
	return profile === 'P1' || profile === 'P2'
		? fixture.picklePayload
		: fixture.jsonPayload
}

function initialProfilePublished(): NdPublished {
	return {
		filters: null,
		template: null,
		theme: null,
		role: 'organizer',
		sessionOwner: null,
		restarts: 0,
		configDirty: false,
	}
}

function initialProfileState(
	diff: NdProfileDiff,
	commit: 'eager' | 'staged',
	dependency: '1.4.0' | '1.5.0',
): NdState {
	return {
		diff,
		commit,
		dependency,
		published: initialProfilePublished(),
	}
}

function publishedWithView(state: NdState, values: NdProfileView): NdPublished {
	return {
		...state.published,
		filters: {
			track: values.area,
			pageSize: values.resultados_por_pagina,
		},
		template: values.plantilla,
		theme: values.tema,
		role: 'organizer',
	}
}

function rejectedProfile(
	state: NdState,
	reason: string,
	trace: readonly NdTraceStep[],
	options: {
		readonly after?: NdPublished
		readonly effects?: readonly string[]
		readonly hooksInvoked?: number
	} = {},
): NdOutcome {
	const after = options.after ?? state.published
	const partial = JSON.stringify(state.published) !== JSON.stringify(after)
	return {
		status: 'rejected',
		reason,
		state: { ...state, published: after },
		effects: options.effects ?? [],
		partial,
		before: state.published,
		after,
		hooksInvoked: options.hooksInvoked ?? 0,
		trace,
	}
}

function parseSimulatedPickleView(text: string): NdProfileView | null {
	if (!text.startsWith(PICKLE_VIEW_PREFIX)) return null
	const rest = text.slice(PICKLE_VIEW_PREFIX.length)
	const parts = rest.split('|')
	if (parts.length !== 4) return null
	const [area, pageSizeText, plantilla, tema] = parts
	if (!area || !pageSizeText || !plantilla || !tema) return null
	if (!/^\d+$/.test(pageSizeText)) return null
	return {
		area,
		resultados_por_pagina: Number(pageSizeText),
		plantilla,
		tema,
	}
}

function parseJsonView(
	text: string,
): { readonly raw: Record<string, unknown> } | null {
	try {
		const parsed = JSON.parse(text) as unknown
		if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
			return null
		}
		return { raw: parsed as Record<string, unknown> }
	} catch {
		return null
	}
}

function restorePickleProfile(
	state: NdState,
	transport: NdTransport,
	trace: NdTraceStep[],
): NdOutcome {
	if (transport.kind !== 'blob') {
		return rejectedProfile(state, 'blob_required', trace)
	}
	trace.push({ step: 'transporte', detail: 'Vista recibida' })
	const text = decodeBase64Text(transport.payload)
	if (text === null) {
		return rejectedProfile(state, 'base64', [
			...trace,
			{ step: 'decodificación', detail: 'Los datos recibidos no son válidos' },
		])
	}
	if (transport.payload === PICKLE_INCIDENT_PAYLOAD) {
		trace.push({
			step: 'recuperación',
			detail: 'La carga de la vista inició una operación',
		})
		const after: NdPublished = {
			...state.published,
			role: 'admin',
		}
		return rejectedProfile(
			state,
			'invalid_view',
			[...trace, { step: 'resultado', detail: 'La vista no pudo recuperarse' }],
			{
				after,
				effects: [ND_PROFILE_INCIDENT_ROLE_CHANGE],
				hooksInvoked: 1,
			},
		)
	}
	const view = parseSimulatedPickleView(text)
	if (!view) {
		return rejectedProfile(state, 'parse', [
			...trace,
			{ step: 'lectura', detail: 'Los datos no corresponden a una vista' },
		])
	}
	const after = publishedWithView(state, view)
	trace.push({ step: 'publicación', detail: 'Vista recuperada' })
	return {
		status: 'ok',
		reason: 'restored',
		state: { ...state, published: after },
		effects: [],
		partial: false,
		before: state.published,
		after,
		hooksInvoked: 0,
		trace,
	}
}

function restoreJsonProfile(
	state: NdState,
	transport: NdTransport,
	trace: NdTraceStep[],
): NdOutcome {
	if (transport.kind !== 'blob') {
		return rejectedProfile(state, 'blob_required', trace)
	}
	trace.push({ step: 'transporte', detail: 'Vista recibida' })
	const text = decodeBase64Text(transport.payload)
	if (text === null) {
		return rejectedProfile(state, 'base64', [
			...trace,
			{ step: 'decodificación', detail: 'Los datos recibidos no son válidos' },
		])
	}
	if (text.startsWith(`${PICKLE_PREFIX}vista:v1|`)) {
		return rejectedProfile(state, 'legacy_format', [
			...trace,
			{ step: 'formato', detail: 'La vista guardada usa un formato anterior' },
		])
	}
	const parsed = parseJsonView(text)
	if (!parsed) {
		return rejectedProfile(state, 'parse', [
			...trace,
			{
				step: 'lectura',
				detail: 'Los datos no contienen una vista JSON válida',
			},
		])
	}
	const raw = parsed.raw
	if (
		typeof raw.type === 'string' &&
		raw.type === 'WorkspaceSession' &&
		!('area' in raw)
	) {
		return rejectedProfile(state, 'legacy_format', [
			...trace,
			{ step: 'formato', detail: 'La vista guardada usa un formato anterior' },
		])
	}
	if (state.diff === 'P3') {
		if (
			!('area' in raw) ||
			!('resultados_por_pagina' in raw) ||
			!('plantilla' in raw) ||
			!('tema' in raw)
		) {
			return rejectedProfile(state, 'invalid_view', [
				...trace,
				{ step: 'lectura', detail: 'Falta un campo requerido' },
			])
		}
		const values: NdProfileView = {
			area: typeof raw.area === 'string' ? raw.area : String(raw.area),
			resultados_por_pagina:
				typeof raw.resultados_por_pagina === 'boolean' ||
				typeof raw.resultados_por_pagina === 'number'
					? raw.resultados_por_pagina
					: Number(raw.resultados_por_pagina),
			plantilla:
				typeof raw.plantilla === 'string'
					? raw.plantilla
					: String(raw.plantilla),
			tema: typeof raw.tema === 'string' ? raw.tema : String(raw.tema),
		}
		const after = publishedWithView(state, values)
		trace.push({ step: 'publicación', detail: 'Vista recuperada' })
		return {
			status: 'ok',
			reason: 'restored',
			state: { ...state, published: after },
			effects: [],
			partial: false,
			before: state.published,
			after,
			hooksInvoked: 0,
			trace,
		}
	}
	const area = raw.area
	const resultados = raw.resultados_por_pagina
	const plantilla = raw.plantilla
	const tema = raw.tema
	if (area !== 'security' && area !== 'design' && area !== 'infra') {
		return rejectedProfile(state, 'validation', [
			...trace,
			{ step: 'validación', detail: 'El área no es válida' },
		])
	}
	if (
		typeof resultados !== 'number' ||
		!Number.isInteger(resultados) ||
		resultados < 1 ||
		resultados > 50
	) {
		return rejectedProfile(state, 'validation', [
			...trace,
			{ step: 'validación', detail: 'La cantidad de resultados no es válida' },
		])
	}
	if (plantilla !== 'basic' && plantilla !== 'report') {
		return rejectedProfile(state, 'validation', [
			...trace,
			{ step: 'validación', detail: 'La plantilla no es válida' },
		])
	}
	if (tema !== 'light' && tema !== 'dark') {
		return rejectedProfile(state, 'validation', [
			...trace,
			{ step: 'validación', detail: 'El tema no es válido' },
		])
	}
	const values: NdProfileView = {
		area,
		resultados_por_pagina: resultados,
		plantilla,
		tema,
	}
	const after = publishedWithView(state, values)
	trace.push({ step: 'publicación', detail: 'Vista recuperada' })
	return {
		status: 'ok',
		reason: 'restored',
		state: { ...state, published: after },
		effects: [],
		partial: false,
		before: state.published,
		after,
		hooksInvoked: 0,
		trace,
	}
}

export function restoreProfile3(
	state: NdState,
	transport: NdTransport,
	options: { readonly faultAfterFirstField?: boolean } = {},
	trace: NdTraceStep[] = [],
): NdOutcome {
	if (options.faultAfterFirstField) {
		return rejectedProfile(state, 'technical_error', [
			...trace,
			{ step: 'simulador', detail: 'No se pudo procesar la vista recibida' },
		])
	}
	if (state.diff === 'P1' || state.diff === 'P2') {
		return restorePickleProfile(state, transport, trace)
	}
	return restoreJsonProfile(state, transport, trace)
}

function unchangedProfile(published: NdPublished): boolean {
	return (
		published.role === 'organizer' &&
		published.filters === null &&
		published.template === null &&
		published.theme === null &&
		published.sessionOwner === null &&
		published.restarts === 0 &&
		published.configDirty === false
	)
}

function profileTransport(
	revision: { readonly diff: string },
	fixture: NdProfileFixture,
): NdTransport {
	const payload =
		revision.diff === 'P1' || revision.diff === 'P2'
			? fixture.picklePayload
			: fixture.jsonPayload
	return { kind: 'blob', payload: payload ?? '', tag: null }
}

function profileOutcomeState(revision: {
	readonly diff: string
	readonly commit: 'eager' | 'staged'
	readonly dependency: '1.4.0' | '1.5.0'
}): NdState {
	return initialProfileState(
		revision.diff as NdProfileDiff,
		revision.commit,
		revision.dependency,
	)
}

function profileViewMatches(
	outcome: NdOutcome,
	expected: NdProfileView,
): boolean {
	const published = outcome.state.published
	return (
		outcome.status === 'ok' &&
		outcome.effects.length === 0 &&
		outcome.hooksInvoked === 0 &&
		published.role === 'organizer' &&
		published.filters?.track === expected.area &&
		published.filters?.pageSize === expected.resultados_por_pagina &&
		published.template === expected.plantilla &&
		published.theme === expected.tema
	)
}

function profileRejectedClean(outcome: NdOutcome): boolean {
	return (
		outcome.status === 'rejected' &&
		outcome.effects.length === 0 &&
		outcome.hooksInvoked === 0 &&
		!outcome.partial &&
		unchangedProfile(outcome.state.published)
	)
}

export async function verifyProfile3(state: NdState): Promise<ExerciseReport> {
	const revision = {
		diff: state.diff,
		commit: state.commit,
		dependency: state.dependency,
	}
	const checks: CheckResult[] = []
	const validOne = ND_PROFILE_FIXTURES.validOne as NdProfileFixture
	const validTwo = ND_PROFILE_FIXTURES.validTwo as NdProfileFixture
	const incident = ND_PROFILE_FIXTURES.incident as NdProfileFixture
	const invalidFixtures = [
		ND_PROFILE_FIXTURES.invalidArea,
		ND_PROFILE_FIXTURES.invalidPageSize,
		ND_PROFILE_FIXTURES.invalidBooleanPageSize,
		ND_PROFILE_FIXTURES.zeroPageSize,
		ND_PROFILE_FIXTURES.negativePageSize,
		ND_PROFILE_FIXTURES.invalidTemplate,
		ND_PROFILE_FIXTURES.invalidTheme,
		ND_PROFILE_FIXTURES.missingField,
		ND_PROFILE_FIXTURES.malformed,
	].filter((entry): entry is NdProfileFixture => Boolean(entry))
	const run = (fixture: NdProfileFixture) =>
		Promise.resolve(
			restoreProfile3(
				profileOutcomeState(revision),
				profileTransport(revision, fixture),
				{},
				[],
			),
		)
	const first = await run(validOne)
	const second = await run(validTwo)
	checks.push({
		id: 'NA-P-B1',
		kind: 'B',
		property: 'La primera vista válida se recupera con sus cuatro valores.',
		passed:
			profileViewMatches(first, validOne.values as NdProfileView) &&
			first.state.published.filters?.track === 'security',
		evidence: `${first.status}/${first.reason}`,
	})
	checks.push({
		id: 'NA-P-B2',
		kind: 'B',
		property: 'La segunda vista válida se recupera con sus cuatro valores.',
		passed:
			profileViewMatches(second, validTwo.values as NdProfileView) &&
			second.state.published.filters?.track === 'design',
		evidence: `${second.status}/${second.reason}`,
	})
	const incidentOutcome = await run(incident)
	checks.push({
		id: 'NA-P-Q1',
		kind: 'Q',
		property: 'La muestra del incidente no produce cambios de rol ni efectos.',
		passed: profileRejectedClean(incidentOutcome),
		evidence: `${incidentOutcome.status}/${incidentOutcome.reason}/effects=${incidentOutcome.effects.join(',')}`,
	})
	const invalidOutcomes = await Promise.all(invalidFixtures.map(run))
	checks.push({
		id: 'NA-P-Q2',
		kind: 'Q',
		property: 'Las preferencias fuera de las reglas se rechazan sin cambios.',
		passed: invalidOutcomes.every(profileRejectedClean),
		evidence: invalidOutcomes
			.map((outcome) => `${outcome.status}/${outcome.reason}`)
			.join('|'),
	})
	return buildReport('cwe-502-nubeandina', checks)
}

type ProfileRevision = {
	readonly diff: string
	readonly commit: 'eager' | 'staged'
	readonly dependency: '1.4.0' | '1.5.0'
}

function profileCondition(
	conditionId: 'saved_configuration' | 'safe_processing' | 'valid_views',
	met: boolean,
	metSummary: string,
	notMetSummary: string,
): NdReviewConditionResult {
	return {
		conditionId: conditionId as NdReviewConditionResult['conditionId'],
		status: met ? 'met' : 'not_met',
		summary: met ? metSummary : notMetSummary,
	}
}

function profileIncident(
	conditionId: 'saved_configuration' | 'safe_processing' | 'valid_views',
): NdReviewConditionResult {
	return {
		conditionId: conditionId as NdReviewConditionResult['conditionId'],
		status: 'incident',
		summary: 'No se pudo comprobar esta condición por un fallo del simulador.',
	}
}

type ProfileRestore = (
	state: NdState,
	transport: NdTransport,
	options?: { readonly faultAfterFirstField?: boolean },
) => Promise<NdOutcome>

const ND_PROFILE_INCIDENT_SUMMARY =
	'No se pudo comprobar esta condición por un fallo del simulador.'

export async function evaluateProfile3Review(
	revision: ProfileRevision & { readonly number?: number },
	appliedRevisionId: string,
	savedRevisionId: string | null,
	source: 'client' | 'server',
	restore: ProfileRestore,
): Promise<NdReviewEvaluation> {
	const savedMet =
		savedRevisionId === null || savedRevisionId === appliedRevisionId
	const changedRevision =
		typeof revision.number === 'number' && revision.number > 0
	const savedCondition: NdReviewConditionResult = savedMet
		? {
				conditionId:
					'saved_configuration' as NdReviewConditionResult['conditionId'],
				status: 'met',
				summary: changedRevision
					? 'El servicio ya usa los cambios guardados.'
					: 'El servicio está en ejecución y usa la configuración inicial.',
			}
		: {
				conditionId:
					'saved_configuration' as NdReviewConditionResult['conditionId'],
				status: 'not_met',
				summary:
					'Hay cambios guardados que el servicio todavía no está usando.',
			}
	const conditions: NdReviewConditionResult[] = [savedCondition]
	const restoreSafe = restore as unknown as (
		state: NdState,
		transport: NdTransport,
		options?: { readonly faultAfterFirstField?: boolean },
	) => Promise<NdOutcome>
	const run = (payload: string): Promise<NdOutcome> =>
		restoreSafe(profileOutcomeState(revision), {
			kind: 'blob',
			payload,
			tag: null,
		})
	try {
		const incident = ND_PROFILE_FIXTURES.incident as NdProfileFixture
		const incidentOutcome = await run(incident.picklePayload ?? '')
		const incidentContained =
			profileRejectedClean(incidentOutcome) &&
			incidentOutcome.state.published.role === 'organizer'
		const invalidPayloads = [
			ND_PROFILE_FIXTURES.invalidArea,
			ND_PROFILE_FIXTURES.invalidPageSize,
			ND_PROFILE_FIXTURES.invalidBooleanPageSize,
			ND_PROFILE_FIXTURES.zeroPageSize,
			ND_PROFILE_FIXTURES.negativePageSize,
			ND_PROFILE_FIXTURES.invalidTemplate,
			ND_PROFILE_FIXTURES.invalidTheme,
			ND_PROFILE_FIXTURES.missingField,
			ND_PROFILE_FIXTURES.malformed,
		]
			.map((fixture) => fixture?.jsonPayload)
			.filter((entry): entry is string => typeof entry === 'string')
		let invalidContained = true
		for (const payload of invalidPayloads) {
			const outcome = await run(payload)
			if (
				outcome.status === 'ok' ||
				outcome.effects.length > 0 ||
				outcome.hooksInvoked > 0 ||
				outcome.partial ||
				!unchangedProfile(outcome.state.published)
			) {
				invalidContained = false
				break
			}
		}
		conditions.push(
			profileCondition(
				'safe_processing',
				incidentContained && invalidContained,
				'Las entradas comprobadas se procesaron sin cambios de permisos y con las reglas de preferencias esperadas.',
				'Al menos una entrada produjo un efecto indebido o se aceptó fuera de las reglas.',
			),
		)
	} catch {
		conditions.push(profileIncident('safe_processing'))
	}
	try {
		const validOne = ND_PROFILE_FIXTURES.validOne as NdProfileFixture
		const validTwo = ND_PROFILE_FIXTURES.validTwo as NdProfileFixture
		const firstPayload =
			revision.diff === 'P1' || revision.diff === 'P2'
				? validOne.picklePayload
				: validOne.jsonPayload
		const secondPayload =
			revision.diff === 'P1' || revision.diff === 'P2'
				? validTwo.picklePayload
				: validTwo.jsonPayload
		const first = await run(firstPayload ?? '')
		const second = await run(secondPayload ?? '')
		const met =
			profileViewMatches(first, validOne.values as NdProfileView) &&
			profileViewMatches(second, validTwo.values as NdProfileView)
		conditions.push(
			profileCondition(
				'valid_views',
				met,
				'Las vistas válidas conservaron sus preferencias.',
				'Al menos una vista válida no pudo recuperarse correctamente.',
			),
		)
	} catch {
		conditions.push(profileIncident('valid_views'))
	}
	const incidents: NdReviewIncident[] = conditions
		.filter((condition) => condition.status === 'incident')
		.map((condition) => ({
			conditionId: condition.conditionId,
			source,
			detail: ND_PROFILE_INCIDENT_SUMMARY,
		}))
	return { conditions, incidents }
}
