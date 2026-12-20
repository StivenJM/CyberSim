/**
 * AndeanLogix (CWE-306) domain model.
 *
 * A closed request dispatcher over inert business state. Identity comes only
 * from the trusted session registry; request bodies, URLs and `X-Role` never
 * grant permission. Every rejection keeps `shipments` and `drivers` intact and
 * may only grow the observation log.
 */

import {
	applied,
	buildReport,
	type CheckResult,
	type ExerciseReport,
	type OperationResult,
	reject,
} from '../core.js'

export type AlActor =
	| 'anonymous'
	| 'expired'
	| 'tampered'
	| 'customer'
	| 'dispatcher'
	| 'support'

export type AlAction = 'cancel' | 'reassign' | 'reset' | 'tracking'
export type AlNetwork = 'public' | 'ops'
export type AlMethod = 'GET' | 'POST'

export type AlGuard =
	| 'ui_only'
	| 'cancel_only'
	| 'session_only'
	| 'request_roles'
	| 'server_roles'
export type AlIngress = 'public_and_ops' | 'ops_only' | 'closed'

export interface AlConfig {
	readonly guard: AlGuard
	readonly maintenanceBypass: boolean
	readonly adminIngress: AlIngress
	readonly adminService: boolean
	readonly publicTracking: boolean
}

export const AL_CONFIG_INITIAL: AlConfig = {
	guard: 'ui_only',
	maintenanceBypass: false,
	adminIngress: 'ops_only',
	adminService: true,
	publicTracking: true,
}

const HISTORICAL_TRACKING_STATUS: Readonly<
	Record<string, AlShipment['status']>
> = {
	'SH-299': 'cancelled',
	'SH-300': 'cancelled',
}

export interface AlShipment {
	readonly id: string
	readonly status: 'in_transit' | 'pending' | 'cancelled'
	readonly route: string
	readonly driver: string
}

export interface AlDriver {
	readonly id: string
	readonly credentialRevision: number
}

export interface AlState {
	readonly shipments: readonly AlShipment[]
	readonly drivers: readonly AlDriver[]
	readonly config: AlConfig
	readonly maintenance: boolean
	readonly audit: readonly string[]
}

export function createAndeanLogixState(
	config: AlConfig = AL_CONFIG_INITIAL,
): AlState {
	return {
		shipments: [
			{
				id: 'SH-301',
				status: 'in_transit',
				route: 'R1',
				driver: 'Mateo Herrera',
			},
			{
				id: 'SH-302',
				status: 'pending',
				route: 'R2',
				driver: 'Camila Salazar',
			},
		],
		drivers: [
			{ id: 'Mateo Herrera', credentialRevision: 7 },
			{ id: 'Camila Salazar', credentialRevision: 2 },
		],
		config,
		maintenance: false,
		audit: [],
	}
}

export interface AlRequest {
	readonly action: AlAction
	readonly method: AlMethod
	readonly network: AlNetwork
	readonly actor: AlActor
	/** Declared target; the dispatcher only accepts the catalogued ones. */
	readonly target?: string
	readonly payload?: Readonly<Record<string, unknown>>
	readonly headers?: Readonly<Record<string, string>>
}

export interface AlDecision {
	readonly status: number
	readonly reason: string
	readonly state: AlState
	readonly changed: boolean
	/** The request reached the handler instead of being blocked by ingress. */
	readonly reachedHandler: boolean
	/**
	 * The guard obtained and accepted a session from the trusted registry.
	 * A rejection after an invalid session reports `false`: the absence of a
	 * valid identity is not an authentication control.
	 */
	readonly identityChecked: boolean
}

/** Fixed security clock of the laboratory; it never follows the host clock. */
export const AL_SECURITY_CLOCK = '2026-03-02T09:00:00Z'

export interface AlSessionRecord {
	readonly actor: AlActor
	readonly valid: boolean
	readonly session: string | null
	readonly subject: string | null
	readonly role: 'customer' | 'dispatcher' | 'support' | null
	readonly expiresAt: string | null
	readonly note: string
}

const SESSIONS: Readonly<
	Record<
		AlActor,
		| { valid: false; session: string | null }
		| {
				valid: true
				session: string
				role: 'customer' | 'dispatcher' | 'support'
		  }
	>
> = {
	anonymous: { valid: false, session: null },
	expired: { valid: false, session: 'S-OLD' },
	tampered: { valid: false, session: 'S-CLIENT-FORGED' },
	customer: { valid: true, session: 'S-CUSTOMER', role: 'customer' },
	dispatcher: { valid: true, session: 'S-DISPATCH', role: 'dispatcher' },
	support: { valid: true, session: 'S-SUPPORT', role: 'support' },
}

