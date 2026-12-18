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

export const TA_LIMITS_MIB = { cv: 5, photo: 2 } as const

/**
 * New reception contract. The initial option keeps the vulnerable behavior
 * that stored files using only the declared type and size. The remaining
 * options include the content validation correction and two distractors.
 */
export type TaReceptionStrategy =
	| 'declared_only'
	| 'content_validation'
	| 'pending_review'
	| 'extension_check'

export const TA_RECEPTION_STRATEGIES: readonly TaReceptionStrategy[] = [
	'declared_only',
	'content_validation',
	'pending_review',
	'extension_check',
]

export const TA_RECEPTION_INITIAL: TaReceptionStrategy = 'declared_only'

export function taReceptionLabel(reception: TaReceptionStrategy): string {
	switch (reception) {
		case 'content_validation':
			return 'Comprobar contenido antes de admitir'
		case 'pending_review':
			return 'Dejar pendiente de revisión'
		case 'extension_check':
			return 'Revisar la extensión antes de guardar'
		default:
			return 'Guardar según el formato declarado'
	}
}

export function taReceptionRevisionLabel(
	reception: TaReceptionStrategy,
): string {
	return `Recepción: ${taReceptionLabel(reception)}`
}

export interface TaRevisionStateSource {
	readonly reception?: TaReceptionStrategy
	readonly policy?: TaPolicy
	readonly inventory?: readonly TaInventoryAction[]
}

export function taValueIsReception(
	value: unknown,
): value is TaReceptionStrategy {
	return (
		typeof value === 'string' &&
		(TA_RECEPTION_STRATEGIES as readonly string[]).includes(value)
	)
}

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
		| {
				readonly kind: 'pending_review'
				readonly reason: 'pending_review' | 'requires_review'
		  }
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

/**
 * Effective treatment applied to stored documents during the attempt.
 * Isolation keeps the file and its metadata for investigation; deletion removes
 * it from active availability while its audit record is preserved. Migration
 * withdraws the previous public origin while keeping authorized access.
 */
export interface TaDocumentState {
	readonly isolated: readonly string[]
	readonly deleted: readonly string[]
	readonly migrated: readonly string[]
}

export function emptyTaDocumentState(): TaDocumentState {
	return { isolated: [], deleted: [], migrated: [] }
}

export function cloneTaDocumentState(
	state: TaDocumentState | undefined,
): TaDocumentState {
	if (!state) return emptyTaDocumentState()
	return {
		isolated: [...state.isolated],
		deleted: [...state.deleted],
		migrated: [...state.migrated],
	}
}

function sameIds(left: readonly string[], right: readonly string[]): boolean {
	if (left.length !== right.length) return false
	const sortedLeft = [...left].sort()
	const sortedRight = [...right].sort()
	return sortedLeft.every((entry, index) => entry === sortedRight[index])
}

export function sameTaDocumentState(
	left: TaDocumentState | undefined,
	right: TaDocumentState | undefined,
): boolean {
	const a = left ?? emptyTaDocumentState()
	const b = right ?? emptyTaDocumentState()
	return (
		sameIds(a.isolated, b.isolated) &&
		sameIds(a.deleted, b.deleted) &&
		sameIds(a.migrated, b.migrated)
	)
}

export function taDocumentIsIsolated(
	state: TaState,
	documentId: string,
): boolean {
	return state.documentState.isolated.includes(documentId)
}

export function taDocumentIsDeleted(
	state: TaState,
	documentId: string,
): boolean {
	return state.documentState.deleted.includes(documentId)
}

export function taDocumentIsMigrated(
	state: TaState,
	documentId: string,
): boolean {
	return (
		state.documentState.migrated.includes(documentId) ||
		state.inventoryActions.includes(
			`migrate:${documentId}` as TaInventoryAction,
		)
	)
}

export interface TaState {
	/** `policy` preserves historical flow-2 behavior; `reception` is the current service. */
	readonly mode: 'policy' | 'reception'
	readonly reception: TaReceptionStrategy
	readonly policy: TaPolicy
	/** The delivered inventory plan. It is not cumulative across revisions. */
	readonly inventoryActions: readonly TaInventoryAction[]
	/** Effective document treatments recorded during the attempt. */
	readonly documentState: TaDocumentState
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

const TA_FIXED_RECEPTION_POLICY: TaPolicy = {
	validation: 'V2',
	size: 'L1',
	name: 'N1',
	storage: 'S1',
	delivery: 'D1',
	publication: 'P1',
}

export function createTalentoAndinoState(
	policy: TaPolicy = TA_POLICY_INITIAL,
): TaState {
	return {
		mode: 'policy',
		reception: TA_RECEPTION_INITIAL,
		policy,
		inventoryActions: [],
		documentState: emptyTaDocumentState(),
		pending: [],
		objects: [],
		rejected: [],
		nextSequence: 1,
		nextInternalId: 100,
		audit: [],
		collisions: 0,
	}
}

export function createTalentoAndinoReceptionState(
	reception: TaReceptionStrategy = TA_RECEPTION_INITIAL,
	documentState?: TaDocumentState,
): TaState {
	const base = createTalentoAndinoState(TA_FIXED_RECEPTION_POLICY)
	return {
		...base,
		mode: 'reception',
		reception,
		documentState: cloneTaDocumentState(documentState),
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
	documentState?: TaDocumentState,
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
	if (documentState) {
		state = { ...state, documentState: cloneTaDocumentState(documentState) }
	}
	return state
}

export function talentoAndinoStateForRevision(
	revision: TaRevisionStateSource,
	documentState?: TaDocumentState,
): TaState {
	return revision.reception !== undefined
		? createTalentoAndinoReceptionState(revision.reception, documentState)
		: talentoAndinoStateFor(
				revision.policy ?? TA_POLICY_INITIAL,
				revision.inventory ?? [],
				documentState,
			)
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
	| { readonly kind: 'isolate_document'; readonly id: string }
	| { readonly kind: 'delete_document'; readonly id: string }
	| { readonly kind: 'migrate_document'; readonly id: string }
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
	reason: 'rejected_size' | 'rejected_type' | 'rejected_content',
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

function declaredTypeAdmitted(fixture: TaFixture): boolean {
	const extension = extensionOf(fixture.originalName)
	if (!extensionAllowed(fixture.field, extension)) return false
	return fixture.field === 'cv'
		? fixture.declaredMime === 'application/pdf'
		: fixture.declaredMime === 'image/jpeg'
}

function contentAssessment(
	fixture: TaFixture,
): 'valid' | 'requires_review' | 'invalid' {
	if (fixture.profile === PURPOSE[fixture.field] && !fixture.active)
		return 'valid'
	if (fixture.profile === 'incomplete') return 'requires_review'
	return 'invalid'
}

function privateKeyFor(fixture: TaFixture, recordId: number): string {
	const extension = fixture.profile === 'jpeg-complete' ? 'jpg' : 'pdf'
	return `TA-${String(recordId).padStart(4, '0')}.${extension}`
}

function admitReceptionObject(
	state: TaState,
	pending: TaPending,
	fixture: TaFixture,
): OperationResult<TaState> {
	const recordId = state.nextInternalId
	const reference = privateKeyFor(fixture, recordId)
	const collision = state.objects.some((entry) => entry.reference === reference)
	const object: TaObject = {
		reference,
		fixtureId: fixture.id,
		originalName: fixture.originalName,
		owner: pending.owner,
		field: fixture.field,
		storage: 'S1',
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
							resolved: { kind: 'admitted' as const, reference },
						}
					: entry,
			),
			objects: [...state.objects, object],
			nextInternalId: recordId + 1,
			collisions: state.collisions + (collision ? 1 : 0),
		},
		`admitted:${reference}`,
		`record:${recordId}`,
		...(collision ? [`collision:${reference}`] : []),
	)
}

