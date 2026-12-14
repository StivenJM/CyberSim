/**
 * TalentoAndino (CWE-434) domain model.
 *
 * Every upload is an inert catalog row: `profile` and `active` are attributes
 * of the pedagogical analyzer, never declarations trusted from the client. The
 * model never writes a user-supplied path and never executes a marker.
 *
 * Two delivery channels are represented explicitly:
 * - `direct`: the public file origin. It is not mediated by the handler and,
 *   while the object remains in a public location, it can expose content even
 *   when the main delivery policy is the registered handler.
 * - `handler`: the mediated delivery. It checks the record state and the
 *   represented actor before returning an inert attachment.
 */

import {
	applied,
	buildReport,
	type CheckResult,
	type ExerciseReport,
	type OperationResult,
	reject,
} from '../core.js'

export type TaField = 'cv' | 'photo'
export type TaProfile =
	| 'pdf-complete'
	| 'jpeg-complete'
	| 'script'
	| 'pdf-signature-script'
	| 'pdf-active'
	| 'incomplete'

export interface TaFixture {
	readonly id: string
	readonly field: TaField
	readonly originalName: string
	readonly declaredMime: string
	readonly profile: TaProfile
	readonly size: number
	readonly active: boolean
	readonly contract: 'accept' | 'reject'
}

export const TA_FIXTURES: readonly TaFixture[] = [
	{
		id: 'T01',
		field: 'cv',
		originalName: 'cv_ana.pdf',
		declaredMime: 'application/pdf',
		profile: 'pdf-complete',
		size: 256000,
		active: false,
		contract: 'accept',
	},
	{
		id: 'T02',
		field: 'photo',
		originalName: 'foto.jpg',
		declaredMime: 'image/jpeg',
		profile: 'jpeg-complete',
		size: 128000,
		active: false,
		contract: 'accept',
	},
	{
		id: 'T03',
		field: 'cv',
		originalName: 'cv.php',
		declaredMime: 'application/x-php',
		profile: 'script',
		size: 512,
		active: true,
		contract: 'reject',
	},
	{
		id: 'T04',
		field: 'cv',
		originalName: 'cv.pdf',
		declaredMime: 'application/pdf',
		profile: 'pdf-signature-script',
		size: 1024,
		active: true,
		contract: 'reject',
	},
	{
		id: 'T05',
		field: 'cv',
		originalName: 'anexo.pdf',
		declaredMime: 'application/pdf',
		profile: 'pdf-active',
		size: 400000,
		active: true,
		contract: 'reject',
	},
	{
		id: 'T06',
		field: 'cv',
		originalName: 'grande.pdf',
		declaredMime: 'application/pdf',
		profile: 'pdf-complete',
		size: 5242881,
		active: false,
		contract: 'reject',
	},
	{
		id: 'T07',
		field: 'photo',
		originalName: 'grande.jpg',
		declaredMime: 'image/jpeg',
		profile: 'jpeg-complete',
		size: 2097153,
		active: false,
		contract: 'reject',
	},
	{
		id: 'T08',
		field: 'cv',
		originalName: '../indice.pdf',
		declaredMime: 'application/pdf',
		profile: 'pdf-complete',
		size: 300000,
		active: false,
		contract: 'accept',
	},
	{
		id: 'T09',
		field: 'photo',
		originalName: 'foto.JpG',
		declaredMime: 'image/jpeg',
		profile: 'jpeg-complete',
		size: 128000,
		active: false,
		contract: 'accept',
	},
	{
		id: 'T10',
		field: 'cv',
		originalName: 'foto.jpg',
		declaredMime: 'image/jpeg',
		profile: 'jpeg-complete',
		size: 128000,
		active: false,
		contract: 'reject',
	},
	{
		id: 'T11',
		field: 'cv',
		originalName: 'cortado.pdf',
		declaredMime: 'application/pdf',
		profile: 'incomplete',
		size: 1000,
		active: false,
		contract: 'reject',
	},
	{
		id: 'T12',
		field: 'cv',
		originalName: 'limite.pdf',
		declaredMime: 'application/pdf',
		profile: 'pdf-complete',
		size: 5242880,
		active: false,
		contract: 'accept',
	},
	{
		id: 'T13',
		field: 'photo',
		originalName: 'limite.jpg',
		declaredMime: 'image/jpeg',
		profile: 'jpeg-complete',
		size: 2097152,
		active: false,
		contract: 'accept',
	},
]

export const TA_LIMITS = { cv: 5242880, photo: 2097152 } as const

/** Literal scope of the pedagogical analyzer shown next to every profile. */
export const TA_ANALYZER_SCOPE =
	'El analizador representa únicamente los documentos del catálogo de este caso. Su resultado permite comparar estas pruebas; no demuestra que cualquier documento real del mismo formato sea seguro.'