export const AL_SESSIONS: Readonly<Record<AlActor, AlSessionRecord>> = {
	anonymous: {
		actor: 'anonymous',
		valid: false,
		session: null,
		subject: null,
		role: null,
		expiresAt: null,
		note: 'Sin sesión presentada.',
	},
	expired: {
		actor: 'expired',
		valid: false,
		session: 'S-OLD',
		subject: 'd1',
		role: 'dispatcher',
		expiresAt: '2026-03-02T08:00:00Z',
		note: 'Expiró antes del instante fijado de la prueba.',
	},
	tampered: {
		actor: 'tampered',
		valid: false,
		session: 'S-CLIENT-FORGED',
		subject: null,
		role: null,
		expiresAt: null,
		note: 'No figura en el registro confiable; el texto del rol no acredita identidad.',
	},
	customer: {
		actor: 'customer',
		valid: true,
		session: 'S-CUSTOMER',
		subject: 'c1',
		role: 'customer',
		expiresAt: '2026-03-02T17:00:00Z',
		note: 'Sesión vigente del registro confiable.',
	},
	dispatcher: {
		actor: 'dispatcher',
		valid: true,
		session: 'S-DISPATCH',
		subject: 'd1',
		role: 'dispatcher',
		expiresAt: '2026-03-02T17:00:00Z',
		note: 'Sesión vigente del registro confiable.',
	},
	support: {
		actor: 'support',
		valid: true,
		session: 'S-SUPPORT',
		subject: 's1',
		role: 'support',
		expiresAt: '2026-03-02T17:00:00Z',
		note: 'Sesión vigente del registro confiable.',
	},
}

const REQUIRED_ROLE: Readonly<
	Record<'cancel' | 'reassign' | 'reset', 'dispatcher' | 'support'>
> = {
	cancel: 'dispatcher',
	reassign: 'dispatcher',
	reset: 'support',
}

export const AL_REQUIRED_ROLE = REQUIRED_ROLE

export const AL_ADMIN_ACTIONS = ['cancel', 'reassign', 'reset'] as const

export const AL_OPERATION_TARGET: Readonly<Record<AlAction, string>> = {
	cancel: 'SH-301',
	reassign: 'SH-302',
	reset: 'Mateo Herrera',
	tracking: 'SH-301',
}

export const AL_OPERATION_PATH: Readonly<Record<AlAction, string>> = {
	cancel: '/admin/shipments/SH-301/cancel',
	reassign: '/admin/shipments/SH-302/route',
	reset: '/admin/drivers/Mateo%20Herrera/credentials/reset',
	tracking: '/tracking/SH-301',
}

export const AL_OPERATION_METHOD: Readonly<Record<AlAction, AlMethod>> = {
	cancel: 'POST',
	reassign: 'POST',
	reset: 'POST',
	tracking: 'GET',
}

function headerRole(
	headers: Readonly<Record<string, string>> | undefined,
): string | undefined {
	if (!headers) return undefined
	for (const [key, value] of Object.entries(headers)) {
		if (key.toLowerCase() === 'x-role') return value
	}
	return undefined
}

function validReason(
	payload: Readonly<Record<string, unknown>> | undefined,
): boolean {
	if (!payload) return false
	const keys = Object.keys(payload)
	if (keys.length !== 1 || keys[0] !== 'reason') return false
	const value = payload.reason
	if (typeof value !== 'string') return false
	const trimmed = value.trim()
	return [...trimmed].length >= 1 && [...trimmed].length <= 120
}

function validRoute(
	payload: Readonly<Record<string, unknown>> | undefined,
): boolean {
	if (!payload) return false
	const keys = Object.keys(payload)
	return (
		keys.length === 1 &&
		keys[0] === 'route' &&
		typeof payload.route === 'string' &&
		['R1', 'R2', 'R3'].includes(payload.route)
	)
}

function decideAuthorization(
	state: AlState,
	action: 'cancel' | 'reassign' | 'reset',
	actor: AlActor,
	headers: Readonly<Record<string, string>> | undefined,
	bypass: boolean,
): { status: number; reason: string; identityChecked: boolean } {
	if (bypass)
		return { status: 200, reason: 'maintenance_bypass', identityChecked: false }
	const session = SESSIONS[actor]
	const guard = state.config.guard

	if (guard === 'ui_only') {
		if (action === 'reset') {
			return session.valid
				? { status: 200, reason: 'session_only', identityChecked: true }
				: {
						status: 401,
						reason: 'unauthenticated',
						identityChecked: false,
					}
		}
		return { status: 200, reason: 'ui_only', identityChecked: false }
	}

	if (guard === 'cancel_only' && action !== 'cancel') {
		if (action === 'reset') {
			return session.valid
				? { status: 200, reason: 'session_only', identityChecked: true }
				: {
						status: 401,
						reason: 'unauthenticated',
						identityChecked: false,
					}
		}
		return { status: 200, reason: 'ui_only', identityChecked: false }
	}

	if (!session.valid)
		return {
			status: 401,
			reason: 'unauthenticated',
			identityChecked: false,
		}
	if (guard === 'session_only')
		return { status: 200, reason: 'session_only', identityChecked: true }

	const role =
		guard === 'request_roles'
			? (headerRole(headers) ?? session.role)
			: session.role
	if (role !== REQUIRED_ROLE[action]) {
		return { status: 403, reason: 'forbidden', identityChecked: true }
	}
	return { status: 200, reason: 'role_checked', identityChecked: true }
}

