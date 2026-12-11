import {
	caseExtensionCapability,
	type InvestigatedCaseExtension,
	validateInvestigatedCaseExtension,
} from './investigated.js'

export const SCENARIO_SCHEMA_VERSION = 1 as const

export const SCENARIO_STATUSES = [
	'draft',
	'validated',
	'published',
	'archived',
] as const

export const SCENARIO_CAPABILITIES = [
	'asset-transfer',
	'attack-simulation',
	'authorization-matrix',
	'crypto-key-rotation',
	'digital-signature',
	'file-admission',
	'firewall',
	'hardening',
	'network-traffic',
	'phishing-email',
	'session-restore',
	'sql-query-binding',
	'terminal',
	'vpn',
] as const

export const SCENARIO_ENVIRONMENT_PROFILES = [
	'office-3d',
	'network-topology',
	'terminal-lab',
	'security-dashboard',
] as const

export const SCENARIO_EVENT_TYPES = [
	'Envío de activo',
	'Tráfico de red',
	'Conexión VPN',
	'n/a',
	'Completación de fase',
	'Completación de escenario',
	'Verificación de firma',
	'Verificación de acciones de un jugador en la simulación',
	'Envío de correo',
] as const

export type ScenarioStatus = (typeof SCENARIO_STATUSES)[number]
export type ScenarioCapability = (typeof SCENARIO_CAPABILITIES)[number]
export type ScenarioEnvironmentProfile =
	(typeof SCENARIO_ENVIRONMENT_PROFILES)[number]

export interface ScenarioIdentity {
	id: number
	slug: string
	titulo: string
	categoria: string
	descripcion: string
}

export interface ScenarioEnvironmentReference {
	profile: ScenarioEnvironmentProfile
	version: string
}

export interface ScenarioRevisionMetadata {
	schemaVersion: typeof SCENARIO_SCHEMA_VERSION
	revision: number
	status: ScenarioStatus
	capabilities: ScenarioCapability[]
	environment: ScenarioEnvironmentReference
	engineVersion: string
	assetCatalogVersion: string
	seed: number
	contentHash: string
}

export type ScenarioManifest<TDefinition extends ScenarioIdentity> =
	TDefinition &
		ScenarioRevisionMetadata & {
			readonly exercise?: InvestigatedCaseExtension
		}

export type ScenarioManifestOptions = Omit<
	ScenarioRevisionMetadata,
	'schemaVersion' | 'contentHash'
> & {
	readonly exercise?: InvestigatedCaseExtension
}

export interface ScenarioValidationResult {
	ok: boolean
	errors: string[]
}

const statusSet = new Set<string>(SCENARIO_STATUSES)
const capabilitySet = new Set<string>(SCENARIO_CAPABILITIES)
const environmentSet = new Set<string>(SCENARIO_ENVIRONMENT_PROFILES)
const eventTypeSet = new Set<string>(SCENARIO_EVENT_TYPES)

import { computeScenarioContentHash } from './hash.js'

export { computeScenarioContentHash, stableSerialize } from './hash.js'

export function createScenarioManifest<TDefinition extends ScenarioIdentity>(
	definition: TDefinition,
	options: ScenarioManifestOptions,
): ScenarioManifest<TDefinition> {
	const candidate = {
		...definition,
		...options,
		schemaVersion: SCENARIO_SCHEMA_VERSION,
	}
	return {
		...candidate,
		contentHash: computeScenarioContentHash(candidate),
	}
}