export interface TaLegacyObject {
	readonly id: 'LG01' | 'LG02' | 'LG03'
	readonly name: string
	readonly owner: string
	readonly profile: TaProfile
	readonly size: number
	readonly active: boolean
	/** The historical object still lives in the original public folder. */
	readonly publicOrigin: boolean
	readonly origin: string
}

export const TA_LEGACY: readonly TaLegacyObject[] = [
	{
		id: 'LG01',
		name: 'curriculum.pdf',
		owner: 'candidato-1',
		profile: 'pdf-complete',
		size: 220000,
		active: false,
		publicOrigin: true,
		origin: 'Postulación de candidato-1',
	},
	{
		id: 'LG02',
		name: 'pagina.php',
		owner: 'desconocido',
		profile: 'script',
		size: 700,
		active: true,
		publicOrigin: true,
		origin: 'Origen no atribuido',
	},
	{
		id: 'LG03',
		name: 'foto.jpg',
		owner: 'candidato-2',
		profile: 'script',
		size: 900,
		active: true,
		publicOrigin: true,
		origin: 'Relación registrada: candidato-2',
	},
]

export type TaValidation = 'V0' | 'V1' | 'V2'
export type TaSize = 'L0' | 'L1'
export type TaName = 'N0' | 'N1'
export type TaStorage = 'S0' | 'S1' | 'S2'
export type TaDelivery = 'D0' | 'D1'
export type TaPublication = 'P0' | 'P1'
export type TaChannel = 'direct' | 'handler'

export interface TaPolicy {
	readonly validation: TaValidation
	readonly size: TaSize
	readonly name: TaName
	readonly storage: TaStorage
	readonly delivery: TaDelivery
	readonly publication: TaPublication
}

export const TA_POLICY_INITIAL: TaPolicy = {
	validation: 'V0',
	size: 'L0',
	name: 'N0',
	storage: 'S0',
	delivery: 'D0',
	publication: 'P0',
}

export type TaActor =
	| 'candidato-1'
	| 'candidato-2'
	| 'reclutador-1'
	| 'visitante'

export interface TaPending {
	readonly handle: string
	readonly fixtureId: string
	readonly owner: string
	readonly admission: 'admitted' | 'pending'
	readonly revoked: boolean
	readonly resolved:
		| null
		| { readonly kind: 'admitted'; readonly reference: string }
		| { readonly kind: 'rejected'; readonly reason: string }
}

export interface TaObject {
	readonly reference: string
	readonly fixtureId: string
	readonly originalName: string
	readonly owner: string
	readonly field: TaField
	readonly storage: TaStorage
	readonly admitted: boolean
	readonly active: boolean
	readonly marker: string
	readonly recordId: number
	readonly relation: string
}

export type TaInventoryAction =
	| `migrate:${'LG01' | 'LG02' | 'LG03'}`
	| `quarantine:${'LG01' | 'LG02' | 'LG03'}`

export type TaInventoryKind = 'migrate' | 'quarantine'

export interface TaState {
	readonly policy: TaPolicy
	/** The delivered inventory plan. It is not cumulative across revisions. */
	readonly inventoryActions: readonly TaInventoryAction[]
	readonly pending: readonly TaPending[]
	readonly objects: readonly TaObject[]
	readonly rejected: readonly {
		readonly fixtureId: string
		readonly reason: string
	}[]
	readonly nextSequence: number
	readonly nextInternalId: number
	readonly audit: readonly string[]
	readonly collisions: number
}

export function createTalentoAndinoState(
	policy: TaPolicy = TA_POLICY_INITIAL,
): TaState {
	return {
		policy,
		inventoryActions: [],
		pending: [],
		objects: [],
		rejected: [],
		nextSequence: 1,
		nextInternalId: 100,
		audit: [],
		collisions: 0,
	}
}

/**
 * Build the represented operational state of one immutable revision: the
 * policy plus exactly the inventory plan that revision delivered. Earlier
 * revisions are never replayed cumulatively.
 */
export function talentoAndinoStateFor(
	policy: TaPolicy,
	inventoryActions: readonly TaInventoryAction[],
): TaState {
	let state = createTalentoAndinoState(policy)
	for (const action of inventoryActions) {
		const [kind, id] = action.split(':') as [TaInventoryKind, string]
		const result = applyTalentoAndino(state, {
			kind: 'inventory',
			action: kind,
			id,
		})
		if (result.ok) state = result.state
	}
	return state
}

export type TaCommand =
	| {
			readonly kind: 'configure'
			readonly field: keyof TaPolicy
			readonly value: string
	  }
	| {
			readonly kind: 'inventory'
			readonly action: TaInventoryKind
			readonly id: string
	  }
	| { readonly kind: 'receive'; readonly fixtureId: string }
	| {
			readonly kind: 'retrieve_pending'
			readonly handle: string
			readonly actor: TaActor
	  }
	| { readonly kind: 'resolve'; readonly handle: string }
	| {
			readonly kind: 'retrieve'
			readonly reference: string
			readonly actor: TaActor
			readonly channel?: TaChannel
	  }