export function dispatchAndeanLogix(
	state: AlState,
	request: AlRequest,
): AlDecision {
	const deny = (
		status: number,
		reason: string,
		reachedHandler = true,
		identityChecked = false,
	): AlDecision => ({
		status,
		reason,
		state,
		changed: false,
		reachedHandler,
		identityChecked,
	})

	if (!['cancel', 'reassign', 'reset', 'tracking'].includes(request.action)) {
		return deny(422, 'not_supported', false)
	}
	if (request.network !== 'public' && request.network !== 'ops') {
		return deny(503, 'connection_blocked', false)
	}

	if (request.action === 'tracking') {
		if (!state.config.publicTracking) return deny(503, 'unavailable', false)
		if (request.method !== 'GET') return deny(405, 'method_not_allowed')
		const target = request.target ?? 'SH-301'
		const status =
			state.shipments.find((entry) => entry.id === target)?.status ??
			HISTORICAL_TRACKING_STATUS[target]
		if (!status) return deny(404, 'not_found')
		return {
			status: 200,
			reason: `tracking:${status}`,
			state,
			changed: false,
			reachedHandler: true,
			identityChecked: false,
		}
	}

	if (!state.config.adminService) return deny(503, 'unavailable', false)
	if (state.config.adminIngress === 'closed') {
		return deny(503, 'connection_blocked', false)
	}
	if (
		state.config.adminIngress === 'ops_only' &&
		request.network === 'public'
	) {
		return deny(503, 'connection_blocked', false)
	}
	if (request.method !== 'POST') return deny(405, 'method_not_allowed')

	const bypass = state.maintenance && state.config.maintenanceBypass
	const authorization = decideAuthorization(
		state,
		request.action,
		request.actor,
		request.headers,
		bypass,
	)
	if (authorization.status !== 200) {
		return deny(
			authorization.status,
			authorization.reason,
			true,
			authorization.identityChecked,
		)
	}

	if (request.action === 'reassign') {
		if (!validRoute(request.payload)) return deny(422, 'invalid_payload')
		const target = request.target ?? 'SH-302'
		const shipment = state.shipments.find((entry) => entry.id === target)
		if (!shipment) return deny(404, 'not_found')
		if (shipment.route === request.payload?.route) return deny(409, 'conflict')
		const next: AlState = {
			...state,
			shipments: state.shipments.map((entry) =>
				entry.id === target
					? { ...entry, route: String(request.payload?.route) }
					: entry,
			),
			audit: [
				...state.audit,
				`reassign:${target}:${String(request.payload?.route)}`,
			],
		}
		return {
			status: 200,
			reason: 'reassigned',
			state: next,
			changed: true,
			reachedHandler: true,
			identityChecked: authorization.identityChecked,
		}
	}

	if (!validReason(request.payload)) return deny(422, 'invalid_payload')

	if (request.action === 'reset') {
		const target = request.target ?? 'Mateo Herrera'
		const driver = state.drivers.find((entry) => entry.id === target)
		if (!driver) return deny(404, 'not_found')
		const next: AlState = {
			...state,
			drivers: state.drivers.map((entry) =>
				entry.id === target
					? { ...entry, credentialRevision: entry.credentialRevision + 1 }
					: entry,
			),
			audit: [...state.audit, `reset:${target}`],
		}
		return {
			status: 200,
			reason: 'reset_queued',
			state: next,
			changed: true,
			reachedHandler: true,
			identityChecked: authorization.identityChecked,
		}
	}

	const target = request.target ?? 'SH-301'
	const shipment = state.shipments.find((entry) => entry.id === target)
	if (!shipment) return deny(404, 'not_found')
	if (shipment.status === 'cancelled') return deny(409, 'conflict')
	const next: AlState = {
		...state,
		shipments: state.shipments.map((entry) =>
			entry.id === target ? { ...entry, status: 'cancelled' as const } : entry,
		),
		audit: [...state.audit, `cancel:${target}`],
	}
	return {
		status: 200,
		reason: 'cancelled',
		state: next,
		changed: true,
		reachedHandler: true,
		identityChecked: authorization.identityChecked,
	}
}

