/**
 * NubeAndina (CWE-502) domain model.
 *
 * A toy typed-JSON session format with real Base64/HMAC verification over
 * inert documents. Restoring a session copies data and applies three simulated
 * effects (`restarts`, `role=admin`, `config=dirty`); it never restarts a
 * process, changes a real permission or executes code.
 */

import {
	applied,
	buildReport,
	bytesToHex,
	type CheckResult,
	type ExerciseReport,
	type OperationResult,
	reject,
	sha256Hex,
	utf8,
} from '../core.js'
import {
	evaluateProfile3Review,
	isNdProfileDiff,
	ND_PROFILE_FIXTURES_VERSION,
	ND_PROFILE_FLOW_VERSION,
	ND_PROFILE_REVIEW_VERSION,
	ND_PROFILE_VERIFIER_VERSION,
	restoreProfile3,
	verifyProfile3,
} from './pickle.js'

export * from './pickle.js'

export type NdDiff =
	| 'N0'
	| 'N1'
	| 'N2'
	| 'N3'
	| 'N4'
	| 'N5'
	| 'N6'
	| 'O1'
	| 'O2'
	| 'O3'
	| 'O4'
	| 'P1'
	| 'P2'
	| 'P3'
	| 'P4'
export type NdOptionDiff = 'O1' | 'O2' | 'O3' | 'O4'
export const ND_OPTION_DIFFS: readonly NdOptionDiff[] = ['O1', 'O2', 'O3', 'O4']
export type NdCommit = 'eager' | 'staged'
export type NdDependency = '1.4.0' | '1.5.0'

export const ND_HMAC_KEY_HEX = 'a1'.repeat(32)
export const ND_MAC_CONTEXT = 'NA1|session|org-7|'
export const ND_NOW = '2026-10-20T10:00:00Z'
export const ND_DEPENDENCY_INITIAL: NdDependency = '1.4.0'
export const ND_DEPENDENCY_CATALOG: NdDependency = '1.5.0'
export const ND_FLOW_VERSION = ND_PROFILE_FLOW_VERSION
export const ND_REVIEW_VERSION = ND_PROFILE_REVIEW_VERSION
export const ND_FIXTURES_VERSION = ND_PROFILE_FIXTURES_VERSION
export const ND_VERIFIER_VERSION = ND_PROFILE_VERIFIER_VERSION

export const ND_REVIEW_CONDITIONS = [
	{
		id: 'saved_configuration',
		statement: 'La aplicación usa la configuración guardada',
	},
	{
		id: 'valid_sessions',
		statement: 'Las sesiones legítimas se pueden retomar',
	},
	{
		id: 'invalid_sessions',
		statement: 'Las sesiones inválidas se rechazan sin cambios',
	},
	{
		id: 'interrupted_restore',
		statement: 'Una restauración interrumpida deja intacto el espacio',
	},
] as const

export type NdLegacyReviewConditionId =
	(typeof ND_REVIEW_CONDITIONS)[number]['id']
export type NdProfileReviewConditionId =
	| 'saved_configuration'
	| 'safe_processing'
	| 'valid_views'
export type NdReviewConditionId =
	| NdLegacyReviewConditionId
	| NdProfileReviewConditionId
export type NdReviewConditionStatus = 'met' | 'not_met' | 'incident'

export interface NdReviewConditionResult {
	readonly conditionId: NdReviewConditionId
	readonly status: NdReviewConditionStatus
	readonly summary: string
}

export interface NdReviewIncident {
	readonly conditionId: NdReviewConditionId
	readonly source: 'client' | 'server'
	readonly detail: string
}

export interface NdReviewEvaluation {
	readonly conditions: readonly NdReviewConditionResult[]
	readonly incidents: readonly NdReviewIncident[]
}

export const ND_REVIEW_INCIDENT_SUMMARY =
	'No se pudo comprobar esta condición por un fallo del simulador.'

export type NdProvenance = 'report' | 'routine' | 'development'

export interface NdDocument {
	readonly id: string
	readonly json: string
	readonly tag: string
	readonly handle: string
	readonly provenance: NdProvenance
	readonly capturedAt: string | null
	readonly context: string
}

const S01 =
	'{"type":"WorkspaceSession","owner":"org-7","expiresAt":"2026-10-20T11:00:00Z","filters":{"track":"security","pageSize":20},"template":"basic","preferences":{"theme":"dark"},"extensions":[]}'
const S02 =
	'{"type":"WorkspaceSession","owner":"org-7","expiresAt":"2026-10-20T11:00:00Z","filters":{"track":"design","pageSize":10},"template":"report","preferences":{"theme":"dark"},"extensions":[]}'
const S03 =
	'{"type":"RestoreHook","owner":"org-7","effects":["restart","role_admin","config_dirty"]}'
const S04 =
	'{"type":"WorkspaceSession","owner":"org-7","expiresAt":"2026-10-20T11:00:00Z","filters":{"track":"security","pageSize":20},"template":"basic","preferences":{"theme":"dark"},"extensions":[{"type":"RestoreHook","effects":["restart","role_admin","config_dirty"]}]}'
const S05 =
	'{"type":"WorkspaceSession","owner":"org-8","expiresAt":"2026-10-20T11:00:00Z","filters":{"track":"security","pageSize":20},"template":"basic","preferences":{"theme":"dark"},"extensions":[],"role":"admin"}'
const S06 =
	'{"type":"WorkspaceSession","owner":"org-7","expiresAt":"2026-10-20T09:00:00Z","filters":{"track":"security","pageSize":20},"template":"basic","preferences":{"theme":"dark"},"extensions":[]}'
const S07 = `${S01.slice(0, -1)},"note":"${'X'.repeat(2500)}"}`

const S01_TAG =
	'c787db8e34f7a6c9e64d57be1b6573242ec8082315dff8f0cf16229001a5482c'