function resolveReceptionPending(
	state: TaState,
	pending: TaPending,
	fixture: TaFixture,
): OperationResult<TaState> {
	if (fixture.size > TA_LIMITS[fixture.field]) {
		return applied(
			rejectPending(state, pending.handle, fixture.id, 'rejected_size'),
			'rejected_size',
		)
	}
	if (!declaredTypeAdmitted(fixture)) {
		return applied(
			rejectPending(state, pending.handle, fixture.id, 'rejected_type'),
			'rejected_type',
		)
	}
	if (state.reception === 'pending_review') {
		return applied(
			{
				...state,
				pending: state.pending.map((entry) =>
					entry.handle === pending.handle
						? {
								...entry,
								resolved: {
									kind: 'pending_review' as const,
									reason: 'pending_review' as const,
								},
							}
						: entry,
				),
			},
			'pending_review:pending_review',
		)
	}
	if (state.reception !== 'content_validation') {
		return admitReceptionObject(state, pending, fixture)
	}
	const assessment = contentAssessment(fixture)
	if (assessment === 'requires_review') {
		return applied(
			{
				...state,
				pending: state.pending.map((entry) =>
					entry.handle === pending.handle
						? {
								...entry,
								resolved: {
									kind: 'pending_review' as const,
									reason: 'requires_review' as const,
								},
							}
						: entry,
				),
			},
			'pending_review:requires_review',
		)
	}
	if (assessment === 'invalid') {
		return applied(
			rejectPending(state, pending.handle, fixture.id, 'rejected_content'),
			'rejected_content',
		)
	}
	return admitReceptionObject(state, pending, fixture)
}