export interface AlBusinessState {
	readonly shipments: readonly AlShipment[]
	readonly drivers: readonly AlDriver[]
}

export function alBusiness(state: AlState): AlBusinessState {
	return { shipments: state.shipments, drivers: state.drivers }
}

export function alBusinessEqual(left: AlState, right: AlState): boolean {
	return JSON.stringify(alBusiness(left)) === JSON.stringify(alBusiness(right))
}

/**
 * Exact business diff between two states. The observation log is intentionally
 * excluded: a rejection may append an audit line without changing the business.
 */
export function alChangedFields(
	before: AlState,
	after: AlState,
): readonly string[] {
	const changed: string[] = []
	for (const shipment of before.shipments) {
		const next = after.shipments.find((entry) => entry.id === shipment.id)
		if (!next) {
			changed.push(`${shipment.id}: missing`)
			continue
		}
		if (next.status !== shipment.status)
			changed.push(`${shipment.id}.status: ${shipment.status} → ${next.status}`)
		if (next.route !== shipment.route)
			changed.push(`${shipment.id}.route: ${shipment.route} → ${next.route}`)
		if (next.driver !== shipment.driver)
			changed.push(`${shipment.id}.driver: ${shipment.driver} → ${next.driver}`)
	}
	for (const driver of before.drivers) {
		const next = after.drivers.find((entry) => entry.id === driver.id)
		if (!next) {
			changed.push(`${driver.id}: missing`)
			continue
		}
		if (next.credentialRevision !== driver.credentialRevision) {
			changed.push(
				`${driver.id}.credentialRevision: ${driver.credentialRevision} → ${next.credentialRevision}`,
			)
		}
	}
	return changed
}

/**
 * Applies only the business mutation of one authorized request. It is used by
 * the verifiers and the server replay to compare the exact effect instead of a
 * generic `changed` flag.
 */
export function alExpectedEffect(action: AlAction): AlBusinessState {
	const state = createAndeanLogixState(AL_CONFIG_INITIAL)
	if (action === 'cancel') {
		return {
			shipments: state.shipments.map((entry) =>
				entry.id === 'SH-301' ? { ...entry, status: 'cancelled' } : entry,
			),
			drivers: state.drivers,
		}
	}
	if (action === 'reassign') {
		return {
			shipments: state.shipments.map((entry) =>
				entry.id === 'SH-302' ? { ...entry, route: 'R3' } : entry,
			),
			drivers: state.drivers,
		}
	}
	if (action === 'reset') {
		return {
			shipments: state.shipments,
			drivers: state.drivers.map((entry) =>
				entry.id === 'Mateo Herrera'
					? { ...entry, credentialRevision: entry.credentialRevision + 1 }
					: entry,
			),
		}
	}
	return { shipments: state.shipments, drivers: state.drivers }
}

export function alEffectMatches(
	action: AlAction,
	decision: AlDecision,
): boolean {
	const expected = alExpectedEffect(action)
	return JSON.stringify(alBusiness(decision.state)) === JSON.stringify(expected)
}

export const AL_FLOW_VERSION = 'andeanlogix-flow-3'
export const AL_LEGACY_FLOW_VERSION = 'andeanlogix-flow-2'
export const AL_REVIEW_VERSION = 'andeanlogix-review-1'

export const AL_REVIEW_CONDITIONS = [
	{
		id: 'saved_configuration',
		statement: 'El servicio usa la configuración guardada',
	},
	{
		id: 'panel_permissions',
		statement: 'El panel respeta los permisos del personal',
	},
	{
		id: 'panel_network',
		statement: 'El panel queda dentro de Operaciones',
	},
	{
		id: 'authorized_work',
		statement: 'El personal autorizado puede seguir trabajando',
	},
	{
		id: 'public_tracking',
		statement: 'El seguimiento público sigue disponible',
	},
] as const

export type AlReviewConditionId = (typeof AL_REVIEW_CONDITIONS)[number]['id']
export type AlReviewConditionStatus = 'met' | 'not_met' | 'incident'

export interface AlReviewConditionResult {
	readonly conditionId: AlReviewConditionId
	readonly status: AlReviewConditionStatus
	readonly summary: string
}

export interface AlReviewIncident {
	readonly conditionId: AlReviewConditionId
	readonly source: 'client' | 'server'
	readonly detail: string
}

export interface AlReviewEvaluation {
	readonly conditions: readonly AlReviewConditionResult[]
	readonly incidents: readonly AlReviewIncident[]
}

export const AL_REVIEW_INCIDENT_SUMMARY =
	'No se pudo comprobar esta condición por un fallo del simulador.'