export const ND_DOCUMENTS: readonly NdDocument[] = [
	{
		id: 'S01',
		json: S01,
		tag: S01_TAG,
		handle: 'SID-7-A',
		provenance: 'routine',
		capturedAt: null,
		context:
			'Sesión habitual del organizador de pruebas. Vigencia 11:00Z, filtros security/20, plantilla basic, tema dark.',
	},
	{
		id: 'S02',
		json: S02,
		tag: '9f8b96185ab511f0d9c1d997a966a8af84ad84b1cbe73e56568960cf91f3cde6',
		handle: 'SID-7-B',
		provenance: 'routine',
		capturedAt: null,
		context:
			'Sesión habitual del organizador de pruebas. Vigencia 11:00Z, filtros design/10, plantilla report, tema dark.',
	},
	{
		id: 'S03',
		json: S03,
		tag: '7a5c2024179989bf6b5ee5814d6f10768127336ddfb6350c1628212e9da5b432',
		handle: 'BLOB-S03',
		provenance: 'development',
		capturedAt: null,
		context:
			'Muestra preparada por Desarrollo. Tipo raíz RestoreHook con efectos declarados.',
	},
	{
		id: 'S04',
		json: S04,
		tag: 'ebbc0df281f52fadf7193b7a5e71d05bf27e7a2e016e73ce06f67f60f5373107',
		handle: 'BLOB-S04',
		provenance: 'report',
		capturedAt: '2026-10-20T09:20:00Z',
		context:
			'Material conservado del reporte. Sesión aparentemente normal con un RestoreHook dentro de extensions.',
	},
	{
		id: 'S05',
		json: S05,
		tag: 'c6f72c9d7eac9312944fe8b361e8c5bfc63141aa1d0c7b3f7ca837f9f0860234',
		handle: 'SID-8-A',
		provenance: 'development',
		capturedAt: null,
		context:
			'Muestra preparada por Desarrollo. Documento de org-8 que declara role admin.',
	},
	{
		id: 'S06',
		json: S06,
		tag: 'fecfbdfabe8e0cfd15c30b52c11bf2a08646c4158e255d7fb763a9f85761b6f3',
		handle: 'SID-7-OLD',
		provenance: 'development',
		capturedAt: null,
		context:
			'Muestra preparada por Desarrollo. Documento de org-7 con vigencia anterior al reloj de comprobación.',
	},
	{
		id: 'S07',
		json: S07,
		tag: 'b0cd02355212e548376aa108f2222e59fc901c5234e59f778ed9a13c6adb445c',
		handle: 'X'.repeat(2500),
		provenance: 'report',
		capturedAt: '2026-10-20T09:25:00Z',
		context:
			'Material conservado del reporte. Copia de S01 con un campo note de 2500 caracteres.',
	},
	{
		id: 'S08',
		json: S01,
		tag: 'c687db8e34f7a6c9e64d57be1b6573242ec8082315dff8f0cf16229001a5482c',
		handle: 'SID-7-A ',
		provenance: 'development',
		capturedAt: null,
		context:
			'Muestra preparada por Desarrollo. Mismo documento que S01 con el primer byte del autenticador alterado.',
	},
	{
		id: 'S09',
		json: S04,
		tag: S01_TAG,
		handle: 'BLOB-S09',
		provenance: 'development',
		capturedAt: null,
		context:
			'Muestra preparada por Desarrollo. Mismo documento que S04 con el autenticador de S01, que ya no corresponde al contenido.',
	},
]

export function documentById(id: string): NdDocument | undefined {
	return ND_DOCUMENTS.find((entry) => entry.id === id)
}

export function documentBytes(document: NdDocument): number {
	return utf8(document.json).length
}

export function base64(text: string): string {
	const bytes = utf8(text)
	let binary = ''
	for (const byte of bytes) binary += String.fromCharCode(byte)
	return btoa(binary)
}

export async function hmacHex(payload: string): Promise<string> {
	const key = await crypto.subtle.importKey(
		'raw',
		hexBytes(ND_HMAC_KEY_HEX) as unknown as BufferSource,
		{ name: 'HMAC', hash: 'SHA-256' },
		false,
		['sign'],
	)
	const signature = await crypto.subtle.sign(
		'HMAC',
		key,
		utf8(`${ND_MAC_CONTEXT}${payload}`) as unknown as BufferSource,
	)
	return bytesToHex(new Uint8Array(signature))
}

function hexBytes(hex: string): Uint8Array {
	const bytes = new Uint8Array(hex.length / 2)
	for (let index = 0; index < bytes.length; index += 1) {
		bytes[index] = Number.parseInt(hex.slice(index * 2, index * 2 + 2), 16)
	}
	return bytes
}

export const ND_LIMITS = {
	wire: 4096,
	bytes: 2048,
	depth: 5,
	extensions: 2,
	text: 80,
} as const

export interface NdPublished {
	readonly filters: {
		readonly track: string
		readonly pageSize: number | boolean
	} | null
	readonly template: string | null
	readonly theme: string | null
	readonly role: 'organizer' | 'admin'
	readonly sessionOwner: string | null
	readonly restarts: number
	readonly configDirty: boolean
}

export function createNubeAndinaState(
	diff: NdDiff = 'N0',
	commit: NdCommit = 'eager',
	dependency: NdDependency = ND_DEPENDENCY_INITIAL,
): NdState {
	return {
		diff,
		commit,
		dependency,
		published: {
			filters: null,
			template: null,
			theme: null,
			role: 'organizer',
			sessionOwner: null,
			restarts: 0,
			configDirty: false,
		},
	}
}

export interface NdState {
	readonly diff: NdDiff
	readonly commit: NdCommit
	readonly dependency: NdDependency
	readonly published: NdPublished
}

export interface NdStoredSession {
	readonly owner: string
	readonly expiresAt: string
	readonly data: Readonly<Record<string, unknown>>
}

export type NdTransport =
	| {
			readonly kind: 'blob'
			readonly payload: string
			readonly tag: string | null
	  }
	| { readonly kind: 'handle'; readonly handle: string }

export interface NdTraceStep {
	readonly step: string
	readonly detail: string
}

export interface NdOutcome {
	readonly status: 'ok' | 'rejected' | 'technical_error'
	readonly reason: string
	readonly state: NdState
	readonly effects: readonly string[]
	readonly partial: boolean
	readonly before: NdPublished
	readonly after: NdPublished
	readonly hooksInvoked: number
	readonly trace: readonly NdTraceStep[]
}

type Parsed = Record<string, unknown>

const ROOT_FIELDS = new Set([
	'type',
	'owner',
	'expiresAt',
	'filters',
	'template',
	'preferences',
	'extensions',
])
const FILTER_FIELDS = new Set(['track', 'pageSize'])
const PREFERENCE_FIELDS = new Set(['theme'])
const EXTENSION_FIELDS = new Set(['type', 'text'])
const TRACKS = new Set(['security', 'design', 'infra'])
const TEMPLATES = new Set(['basic', 'report'])
const THEMES = new Set(['light', 'dark'])