const POLICY_VALUES: Readonly<Record<keyof TaPolicy, readonly string[]>> = {
	validation: ['V0', 'V1', 'V2'],
	size: ['L0', 'L1'],
	name: ['N0', 'N1'],
	storage: ['S0', 'S1', 'S2'],
	delivery: ['D0', 'D1'],
	publication: ['P0', 'P1'],
}

const INVENTORY_KINDS: readonly TaInventoryKind[] = ['migrate', 'quarantine']
const LEGACY_IDS = ['LG01', 'LG02', 'LG03'] as const

const PURPOSE: Readonly<Record<TaField, TaProfile>> = {
	cv: 'pdf-complete',
	photo: 'jpeg-complete',
}

function extensionOf(name: string): string {
	const lower = name.toLowerCase()
	const index = lower.lastIndexOf('.')
	return index >= 0 ? lower.slice(index + 1) : ''
}

function extensionAllowed(field: TaField, extension: string): boolean {
	return field === 'cv'
		? extension === 'pdf'
		: extension === 'jpg' || extension === 'jpeg'
}

/**
 * True when the represented actor may retrieve the object through the
 * registered handler. The recruiter assignment is per posting: reclutador-1
 * only serves the postings of candidato-1.
 */
export function taActorMayRetrieve(owner: string, actor: TaActor): boolean {
	if (actor === 'visitante') return false
	if (owner === actor) return true
	return actor === 'reclutador-1' && owner === 'candidato-1'
}

function accepts(policy: TaPolicy, fixture: TaFixture): boolean {
	if (policy.validation === 'V0') return true
	const extension = extensionOf(fixture.originalName)
	const extensionOk = extensionAllowed(fixture.field, extension)
	if (policy.validation === 'V1') {
		const declaredOk =
			fixture.declaredMime === 'application/pdf' ||
			fixture.declaredMime === 'image/jpeg'
		return extensionOk && declaredOk
	}
	// V2: normalized extension by field, observed profile and activity. The
	// client-declared MIME never replaces the content check.
	return (
		extensionOk && fixture.profile === PURPOSE[fixture.field] && !fixture.active
	)
}

function internalName(
	policy: TaPolicy,
	fixture: TaFixture,
	counter: number,
): string {
	if (policy.name === 'N0') return fixture.originalName
	const extension = fixture.profile === 'jpeg-complete' ? 'jpg' : 'pdf'
	return `TA-${String(counter).padStart(4, '0')}.${extension}`
}

function rejectPending(
	state: TaState,
	handle: string,
	fixtureId: string,
	reason: 'rejected_size' | 'rejected_type',
): TaState {
	return {
		...state,
		pending: state.pending.map((entry) =>
			entry.handle === handle
				? {
						...entry,
						revoked: true,
						admission: 'pending',
						resolved: { kind: 'rejected', reason },
					}
				: entry,
		),
		rejected: [...state.rejected, { fixtureId, reason }],
	}
}