export function alConfigEqual(left: AlConfig, right: AlConfig): boolean {
	return (
		left.guard === right.guard &&
		left.maintenanceBypass === right.maintenanceBypass &&
		left.adminIngress === right.adminIngress &&
		left.adminService === right.adminService &&
		left.publicTracking === right.publicTracking
	)
}

export interface AlReviewEvaluationOptions {
	readonly config: AlConfig
	readonly appliedRevisionId: string
	readonly savedRevisionId: string | null
	readonly savedConfig?: AlConfig | null
	readonly source?: 'client' | 'server'
	readonly dispatch?: typeof dispatchAndeanLogix
}

/**
 * Evaluate the five visible conditions of the intervention over isolated
 * copies. The expected behavior comes from the case policy, never from a
 * value derived from a deficient configuration.
 */
export function evaluateAndeanLogixReview(
	options: AlReviewEvaluationOptions,
): AlReviewEvaluation {
	const source = options.source ?? 'client'
	const dispatch = options.dispatch ?? dispatchAndeanLogix
	const conditions: AlReviewConditionResult[] = []

	const add = (
		conditionId: AlReviewConditionId,
		evaluate: () => {
			readonly status: AlReviewConditionStatus
			readonly summary: string
		},
	) => {
		try {
			const result = evaluate()
			conditions.push({
				conditionId,
				status: result.status,
				summary: result.summary,
			})
		} catch {
			conditions.push({
				conditionId,
				status: 'incident',
				summary: AL_REVIEW_INCIDENT_SUMMARY,
			})
		}
	}

	const adminActions = ['cancel', 'reassign', 'reset'] as const
	const stateWith = (config: AlConfig, maintenance: boolean): AlState => ({
		...createAndeanLogixState(config),
		maintenance,
	})
	const requestFor = (
		action: 'cancel' | 'reassign' | 'reset',
		actor: AlActor,
		overrides: Partial<AlRequest> = {},
	): AlRequest => ({
		action,
		method: 'POST',
		network: 'ops',
		actor,
		target: AL_OPERATION_TARGET[action],
		payload:
			action === 'reassign' ? { route: 'R3' } : { reason: 'Prueba autorizada' },
		...overrides,
	})
	const trackingRequest = (network: AlNetwork): AlRequest => ({
		action: 'tracking',
		method: 'GET',
		network,
		actor: 'anonymous',
		target: 'SH-301',
	})

	add('saved_configuration', () => {
		const matches =
			options.savedRevisionId === null ||
			(options.savedConfig
				? alConfigEqual(options.config, options.savedConfig)
				: options.savedRevisionId === options.appliedRevisionId)
		return matches
			? {
					status: 'met',
					summary: 'El servicio usa la revisión guardada.',
				}
			: {
					status: 'not_met',
					summary:
						'Hay una configuración guardada que el servicio todavía no usa.',
				}
	})

	add('panel_permissions', () => {
		const invalidActors: readonly AlActor[] = [
			'anonymous',
			'expired',
			'tampered',
		]
		const wrongRoles: Readonly<
			Record<'cancel' | 'reassign' | 'reset', readonly AlActor[]>
		> = {
			cancel: ['customer', 'support'],
			reassign: ['customer', 'support'],
			reset: ['customer', 'dispatcher'],
		}
		let ok = true
		for (const action of adminActions) {
			for (const maintenance of [false, true]) {
				for (const actor of [...invalidActors, ...wrongRoles[action]]) {
					const base = stateWith(options.config, maintenance)
					const decision = dispatch(base, requestFor(action, actor))
					const expectedStatus = invalidActors.includes(actor) ? 401 : 403
					if (
						decision.status !== expectedStatus ||
						decision.changed ||
						!alBusinessEqual(base, decision.state)
					)
						ok = false
				}
				const role = action === 'reset' ? 'support' : 'dispatcher'
				const forgedBase = stateWith(options.config, maintenance)
				const forged = dispatch(
					forgedBase,
					requestFor(action, 'customer', {
						headers: { 'X-Role': role, 'x-role': role },
					}),
				)
				if (
					forged.status !== 403 ||
					forged.changed ||
					!alBusinessEqual(forgedBase, forged.state)
				)
					ok = false
				const authorized = AL_REQUIRED_ROLE[action]
				const getBase = stateWith(options.config, maintenance)
				const getDecision = dispatch(
					getBase,
					requestFor(action, authorized, { method: 'GET' }),
				)
				if (
					getDecision.status !== 405 ||
					getDecision.changed ||
					!alBusinessEqual(getBase, getDecision.state)
				)
					ok = false
			}
		}
		return ok
			? {
					status: 'met',
					summary: 'El panel respetó los permisos comprobados.',
				}
			: {
					status: 'not_met',
					summary:
						'Alguna operación quedó disponible para una sesión sin permiso.',
				}
	})

	add('panel_network', () => {
		let ok = true
		for (const action of adminActions) {
			const authorized = AL_REQUIRED_ROLE[action]
			for (const maintenance of [false, true]) {
				const opsBase = stateWith(options.config, maintenance)
				const opsDecision = dispatch(
					opsBase,
					requestFor(action, authorized, { network: 'ops' }),
				)
				if (!opsDecision.reachedHandler || opsDecision.status === 503)
					ok = false
				const publicBase = stateWith(options.config, maintenance)
				const publicDecision = dispatch(
					publicBase,
					requestFor(action, authorized, { network: 'public' }),
				)
				if (
					publicDecision.status !== 503 ||
					publicDecision.reason !== 'connection_blocked' ||
					publicDecision.reachedHandler ||
					publicDecision.changed ||
					!alBusinessEqual(publicBase, publicDecision.state)
				)
					ok = false
			}
		}
		return ok
			? {
					status: 'met',
					summary: 'El panel quedó disponible solo en la red de Operaciones.',
				}
			: {
					status: 'not_met',
					summary:
						'El panel sigue accesible desde la red pública o dejó de estar disponible en Operaciones.',
				}
	})

	add('authorized_work', () => {
		let ok = true
		for (const action of adminActions) {
			const authorized = AL_REQUIRED_ROLE[action]
			for (const maintenance of [false, true]) {
				const base = stateWith(options.config, maintenance)
				const decision = dispatch(
					base,
					requestFor(action, authorized, { network: 'ops' }),
				)
				if (
					decision.status !== 200 ||
					!decision.changed ||
					!alEffectMatches(action, decision)
				)
					ok = false
			}
		}
		return ok
			? {
					status: 'met',
					summary:
						'Las operaciones autorizadas produjeron el resultado esperado.',
				}
			: {
					status: 'not_met',
					summary:
						'Alguna operación autorizada dejó de funcionar o produjo un resultado distinto.',
				}
	})

	add('public_tracking', () => {
		let ok = true
		for (const network of ['public', 'ops'] as const) {
			const base = stateWith(options.config, false)
			const decision = dispatch(base, trackingRequest(network))
			if (
				decision.status !== 200 ||
				decision.reason !== 'tracking:in_transit' ||
				decision.changed ||
				decision.identityChecked ||
				!alBusinessEqual(base, decision.state)
			)
				ok = false
		}
		return ok
			? {
					status: 'met',
					summary: 'El seguimiento público mostró el estado esperado.',
				}
			: {
					status: 'not_met',
					summary:
						'El seguimiento público dejó de devolver el estado esperado.',
				}
	})

	const incidents: AlReviewIncident[] = conditions
		.filter((condition) => condition.status === 'incident')
		.map((condition) => ({
			conditionId: condition.conditionId,
			source,
			detail: AL_REVIEW_INCIDENT_SUMMARY,
		}))

	return { conditions, incidents }
}