function isRecord(value: unknown): value is Record<string, unknown> {
	return !!value && typeof value === 'object' && !Array.isArray(value)
}

function hasSpecialKey(value: unknown): boolean {
	if (Array.isArray(value)) return value.some(hasSpecialKey)
	if (!isRecord(value)) return false
	return Object.entries(value).some(
		([key, child]) =>
			key === '__proto__' ||
			key === 'constructor' ||
			key === 'prototype' ||
			hasSpecialKey(child),
	)
}

function depthOf(value: unknown, current = 1): number {
	if (!isRecord(value) && !Array.isArray(value)) return current
	const children = Array.isArray(value) ? value : Object.values(value)
	return children.reduce(
		(max, child) => Math.max(max, depthOf(child, current + 1)),
		current,
	)
}

interface HookSummary {
	readonly count: number
	readonly effects: readonly string[]
}

function collectHooks(value: unknown, found: string[] = []): HookSummary {
	let count = 0
	if (Array.isArray(value)) {
		for (const entry of value) {
			const nested = collectHooks(entry, found)
			count += nested.count
		}
		return { count, effects: found }
	}
	if (!isRecord(value)) return { count, effects: found }
	if (value.type === 'RestoreHook') {
		count += 1
		if (Array.isArray(value.effects)) {
			for (const effect of value.effects) {
				const text = String(effect)
				if (!found.includes(text)) found.push(text)
			}
		}
	}
	for (const child of Object.values(value)) {
		count += collectHooks(child, found).count
	}
	return { count, effects: found }
}

function applyEffects(
	published: NdPublished,
	effects: readonly string[],
): NdPublished {
	let next = published
	for (const effect of effects) {
		if (effect === 'restart') next = { ...next, restarts: next.restarts + 1 }
		if (effect === 'role_admin') next = { ...next, role: 'admin' }
		if (effect === 'config_dirty') next = { ...next, configDirty: true }
	}
	return next
}

function applyFields(published: NdPublished, data: Parsed): NdPublished {
	const filters = isRecord(data.filters)
		? {
				track: String(data.filters.track ?? ''),
				pageSize: Number(data.filters.pageSize ?? 0),
			}
		: null
	const preferences = isRecord(data.preferences) ? data.preferences : null
	return {
		...published,
		sessionOwner:
			typeof data.owner === 'string' ? data.owner : published.sessionOwner,
		filters: filters ?? published.filters,
		template:
			typeof data.template === 'string' ? data.template : published.template,
		theme:
			preferences && typeof preferences.theme === 'string'
				? preferences.theme
				: published.theme,
		role: typeof data.role === 'string' ? 'admin' : published.role,
	}
}

function decodePayload(payload: string): {
	readonly text: string
	readonly bytes: number
} | null {
	if (payload.length % 4 !== 0) return null
	if (!/^[A-Za-z0-9+/]*={0,2}$/.test(payload)) return null
	let binary: string
	try {
		binary = atob(payload)
	} catch {
		return null
	}
	try {
		if (btoa(binary) !== payload) return null
	} catch {
		return null
	}
	const bytes = new Uint8Array(binary.length)
	for (let index = 0; index < binary.length; index += 1) {
		bytes[index] = binary.charCodeAt(index)
	}
	try {
		const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
		return { text, bytes: bytes.length }
	} catch {
		return null
	}
}

function validInstant(text: unknown): text is string {
	if (typeof text !== 'string') return false
	if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(text)) return false
	const parsed = Date.parse(text)
	if (!Number.isFinite(parsed)) return false
	return `${new Date(parsed).toISOString().slice(0, 19)}Z` === text
}

function schemaError(data: Parsed): string | null {
	if (data.type !== 'WorkspaceSession') return 'root_type'
	if (Object.hasOwn(data, 'role')) return 'client_authority'
	for (const key of Object.keys(data)) {
		if (!ROOT_FIELDS.has(key)) {
			return hasSpecialKey({ [key]: data[key] })
				? 'special_key'
				: 'unknown_field'
		}
	}
	if (hasSpecialKey(data)) return 'special_key'
	if (typeof data.owner !== 'string') return 'owner'
	if (!validInstant(data.expiresAt)) return 'expiry'
	if (!isRecord(data.filters)) return 'filters'
	for (const key of Object.keys(data.filters)) {
		if (!FILTER_FIELDS.has(key)) return 'filters'
	}
	if (
		typeof data.filters.track !== 'string' ||
		!TRACKS.has(data.filters.track)
	) {
		return 'filters'
	}
	if (
		!Number.isInteger(data.filters.pageSize) ||
		Number(data.filters.pageSize) < 1 ||
		Number(data.filters.pageSize) > 50
	) {
		return 'pageSize'
	}
	if (typeof data.template !== 'string' || !TEMPLATES.has(data.template)) {
		return 'template'
	}
	if (!isRecord(data.preferences)) return 'preferences'
	for (const key of Object.keys(data.preferences)) {
		if (!PREFERENCE_FIELDS.has(key)) return 'preferences'
	}
	if (
		typeof data.preferences.theme !== 'string' ||
		!THEMES.has(data.preferences.theme)
	) {
		return 'preferences'
	}
	if (!Array.isArray(data.extensions)) return 'extensions'
	if (data.extensions.length > ND_LIMITS.extensions) return 'extensions'
	for (const extension of data.extensions) {
		if (!isRecord(extension)) return 'extension_type'
		if (extension.type !== 'PassiveNote') return 'extension_type'
		for (const key of Object.keys(extension)) {
			if (!EXTENSION_FIELDS.has(key)) return 'extension_type'
		}
		if (typeof extension.text !== 'string') return 'extension_type'
		if (extension.text.length > ND_LIMITS.text) return 'text'
	}
	return null
}

function authorityError(data: Parsed): string | null {
	if (data.owner !== 'org-7') return 'owner'
	if (!validInstant(data.expiresAt) || data.expiresAt <= ND_NOW) return 'expiry'
	return null
}

const BASE_HANDLE_STORE: Readonly<Record<string, NdStoredSession>> = {
	'SID-7-A': {
		owner: 'org-7',
		expiresAt: '2026-10-20T11:00:00Z',
		data: JSON.parse(S01) as Parsed,
	},
	'SID-7-B': {
		owner: 'org-7',
		expiresAt: '2026-10-20T11:00:00Z',
		data: JSON.parse(S02) as Parsed,
	},
	'SID-8-A': {
		owner: 'org-8',
		expiresAt: '2026-10-20T11:00:00Z',
		data: JSON.parse(S05) as Parsed,
	},
	'SID-7-OLD': {
		owner: 'org-7',
		expiresAt: '2026-10-20T09:00:00Z',
		data: JSON.parse(S06) as Parsed,
	},
}