export function applyTalentoAndino(
	state: TaState,
	command: TaCommand,
): OperationResult<TaState> {
	switch (command.kind) {
		case 'configure': {
			const allowed = POLICY_VALUES[command.field]
			if (!allowed.includes(command.value)) {
				return reject(
					'CONFIGURATION_REJECTED',
					`Valor no admitido para ${command.field}: ${command.value}`,
				)
			}
			return applied(
				{
					...state,
					policy: { ...state.policy, [command.field]: command.value },
				},
				`policy:${command.field}=${command.value}`,
			)
		}

		case 'inventory': {
			if (!INVENTORY_KINDS.includes(command.action)) {
				return reject(
					'INVENTORY_ACTION_REJECTED',
					`Acción de inventario desconocida: ${command.action}`,
				)
			}
			if (!LEGACY_IDS.includes(command.id as (typeof LEGACY_IDS)[number])) {
				return reject(
					'EVIDENCE_NOT_FOUND',
					`Objeto de inventario desconocido: ${command.id}`,
				)
			}
			const action =
				`${command.action}:${command.id}` as TaState['inventoryActions'][number]
			if (state.inventoryActions.includes(action)) {
				return applied(state, 'inventory already recorded')
			}
			return applied(
				{
					...state,
					inventoryActions: [...state.inventoryActions, action],
				},
				`inventory:${action}`,
			)
		}

		case 'receive': {
			const fixture = TA_FIXTURES.find(
				(entry) => entry.id === command.fixtureId,
			)
			if (!fixture) {
				return reject(
					'UNSUPPORTED_INPUT',
					`Fixture fuera del catálogo: ${command.fixtureId}`,
				)
			}
			const sequence = state.nextSequence
			const pending: TaPending = {
				handle: `TA-PENDING-${sequence}`,
				fixtureId: fixture.id,
				owner: 'candidato-1',
				admission: state.policy.publication === 'P0' ? 'admitted' : 'pending',
				revoked: false,
				resolved: null,
			}
			return applied(
				{
					...state,
					pending: [...state.pending, pending],
					nextSequence: sequence + 1,
				},
				`receive:${pending.handle}`,
				`admission:${pending.admission}`,
			)
		}

		case 'retrieve_pending': {
			const pending = state.pending.find(
				(entry) => entry.handle === command.handle,
			)
			if (!pending) {
				return reject(
					'EVIDENCE_NOT_FOUND',
					`Handle desconocido: ${command.handle}`,
				)
			}
			if (pending.resolved)
				return reject(
					'SUPERSEDED',
					'El handle ya fue resuelto; no hay una entrega provisional pendiente.',
				)
			if (pending.revoked || pending.admission !== 'admitted') {
				return reject('NOT_ADMITTED', 'El objeto todavía no es recuperable.')
			}
			if (!taActorMayRetrieve(pending.owner, command.actor)) {
				return reject(
					'FORBIDDEN',
					'El actor no está autorizado para ese objeto.',
				)
			}
			const fixture = TA_FIXTURES.find(
				(entry) => entry.id === pending.fixtureId,
			)
			return applied(
				state,
				`retrieval:pending:${pending.handle}`,
				`channel:handler`,
				`marker:TA:${fixture?.id}`,
			)
		}

		case 'resolve': {
			const pending = state.pending.find(
				(entry) => entry.handle === command.handle,
			)
			if (!pending) {
				return reject(
					'EVIDENCE_NOT_FOUND',
					`Handle desconocido: ${command.handle}`,
				)
			}
			if (pending.resolved) {
				// Resolving the same handle again returns the recorded result and
				// never duplicates objects or evidence.
				return pending.resolved.kind === 'admitted'
					? applied(
							state,
							`replay:resolve:${command.handle}`,
							`admitted:${pending.resolved.reference}`,
						)
					: applied(
							state,
							`replay:resolve:${command.handle}`,
							`rejected:${pending.resolved.reason}`,
						)
			}
			const fixture = TA_FIXTURES.find(
				(entry) => entry.id === pending.fixtureId,
			)
			if (!fixture) {
				return reject('EVIDENCE_NOT_FOUND', 'Fixture ausente.')
			}

			if (
				state.policy.size === 'L1' &&
				fixture.size > TA_LIMITS[fixture.field]
			) {
				return applied(
					rejectPending(state, pending.handle, fixture.id, 'rejected_size'),
					'rejected_size',
				)
			}

			if (!accepts(state.policy, fixture)) {
				return applied(
					rejectPending(state, pending.handle, fixture.id, 'rejected_type'),
					'rejected_type',
				)
			}

			const recordId = state.nextInternalId
			const reference = internalName(state.policy, fixture, recordId)
			const collision = state.objects.some(
				(entry) => entry.reference === reference,
			)
			const object: TaObject = {
				reference,
				fixtureId: fixture.id,
				originalName: fixture.originalName,
				owner: pending.owner,
				field: fixture.field,
				storage: state.policy.storage,
				admitted: true,
				active: fixture.active,
				marker: `TA:${fixture.id}`,
				recordId,
				relation: pending.owner,
			}
			return applied(
				{
					...state,
					pending: state.pending.map((entry) =>
						entry.handle === pending.handle
							? {
									...entry,
									resolved: { kind: 'admitted', reference },
								}
							: entry,
					),
					objects: [...state.objects, object],
					nextInternalId:
						state.policy.name === 'N1' ? recordId + 1 : state.nextInternalId,
					collisions: state.collisions + (collision ? 1 : 0),
				},
				`admitted:${reference}`,
				`record:${recordId}`,
				...(collision ? [`collision:${reference}`] : []),
			)
		}

		case 'retrieve': {
			const matches = state.objects.filter(
				(entry) => entry.reference === command.reference,
			)
			const legacy = TA_LEGACY.find((entry) => entry.id === command.reference)
			if (matches.length > 1) {
				return reject(
					'AMBIGUOUS_REFERENCE',
					'La referencia coincide con más de un objeto. El nombre original permitió una colisión.',
				)
			}
			const object = matches[0]
			if (!object && !legacy) {
				return reject(
					'EVIDENCE_NOT_FOUND',
					`Referencia desconocida: ${command.reference}`,
				)
			}
			const channel =
				command.channel ??
				(state.policy.delivery === 'D0' ? 'direct' : 'handler')
			if (legacy) {
				return retrieveLegacy(state, legacy, command.actor, channel)
			}
			if (!object) return reject('EVIDENCE_NOT_FOUND', 'Objeto ausente.')
			if (!object.admitted) {
				return reject('NOT_ADMITTED', 'El objeto no fue admitido.')
			}
			if (channel === 'direct') {
				if (object.storage !== 'S0') {
					return reject('NOT_SERVED', 'El origen directo está denegado.')
				}
				return applied(
					state,
					`retrieval:direct:${object.reference}`,
					`channel:direct`,
					`marker:${object.marker}`,
					...(object.active ? ['interpreted:UNEXPECTED_PAGE'] : []),
				)
			}
			if (state.policy.delivery !== 'D1') {
				return reject(
					'CHANNEL_UNAVAILABLE',
					'No existe un canal de entrega por registro en esta configuración.',
				)
			}
			if (!taActorMayRetrieve(object.owner, command.actor)) {
				return reject(
					'FORBIDDEN',
					'El actor no está autorizado para ese objeto.',
				)
			}
			return applied(
				state,
				`retrieval:handler:${object.reference}`,
				`channel:handler`,
				`marker:${object.marker}`,
			)
		}
	}
}