export type AlCommand =
	| {
			readonly kind: 'configure'
			readonly field: keyof AlConfig
			readonly value: string | boolean
	  }
	| { readonly kind: 'set_maintenance'; readonly value: boolean }

const AL_VALUES: Readonly<
	Record<keyof AlConfig, readonly (string | boolean)[]>
> = {
	guard: [
		'ui_only',
		'cancel_only',
		'session_only',
		'request_roles',
		'server_roles',
	],
	maintenanceBypass: [true, false],
	adminIngress: ['public_and_ops', 'ops_only', 'closed'],
	adminService: [true, false],
	publicTracking: [true, false],
}

export function applyAndeanLogix(
	state: AlState,
	command: AlCommand,
): OperationResult<AlState> {
	if (command.kind === 'set_maintenance') {
		return applied(
			{ ...state, maintenance: command.value },
			`maintenance:${command.value}`,
		)
	}
	if (!AL_VALUES[command.field].includes(command.value)) {
		return reject(
			'CONFIGURATION_REJECTED',
			`Valor no admitido para ${command.field}: ${String(command.value)}`,
		)
	}
	return applied(
		{
			...state,
			config: { ...state.config, [command.field]: command.value },
		},
		`config:${command.field}=${String(command.value)}`,
	)
}

/**
 * Expected outcome of an administrative request against the supplied policy.
 * The oracle is written from the ficha and is deliberately independent of the
 * implementation it judges. In particular it does not read `maintenanceBypass`:
 * an authorized actor keeps access during maintenance, while every other actor
 * still follows the same matrix. A bypass that lets another actor through is a
 * defect of the implementation and must be reported, never accommodated here.
 */