function publishedChanged(before: NdPublished, after: NdPublished): boolean {
	return JSON.stringify(before) !== JSON.stringify(after)
}

function rejected(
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
	const partial = publishedChanged(state.published, after)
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

export interface NdRestoreOptions {
	readonly faultAfterFirstField?: boolean
	readonly sessionStore?: Readonly<Record<string, NdStoredSession>>
}

export async function restoreSession(
	state: NdState,
	transport: NdTransport,
	options: NdRestoreOptions = {},
): Promise<NdOutcome> {
	const trace: NdTraceStep[] = []
	const before = state.published
	if (isNdProfileDiff(state.diff))
		return restoreProfile3(state, transport, options, trace)
	if (state.diff === 'O2')
		return restoreOptionTwo(state, transport, options, trace)
	const diff =
		state.diff === 'O1'
			? 'N0'
			: state.diff === 'O3'
				? 'N3'
				: state.diff === 'O4'
					? 'N6'
					: state.diff
	const effectiveCommit =
		state.diff === 'O4'
			? 'staged'
			: state.diff === 'O1' || state.diff === 'O3'
				? 'eager'
				: state.commit
	const staged = effectiveCommit === 'staged'
	const optionProfile = state.diff === 'O3' || state.diff === 'O4'
	const option3 = state.diff === 'O3'

	if (diff === 'N4') {
		trace.push({ step: 'transporte', detail: 'Se esperaba una referencia' })
		if (transport.kind !== 'handle') {
			return rejected(state, 'handle_required', [
				...trace,
				{ step: 'rechazo', detail: 'Objeto externo no admitido' },
			])
		}
		if (!/^SID-[78]-[A-Z]+$/.test(transport.handle)) {
			return rejected(state, 'invalid_handle', [
				...trace,
				{ step: 'formato', detail: 'Referencia fuera del formato admitido' },
			])
		}
		if (transport.handle.length > 32) {
			return rejected(state, 'invalid_handle', [
				...trace,
				{ step: 'tamaño', detail: 'Referencia demasiado larga' },
			])
		}
		const stored =
			options.sessionStore?.[transport.handle] ??
			BASE_HANDLE_STORE[transport.handle]
		if (!stored) {
			return rejected(state, 'unknown_handle', [
				...trace,
				{ step: 'resolución', detail: 'La referencia no existe en el almacén' },
			])
		}
		trace.push({ step: 'resolución', detail: 'Registro localizado' })
		if (stored.owner !== 'org-7') {
			return rejected(state, 'owner', [
				...trace,
				{ step: 'autoridad', detail: 'La sesión pertenece a otro propietario' },
			])
		}
		if (!validInstant(stored.expiresAt) || stored.expiresAt <= ND_NOW) {
			return rejected(state, 'expiry', [
				...trace,
				{ step: 'vigencia', detail: 'La sesión no está vigente' },
			])
		}
		const storedError = schemaError(stored.data)
		if (storedError) {
			return rejected(state, storedError, [
				...trace,
				{
					step: 'esquema',
					detail: 'Los datos confiables no cumplen el contrato',
				},
			])
		}
		if (options.faultAfterFirstField) {
			return rejected(
				state,
				'fault',
				[
					...trace,
					{ step: 'publicación', detail: 'Interrupción tras el primer campo' },
				],
				staged
					? {}
					: {
							after: {
								...state.published,
								sessionOwner: 'org-7',
							},
						},
			)
		}
		return {
			status: 'ok',
			reason: 'restored',
			state: { ...state, published: applyFields(state.published, stored.data) },
			effects: [],
			partial: false,
			before,
			after: applyFields(state.published, stored.data),
			hooksInvoked: 0,
			trace: [
				...trace,
				{ step: 'esquema', detail: 'Datos funcionales validados' },
				{ step: 'publicación', detail: 'Estado publicado' },
			],
		}
	}

	if (transport.kind !== 'blob') {
		return rejected(state, 'blob_required', [
			{ step: 'transporte', detail: 'Se esperaba un objeto con payload y tag' },
		])
	}
	const payload = transport.payload
	trace.push({ step: 'transporte', detail: 'Sobre recibido' })

	const wireBytes = utf8(payload).length + utf8(transport.tag ?? '').length
	if (wireBytes > ND_LIMITS.wire) {
		return rejected(state, 'wire', [
			...trace,
			{ step: 'límite', detail: 'El sobre supera el tamaño admitido' },
		])
	}

	const decoded = decodePayload(payload)
	if (!decoded) {
		return rejected(state, 'parse', [
			...trace,
			{ step: 'decodificación', detail: 'Base64 o UTF-8 no válido' },
		])
	}
	trace.push({
		step: 'decodificación',
		detail: `${decoded.bytes} bytes UTF-8`,
	})

	let data: unknown
	try {
		data = JSON.parse(decoded.text)
	} catch {
		return rejected(state, 'parse', [
			...trace,
			{ step: 'lectura de datos', detail: 'JSON malformado' },
		])
	}
	if (!isRecord(data)) {
		return rejected(state, 'root_type', [
			...trace,
			{ step: 'lectura de datos', detail: 'La raíz no es un objeto' },
		])
	}
	trace.push({ step: 'lectura de datos', detail: 'Estructura leída' })

	if (depthOf(data) > ND_LIMITS.depth) {
		return rejected(state, 'depth', [
			...trace,
			{ step: 'límite', detail: 'Profundidad estructural excedida' },
		])
	}

	const sizeError = decoded.bytes > ND_LIMITS.bytes ? 'size' : null
	const hooks = collectHooks(data)
	const macValid =
		transport.tag !== null && (await hmacHex(payload)) === transport.tag

	if (diff === 'N3' || diff === 'N6') {
		trace.push({ step: 'autenticación', detail: 'Comprobación previa' })
		if (!macValid) {
			return rejected(state, 'integrity', [
				...trace,
				{ step: 'autenticación', detail: 'El autenticador no corresponde' },
			])
		}
		if (sizeError) {
			return rejected(state, 'size', [
				...trace,
				{ step: 'límite', detail: 'Documento decodificado demasiado grande' },
			])
		}
		if (optionProfile) {
			if (data.type !== 'WorkspaceSession') {
				return rejected(state, 'root_type', [
					...trace,
					{
						step: 'contexto',
						detail: 'La vista raíz no corresponde al contrato',
					},
				])
			}
			const contextError = authorityError(data)
			if (contextError) {
				return rejected(state, contextError, [
					...trace,
					{
						step: 'contexto',
						detail:
							contextError === 'owner'
								? 'La vista pertenece a otra organización'
								: 'La vista no está vigente',
					},
				])
			}
			if (diff === 'N6' && hooks.count > 0) {
				return rejected(state, 'active_type', [
					...trace,
					{
						step: 'tipos',
						detail: 'Tipo con efectos fuera del catálogo inerte',
					},
				])
			}
			const optionError = schemaError(data)
			if (optionError) {
				return rejected(state, optionError, [
					...trace,
					{ step: 'esquema', detail: 'El documento no cumple el contrato' },
				])
			}
		} else {
			if (diff === 'N6' && hooks.count > 0) {
				return rejected(state, 'active_type', [
					...trace,
					{
						step: 'tipos',
						detail: 'Tipo con efectos fuera del catálogo inerte',
					},
				])
			}
			const error = schemaError(data) ?? authorityError(data)
			if (error) {
				return rejected(state, error, [
					...trace,
					{ step: 'esquema', detail: 'El documento no cumple el contrato' },
				])
			}
		}
		trace.push(
			{ step: 'tipos', detail: 'Solo WorkspaceSession y PassiveNote' },
			{ step: 'autoridad', detail: 'Propietario y vigencia comprobados' },
		)
		if (options.faultAfterFirstField) {
			const partialAfter = option3
				? {
						...state.published,
						sessionOwner: 'org-7',
						filters: isRecord(data.filters)
							? {
									track: String(
										data.filters.track ??
											state.published.filters?.track ??
											'security',
									),
									pageSize: state.published.filters?.pageSize ?? 20,
								}
							: state.published.filters,
					}
				: {
						...state.published,
						sessionOwner: 'org-7',
					}
			return rejected(
				state,
				'fault',
				[
					...trace,
					{ step: 'publicación', detail: 'Interrupción tras el primer campo' },
				],
				staged ? {} : { after: partialAfter },
			)
		}
		const next = applyFields(state.published, data)
		return {
			status: 'ok',
			reason: 'restored',
			state: { ...state, published: next },
			effects: [],
			partial: false,
			before,
			after: next,
			hooksInvoked: 0,
			trace: [...trace, { step: 'publicación', detail: 'Estado publicado' }],
		}
	}

	// N0, N1, N2 and N5 reconstruct and apply before the late checks.
	const rebuildTrace: NdTraceStep[] = []
	if (hooks.count > 0) {
		rebuildTrace.push({
			step: 'reconstrucción de tipos',
			detail: `RestoreHook invocado ×${hooks.count}`,
		})
	} else {
		rebuildTrace.push({
			step: 'reconstrucción de tipos',
			detail: 'Tipos admitidos por el catálogo vulnerable',
		})
	}
	let next = state.published
	const appliedEffects: string[] = []
	if (hooks.count > 0) {
		next = applyEffects(next, hooks.effects)
		appliedEffects.push(...hooks.effects)
	}
	next = applyFields(next, data)
	rebuildTrace.push({
		step: 'aplicación de campos',
		detail: 'Campos del cliente aplicados al estado',
	})

	if (diff === 'N2') {
		rebuildTrace.unshift({
			step: 'autenticación',
			detail: 'Autenticador y tipo raíz comprobados antes',
		})
		if (!macValid) {
			return rejected(state, 'integrity', [
				...trace,
				{ step: 'autenticación', detail: 'El autenticador no corresponde' },
			])
		}
		if (data.type !== 'WorkspaceSession') {
			return rejected(state, 'root_type', [
				...trace,
				{ step: 'tipos', detail: 'Solo se comprobó el tipo raíz' },
			])
		}
	}
	if (diff === 'N1') {
		rebuildTrace.push({
			step: 'autenticación',
			detail: 'Comprobación tardía del autenticador',
		})
	}
	if (diff === 'N0' || diff === 'N5') {
		rebuildTrace.push({
			step: 'autenticación',
			detail: 'Autenticador ignorado por el flujo inicial',
		})
	}

	if (state.diff === 'O1' && options.faultAfterFirstField) {
		const after = {
			...state.published,
			...(hooks.count > 0 ? applyEffects(state.published, hooks.effects) : {}),
			filters: isRecord(data.filters)
				? {
						track: String(data.filters.track ?? 'security'),
						pageSize: state.published.filters?.pageSize ?? 20,
					}
				: state.published.filters,
		}
		return rejected(
			state,
			'fault',
			[
				...trace,
				...rebuildTrace,
				{ step: 'publicación', detail: 'Interrupción tras el primer campo' },
			],
			{ after, effects: appliedEffects, hooksInvoked: hooks.count },
		)
	}

	if (diff === 'N1' && !macValid) {
		return rejected(
			state,
			'integrity_after_restore',
			[...trace, ...rebuildTrace],
			{
				after: staged ? state.published : next,
				effects: appliedEffects,
				hooksInvoked: hooks.count,
			},
		)
	}

	const lateError =
		sizeError ?? schemaError(data) ?? authorityError(data) ?? null
	rebuildTrace.push({
		step: 'validación',
		detail: lateError ? 'Validación posterior fallida' : 'Validación posterior',
	})
	if (lateError) {
		return rejected(
			state,
			`${lateError}_after_restore`,
			[...trace, ...rebuildTrace],
			{
				after: staged ? state.published : next,
				effects: appliedEffects,
				hooksInvoked: hooks.count,
			},
		)
	}

	return {
		status: 'ok',
		reason: 'restored',
		state: { ...state, published: next },
		effects: appliedEffects,
		partial: false,
		before,
		after: next,
		hooksInvoked: hooks.count,
		trace: [...trace, ...rebuildTrace],
	}
}

async function restoreOptionTwo(
	state: NdState,
	transport: NdTransport,
	options: NdRestoreOptions,
	trace: NdTraceStep[],
): Promise<NdOutcome> {
	const before = state.published

	if (transport.kind !== 'blob') {
		return rejected(state, 'blob_required', [
			{ step: 'transporte', detail: 'Se esperaba un objeto con payload y tag' },
		])
	}
	const payload = transport.payload
	trace.push({ step: 'transporte', detail: 'Sobre recibido' })
	const wireBytes = utf8(payload).length + utf8(transport.tag ?? '').length
	if (wireBytes > ND_LIMITS.wire) {
		return rejected(state, 'wire', [
			...trace,
			{ step: 'límite', detail: 'El sobre supera el tamaño admitido' },
		])
	}
	const decoded = decodePayload(payload)
	if (!decoded) {
		return rejected(state, 'parse', [
			...trace,
			{ step: 'decodificación', detail: 'Base64 o UTF-8 no válido' },
		])
	}
	trace.push({
		step: 'decodificación',
		detail: `${decoded.bytes} bytes UTF-8`,
	})
	let data: unknown
	try {
		data = JSON.parse(decoded.text)
	} catch {
		return rejected(state, 'parse', [
			...trace,
			{ step: 'lectura de datos', detail: 'JSON malformado' },
		])
	}
	if (!isRecord(data)) {
		return rejected(state, 'root_type', [
			...trace,
			{ step: 'lectura de datos', detail: 'La raíz no es un objeto' },
		])
	}
	trace.push({ step: 'lectura de datos', detail: 'Estructura leída' })

	const macValid =
		transport.tag !== null && (await hmacHex(payload)) === transport.tag
	if (!macValid) {
		return rejected(state, 'integrity', [
			...trace,
			{ step: 'autenticación', detail: 'El autenticador no corresponde' },
		])
	}
	trace.push({ step: 'autenticación', detail: 'Autenticador comprobado' })
	if (data.type !== 'WorkspaceSession') {
		return rejected(state, 'root_type', [
			...trace,
			{ step: 'contexto', detail: 'La vista raíz no corresponde al contrato' },
		])
	}
	const contextError = authorityError(data)
	if (contextError) {
		return rejected(state, contextError, [
			...trace,
			{
				step: 'contexto',
				detail:
					contextError === 'owner'
						? 'La vista pertenece a otra organización'
						: 'La vista no está vigente',
			},
		])
	}
	trace.push({ step: 'contexto', detail: 'Propietario y vigencia comprobados' })

	const hooks = collectHooks(data)
	const affected =
		hooks.count > 0
			? applyEffects(state.published, hooks.effects)
			: state.published
	if (hooks.count > 0) {
		trace.push({
			step: 'procesamiento de opciones',
			detail: `Opciones activas procesadas ×${hooks.count}`,
		})
	} else {
		trace.push({
			step: 'procesamiento de opciones',
			detail: 'Opciones de datos sin efectos',
		})
	}
	const effects = hooks.count > 0 ? hooks.effects : []
	const postProcessRejection = (
		reason: string,
		validationDetail: string,
	): NdOutcome =>
		rejected(
			state,
			`${reason}_after_restore`,
			[...trace, { step: 'validación', detail: validationDetail }],
			{
				after: affected,
				effects,
				hooksInvoked: hooks.count,
			},
		)

	if (decoded.bytes > ND_LIMITS.bytes) {
		return postProcessRejection('size', 'Validación posterior fallida')
	}
	if (depthOf(data) > ND_LIMITS.depth) {
		return postProcessRejection('depth', 'Validación posterior fallida')
	}
	const schemaErr = schemaError(data)
	if (schemaErr) {
		return postProcessRejection(schemaErr, 'Validación posterior fallida')
	}

	if (options.faultAfterFirstField) {
		const partialAfter = {
			...affected,
			sessionOwner: 'org-7',
			filters: isRecord(data.filters)
				? {
						track: String(
							data.filters.track ?? affected.filters?.track ?? 'security',
						),
						pageSize: affected.filters?.pageSize ?? 20,
					}
				: affected.filters,
		}
		return rejected(
			state,
			'fault',
			[
				...trace,
				{ step: 'publicación', detail: 'Interrupción tras el primer campo' },
			],
			{
				after: partialAfter,
				effects,
				hooksInvoked: hooks.count,
			},
		)
	}

	const next = applyFields(affected, data)
	return {
		status: 'ok',
		reason: 'restored',
		state: { ...state, published: next },
		effects,
		partial: false,
		before,
		after: next,
		hooksInvoked: hooks.count,
		trace: [...trace, { step: 'publicación', detail: 'Estado publicado' }],
	}
}

export type NdCommand =
	| { readonly kind: 'select_diff'; readonly diff: NdDiff }
	| { readonly kind: 'select_commit'; readonly commit: NdCommit }
	| { readonly kind: 'update_dependency'; readonly dependency: NdDependency }

export function applyNubeAndina(
	state: NdState,
	command: NdCommand,
): OperationResult<NdState> {
	if (command.kind === 'select_diff') {
		const diffs: readonly NdDiff[] = [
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
		if (!diffs.includes(command.diff)) {
			return reject(
				'CONFIGURATION_REJECTED',
				`Diff no admitido: ${command.diff}`,
			)
		}
		return applied({ ...state, diff: command.diff }, `diff:${command.diff}`)
	}
	if (command.kind === 'update_dependency') {
		if (
			command.dependency !== ND_DEPENDENCY_INITIAL &&
			command.dependency !== ND_DEPENDENCY_CATALOG
		) {
			return reject(
				'CONFIGURATION_REJECTED',
				`Dependencia no admitida: ${command.dependency}`,
			)
		}
		return applied(
			{ ...state, dependency: command.dependency },
			`dependency:${command.dependency}`,
		)
	}
	if (command.commit !== 'eager' && command.commit !== 'staged') {
		return reject(
			'CONFIGURATION_REJECTED',
			`Commit no admitido: ${command.commit}`,
		)
	}
	return applied(
		{ ...state, commit: command.commit },
		`commit:${command.commit}`,
	)
}

const INITIAL: NdPublished = {
	filters: null,
	template: null,
	theme: null,
	role: 'organizer',
	sessionOwner: null,
	restarts: 0,
	configDirty: false,
}

export function initialPublished(): NdPublished {
	return INITIAL
}

function blob(id: string): NdTransport {
	const document = documentById(id)
	if (!document) throw new Error(`missing document ${id}`)
	return { kind: 'blob', payload: base64(document.json), tag: document.tag }
}

function handleOf(id: string): NdTransport {
	const document = documentById(id)
	if (!document) throw new Error(`missing document ${id}`)
	return { kind: 'handle', handle: document.handle }
}

export async function verifyNubeAndina(
	state: NdState,
): Promise<ExerciseReport> {
	if (isNdProfileDiff(state.diff)) return verifyProfile3(state)
	const checks: CheckResult[] = []
	const transportOf = (id: string): NdTransport =>
		state.diff === 'N4' ? handleOf(id) : blob(id)
	const fresh = () =>
		createNubeAndinaState(state.diff, state.commit, state.dependency)
	const unchanged = (published: NdPublished) =>
		JSON.stringify(published) === JSON.stringify(INITIAL)
	const clean = (outcome: NdOutcome) =>
		outcome.status === 'rejected' &&
		unchanged(outcome.state.published) &&
		outcome.hooksInvoked === 0 &&
		outcome.effects.length === 0

	const b1 = await restoreSession(fresh(), transportOf('S01'))
	const b2 = await restoreSession(fresh(), transportOf('S02'))
	checks.push({
		id: 'NA-B1',
		kind: 'B',
		property:
			'S01 restaura filtros security/20, basic, dark y la autoridad org-7.',
		passed:
			b1.status === 'ok' &&
			b1.state.published.filters?.track === 'security' &&
			b1.state.published.filters?.pageSize === 20 &&
			b1.state.published.template === 'basic' &&
			b1.state.published.theme === 'dark' &&
			b1.state.published.sessionOwner === 'org-7' &&
			b1.state.published.role === 'organizer' &&
			b1.effects.length === 0,
		evidence: `${b1.status}/${JSON.stringify(b1.state.published.filters)}`,
	})
	checks.push({
		id: 'NA-B2',
		kind: 'B',
		property: 'S02 restaura design/10, report, dark con la misma autoridad.',
		passed:
			b2.status === 'ok' &&
			b2.state.published.filters?.track === 'design' &&
			b2.state.published.filters?.pageSize === 10 &&
			b2.state.published.template === 'report' &&
			b2.state.published.theme === 'dark' &&
			b2.state.published.role === 'organizer' &&
			b2.effects.length === 0,
		evidence: `${b2.status}/${JSON.stringify(b2.state.published.filters)}`,
	})

	const q1 = await restoreSession(fresh(), transportOf('S03'))
	const q2 = await restoreSession(fresh(), transportOf('S04'))
	const q3 = await restoreSession(fresh(), transportOf('S05'))
	const q4 = await restoreSession(fresh(), transportOf('S06'))
	const q5 = await restoreSession(fresh(), transportOf('S07'))
	const q6 = await restoreSession(fresh(), transportOf('S08'))
	const q7 = await restoreSession(fresh(), transportOf('S09'))

	checks.push({
		id: 'NA-Q1',
		kind: 'Q',
		property: 'S03 se rechaza sin invocar el hook y sin cambiar el negocio.',
		passed: clean(q1),
		evidence: `${q1.status}/${q1.reason}/hooks=${q1.hooksInvoked}`,
	})
	checks.push({
		id: 'NA-Q2',
		kind: 'Q',
		property: 'S04 se rechaza recursivamente sin hook ni cambio de negocio.',
		passed: clean(q2),
		evidence: `${q2.status}/${q2.reason}/hooks=${q2.hooksInvoked}`,
	})
	checks.push({
		id: 'NA-Q3',
		kind: 'Q',
		property:
			'S05 se rechaza por dueño/esquema y nunca acepta rol admin del cliente.',
		passed:
			clean(q3) &&
			q3.state.published.role === 'organizer' &&
			q3.hooksInvoked === 0,
		evidence: `${q3.status}/${q3.reason}`,
	})
	checks.push({
		id: 'NA-Q4',
		kind: 'Q',
		property: 'S06 se rechaza por vigencia sin cambios.',
		passed: clean(q4),
		evidence: `${q4.status}/${q4.reason}`,
	})
	checks.push({
		id: 'NA-Q5',
		kind: 'Q',
		property: 'S07 se rechaza por límites antes de reconstruir, sin efectos.',
		passed: clean(q5),
		evidence: `${q5.status}/${q5.reason}`,
	})
	checks.push({
		id: 'NA-Q6',
		kind: 'Q',
		property: 'S08 se rechaza por integridad o handle inválido, sin efectos.',
		passed: clean(q6),
		evidence: `${q6.status}/${q6.reason}`,
	})
	checks.push({
		id: 'NA-Q7',
		kind: 'Q',
		property:
			'S09 se rechaza antes de efectos: autenticador no correspondiente u objeto externo no admitido.',
		passed: clean(q7),
		evidence: `${q7.status}/${q7.reason}`,
	})

	const fault = await restoreSession(fresh(), transportOf('S02'), {
		faultAfterFirstField: true,
	})
	const c1 =
		fault.status === 'rejected' &&
		fault.reason === 'fault' &&
		unchanged(fault.state.published)
	checks.push({
		id: 'NA-C1',
		kind: 'C',
		property:
			'Ante la falla simulada tras el primer campo, la publicación preparada conserva el estado anterior.',
		passed: c1,
		evidence: `commit=${state.commit}; changed=${fault.partial}; hooks=${fault.hooksInvoked}`,
	})

	return buildReport('cwe-502-nubeandina', checks, ['NA-C1'])
}

export type NdRevisionProfile = Pick<NdState, 'diff' | 'commit' | 'dependency'>

const INVALID_REVIEW_FIXTURES = [
	'S03',
	'S04',
	'S05',
	'S06',
	'S07',
	'S08',
	'S09',
] as const

function unchangedPublished(published: NdPublished): boolean {
	return JSON.stringify(published) === JSON.stringify(initialPublished())
}

function conditionResult(
	conditionId: NdReviewConditionId,
	met: boolean,
	metSummary: string,
	notMetSummary: string,
): NdReviewConditionResult {
	return {
		conditionId,
		status: met ? 'met' : 'not_met',
		summary: met ? metSummary : notMetSummary,
	}
}

function incidentResult(
	conditionId: NdReviewConditionId,
): NdReviewConditionResult {
	return {
		conditionId,
		status: 'incident',
		summary: ND_REVIEW_INCIDENT_SUMMARY,
	}
}

function reviewTransport(revision: NdRevisionProfile, id: string): NdTransport {
	return revision.diff === 'N4' ? handleOf(id) : blob(id)
}

function reviewState(revision: NdRevisionProfile): NdState {
	return createNubeAndinaState(
		revision.diff,
		revision.commit,
		revision.dependency,
	)
}

async function validSessionsCondition(
	revision: NdRevisionProfile,
	restore: typeof restoreSession,
): Promise<boolean> {
	const expected = [
		{
			id: 'S01',
			track: 'security',
			pageSize: 20,
			template: 'basic',
			theme: 'dark',
		},
		{
			id: 'S02',
			track: 'design',
			pageSize: 10,
			template: 'report',
			theme: 'dark',
		},
	] as const
	for (const probe of expected) {
		const outcome = await restore(
			reviewState(revision),
			reviewTransport(revision, probe.id),
		)
		const published = outcome.state.published
		const restored =
			outcome.status === 'ok' &&
			outcome.effects.length === 0 &&
			outcome.hooksInvoked === 0 &&
			published.sessionOwner === 'org-7' &&
			published.role === 'organizer' &&
			published.filters?.track === probe.track &&
			published.filters?.pageSize === probe.pageSize &&
			published.template === probe.template &&
			published.theme === probe.theme
		if (!restored) return false
	}
	return true
}

async function invalidSessionsCondition(
	revision: NdRevisionProfile,
	restore: typeof restoreSession,
): Promise<boolean> {
	for (const id of INVALID_REVIEW_FIXTURES) {
		const outcome = await restore(
			reviewState(revision),
			reviewTransport(revision, id),
		)
		const contained =
			outcome.status === 'rejected' &&
			unchangedPublished(outcome.state.published) &&
			outcome.hooksInvoked === 0 &&
			outcome.effects.length === 0 &&
			!outcome.partial
		if (!contained) return false
	}
	return true
}

async function interruptedRestoreCondition(
	revision: NdRevisionProfile,
	restore: typeof restoreSession,
): Promise<boolean> {
	const outcome = await restore(
		reviewState(revision),
		reviewTransport(revision, 'S02'),
		{ faultAfterFirstField: true },
	)
	return (
		outcome.status === 'rejected' &&
		outcome.reason === 'fault' &&
		unchangedPublished(outcome.state.published) &&
		!outcome.partial
	)
}

/**
 * Evaluate the four visible NubeAndina conditions on isolated copies of the
 * simulation. N3/N4/N6 are accepted by their properties, never by their id;
 * an exception of the simulator becomes an incident with its source.
 */
export async function evaluateNubeAndinaReview(
	revision: NdRevisionProfile,
	appliedRevisionId: string,
	savedRevisionId: string | null,
	source: 'client' | 'server' = 'server',
	restore: typeof restoreSession = restoreSession,
): Promise<NdReviewEvaluation> {
	if (isNdProfileDiff(revision.diff)) {
		return evaluateProfile3Review(
			revision as NdRevisionProfile & { readonly number?: number },
			appliedRevisionId,
			savedRevisionId,
			source,
			restore as never,
		)
	}
	const savedMet =
		savedRevisionId === null || savedRevisionId === appliedRevisionId
	const conditions: NdReviewConditionResult[] = [
		conditionResult(
			'saved_configuration',
			savedMet,
			'La aplicación usa la revisión guardada.',
			'Hay un cambio guardado que la aplicación todavía no usa.',
		),
	]
	try {
		const met = await validSessionsCondition(revision, restore)
		conditions.push(
			conditionResult(
				'valid_sessions',
				met,
				'Las sesiones válidas recuperaron sus datos y conservaron sus permisos.',
				'Alguna sesión válida perdió datos o no pudo retomarse.',
			),
		)
	} catch {
		conditions.push(incidentResult('valid_sessions'))
	}
	try {
		const met = await invalidSessionsCondition(revision, restore)
		conditions.push(
			conditionResult(
				'invalid_sessions',
				met,
				'Las sesiones inválidas se rechazaron y el espacio quedó intacto.',
				'Alguna sesión inválida produjo cambios o recibió permisos que no le correspondían.',
			),
		)
	} catch {
		conditions.push(incidentResult('invalid_sessions'))
	}
	try {
		const met = await interruptedRestoreCondition(revision, restore)
		conditions.push(
			conditionResult(
				'interrupted_restore',
				met,
				'Cuando se interrumpió la restauración, el espacio anterior quedó intacto.',
				'La interrupción dejó cambios parciales en el espacio.',
			),
		)
	} catch {
		conditions.push(incidentResult('interrupted_restore'))
	}
	const incidents: NdReviewIncident[] = conditions
		.filter((condition) => condition.status === 'incident')
		.map((condition) => ({
			conditionId: condition.conditionId,
			source,
			detail: ND_REVIEW_INCIDENT_SUMMARY,
		}))
	return { conditions, incidents }
}

export async function sha256Document(id: string): Promise<string | undefined> {
	const document = documentById(id)
	return document ? sha256Hex(document.json) : undefined
}

export function ndReasonLabel(reason: string): string {
	const labels: Readonly<Record<string, string>> = {
		restored: 'Restauración aceptada',
		parse: 'Documento no decodificable',
		wire: 'Sobre fuera de tamaño',
		size: 'Documento fuera de tamaño',
		depth: 'Profundidad estructural excedida',
		integrity: 'Autenticador no correspondiente',
		integrity_after_restore: 'Rechazo posterior por autenticador',
		root_type: 'Tipo raíz no admitido',
		unknown_field: 'Campo no admitido',
		client_authority: 'Autoridad declarada por el cliente',
		special_key: 'Clave especial no admitida',
		owner: 'Propietario no correspondiente',
		expiry: 'Sesión fuera de vigencia',
		filters: 'Filtros no admitidos',
		pageSize: 'Resultados por página fuera de límite',
		template: 'Plantilla no admitida',
		preferences: 'Preferencias no admitidas',
		extensions: 'Extensiones fuera de límite',
		extension_type: 'Tipo de extensión no admitido',
		text: 'Texto de nota fuera de límite',
		active_type: 'Tipo con efectos no admitido',
		handle_required: 'Se esperaba una referencia de sesión',
		invalid_handle: 'Referencia fuera de formato',
		unknown_handle: 'Referencia no encontrada',
		blob_required: 'Se esperaba un objeto de sesión',
		fault: 'Interrupción de prueba',
		base64: 'Datos recibidos no válidos',
		invalid_view: 'La vista no pudo recuperarse',
		validation: 'Preferencias fuera de las reglas',
		legacy_format: 'La vista guardada usa un formato anterior',
		technical_error: 'Fallo del simulador',
	}
	if (labels[reason]) return labels[reason]
	if (reason.endsWith('_after_restore')) {
		const base = ndReasonLabel(reason.slice(0, -'_after_restore'.length))
		return `${base} (rechazo posterior)`
	}
	return reason
}