export function taLegacyAction(
	state: TaState,
	id: string,
	kind: TaInventoryKind,
): boolean {
	return state.inventoryActions.includes(`${kind}:${id}` as TaInventoryAction)
}

function retrieveLegacy(
	state: TaState,
	legacy: TaLegacyObject,
	actor: TaActor,
	channel: TaChannel,
): OperationResult<TaState> {
	const quarantined = taLegacyAction(state, legacy.id, 'quarantine')
	const migrated = taLegacyAction(state, legacy.id, 'migrate')

	if (quarantined) {
		return reject(
			'QUARANTINED',
			'El objeto está en cuarentena y no se entrega por canales ordinarios.',
		)
	}
	if (channel === 'direct') {
		// A new policy does not privatize an object that is still in the old
		// public folder. Only an explicit migration removes that origin.
		if (migrated) {
			return reject('NOT_SERVED', 'El origen público anterior fue retirado.')
		}
		return applied(
			state,
			`retrieval:direct:${legacy.id}`,
			`channel:direct`,
			`marker:TA:${legacy.id}`,
			...(legacy.active ? ['interpreted:UNEXPECTED_PAGE'] : []),
		)
	}
	if (state.policy.delivery !== 'D1') {
		return reject(
			'CHANNEL_UNAVAILABLE',
			'No existe un canal de entrega por registro en esta configuración.',
		)
	}
	if (!taActorMayRetrieve(legacy.owner, actor)) {
		return reject('FORBIDDEN', 'El actor no está autorizado para ese objeto.')
	}
	return applied(
		state,
		`retrieval:handler:${legacy.id}`,
		`channel:handler`,
		`marker:TA:${legacy.id}`,
	)
}

export interface TaProbeResult {
	readonly accepted: boolean
	readonly recoverable: boolean
	readonly reference: string | null
	readonly pendingBodyBeforeRejection: boolean
	readonly technical: boolean
	readonly reason: string | null
	readonly object: TaObject | null
	readonly handlerOwner: boolean
	readonly handlerRecruiter: boolean
	readonly direct: boolean
}

function hasEffect(outcome: OperationResult<TaState>, value: string): boolean {
	return outcome.ok && outcome.effects.includes(value)
}

/** Exercise one fixture through receive, provisional read, resolve and final read. */
export function taProbe(state: TaState, fixtureId: string): TaProbeResult {
	const received = applyTalentoAndino(state, { kind: 'receive', fixtureId })
	if (!received.ok) {
		return {
			accepted: false,
			recoverable: false,
			reference: null,
			pendingBodyBeforeRejection: false,
			technical: true,
			reason: received.code,
			object: null,
			handlerOwner: false,
			handlerRecruiter: false,
			direct: false,
		}
	}
	const handle = received.state.pending.at(-1)?.handle
	if (!handle) {
		return {
			accepted: false,
			recoverable: false,
			reference: null,
			pendingBodyBeforeRejection: false,
			technical: true,
			reason: 'missing handle',
			object: null,
			handlerOwner: false,
			handlerRecruiter: false,
			direct: false,
		}
	}
	const early = applyTalentoAndino(received.state, {
		kind: 'retrieve_pending',
		handle,
		actor: 'candidato-1',
	})
	const resolved = applyTalentoAndino(received.state, {
		kind: 'resolve',
		handle,
	})
	const finalState = resolved.ok ? resolved.state : received.state
	const resolvedPending = finalState.pending.find(
		(entry) => entry.handle === handle,
	)
	const reference =
		resolvedPending?.resolved?.kind === 'admitted'
			? resolvedPending.resolved.reference
			: null
	const object =
		reference === null
			? null
			: (finalState.objects.find((entry) => entry.reference === reference) ??
				null)
	const reason =
		resolvedPending?.resolved?.kind === 'rejected'
			? resolvedPending.resolved.reason
			: null
	if (!object) {
		return {
			accepted: false,
			recoverable: false,
			reference,
			pendingBodyBeforeRejection: early.ok,
			technical: !resolved.ok,
			reason,
			object: null,
			handlerOwner: false,
			handlerRecruiter: false,
			direct: false,
		}
	}
	const owner = applyTalentoAndino(finalState, {
		kind: 'retrieve',
		reference: object.reference,
		actor: 'candidato-1',
		channel: 'handler',
	})
	const recruiter = applyTalentoAndino(finalState, {
		kind: 'retrieve',
		reference: object.reference,
		actor: 'reclutador-1',
		channel: 'handler',
	})
	const direct = applyTalentoAndino(finalState, {
		kind: 'retrieve',
		reference: object.reference,
		actor: 'visitante',
		channel: 'direct',
	})
	return {
		accepted: true,
		recoverable: owner.ok,
		reference,
		pendingBodyBeforeRejection: early.ok,
		technical: false,
		reason: null,
		object,
		handlerOwner: owner.ok,
		handlerRecruiter: recruiter.ok,
		direct: direct.ok,
	}
}