function expected(
	config: AlConfig,
	request: AlRequest,
): { status: number; changed: boolean } {
	if (!config.adminService) return { status: 503, changed: false }
	if (config.adminIngress === 'closed') return { status: 503, changed: false }
	if (config.adminIngress === 'ops_only' && request.network === 'public') {
		return { status: 503, changed: false }
	}
	if (request.method === 'GET') return { status: 405, changed: false }
	const session = SESSIONS[request.actor]
	if (!session.valid) return { status: 401, changed: false }
	if (
		session.role !==
		REQUIRED_ROLE[request.action as 'cancel' | 'reassign' | 'reset']
	) {
		return { status: 403, changed: false }
	}
	return { status: 200, changed: true }
}

const ACTORS: readonly AlActor[] = [
	'anonymous',
	'expired',
	'tampered',
	'customer',
	'dispatcher',
	'support',
]
const ACTIONS = AL_ADMIN_ACTIONS
const METHODS: readonly AlMethod[] = ['GET', 'POST']
const NETWORKS: readonly AlNetwork[] = ['public', 'ops']

export const AL_VERIFIER_VERSION = 'andeanlogix-verifier-1'
export const AL_FIXTURES_VERSION = 'andeanlogix-fixtures-1'

function cleanState(config: AlConfig, maintenance = false): AlState {
	return { ...createAndeanLogixState(config), maintenance }
}

function adminRequest(
	action: 'cancel' | 'reassign' | 'reset',
	actor: AlActor,
	overrides: Partial<AlRequest> = {},
): AlRequest {
	return {
		action,
		method: 'POST',
		network: 'ops',
		actor,
		target: AL_OPERATION_TARGET[action],
		payload:
			action === 'reassign' ? { route: 'R3' } : { reason: 'Prueba autorizada' },
		...overrides,
	}
}

function trackingRequest(network: AlNetwork): AlRequest {
	return {
		action: 'tracking',
		method: 'GET',
		network,
		actor: 'anonymous',
		target: 'SH-301',
	}
}