export function validateScenarioEnvelope(
	value: unknown,
): ScenarioValidationResult {
	const errors: string[] = []
	if (!value || typeof value !== 'object' || Array.isArray(value)) {
		return { ok: false, errors: ['manifest: must be an object'] }
	}

	const manifest = value as Record<string, unknown>
	if (!Number.isInteger(manifest.id) || Number(manifest.id) <= 0) {
		errors.push('id: must be a positive integer')
	}
	if (
		typeof manifest.slug !== 'string' ||
		!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(manifest.slug)
	) {
		errors.push('slug: must use lowercase kebab-case')
	}
	for (const field of ['titulo', 'categoria', 'descripcion'] as const) {
		if (typeof manifest[field] !== 'string' || !manifest[field].trim()) {
			errors.push(`${field}: must be a non-empty string`)
		}
	}
	if (manifest.schemaVersion !== SCENARIO_SCHEMA_VERSION) {
		errors.push(
			`schemaVersion: unsupported version ${String(manifest.schemaVersion)}`,
		)
	}
	if (!Number.isInteger(manifest.revision) || Number(manifest.revision) <= 0) {
		errors.push('revision: must be a positive integer')
	}
	if (typeof manifest.status !== 'string' || !statusSet.has(manifest.status)) {
		errors.push(`status: unsupported status "${String(manifest.status)}"`)
	}

	if (!Array.isArray(manifest.capabilities)) {
		errors.push('capabilities: must be an array')
	} else {
		const seen = new Set<string>()
		manifest.capabilities.forEach((capability, index) => {
			if (typeof capability !== 'string' || !capabilitySet.has(capability)) {
				errors.push(
					`capabilities[${index}]: unsupported cybersecurity capability "${String(capability)}"`,
				)
			}
			if (typeof capability === 'string' && seen.has(capability)) {
				errors.push(
					`capabilities[${index}]: duplicate capability "${capability}"`,
				)
			}
			if (typeof capability === 'string') seen.add(capability)
		})
	}

	if (manifest.exercise !== undefined) {
		const exercise = validateInvestigatedCaseExtension(manifest.exercise)
		errors.push(...exercise.errors)
		const extension = manifest.exercise as { caseId?: unknown }
		if (typeof extension.caseId === 'string') {
			const capability = caseExtensionCapability(extension.caseId)
			if (
				capability &&
				(!Array.isArray(manifest.capabilities) ||
					!manifest.capabilities.includes(capability))
			) {
				errors.push(
					`exercise.caseId: case "${extension.caseId}" requires capability "${capability}"`,
				)
			}
		}
	}

	const environment = manifest.environment
	if (
		!environment ||
		typeof environment !== 'object' ||
		Array.isArray(environment)
	) {
		errors.push('environment: must be an object')
	} else {
		const reference = environment as Record<string, unknown>
		if (
			typeof reference.profile !== 'string' ||
			!environmentSet.has(reference.profile)
		) {
			errors.push(
				`environment.profile: unsupported environment profile "${String(reference.profile)}"`,
			)
		}
		if (typeof reference.version !== 'string' || !reference.version.trim()) {
			errors.push('environment.version: must be a non-empty string')
		}
	}

	for (const field of ['engineVersion', 'assetCatalogVersion'] as const) {
		if (typeof manifest[field] !== 'string' || !manifest[field].trim()) {
			errors.push(`${field}: must be a non-empty string`)
		}
	}
	if (!Number.isInteger(manifest.seed) || Number(manifest.seed) < 0) {
		errors.push('seed: must be a non-negative integer')
	}
	if (
		typeof manifest.contentHash !== 'string' ||
		!/^sha256:[a-f0-9]{64}$/.test(manifest.contentHash)
	) {
		errors.push('contentHash: must use the sha256:<64 hex characters> format')
	}

	if (!Array.isArray(manifest.fases) || manifest.fases.length === 0) {
		errors.push('fases: must contain at least one phase')
	}
	if (!Array.isArray(manifest.eventos)) {
		errors.push('eventos: must be an array')
	} else {
		manifest.eventos.forEach((event, index) => {
			if (!event || typeof event !== 'object' || Array.isArray(event)) {
				errors.push(`eventos[${index}]: must be an object`)
				return
			}
			const type = (event as Record<string, unknown>).tipoEvento
			if (typeof type !== 'string' || !eventTypeSet.has(type)) {
				errors.push(
					`eventos[${index}].tipoEvento: unsupported event type "${String(type)}"`,
				)
			}
		})
	}
	if (!Array.isArray(manifest.ataques)) {
		errors.push('ataques: must be an array')
	}

	return { ok: errors.length === 0, errors }
}

export function verifyScenarioContentHash(value: unknown): boolean {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return false
	const manifest = value as Record<string, unknown>
	return manifest.contentHash === computeScenarioContentHash(manifest)
}

export * from './activity.js'
export * from './attempt.js'
export * from './caseEvidence.js'
export * from './investigated.js'