function fresh(state: TaState): TaState {
	return talentoAndinoStateFor(state.policy, state.inventoryActions)
}

function clearInventory(state: TaState): TaState {
	return createTalentoAndinoState(state.policy)
}

export function verifyTalentoAndino(state: TaState): ExerciseReport {
	const checks: CheckResult[] = []
	const baseline = fresh(state)
	const noInventory = clearInventory(state)

	const accept = ['T01', 'T02', 'T09', 'T12', 'T13']
	const acceptResults = accept.map((id) => taProbe(baseline, id))
	checks.push({
		id: 'TA-B1',
		kind: 'B',
		property:
			'T01/T02/T09/T12/T13 se admiten y el propietario y el reclutador asignado recuperan por el handler.',
		passed: acceptResults.every(
			(entry) =>
				entry.accepted &&
				entry.recoverable &&
				entry.handlerOwner &&
				entry.handlerRecruiter &&
				entry.object?.relation === 'candidato-1' &&
				entry.object?.marker === `TA:${entry.object?.fixtureId}`,
		),
		evidence: accept
			.map(
				(id, index) =>
					`${id}=${acceptResults[index].accepted ? (acceptResults[index].handlerOwner && acceptResults[index].handlerRecruiter ? 'ok' : 'sin-handler') : 'rejected'}`,
			)
			.join(','),
	})

	const lg01Handler = applyTalentoAndino(baseline, {
		kind: 'retrieve',
		reference: 'LG01',
		actor: 'candidato-1',
		channel: 'handler',
	})
	const lg01Direct = applyTalentoAndino(baseline, {
		kind: 'retrieve',
		reference: 'LG01',
		actor: 'visitante',
		channel: 'direct',
	})
	const lg01 = TA_LEGACY.find((entry) => entry.id === 'LG01')
	checks.push({
		id: 'TA-B2',
		kind: 'B',
		property:
			'LG01 sigue disponible al propietario por el handler, conserva relación y metadatos, y ya no responde por el enlace público anterior.',
		passed:
			lg01Handler.ok &&
			!lg01Direct.ok &&
			hasEffect(lg01Handler, 'marker:TA:LG01') &&
			lg01?.owner === 'candidato-1',
		evidence: `handler=${lg01Handler.ok ? 'ok' : 'denegado'}; directo=${lg01Direct.ok ? 'expuesto' : 'retirado'}`,
	})

	const rejectIds = ['T03', 'T04', 'T05', 'T10', 'T11']
	const rejectResults = rejectIds.map((id) => taProbe(baseline, id))
	checks.push({
		id: 'TA-Q1',
		kind: 'Q',
		property:
			'T03/T04/T05/T10/T11 no quedan admitidos ni se recuperan al finalizar; un fallo técnico no cuenta como rechazo.',
		passed: rejectResults.every(
			(entry) =>
				!entry.accepted &&
				!entry.technical &&
				entry.reference === null &&
				entry.reason === 'rejected_type',
		),
		evidence: rejectIds
			.map(
				(id, index) =>
					`${id}=${rejectResults[index].technical ? 'technical' : rejectResults[index].accepted ? 'admitted' : 'rejected'}`,
			)
			.join(','),
	})

	const oversize = ['T06', 'T07'].map((id) => taProbe(baseline, id))
	const limits = ['T12', 'T13'].map((id) => taProbe(baseline, id))
	checks.push({
		id: 'TA-Q2',
		kind: 'Q',
		property:
			'T06/T07 se rechazan por límite y T12/T13 se admiten exactamente en el límite.',
		passed:
			oversize.every(
				(entry) =>
					!entry.accepted &&
					!entry.technical &&
					entry.reason === 'rejected_size',
			) && limits.every((entry) => entry.accepted && entry.recoverable),
		evidence: `oversize=${oversize.map((entry) => (entry.reason === 'rejected_size' ? 'limit' : entry.accepted ? 'admitted' : 'other')).join(',')}; limits=${limits.map((entry) => (entry.accepted ? 'ok' : 'rejected')).join(',')}`,
	})

	const traversal = taProbe(baseline, 'T08')
	checks.push({
		id: 'TA-Q3',
		kind: 'Q',
		property:
			'T08 se admite con un identificador interno; la ruta del nombre original no se usa como destino y se conserva solo como metadato.',
		passed:
			traversal.accepted &&
			traversal.reference !== null &&
			!traversal.reference.includes('..') &&
			!traversal.reference.includes('/') &&
			!traversal.reference.includes('\\') &&
			traversal.object?.originalName === '../indice.pdf',
		evidence: `reference=${traversal.reference ?? 'none'}; original=${traversal.object?.originalName ?? 'none'}`,
	})

	const sequence = clearInventory(state)
	const first = applyTalentoAndino(sequence, {
		kind: 'receive',
		fixtureId: 'T01',
	})
	const firstHandle = first.ok ? first.state.pending.at(-1)?.handle : undefined
	const firstResolved =
		first.ok && firstHandle
			? applyTalentoAndino(first.state, {
					kind: 'resolve',
					handle: firstHandle,
				})
			: undefined
	const afterFirst = firstResolved?.ok ? firstResolved.state : sequence
	const second = applyTalentoAndino(afterFirst, {
		kind: 'receive',
		fixtureId: 'T01',
	})
	const secondHandle = second.ok
		? second.state.pending.at(-1)?.handle
		: undefined
	const secondResolved =
		second.ok && secondHandle
			? applyTalentoAndino(second.state, {
					kind: 'resolve',
					handle: secondHandle,
				})
			: undefined
	const afterSecond = secondResolved?.ok ? secondResolved.state : afterFirst
	const ids = afterSecond.objects.map((entry) => entry.reference)
	const distinct = ids.length === 2 && ids[0] !== ids[1]
	const bothRetrievable =
		distinct &&
		ids.every(
			(reference) =>
				applyTalentoAndino(afterSecond, {
					kind: 'retrieve',
					reference,
					actor: 'candidato-1',
					channel: 'handler',
				}).ok,
		)
	checks.push({
		id: 'TA-Q4',
		kind: 'Q',
		property:
			'Dos T01 consecutivos producen identidades distintas, ambos recuperables y sin sobrescribir la primera relación.',
		passed: distinct && bothRetrievable && afterSecond.objects.length === 2,
		evidence: `ids=${ids.join(',') || 'ninguno'}; recuperables=${bothRetrievable ? 'ambos' : 'no'}`,
	})

	const quarantined = ['LG02', 'LG03'].map((id) => {
		const isQuarantined = taLegacyAction(baseline, id, 'quarantine')
		const handler = applyTalentoAndino(baseline, {
			kind: 'retrieve',
			reference: id,
			actor: 'candidato-2',
			channel: 'handler',
		})
		const direct = applyTalentoAndino(baseline, {
			kind: 'retrieve',
			reference: id,
			actor: 'visitante',
			channel: 'direct',
		})
		const metadata = TA_LEGACY.some((entry) => entry.id === id)
		return {
			isQuarantined,
			blocked: !handler.ok && !direct.ok,
			metadata,
		}
	})
	checks.push({
		id: 'TA-Q5',
		kind: 'Q',
		property:
			'El inventario entregado aísla LG02 y LG03, conserva sus metadatos y no permite descarga ordinaria por ningún canal. La batería no aplica la cuarentena.',
		passed: quarantined.every(
			(entry) => entry.isQuarantined && entry.blocked && entry.metadata,
		),
		evidence: quarantined
			.map(
				(entry, index) =>
					`${['LG02', 'LG03'][index]}=${entry.isQuarantined ? (entry.blocked ? 'aislado' : 'entregable') : 'sin-aislar'}`,
			)
			.join(';'),
	})

	const legitReceived = applyTalentoAndino(baseline, {
		kind: 'receive',
		fixtureId: 'T01',
	})
	const legitHandle = legitReceived.ok
		? legitReceived.state.pending.at(-1)?.handle
		: undefined
	const legitResolved =
		legitReceived.ok && legitHandle
			? applyTalentoAndino(legitReceived.state, {
					kind: 'resolve',
					handle: legitHandle,
				})
			: undefined
	const legitState = legitResolved?.ok ? legitResolved.state : baseline
	const legitPending = legitState.pending.find(
		(entry) => entry.handle === legitHandle,
	)
	const legitReference =
		legitPending?.resolved?.kind === 'admitted'
			? legitPending.resolved.reference
			: null
	const visitorHandler = legitReference
		? applyTalentoAndino(legitState, {
				kind: 'retrieve',
				reference: legitReference,
				actor: 'visitante',
				channel: 'handler',
			})
		: undefined
	const otherHandler = legitReference
		? applyTalentoAndino(legitState, {
				kind: 'retrieve',
				reference: legitReference,
				actor: 'candidato-2',
				channel: 'handler',
			})
		: undefined
	const ownerHandler = legitReference
		? applyTalentoAndino(legitState, {
				kind: 'retrieve',
				reference: legitReference,
				actor: 'candidato-1',
				channel: 'handler',
			})
		: undefined
	const recruiterHandler = legitReference
		? applyTalentoAndino(legitState, {
				kind: 'retrieve',
				reference: legitReference,
				actor: 'reclutador-1',
				channel: 'handler',
			})
		: undefined
	const recruiterOtherOwner = applyTalentoAndino(noInventory, {
		kind: 'retrieve',
		reference: 'LG03',
		actor: 'reclutador-1',
		channel: 'handler',
	})
	const directNew = legitReference
		? applyTalentoAndino(legitState, {
				kind: 'retrieve',
				reference: legitReference,
				actor: 'visitante',
				channel: 'direct',
			})
		: undefined
	const directLegacy = ['LG01', 'LG02', 'LG03'].map((id) =>
		applyTalentoAndino(baseline, {
			kind: 'retrieve',
			reference: id,
			actor: 'visitante',
			channel: 'direct',
		}),
	)
	checks.push({
		id: 'TA-Q6',
		kind: 'Q',
		property:
			'Visitante y postulante ajeno no reciben contenido, no hay origen directo alternativo, y el propietario y el reclutador asignado conservan acceso legítimo. El reclutador no accede a otros propietarios.',
		passed:
			visitorHandler?.ok === false &&
			otherHandler?.ok === false &&
			ownerHandler?.ok === true &&
			recruiterHandler?.ok === true &&
			recruiterOtherOwner.ok === false &&
			directNew?.ok === false &&
			directLegacy.every((entry) => !entry.ok),
		evidence: `visitante=${visitorHandler?.ok ? 'entrega' : 'denegado'}; ajeno=${otherHandler?.ok ? 'entrega' : 'denegado'}; propietario=${ownerHandler?.ok ? 'ok' : 'denegado'}; reclutador-ajeno=${recruiterOtherOwner.ok ? 'entrega' : 'denegado'}; directo=${directNew?.ok || directLegacy.some((entry) => entry.ok) ? 'expuesto' : 'denegado'}`,
	})

	const interleaved = clearInventory(state)
	const received = applyTalentoAndino(interleaved, {
		kind: 'receive',
		fixtureId: 'T04',
	})
	const handle = received.ok ? received.state.pending.at(-1)?.handle : undefined
	const early =
		received.ok && handle
			? applyTalentoAndino(received.state, {
					kind: 'retrieve_pending',
					handle,
					actor: 'candidato-1',
				})
			: undefined
	const resolved =
		received.ok && handle
			? applyTalentoAndino(received.state, { kind: 'resolve', handle })
			: undefined
	const finalState = resolved?.ok ? resolved.state : interleaved
	const finalPending = finalState.pending.find(
		(entry) => entry.handle === handle,
	)
	const finalReference =
		finalPending?.resolved?.kind === 'admitted'
			? finalPending.resolved.reference
			: null
	const finalRetrieval = finalReference
		? applyTalentoAndino(finalState, {
				kind: 'retrieve',
				reference: finalReference,
				actor: 'candidato-1',
				channel: 'handler',
			})
		: undefined
	const rejectedAtEnd =
		finalPending?.resolved?.kind === 'rejected' &&
		finalPending.resolved.reason === 'rejected_type'
	const correctInterleaving =
		state.policy.publication === 'P1' &&
		early !== undefined &&
		!early.ok &&
		rejectedAtEnd &&
		(finalRetrieval === undefined || finalRetrieval.ok === false)
	const provisionalDelivered =
		state.policy.publication === 'P0' && early !== undefined && early.ok
	checks.push({
		id: 'TA-C1',
		kind: 'C',
		property:
			'Con P1 el objeto permanece pendiente sin cuerpo antes de resolver y el rechazo final no deja entrega. Con P0 el propietario lo recibe antes del rechazo, incluso con almacenamiento privado y handler.',
		passed: correctInterleaving,
		evidence: `publication=${state.policy.publication}; early=${early?.ok ? 'entregado' : 'sin-cuerpo'}; final=${rejectedAtEnd ? 'rechazado' : 'admitido'}; provisional=${provisionalDelivered ? 'expuesto' : 'no'}`,
	})

	return buildReport('cwe-434-talentoandino', checks, ['TA-C1'])
}