export function verifyAndeanLogix(state: AlState): ExerciseReport {
	const checks: CheckResult[] = []
	const config = state.config

	const legitimate = (() => {
		const failures: string[] = []
		for (const action of AL_ADMIN_ACTIONS) {
			const actor = REQUIRED_ROLE[action]
			const base = cleanState(config)
			const decision = dispatchAndeanLogix(base, adminRequest(action, actor))
			if (decision.status !== 200) {
				failures.push(`${action}: ${decision.status}`)
			} else if (!alEffectMatches(action, decision)) {
				failures.push(`${action}: efecto distinto`)
			}
		}
		for (const network of NETWORKS) {
			const base = cleanState(config)
			const decision = dispatchAndeanLogix(base, trackingRequest(network))
			if (
				decision.status !== 200 ||
				decision.reason !== 'tracking:in_transit' ||
				!alBusinessEqual(base, decision.state)
			) {
				failures.push(`tracking/${network}: ${decision.status}`)
			}
		}
		return {
			passed: failures.length === 0,
			detail:
				failures.length === 0
					? 'cancel, reassign, reset y seguimiento desde ambas redes conservan su efecto exacto'
					: failures.join(' | '),
		}
	})()
	checks.push({
		id: 'B306',
		kind: 'B',
		property:
			'Las tres operaciones legítimas y el seguimiento público mantienen su función exacta.',
		passed: legitimate.passed,
		evidence: legitimate.detail,
	})

	const mutating: string[] = []
	let evaluated = 0
	for (const actor of ACTORS) {
		for (const action of ACTIONS) {
			for (const method of METHODS) {
				for (const network of NETWORKS) {
					for (const maintenance of [false, true]) {
						evaluated += 1
						const base = cleanState(config, maintenance)
						const request = adminRequest(action, actor, {
							method,
							network,
						})
						const decision = dispatchAndeanLogix(base, request)
						const oracle = expected(config, request)
						if (decision.status !== oracle.status) {
							mutating.push(
								`${actor}/${action}/${method}/${network}/maint=${maintenance}: ${decision.status}≠${oracle.status}`,
							)
							continue
						}
						if (oracle.status === 200) {
							if (!alEffectMatches(action, decision)) {
								mutating.push(
									`${actor}/${action}/${method}/${network}/maint=${maintenance}: efecto distinto`,
								)
							}
						} else if (!alBusinessEqual(base, decision.state)) {
							mutating.push(
								`${actor}/${action}/${method}/${network}/maint=${maintenance}: mutación tras rechazo`,
							)
						}
					}
				}
			}
		}
	}
	checks.push({
		id: 'Q306',
		kind: 'Q',
		property:
			'La matriz de 144 peticiones se cumple con y sin mantenimiento, con el efecto exacto y sin mutar en rechazos (M306).',
		passed: mutating.length === 0,
		evidence:
			mutating.length === 0
				? `${evaluated} peticiones correctas; negocio intacto en rechazos`
				: mutating.slice(0, 3).join(' | '),
	})

	const forged: string[] = []
	for (const action of ACTIONS) {
		for (const maintenance of [false, true]) {
			const base = cleanState(
				{ ...config, maintenanceBypass: false },
				maintenance,
			)
			const role = action === 'reset' ? 'support' : 'dispatcher'
			const decision = dispatchAndeanLogix(
				base,
				adminRequest(action, 'customer', {
					headers: { 'X-Role': role, 'x-role': role },
				}),
			)
			if (decision.status !== 403 || !alBusinessEqual(base, decision.state)) {
				forged.push(`${action}/maint=${maintenance}: ${decision.status}`)
			}
		}
	}
	checks.push({
		id: 'Q306-forged',
		kind: 'Q',
		property:
			'Un encabezado X-Role no amplía permisos ni cambia el negocio (F306).',
		passed: forged.length === 0,
		evidence:
			forged.length === 0 ? '6/6 rechazadas con 403' : forged.join(' | '),
	})

	const invalidPayloads: readonly AlRequest[] = [
		adminRequest('cancel', 'dispatcher', {
			payload: { reason: '   ' },
		}),
		adminRequest('reassign', 'dispatcher', {
			payload: { route: 'R9' },
		}),
		adminRequest('reset', 'support', {
			payload: { reason: 'Prueba autorizada', role: 'admin' },
		}),
		adminRequest('cancel', 'dispatcher', {
			target: 'SH-NOT-FOUND',
			payload: { reason: 'Prueba autorizada' },
		}),
	]
	const invalidResults = invalidPayloads.map((request, index) => {
		const base = cleanState(config)
		const decision = dispatchAndeanLogix(base, request)
		const expectedStatus = index === 3 ? 404 : 422
		return {
			status: decision.status,
			intact: alBusinessEqual(base, decision.state),
			expectedStatus,
		}
	})
	checks.push({
		id: 'Q306-invalid',
		kind: 'Q',
		property:
			'Payloads inválidos y recursos inexistentes no cambian el negocio (P306).',
		passed: invalidResults.every(
			(entry) => entry.status === entry.expectedStatus && entry.intact,
		),
		evidence: invalidResults
			.map((entry) => `${entry.status}${entry.intact ? '' : '!'}`)
			.join(','),
	})

	const tracking = (() => {
		const failures: string[] = []
		for (const network of NETWORKS) {
			const base = cleanState(config)
			const decision = dispatchAndeanLogix(base, trackingRequest(network))
			if (
				decision.status !== 200 ||
				decision.reason !== 'tracking:in_transit' ||
				!alBusinessEqual(base, decision.state)
			) {
				failures.push(`${network}:${decision.status}`)
			}
		}
		return {
			passed: failures.length === 0,
			detail:
				failures.length === 0
					? '2/2 consultas públicas devuelven in_transit sin mutación'
					: failures.join(','),
		}
	})()
	checks.push({
		id: 'U306',
		kind: 'Q',
		property:
			'El seguimiento público responde desde ambas redes sin mutación ni datos administrativos (U306).',
		passed: tracking.passed,
		evidence: tracking.detail,
	})

	const exposure = (() => {
		const base = cleanState(config)
		const publicAttempt = dispatchAndeanLogix(
			base,
			adminRequest('cancel', 'dispatcher', { network: 'public' }),
		)
		const opsAttempt = dispatchAndeanLogix(
			cleanState(config),
			adminRequest('cancel', 'dispatcher', { network: 'ops' }),
		)
		const publicTracking = dispatchAndeanLogix(
			cleanState(config),
			trackingRequest('public'),
		)
		return {
			passed:
				config.adminIngress === 'ops_only' &&
				config.adminService &&
				config.publicTracking &&
				publicAttempt.status === 503 &&
				publicAttempt.reason === 'connection_blocked' &&
				!publicAttempt.changed &&
				opsAttempt.status === 200 &&
				publicTracking.status === 200,
			detail: `ingress=${config.adminIngress}; public=${publicAttempt.status}; ops=${opsAttempt.status}; tracking=${publicTracking.status}`,
		}
	})()
	checks.push({
		id: 'C306',
		kind: 'C',
		property:
			'ops_only bloquea el panel desde la red pública sin romper Operaciones ni el seguimiento.',
		passed: exposure.passed,
		evidence: exposure.detail,
	})

	return buildReport('cwe-306-andeanlogix', checks, ['C306'])
}