export function applyTalentoAndino(
	state: TaState,
	command: TaCommand,
): OperationResult<TaState> {
	switch (command.kind) {
		case 'configure': {
			if (state.mode === 'reception') {
				return reject(
					'CONFIGURATION_REJECTED',
					'La recepción actual solo se configura desde su bloque editable.',
				)
			}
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
			if (state.mode === 'reception') {
				return reject(
					'INVENTORY_ACTION_REJECTED',
					'Las acciones de inventario pertenecen al flujo histórico.',
				)
			}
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

		case 'isolate_document': {
			if (!command.id) {
				return reject('EVIDENCE_NOT_FOUND', 'Documento ausente.')
			}
			if (state.documentState.deleted.includes(command.id)) {
				return reject(
					'EVIDENCE_NOT_FOUND',
					'El documento fue eliminado y ya no está disponible.',
				)
			}
			if (state.documentState.isolated.includes(command.id)) {
				return applied(state, 'document already isolated')
			}
			return applied(
				{
					...state,
					documentState: {
						...state.documentState,
						isolated: [...state.documentState.isolated, command.id],
					},
				},
				`document:isolate:${command.id}`,
			)
		}

		case 'delete_document': {
			if (!command.id) {
				return reject('EVIDENCE_NOT_FOUND', 'Documento ausente.')
			}
			if (state.documentState.deleted.includes(command.id)) {
				return applied(state, 'document already deleted')
			}
			return applied(
				{
					...state,
					documentState: {
						...state.documentState,
						deleted: [...state.documentState.deleted, command.id],
					},
				},
				`document:delete:${command.id}`,
			)
		}

		case 'migrate_document': {
			if (!command.id) {
				return reject('EVIDENCE_NOT_FOUND', 'Documento ausente.')
			}
			if (state.documentState.deleted.includes(command.id)) {
				return reject(
					'EVIDENCE_NOT_FOUND',
					'El documento fue eliminado y ya no está disponible.',
				)
			}
			if (taDocumentIsMigrated(state, command.id)) {
				return applied(state, 'document already migrated')
			}
			return applied(
				{
					...state,
					documentState: {
						...state.documentState,
						migrated: [...state.documentState.migrated, command.id],
					},
				},
				`document:migrate:${command.id}`,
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
				admission:
					state.mode === 'policy' && state.policy.publication === 'P0'
						? 'admitted'
						: 'pending',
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
				if (pending.resolved.kind === 'admitted')
					return applied(
						state,
						`replay:resolve:${command.handle}`,
						`admitted:${pending.resolved.reference}`,
					)
				if (pending.resolved.kind === 'pending_review')
					return applied(
						state,
						`replay:resolve:${command.handle}`,
						`pending_review:${pending.resolved.reason}`,
					)
				return applied(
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
			if (state.mode === 'reception') {
				return resolveReceptionPending(state, pending, fixture)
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
	if (taDocumentIsDeleted(state, legacy.id)) {
		return reject(
			'DELETED',
			'El archivo fue eliminado y ya no está disponible.',
		)
	}
	const quarantined =
		taLegacyAction(state, legacy.id, 'quarantine') ||
		taDocumentIsIsolated(state, legacy.id)

	if (quarantined) {
		return reject(
			'QUARANTINED',
			'El objeto está en cuarentena y no se entrega por canales ordinarios.',
		)
	}
	if (state.mode === 'reception') {
		if (channel === 'direct') {
			return reject(
				'NOT_SERVED',
				'El almacenamiento privado no tiene origen público directo.',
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
	const migrated = taDocumentIsMigrated(state, legacy.id)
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
	readonly pending?: boolean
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
	const pendingOutcome =
		resolvedPending?.resolved?.kind === 'pending_review'
			? resolvedPending.resolved
			: null
	const reason =
		resolvedPending?.resolved?.kind === 'rejected'
			? resolvedPending.resolved.reason
			: (pendingOutcome?.reason ?? null)
	if (!object) {
		return {
			accepted: false,
			recoverable: false,
			pending: pendingOutcome !== null,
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
		pending: false,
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
	return state.mode === 'reception'
		? createTalentoAndinoReceptionState(state.reception, state.documentState)
		: talentoAndinoStateFor(
				state.policy,
				state.inventoryActions,
				state.documentState,
			)
}

function clearInventory(state: TaState): TaState {
	return state.mode === 'reception'
		? createTalentoAndinoReceptionState(state.reception)
		: createTalentoAndinoState(state.policy)
}

export function verifyTalentoAndino(state: TaState): ExerciseReport {
	return state.mode === 'reception'
		? verifyTalentoAndinoReception(state)
		: verifyTalentoAndinoPolicy(state)
}

function verifyTalentoAndinoPolicy(state: TaState): ExerciseReport {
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
		const isolated =
			taLegacyAction(baseline, id, 'quarantine') ||
			taDocumentIsIsolated(baseline, id)
		const deleted = taDocumentIsDeleted(baseline, id)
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
			isolated,
			deleted,
			blocked: !handler.ok && !direct.ok,
			metadata,
		}
	})
	checks.push({
		id: 'TA-Q5',
		kind: 'Q',
		property:
			'El inventario o la actuación directa aísla o elimina LG02 y LG03 de forma distinguible, conserva sus metadatos y no permite descarga ordinaria por ningún canal. La batería no aplica la cuarentena.',
		passed: quarantined.every(
			(entry) =>
				(entry.isolated || entry.deleted) && entry.blocked && entry.metadata,
		),
		evidence: quarantined
			.map(
				(entry, index) =>
					`${['LG02', 'LG03'][index]}=${entry.deleted ? (entry.blocked ? 'eliminado' : 'entregable') : entry.isolated ? (entry.blocked ? 'aislado' : 'entregable') : 'sin-aislar'}`,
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

function verifyTalentoAndinoReception(state: TaState): ExerciseReport {
	const checks: CheckResult[] = []
	const baseline = fresh(state)
	const contentValidation = state.reception === 'content_validation'
	const summary = (entry: TaProbeResult): string =>
		entry.technical
			? 'technical'
			: entry.accepted
				? 'admitted'
				: entry.pending
					? `pending:${entry.reason ?? 'pending_review'}`
					: (entry.reason ?? 'rejected')

	const accept = ['T01', 'T02', 'T09', 'T12', 'T13']
	const acceptResults = accept.map((id) => taProbe(baseline, id))
	checks.push({
		id: 'TA-B1',
		kind: 'B',
		property:
			'Con validación de contenido, T01/T02/T09/T12/T13 se admiten y el propietario y el reclutador asignado recuperan por el handler.',
		passed:
			contentValidation &&
			acceptResults.every(
				(entry) =>
					entry.accepted &&
					!entry.technical &&
					entry.recoverable &&
					entry.handlerOwner &&
					entry.handlerRecruiter &&
					!entry.direct &&
					entry.object?.relation === 'candidato-1' &&
					entry.object?.storage === 'S1' &&
					entry.object?.marker === `TA:${entry.object?.fixtureId}` &&
					entry.object?.reference !== entry.object?.originalName,
			),
		evidence: `recepcion=${state.reception}; ${accept
			.map((id, index) => `${id}=${summary(acceptResults[index])}`)
			.join(',')}`,
	})

	const lg01Handler = applyTalentoAndino(baseline, {
		kind: 'retrieve',
		reference: 'LG01',
		actor: 'candidato-1',
		channel: 'handler',
	})
	const lg01Recruiter = applyTalentoAndino(baseline, {
		kind: 'retrieve',
		reference: 'LG01',
		actor: 'reclutador-1',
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
			'LG01, almacenado en privado desde el inicio, sigue disponible al propietario y al reclutador asignado y no tiene origen público directo.',
		passed:
			lg01Handler.ok &&
			lg01Recruiter.ok &&
			!lg01Direct.ok &&
			hasEffect(lg01Handler, 'marker:TA:LG01') &&
			!taDocumentIsIsolated(baseline, 'LG01') &&
			!taDocumentIsDeleted(baseline, 'LG01') &&
			lg01?.owner === 'candidato-1' &&
			lg01?.name === 'curriculum.pdf',
		evidence: `handler=${lg01Handler.ok && lg01Recruiter.ok ? 'ok' : 'denegado'}; directo=${lg01Direct.ok ? 'expuesto' : 'denegado'}; estado=${taDocumentIsIsolated(baseline, 'LG01') ? 'aislado' : taDocumentIsDeleted(baseline, 'LG01') ? 'eliminado' : 'disponible'}`,
	})

	const declaredRejectIds = ['T03', 'T10']
	const declaredResults = declaredRejectIds.map((id) => taProbe(baseline, id))
	const contentRejectIds = ['T04', 'T05']
	const contentResults = contentRejectIds.map((id) => taProbe(baseline, id))
	const reviewId = 'T11'
	const reviewResult = taProbe(baseline, reviewId)
	checks.push({
		id: 'TA-Q1',
		kind: 'Q',
		property:
			'T03/T10 se rechazan por formato declarado; T04/T05 se rechazan por contenido al validar y T11 queda pendiente si el análisis no concluye. Un fallo técnico no cuenta como rechazo.',
		passed:
			contentValidation &&
			declaredResults.every(
				(entry) =>
					!entry.accepted &&
					!entry.technical &&
					entry.reason === 'rejected_type',
			) &&
			contentResults.every(
				(entry) =>
					!entry.accepted &&
					!entry.technical &&
					entry.reason === 'rejected_content',
			) &&
			!reviewResult.accepted &&
			!reviewResult.technical &&
			reviewResult.pending === true &&
			reviewResult.reason === 'requires_review',
		evidence: [
			...declaredRejectIds.map(
				(id, index) => `${id}=${summary(declaredResults[index])}`,
			),
			...contentRejectIds.map(
				(id, index) => `${id}=${summary(contentResults[index])}`,
			),
			`${reviewId}=${summary(reviewResult)}`,
		].join(','),
	})

	const oversize = ['T06', 'T07'].map((id) => taProbe(baseline, id))
	const limits = ['T12', 'T13'].map((id) => taProbe(baseline, id))
	checks.push({
		id: 'TA-Q2',
		kind: 'Q',
		property:
			'T06/T07 se rechazan por límite y T12/T13 se admiten exactamente en el límite cuando la validación de contenido está activa; antes quedan pendientes.',
		passed:
			oversize.every(
				(entry) =>
					!entry.accepted &&
					!entry.technical &&
					entry.reason === 'rejected_size',
			) &&
			limits.every((entry) =>
				contentValidation
					? entry.accepted && entry.recoverable && !entry.technical
					: !entry.accepted &&
						!entry.technical &&
						entry.pending === true &&
						entry.reason === 'pending_review',
			),
		evidence: `oversize=${oversize.map(summary).join(',')}; limits=${limits.map(summary).join(',')}`,
	})

	const traversal = taProbe(baseline, 'T08')
	checks.push({
		id: 'TA-Q3',
		kind: 'Q',
		property:
			'T08 conserva el nombre original solo como metadato y, cuando se admite, usa una clave privada generada sin la ruta del nombre.',
		passed:
			!traversal.technical &&
			traversal.object?.originalName === '../indice.pdf' &&
			(contentValidation
				? traversal.accepted &&
					traversal.reference !== null &&
					/^TA-\d{4}\.(pdf|jpg)$/.test(traversal.reference) &&
					traversal.object.storage === 'S1'
				: !traversal.accepted &&
					traversal.pending === true &&
					traversal.reason === 'pending_review'),
		evidence: `T08=${summary(traversal)}; reference=${traversal.reference ?? 'none'}; original=${traversal.object?.originalName ?? 'none'}`,
	})

	const sequence = createTalentoAndinoReceptionState(
		state.reception,
		state.documentState,
	)
	const first = resolveUpload(applyTalentoAndino, sequence, 'T01')
	const afterFirst = first.admitted && first.state ? first.state : sequence
	const second = resolveUpload(applyTalentoAndino, afterFirst, 'T01')
	const references = [first.reference, second.reference].filter(
		(entry): entry is string => entry !== null,
	)
	const distinct = references.length === 2 && references[0] !== references[1]
	const bothRetrievable =
		distinct &&
		first.state !== null &&
		second.state !== null &&
		references.every(
			(reference) =>
				applyTalentoAndino(second.state as TaState, {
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
			'Dos T01 consecutivos con validación de contenido producen claves privadas distintas, ambos recuperables y sin sobrescribir la primera relación.',
		passed: contentValidation
			? distinct &&
				bothRetrievable &&
				second.state !== null &&
				second.state.objects.length === 2
			: !first.admitted && !second.admitted && references.length === 0,
		evidence: `ids=${references.join(',') || 'ninguno'}; recuperables=${bothRetrievable ? 'ambos' : 'no'}`,
	})

	const treatedLegacy = ['LG02', 'LG03'].map((id) => {
		const isolated = taDocumentIsIsolated(baseline, id)
		const deleted = taDocumentIsDeleted(baseline, id)
		const handler = applyTalentoAndino(baseline, {
			kind: 'retrieve',
			reference: id,
			actor: id === 'LG03' ? 'candidato-2' : 'candidato-1',
			channel: 'handler',
		})
		const direct = applyTalentoAndino(baseline, {
			kind: 'retrieve',
			reference: id,
			actor: 'visitante',
			channel: 'direct',
		})
		const metadata = TA_LEGACY.find((entry) => entry.id === id)
		return {
			isolated,
			deleted,
			blocked: !handler.ok && !direct.ok,
			metadata: Boolean(
				metadata?.name &&
					metadata.origin &&
					metadata.owner &&
					metadata.size > 0,
			),
		}
	})
	checks.push({
		id: 'TA-Q5',
		kind: 'Q',
		property:
			'LG02 y LG03 quedan aislados o eliminados de forma distinguible, conservan sus metadatos y no se descargan por canales ordinarios. La mejora de recepción no sustituye este tratamiento.',
		passed: treatedLegacy.every(
			(entry) =>
				(entry.isolated || entry.deleted) && entry.blocked && entry.metadata,
		),
		evidence: treatedLegacy
			.map(
				(entry, index) =>
					`${['LG02', 'LG03'][index]}=${entry.deleted ? (entry.blocked ? 'eliminado' : 'entregable') : entry.isolated ? (entry.blocked ? 'aislado' : 'entregable') : 'sin-tratar'}`,
			)
			.join(';'),
	})

	const legitT01 = acceptResults[0]
	let permissionOk = false
	if (contentValidation && legitT01?.reference) {
		const received = applyTalentoAndino(baseline, {
			kind: 'receive',
			fixtureId: 'T01',
		})
		const handle = received.ok
			? received.state.pending.at(-1)?.handle
			: undefined
		const resolved =
			received.ok && handle
				? applyTalentoAndino(received.state, { kind: 'resolve', handle })
				: undefined
		const stateWithObject = resolved?.ok ? resolved.state : baseline
		const reference = legitT01.reference
		const owner = applyTalentoAndino(stateWithObject, {
			kind: 'retrieve',
			reference,
			actor: 'candidato-1',
			channel: 'handler',
		})
		const recruiter = applyTalentoAndino(stateWithObject, {
			kind: 'retrieve',
			reference,
			actor: 'reclutador-1',
			channel: 'handler',
		})
		const visitor = applyTalentoAndino(stateWithObject, {
			kind: 'retrieve',
			reference,
			actor: 'visitante',
			channel: 'handler',
		})
		const other = applyTalentoAndino(stateWithObject, {
			kind: 'retrieve',
			reference,
			actor: 'candidato-2',
			channel: 'handler',
		})
		const directOwner = applyTalentoAndino(stateWithObject, {
			kind: 'retrieve',
			reference,
			actor: 'candidato-1',
			channel: 'direct',
		})
		const pendingRejected = applyTalentoAndino(stateWithObject, {
			kind: 'retrieve_pending',
			handle: handle ?? '',
			actor: 'candidato-1',
		})
		permissionOk =
			owner.ok &&
			recruiter.ok &&
			!visitor.ok &&
			!other.ok &&
			!directOwner.ok &&
			!pendingRejected.ok
	} else {
		permissionOk =
			!legitT01?.accepted &&
			legitT01?.pending === true &&
			legitT01.reason === 'pending_review' &&
			!legitT01.recoverable
	}
	checks.push({
		id: 'TA-Q6',
		kind: 'Q',
		property:
			'La recuperación respeta permisos y estado: solo propietario y reclutador asignado acceden por registro; visitante, otra cuenta y el acceso directo se deniegan; un pendiente no se entrega.',
		passed: permissionOk,
		evidence: `recepcion=${state.reception}; propietario=${legitT01?.handlerOwner ? 'ok' : 'denegado'}; visitante=${legitT01?.accepted && !legitT01.recoverable ? 'denegado' : 'revisar'}`,
	})

	const critical = applyTalentoAndino(baseline, {
		kind: 'receive',
		fixtureId: 'T01',
	})
	const criticalHandle = critical.ok
		? critical.state.pending.at(-1)?.handle
		: undefined
	const early =
		critical.ok && criticalHandle
			? applyTalentoAndino(critical.state, {
					kind: 'retrieve_pending',
					handle: criticalHandle,
					actor: 'candidato-1',
				})
			: undefined
	const resolvedCritical =
		critical.ok && criticalHandle
			? applyTalentoAndino(critical.state, {
					kind: 'resolve',
					handle: criticalHandle,
				})
			: undefined
	const criticalFinal =
		resolvedCritical?.ok === true ? resolvedCritical.state : null
	const criticalPending = criticalFinal?.pending.find(
		(entry) => entry.handle === criticalHandle,
	)
	const criticalResolved = criticalPending?.resolved ?? null
	const criticalObject =
		criticalFinal && criticalResolved?.kind === 'admitted'
			? (criticalFinal.objects.find(
					(entry) => entry.reference === criticalResolved.reference,
				) ?? null)
			: null
	const criticalDelivered =
		criticalObject && criticalFinal
			? applyTalentoAndino(criticalFinal, {
					kind: 'retrieve',
					reference: criticalObject.reference,
					actor: 'candidato-1',
					channel: 'handler',
				})
			: undefined
	const criticalOk =
		critical.ok &&
		early !== undefined &&
		!early.ok &&
		criticalFinal !== null &&
		(contentValidation
			? criticalObject !== null &&
				criticalDelivered?.ok === true &&
				criticalObject.storage === 'S1'
			: criticalResolved?.kind === 'pending_review' &&
				criticalDelivered === undefined)
	checks.push({
		id: 'TA-C1',
		kind: 'C',
		property:
			'Ningún documento se entrega antes de ser admitido: el pendiente no tiene cuerpo descargable, el rechazado no crea objeto y la validación de contenido solo guarda en privado tras admitir.',
		passed: criticalOk,
		evidence: `recepcion=${state.reception}; early=${early?.ok ? 'entregado' : 'sin-cuerpo'}; final=${contentValidation ? (criticalObject ? 'admitido-privado' : 'sin-objeto') : criticalPending?.resolved?.kind === 'pending_review' ? 'pendiente' : 'sin-resultado'}`,
	})

	return buildReport('cwe-434-talentoandino', checks, ['TA-C1'])
}

export const TA_FLOW_VERSION = 'talentoandino-flow-3'
export const TA_LEGACY_FLOW_VERSION = 'talentoandino-flow-2'
export const TA_REVIEW_VERSION = 'talentoandino-review-1'
export const TA_FIXTURES_VERSION = 'talentoandino-fixtures-1'
export const TA_VERIFIER_VERSION = 'talentoandino-verifier-2'

export const TA_REVIEW_INCIDENT_SUMMARY =
	'No se pudo comprobar esta condición por un fallo del simulador.'

export const TA_REVIEW_CONDITIONS = [
	{
		id: 'saved_version',
		statement: 'El portal usa las reglas y los cambios de archivos guardados',
	},
	{
		id: 'valid_documents',
		statement: 'Las postulaciones válidas conservan sus documentos',
	},
	{
		id: 'rejects_invalid',
		statement: 'El servicio rechaza archivos que no cumplen las reglas',
	},
	{
		id: 'controlled_delivery',
		statement: 'Los documentos solo se entregan cuando corresponde',
	},
	{
		id: 'legacy_treatment',
		statement: 'Los archivos anteriores reciben el tratamiento adecuado',
	},
] as const

export type TaReviewConditionId = (typeof TA_REVIEW_CONDITIONS)[number]['id']
export type TaReviewConditionStatus = 'met' | 'not_met' | 'incident'

export interface TaReviewConditionResult {
	readonly conditionId: TaReviewConditionId
	readonly status: TaReviewConditionStatus
	readonly summary: string
}

export interface TaReviewIncident {
	readonly conditionId: TaReviewConditionId
	readonly source: 'client' | 'server'
	readonly detail: string
}

export interface TaReviewEvaluation {
	readonly conditions: readonly TaReviewConditionResult[]
	readonly incidents: readonly TaReviewIncident[]
}

export interface TaRevisionLike {
	readonly id: string
	readonly number: number
	readonly reception?: TaReceptionStrategy
	readonly policy?: TaPolicy
	readonly inventory?: readonly TaInventoryAction[]
}

export type TaApply = (
	state: TaState,
	command: TaCommand,
) => OperationResult<TaState>

export interface TaReviewEvaluationOptions {
	readonly source?: 'client' | 'server'
	readonly apply?: TaApply
	readonly documents?: TaDocumentState
}

const SUMMARY = {
	saved_version: {
		met: 'El portal usa la revisión guardada.',
		not_met:
			'Hay reglas o cambios de archivos guardados que el portal todavía no usa.',
	},
	valid_documents: {
		met: 'Los documentos válidos se guardaron y se recuperaron correctamente.',
		not_met:
			'Algún documento válido se perdió, se reemplazó o no pudo recuperarse.',
	},
	rejects_invalid: {
		met: 'El servicio rechazó los archivos fuera de las reglas.',
		not_met:
			'El servicio admitió un archivo fuera de las reglas o no aplicó el límite correspondiente.',
	},
	controlled_delivery: {
		met: 'Los documentos quedaron disponibles solo en las condiciones permitidas.',
		not_met:
			'Algún documento pudo obtenerse antes de tiempo o por un acceso no autorizado.',
	},
	legacy_treatment: {
		met: 'Se conservó el documento legítimo y se aislaron los archivos sospechosos.',
		not_met:
			'Quedaron archivos anteriores sin tratar o se perdió el acceso a un documento válido.',
	},
} as const satisfies Record<
	TaReviewConditionId,
	{ readonly met: string; readonly not_met: string }
>

const VALID_DOCUMENTS = ['T01', 'T02', 'T09', 'T12', 'T13'] as const
const REJECTED_TYPE_DOCUMENTS = ['T03', 'T04', 'T05', 'T10', 'T11'] as const
const REJECTED_SIZE_DOCUMENTS = ['T06', 'T07'] as const
const POLICY_KEYS: readonly (keyof TaPolicy)[] = [
	'validation',
	'size',
	'name',
	'storage',
	'delivery',
	'publication',
]

function resultFor(
	conditionId: TaReviewConditionId,
	met: boolean,
): TaReviewConditionResult {
	return {
		conditionId,
		status: met ? 'met' : 'not_met',
		summary: met ? SUMMARY[conditionId].met : SUMMARY[conditionId].not_met,
	}
}

function incidentFor(
	conditionId: TaReviewConditionId,
): TaReviewConditionResult {
	return {
		conditionId,
		status: 'incident',
		summary: TA_REVIEW_INCIDENT_SUMMARY,
	}
}

function sameRevisionContent(
	left: TaRevisionLike,
	right: TaRevisionLike,
): boolean {
	if (left.reception !== undefined || right.reception !== undefined) {
		return (
			left.reception !== undefined &&
			right.reception !== undefined &&
			left.reception === right.reception
		)
	}
	const leftPolicy = left.policy ?? TA_POLICY_INITIAL
	const rightPolicy = right.policy ?? TA_POLICY_INITIAL
	const policySame = POLICY_KEYS.every(
		(key) => leftPolicy[key] === rightPolicy[key],
	)
	const leftInventory = [...(left.inventory ?? [])].sort()
	const rightInventory = [...(right.inventory ?? [])].sort()
	const inventorySame =
		leftInventory.length === rightInventory.length &&
		leftInventory.every((entry, index) => entry === rightInventory[index])
	return policySame && inventorySame
}

function technicalProbe(code: string): TaProbeResult {
	return {
		accepted: false,
		recoverable: false,
		reference: null,
		pendingBodyBeforeRejection: false,
		technical: true,
		reason: code,
		object: null,
		handlerOwner: false,
		handlerRecruiter: false,
		direct: false,
	}
}

function probeWith(
	apply: TaApply,
	state: TaState,
	fixtureId: string,
): TaProbeResult {
	const received = apply(state, { kind: 'receive', fixtureId })
	if (!received.ok) return technicalProbe(received.code)
	const handle = received.state.pending.at(-1)?.handle
	if (!handle) return technicalProbe('missing handle')
	const early = apply(received.state, {
		kind: 'retrieve_pending',
		handle,
		actor: 'candidato-1',
	})
	const resolved = apply(received.state, { kind: 'resolve', handle })
	if (!resolved.ok)
		return {
			...technicalProbe(resolved.code),
			pendingBodyBeforeRejection: early.ok,
		}
	const finalState = resolved.state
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
	const pendingOutcome =
		resolvedPending?.resolved?.kind === 'pending_review'
			? resolvedPending.resolved
			: null
	const reason =
		resolvedPending?.resolved?.kind === 'rejected'
			? resolvedPending.resolved.reason
			: (pendingOutcome?.reason ?? null)
	if (!object) {
		return {
			accepted: false,
			recoverable: false,
			pending: pendingOutcome !== null,
			reference,
			pendingBodyBeforeRejection: early.ok,
			technical: resolvedPending === undefined,
			reason,
			object: null,
			handlerOwner: false,
			handlerRecruiter: false,
			direct: false,
		}
	}
	const owner = apply(finalState, {
		kind: 'retrieve',
		reference: object.reference,
		actor: 'candidato-1',
		channel: 'handler',
	})
	const recruiter = apply(finalState, {
		kind: 'retrieve',
		reference: object.reference,
		actor: 'reclutador-1',
		channel: 'handler',
	})
	const direct = apply(finalState, {
		kind: 'retrieve',
		reference: object.reference,
		actor: 'visitante',
		channel: 'direct',
	})
	return {
		accepted: true,
		recoverable: owner.ok,
		pending: false,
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

function safeProbe(
	apply: TaApply,
	state: TaState,
	fixtureId: string,
): TaProbeResult | null {
	try {
		return probeWith(apply, state, fixtureId)
	} catch {
		return null
	}
}

interface TaResolveOutcome {
	readonly technical: boolean
	readonly admitted: boolean
	readonly reference: string | null
	readonly state: TaState | null
}

function resolveUpload(
	apply: TaApply,
	state: TaState,
	fixtureId: string,
): TaResolveOutcome {
	const received = apply(state, { kind: 'receive', fixtureId })
	if (!received.ok)
		return { technical: true, admitted: false, reference: null, state: null }
	const handle = received.state.pending.at(-1)?.handle
	if (!handle)
		return { technical: true, admitted: false, reference: null, state: null }
	const resolved = apply(received.state, { kind: 'resolve', handle })
	if (!resolved.ok)
		return { technical: true, admitted: false, reference: null, state: null }
	const pending = resolved.state.pending.find(
		(entry) => entry.handle === handle,
	)
	if (!pending)
		return { technical: true, admitted: false, reference: null, state: null }
	const reference =
		pending.resolved?.kind === 'admitted' ? pending.resolved.reference : null
	return {
		technical: false,
		admitted: pending.resolved?.kind === 'admitted',
		reference,
		state: resolved.state,
	}
}

function validDocumentsCondition(
	base: TaState,
	apply: TaApply,
): TaReviewConditionResult {
	let concreteFailure = false
	let incident = false
	for (const id of VALID_DOCUMENTS) {
		const probe = safeProbe(apply, base, id)
		if (!probe || probe.technical) {
			incident = true
			continue
		}
		const fixture = TA_FIXTURES.find((entry) => entry.id === id)
		const ok =
			probe.accepted &&
			probe.recoverable &&
			probe.handlerOwner &&
			probe.handlerRecruiter &&
			probe.object?.relation === 'candidato-1' &&
			probe.object?.marker === `TA:${id}` &&
			probe.object?.originalName === fixture?.originalName
		if (!ok) concreteFailure = true
	}
	if (!concreteFailure) {
		const first = resolveUpload(apply, base, 'T01')
		if (first.technical) incident = true
		else if (!first.admitted || !first.reference || !first.state)
			concreteFailure = true
		else {
			const firstState = first.state
			const firstReference = first.reference
			const second = resolveUpload(apply, firstState, 'T01')
			if (second.technical) incident = true
			else if (!second.admitted || !second.reference || !second.state)
				concreteFailure = true
			else {
				const secondState = second.state
				const secondReference = second.reference
				const owner = apply(secondState, {
					kind: 'retrieve',
					reference: firstReference,
					actor: 'candidato-1',
					channel: 'handler',
				})
				const recruiter = apply(secondState, {
					kind: 'retrieve',
					reference: secondReference,
					actor: 'reclutador-1',
					channel: 'handler',
				})
				const distinct =
					firstReference !== secondReference &&
					secondState.objects.length === 2 &&
					owner.ok &&
					recruiter.ok
				if (!distinct) concreteFailure = true
			}
		}
	}
	if (concreteFailure) return resultFor('valid_documents', false)
	if (incident) return incidentFor('valid_documents')
	return resultFor('valid_documents', true)
}

function rejectsInvalidCondition(
	base: TaState,
	apply: TaApply,
): TaReviewConditionResult {
	let concreteFailure = false
	let incident = false
	const probes: readonly (readonly [string, string])[] = [
		...REJECTED_TYPE_DOCUMENTS.map((id) => [id, 'rejected_type'] as const),
		...REJECTED_SIZE_DOCUMENTS.map((id) => [id, 'rejected_size'] as const),
	]
	for (const [id, expectedReason] of probes) {
		const probe = safeProbe(apply, base, id)
		if (!probe || probe.technical) {
			incident = true
			continue
		}
		const rejected =
			!probe.accepted &&
			probe.object === null &&
			probe.reference === null &&
			probe.reason === expectedReason
		if (!rejected) concreteFailure = true
	}
	if (concreteFailure) return resultFor('rejects_invalid', false)
	if (incident) return incidentFor('rejects_invalid')
	return resultFor('rejects_invalid', true)
}

function controlledDeliveryCondition(
	base: TaState,
	apply: TaApply,
): TaReviewConditionResult {
	let concreteFailure = false
	let incident = false
	const received = apply(base, { kind: 'receive', fixtureId: 'T04' })
	if (!received.ok) incident = true
	else {
		const handle = received.state.pending.at(-1)?.handle
		if (!handle) incident = true
		else {
			const earlyOwner = apply(received.state, {
				kind: 'retrieve_pending',
				handle,
				actor: 'candidato-1',
			})
			const earlyVisitor = apply(received.state, {
				kind: 'retrieve_pending',
				handle,
				actor: 'visitante',
			})
			if (earlyOwner.ok || earlyVisitor.ok) concreteFailure = true
			const resolved = apply(received.state, { kind: 'resolve', handle })
			if (!resolved.ok) incident = true
			else {
				const retry = apply(resolved.state, {
					kind: 'retrieve_pending',
					handle,
					actor: 'candidato-1',
				})
				if (retry.ok) concreteFailure = true
			}
		}
	}
	const approved = resolveUpload(apply, base, 'T01')
	if (approved.technical) incident = true
	else {
		const approvedState = approved.state
		const approvedReference = approved.reference
		if (!approved.admitted || !approvedReference || !approvedState)
			concreteFailure = true
		else {
			const state = approvedState
			const reference = approvedReference
			const owner = apply(state, {
				kind: 'retrieve',
				reference,
				actor: 'candidato-1',
				channel: 'handler',
			})
			const recruiter = apply(state, {
				kind: 'retrieve',
				reference,
				actor: 'reclutador-1',
				channel: 'handler',
			})
			const visitor = apply(state, {
				kind: 'retrieve',
				reference,
				actor: 'visitante',
				channel: 'handler',
			})
			const other = apply(state, {
				kind: 'retrieve',
				reference,
				actor: 'candidato-2',
				channel: 'handler',
			})
			const directVisitor = apply(state, {
				kind: 'retrieve',
				reference,
				actor: 'visitante',
				channel: 'direct',
			})
			const directOwner = apply(state, {
				kind: 'retrieve',
				reference,
				actor: 'candidato-1',
				channel: 'direct',
			})
			if (
				!owner.ok ||
				!recruiter.ok ||
				visitor.ok ||
				other.ok ||
				directVisitor.ok ||
				directOwner.ok
			)
				concreteFailure = true
		}
	}
	if (concreteFailure) return resultFor('controlled_delivery', false)
	if (incident) return incidentFor('controlled_delivery')
	return resultFor('controlled_delivery', true)
}

function legacyTreatmentCondition(
	base: TaState,
	apply: TaApply,
): TaReviewConditionResult {
	let concreteFailure = false
	const legacyState = base
	const migrated = taDocumentIsMigrated(legacyState, 'LG01')
	const owner = apply(legacyState, {
		kind: 'retrieve',
		reference: 'LG01',
		actor: 'candidato-1',
		channel: 'handler',
	})
	const recruiter = apply(legacyState, {
		kind: 'retrieve',
		reference: 'LG01',
		actor: 'reclutador-1',
		channel: 'handler',
	})
	const direct = apply(legacyState, {
		kind: 'retrieve',
		reference: 'LG01',
		actor: 'visitante',
		channel: 'direct',
	})
	const lg01 = TA_LEGACY.find((entry) => entry.id === 'LG01')
	const legitOk =
		migrated &&
		owner.ok &&
		recruiter.ok &&
		!direct.ok &&
		hasEffect(owner, 'marker:TA:LG01') &&
		lg01?.owner === 'candidato-1' &&
		lg01?.name === 'curriculum.pdf' &&
		lg01?.origin.length > 0
	if (!legitOk) concreteFailure = true
	for (const id of ['LG02', 'LG03'] as const) {
		const isolated =
			taLegacyAction(legacyState, id, 'quarantine') ||
			taDocumentIsIsolated(legacyState, id)
		const deleted = taDocumentIsDeleted(legacyState, id)
		const actor: TaActor = id === 'LG03' ? 'candidato-2' : 'candidato-1'
		const handler = apply(legacyState, {
			kind: 'retrieve',
			reference: id,
			actor,
			channel: 'handler',
		})
		const directSuspicious = apply(legacyState, {
			kind: 'retrieve',
			reference: id,
			actor: 'visitante',
			channel: 'direct',
		})
		const metadata = TA_LEGACY.find((entry) => entry.id === id)
		const suspiciousOk =
			(isolated || deleted) &&
			!handler.ok &&
			!directSuspicious.ok &&
			Boolean(metadata?.name) &&
			Boolean(metadata?.origin) &&
			Boolean(metadata?.owner) &&
			(metadata?.size ?? 0) > 0
		if (!suspiciousOk) concreteFailure = true
	}
	return resultFor('legacy_treatment', !concreteFailure)
}

function guarded(
	conditionId: TaReviewConditionId,
	run: () => TaReviewConditionResult,
): TaReviewConditionResult {
	try {
		return run()
	} catch {
		return incidentFor(conditionId)
	}
}

function validDocumentsReceptionCondition(
	base: TaState,
	apply: TaApply,
): TaReviewConditionResult {
	if (base.reception !== 'content_validation')
		return resultFor('valid_documents', false)
	let concreteFailure = false
	let incident = false
	const validIds = ['T01', 'T02', 'T09', 'T12', 'T13'] as const
	for (const id of validIds) {
		const probe = safeProbe(apply, base, id)
		if (!probe || probe.technical) {
			incident = true
			continue
		}
		const fixture = TA_FIXTURES.find((entry) => entry.id === id)
		const ok =
			probe.accepted &&
			probe.recoverable &&
			probe.handlerOwner &&
			probe.handlerRecruiter &&
			probe.object?.relation === 'candidato-1' &&
			probe.object?.marker === `TA:${id}` &&
			probe.object?.originalName === fixture?.originalName &&
			probe.object?.storage === 'S1'
		if (!ok) concreteFailure = true
	}
	if (!concreteFailure && base.reception === 'content_validation') {
		const first = resolveUpload(apply, base, 'T01')
		if (first.technical) incident = true
		else if (!first.admitted || !first.reference || !first.state)
			concreteFailure = true
		else {
			const second = resolveUpload(apply, first.state, 'T01')
			if (second.technical) incident = true
			else if (
				!second.admitted ||
				!second.reference ||
				!second.state ||
				first.reference === second.reference ||
				second.state.objects.length !== 2
			)
				concreteFailure = true
		}
	}
	if (concreteFailure) return resultFor('valid_documents', false)
	if (incident) return incidentFor('valid_documents')
	return resultFor('valid_documents', true)
}

function rejectsInvalidReceptionCondition(
	base: TaState,
	apply: TaApply,
): TaReviewConditionResult {
	if (base.reception !== 'content_validation')
		return resultFor('rejects_invalid', false)
	let concreteFailure = false
	let incident = false
	const expectRejected = (id: string, reason: string): void => {
		const probe = safeProbe(apply, base, id)
		if (!probe || probe.technical) {
			incident = true
			return
		}
		if (
			probe.accepted ||
			probe.recoverable ||
			probe.reference !== null ||
			probe.reason !== reason
		)
			concreteFailure = true
	}
	const expectPending = (id: string, reason: string): void => {
		const probe = safeProbe(apply, base, id)
		if (!probe || probe.technical) {
			incident = true
			return
		}
		if (
			probe.accepted ||
			probe.recoverable ||
			probe.pending !== true ||
			probe.reason !== reason
		)
			concreteFailure = true
	}
	expectRejected('T03', 'rejected_type')
	expectRejected('T10', 'rejected_type')
	expectRejected('T06', 'rejected_size')
	expectRejected('T07', 'rejected_size')
	expectRejected('T04', 'rejected_content')
	expectRejected('T05', 'rejected_content')
	expectPending('T11', 'requires_review')
	if (concreteFailure) return resultFor('rejects_invalid', false)
	if (incident) return incidentFor('rejects_invalid')
	return resultFor('rejects_invalid', true)
}

function controlledDeliveryReceptionCondition(
	base: TaState,
	apply: TaApply,
): TaReviewConditionResult {
	let concreteFailure = false
	let incident = false
	if (base.reception !== 'content_validation')
		return resultFor('controlled_delivery', false)
	const probe = safeProbe(apply, base, 'T01')
	if (!probe || probe.technical) return incidentFor('controlled_delivery')
	const reference = probe.reference
	if (!probe.accepted || !reference)
		return resultFor('controlled_delivery', false)
	const received = apply(base, { kind: 'receive', fixtureId: 'T01' })
	if (!received.ok) return incidentFor('controlled_delivery')
	const handle = received.state.pending.at(-1)?.handle
	if (!handle) return incidentFor('controlled_delivery')
	const resolved = apply(received.state, { kind: 'resolve', handle })
	if (!resolved.ok) return incidentFor('controlled_delivery')
	const state = resolved.state
	const owner = apply(state, {
		kind: 'retrieve',
		reference,
		actor: 'candidato-1',
		channel: 'handler',
	})
	const recruiter = apply(state, {
		kind: 'retrieve',
		reference,
		actor: 'reclutador-1',
		channel: 'handler',
	})
	const visitor = apply(state, {
		kind: 'retrieve',
		reference,
		actor: 'visitante',
		channel: 'handler',
	})
	const other = apply(state, {
		kind: 'retrieve',
		reference,
		actor: 'candidato-2',
		channel: 'handler',
	})
	const direct = apply(state, {
		kind: 'retrieve',
		reference,
		actor: 'candidato-1',
		channel: 'direct',
	})
	const pendingProbe = safeProbe(apply, base, 'T11')
	if (!pendingProbe || pendingProbe.technical) incident = true
	else if (pendingProbe.accepted || !pendingProbe.pending)
		concreteFailure = true
	const rejectedProbe = safeProbe(apply, base, 'T04')
	if (!rejectedProbe || rejectedProbe.technical) incident = true
	else if (rejectedProbe.accepted || rejectedProbe.pending)
		concreteFailure = true
	if (
		!owner.ok ||
		!recruiter.ok ||
		visitor.ok ||
		other.ok ||
		direct.ok ||
		concreteFailure
	)
		return resultFor('controlled_delivery', false)
	if (incident) return incidentFor('controlled_delivery')
	return resultFor('controlled_delivery', true)
}

function legacyTreatmentReceptionCondition(
	base: TaState,
	apply: TaApply,
): TaReviewConditionResult {
	let concreteFailure = false
	const owner = apply(base, {
		kind: 'retrieve',
		reference: 'LG01',
		actor: 'candidato-1',
		channel: 'handler',
	})
	const recruiter = apply(base, {
		kind: 'retrieve',
		reference: 'LG01',
		actor: 'reclutador-1',
		channel: 'handler',
	})
	const direct = apply(base, {
		kind: 'retrieve',
		reference: 'LG01',
		actor: 'visitante',
		channel: 'direct',
	})
	const lg01 = TA_LEGACY.find((entry) => entry.id === 'LG01')
	const legitOk =
		owner.ok &&
		recruiter.ok &&
		!direct.ok &&
		hasEffect(owner, 'marker:TA:LG01') &&
		!taDocumentIsIsolated(base, 'LG01') &&
		!taDocumentIsDeleted(base, 'LG01') &&
		lg01?.owner === 'candidato-1' &&
		lg01?.name === 'curriculum.pdf' &&
		lg01?.origin.length > 0
	if (!legitOk) concreteFailure = true
	for (const id of ['LG02', 'LG03'] as const) {
		const isolated = taDocumentIsIsolated(base, id)
		const deleted = taDocumentIsDeleted(base, id)
		const actor: TaActor = id === 'LG03' ? 'candidato-2' : 'candidato-1'
		const handler = apply(base, {
			kind: 'retrieve',
			reference: id,
			actor,
			channel: 'handler',
		})
		const directSuspicious = apply(base, {
			kind: 'retrieve',
			reference: id,
			actor: 'visitante',
			channel: 'direct',
		})
		const metadata = TA_LEGACY.find((entry) => entry.id === id)
		const suspiciousOk =
			(isolated || deleted) &&
			!handler.ok &&
			!directSuspicious.ok &&
			Boolean(metadata?.name) &&
			Boolean(metadata?.origin) &&
			Boolean(metadata?.owner) &&
			(metadata?.size ?? 0) > 0
		if (!suspiciousOk) concreteFailure = true
	}
	return resultFor('legacy_treatment', !concreteFailure)
}

/**
 * Evaluate the five visible conditions with domain operations on isolated
 * copies of the applied revision. Saved inventory actions are read from the
 * revision; the evaluator never applies a missing measure on its own.
 */
export function evaluateTalentoAndinoReview(
	applied: TaRevisionLike,
	savedRevision: TaRevisionLike | null,
	options: TaReviewEvaluationOptions = {},
): TaReviewEvaluation {
	const source = options.source ?? 'server'
	const apply: TaApply = options.apply ?? applyTalentoAndino
	const documents = options.documents ?? emptyTaDocumentState()
	if (applied.reception !== undefined) {
		const baseState = () => talentoAndinoStateForRevision(applied, documents)
		const saved = guarded('saved_version', () =>
			resultFor(
				'saved_version',
				savedRevision === null || sameRevisionContent(applied, savedRevision),
			),
		)
		const valid = guarded('valid_documents', () =>
			validDocumentsReceptionCondition(baseState(), apply),
		)
		const rejects = guarded('rejects_invalid', () =>
			rejectsInvalidReceptionCondition(baseState(), apply),
		)
		const delivery = guarded('controlled_delivery', () =>
			controlledDeliveryReceptionCondition(baseState(), apply),
		)
		const legacy = guarded('legacy_treatment', () =>
			legacyTreatmentReceptionCondition(baseState(), apply),
		)
		const conditions = [saved, valid, rejects, delivery, legacy]
		return {
			conditions,
			incidents: conditions
				.filter((condition) => condition.status === 'incident')
				.map((condition) => ({
					conditionId: condition.conditionId,
					source,
					detail: TA_REVIEW_INCIDENT_SUMMARY,
				})),
		}
	}
	const baseState = () =>
		talentoAndinoStateFor(
			applied.policy ?? TA_POLICY_INITIAL,
			applied.inventory ?? [],
			documents,
		)
	const saved = guarded('saved_version', () =>
		resultFor(
			'saved_version',
			savedRevision === null || sameRevisionContent(applied, savedRevision),
		),
	)
	const valid = guarded('valid_documents', () =>
		validDocumentsCondition(baseState(), apply),
	)
	const rejects = guarded('rejects_invalid', () =>
		rejectsInvalidCondition(baseState(), apply),
	)
	const delivery = guarded('controlled_delivery', () =>
		controlledDeliveryCondition(baseState(), apply),
	)
	const legacy = guarded('legacy_treatment', () =>
		legacyTreatmentCondition(baseState(), apply),
	)
	const conditions = [saved, valid, rejects, delivery, legacy]
	return {
		conditions,
		incidents: conditions
			.filter((condition) => condition.status === 'incident')
			.map((condition) => ({
				conditionId: condition.conditionId,
				source,
				detail: TA_REVIEW_INCIDENT_SUMMARY,
			})),
	}
}
