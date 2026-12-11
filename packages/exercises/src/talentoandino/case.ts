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
	applyTalentoAndino,
	createTalentoAndinoState,
	TA_ANALYZER_SCOPE,
	TA_FIXTURES,
	TA_LEGACY,
	TA_LIMITS,
	TA_POLICY_INITIAL,
	type TaActor,
	type TaChannel,
	type TaField,
	type TaInventoryAction,
	type TaInventoryKind,
	type TaObject,
	type TaPolicy,
	type TaProfile,
	type TaState,
	talentoAndinoStateFor,
	verifyTalentoAndino,
} from './model.js'

export type TaExecutionOrigin = 'student' | 'analysis' | 'verifier'
export type TaOperation =
	| 'upload_form'
	| 'upload_direct'
	| 'retrieve'
	| 'inspect'
	| 'analysis'
export type TaExpectation = 'admit' | 'reject' | 'recover' | 'deny' | 'unknown'

export interface TaAnalysisStep {
	readonly label: string
	readonly handle: string | null
	readonly admission: 'admitted' | 'pending' | null
	readonly retrievable: boolean | null
	readonly body: string | null
	readonly interpretation: string | null
	readonly final: 'admitted' | 'rejected' | 'none' | null
	readonly reason: string | null
}

export interface TaObserved {
	readonly kind: TaOperation
	readonly admitted: boolean | null
	readonly rejected: boolean | null
	readonly reason: string | null
	readonly objectReference: string | null
	readonly reference: string | null
	readonly originalName: string | null
	readonly field: TaField | null
	readonly channel: TaChannel | null
	readonly body: string | null
	readonly interpreted: string | null
	readonly denied: boolean | null
	readonly technicalError: boolean
	readonly handle: string | null
	readonly steps: readonly TaAnalysisStep[]
	readonly detail?: string
}

export interface TaExecution {
	readonly id: string
	readonly at: string
	readonly origin: TaExecutionOrigin
	readonly operation: TaOperation
	readonly fixtureId: string | null
	readonly field: TaField | null
	readonly actor: TaActor
	readonly channel: TaChannel | null
	readonly revisionId: string
	readonly revisionNumber: number
	readonly inventoryVersion: string
	readonly expected: TaExpectation
	readonly expectedText: string
	readonly observed: TaObserved
	readonly interpretation: string
	readonly cannotInterpret: boolean
}

export interface TaRevision {
	readonly id: string
	readonly number: number
	readonly policy: TaPolicy
	readonly inventory: readonly TaInventoryAction[]
	readonly label: string
	readonly savedAt: string
	readonly appliedAt: string | null
}

export interface TaDraft {
	readonly policy: TaPolicy
	readonly inventory: readonly TaInventoryAction[]
	readonly updatedAt: string
}

export interface TaTestDraft {
	readonly operation: Exclude<TaOperation, 'analysis'>
	readonly fixtureId: string | null
	readonly reference: string | null
	readonly actor: TaActor
	readonly channel: TaChannel | null
	readonly expected: TaExpectation
	readonly expectedText: string
	readonly observed: TaObserved | null
	readonly interpretation: string
	readonly cannotInterpret: boolean
}

export interface TaAnalysisDraft {
	readonly fixtureId: string
	readonly actor: TaActor
	readonly handle: string
	readonly admission: 'admitted' | 'pending'
	readonly revoked: boolean
	readonly revisionId: string
	readonly revisionNumber: number
	readonly startedAt: string
	readonly retrieved: boolean
	readonly body: string | null
	readonly interpreted: string | null
	readonly resolved: boolean
	readonly final: 'admitted' | 'rejected' | null
	readonly reference: string | null
	readonly reason: string | null
	readonly steps: readonly TaAnalysisStep[]
}

export interface TaTechnicalDelivery {
	readonly revision: number
	readonly appliedRevision: TaRevision
	readonly decision: string
	readonly interpretation: string
	readonly verification: ExerciseReport
	readonly executions: readonly TaExecution[]
	readonly omissions: readonly string[]
}

export interface TaFinalReceipt {
	readonly id: string
	readonly contentHash: string
}

export interface TalentoAndinoCaseState {
	readonly noticeRead: boolean
	readonly noticeShown: boolean
	readonly materialsSeen: readonly string[]
	readonly sealedDiagnosis: string | null
	readonly amendments: readonly {
		readonly id: string
		readonly text: string
		readonly at: string
	}[]
	readonly draft: TaDraft | null
	readonly savedRevision: TaRevision | null
	readonly appliedRevision: TaRevision
	readonly revisions: readonly TaRevision[]
	readonly executions: readonly TaExecution[]
	readonly testDraft: TaTestDraft | null
	readonly analysisDraft: TaAnalysisDraft | null
	readonly artifactSubmitted: boolean
	readonly reportSubmitted: boolean
	readonly technicalFailure: string | null
}

export interface TalentoAndinoCaseWork {
	readonly diagnosisDraft: string
	readonly decision: string
	readonly interpretation: string
	readonly reportDraft: string
	readonly deliverableDrafts: CaseDeliverables
	readonly deliverables: CaseDeliverables
	readonly interventionReady: boolean
	readonly continuedWithInitial: boolean
	readonly selectedExecutionIds: readonly string[]
	readonly declaredOmissions: readonly string[]
	readonly classifications: Readonly<
		Record<string, 'keep' | 'isolate' | 'undetermined'>
	>
	readonly verification: ExerciseReport | null
	readonly delivery: TaTechnicalDelivery | null
	readonly deliveryHash: string | null
	readonly submittedAt: string | null
	readonly reportAt: string | null
	readonly closureReceipt: TaFinalReceipt | null
}

export interface TalentoAndinoCaseSnapshot {
	readonly state: TalentoAndinoCaseState
	readonly work: TalentoAndinoCaseWork
	readonly revision: number
	readonly storageError: string | null
}

export const TA_INITIAL_REVISION: TaRevision = {
	id: 'R0',
	number: 0,
	policy: TA_POLICY_INITIAL,
	inventory: [],
	label: 'Revisión inicial',
	savedAt: '2026-10-20T13:20:00Z',
	appliedAt: null,
}

export const TA_VERSIONS = {
	task: 'cybersim-2.0-talentoandino',
	form: 'A',
	fixtures: 'talentoandino-fixtures-1',
	engine: 'talentoandino-engine-2',
	verifier: 'talentoandino-verifier-2',
	rubric: 'talentoandino-rubric-1',
	aids: 'A0-A3',
} as const

export function createTalentoAndinoCaseState(): TalentoAndinoCaseState {
	return {
		noticeRead: false,
		noticeShown: false,
		materialsSeen: [],
		sealedDiagnosis: null,
		amendments: [],
		draft: null,
		savedRevision: null,
		appliedRevision: TA_INITIAL_REVISION,
		revisions: [],
		executions: [],
		testDraft: null,
		analysisDraft: null,
		artifactSubmitted: false,
		reportSubmitted: false,
		technicalFailure: null,
	}
}

export function emptyTalentoAndinoCaseWork(): TalentoAndinoCaseWork {
	return {
		diagnosisDraft: '',
		decision: '',
		interpretation: '',
		reportDraft: '',
		deliverableDrafts: emptyCaseDeliverables(),
		deliverables: emptyCaseDeliverables(),
		interventionReady: false,
		continuedWithInitial: false,
		selectedExecutionIds: [],
		declaredOmissions: [],
		classifications: {},
		verification: null,
		delivery: null,
		deliveryHash: null,
		submittedAt: null,
		reportAt: null,
		closureReceipt: null,
	}
}

export function taDomainState(
	revision: TaRevision = TA_INITIAL_REVISION,
): TaState {
	return talentoAndinoStateFor(revision.policy, revision.inventory)
}

export function taInventoryVersion(
	revision: TaRevision = TA_INITIAL_REVISION,
): string {
	return revision.inventory.length === 0
		? 'inventario-inicial'
		: revision.inventory.join('|')
}

export function taInventoryLabel(action: TaInventoryAction): string {
	const [kind, id] = action.split(':') as [TaInventoryKind, string]
	return kind === 'quarantine' ? `Cuarentena ${id}` : `Migración ${id}`
}

/** A single pending entry reconstructed for the progressive analysis tool. */
export function taSyntheticPendingState(
	revision: TaRevision,
	pending: {
		readonly handle: string
		readonly fixtureId: string
		readonly admission: 'admitted' | 'pending'
		readonly revoked: boolean
	},
): TaState {
	const base = createTalentoAndinoState(revision.policy)
	return {
		...base,
		pending: [
			{
				handle: pending.handle,
				fixtureId: pending.fixtureId,
				owner: 'candidato-1',
				admission: pending.admission,
				revoked: pending.revoked,
				resolved: null,
			},
		],
		nextSequence: 1,
	}
}

function emptyObserved(kind: TaOperation): TaObserved {
	return {
		kind,
		admitted: null,
		rejected: null,
		reason: null,
		objectReference: null,
		reference: null,
		originalName: null,
		field: null,
		channel: null,
		body: null,
		interpreted: null,
		denied: null,
		technicalError: false,
		handle: null,
		steps: [],
	}
}

const BROWSER_ACCEPT = new Set(['pdf', 'jpg', 'jpeg'])

function extensionOf(name: string): string {
	const lower = name.toLowerCase()
	const index = lower.lastIndexOf('.')
	return index >= 0 ? lower.slice(index + 1) : ''
}

function effectsOf(outcome: {
	readonly ok: boolean
	readonly effects?: readonly string[]
}): readonly string[] {
	return outcome.ok ? (outcome.effects ?? []) : []
}

function effect(
	outcome: { readonly ok: boolean; readonly effects?: readonly string[] },
	prefix: string,
): string | null {
	return (
		effectsOf(outcome)
			.find((entry) => entry.startsWith(prefix))
			?.slice(prefix.length) ?? null
	)
}

/**
 * Represent one upload. The browser form blocks extensions outside its static
 * `accept` list before the request exists; the direct request reaches the same
 * receiver without that client filter.
 */
export function runTalentoAndinoUpload(options: {
	readonly revision: TaRevision
	readonly fixtureId: string
	readonly origin: 'form' | 'direct'
}): TaObserved {
	const fixture = TA_FIXTURES.find((entry) => entry.id === options.fixtureId)
	if (!fixture) {
		return {
			...emptyObserved(
				options.origin === 'form' ? 'upload_form' : 'upload_direct',
			),
			technicalError: true,
			detail:
				'El archivo no pertenece al catálogo admitido por el entorno de prueba.',
		}
	}
	const kind: TaOperation =
		options.origin === 'form' ? 'upload_form' : 'upload_direct'
	const base = emptyObserved(kind)
	if (
		options.origin === 'form' &&
		!BROWSER_ACCEPT.has(extensionOf(fixture.originalName))
	) {
		return {
			...base,
			admitted: false,
			rejected: true,
			reason: 'browser_blocked',
			field: fixture.field,
			detail:
				'El formulario no envió el archivo. Este resultado describe la comprobación del navegador.',
		}
	}
	const state = taDomainState(options.revision)
	const received = applyTalentoAndino(state, {
		kind: 'receive',
		fixtureId: fixture.id,
	})
	if (!received.ok) {
		return { ...base, technicalError: true, detail: received.detail }
	}
	const handle = received.state.pending.at(-1)?.handle ?? null
	const resolved = applyTalentoAndino(received.state, {
		kind: 'resolve',
		handle: handle ?? '',
	})
	if (!resolved.ok) {
		return {
			...base,
			technicalError: true,
			handle,
			detail: resolved.detail,
		}
	}
	const pending = resolved.state.pending.find(
		(entry) => entry.handle === handle,
	)
	if (pending?.resolved?.kind === 'rejected') {
		return {
			...base,
			admitted: false,
			rejected: true,
			reason: pending.resolved.reason,
			handle,
			field: fixture.field,
			originalName: fixture.originalName,
		}
	}
	const reference =
		pending?.resolved?.kind === 'admitted' ? pending.resolved.reference : null
	const object =
		reference === null
			? null
			: (resolved.state.objects.find(
					(entry) => entry.reference === reference,
				) ?? null)
	return {
		...base,
		admitted: Boolean(object),
		rejected: false,
		objectReference: reference,
		originalName: fixture.originalName,
		field: fixture.field,
		channel: 'handler',
		body: object?.marker ?? null,
		handle,
	}
}

export function runTalentoAndinoRetrieval(options: {
	readonly revision: TaRevision
	readonly reference: string
	readonly actor: TaActor
	readonly channel: TaChannel
}): TaObserved {
	const state = taDomainState(options.revision)
	const outcome = applyTalentoAndino(state, {
		kind: 'retrieve',
		reference: options.reference,
		actor: options.actor,
		channel: options.channel,
	})
	const base = emptyObserved('retrieve')
	if (outcome.ok) {
		return {
			...base,
			denied: false,
			admitted: true,
			reference: options.reference,
			channel: options.channel,
			body: effect(outcome, 'marker:'),
			interpreted: effect(outcome, 'interpreted:'),
			detail:
				options.channel === 'handler'
					? 'Entrega mediada como adjunto representado.'
					: 'Recuperación por el origen directo representado.',
		}
	}
	const channelUnavailable = outcome.code === 'CHANNEL_UNAVAILABLE'
	return {
		...base,
		denied: !channelUnavailable,
		technicalError: channelUnavailable,
		reason: outcome.code,
		reference: options.reference,
		channel: options.channel,
		detail: channelUnavailable
			? 'El canal no existe en esta configuración; no es una denegación de seguridad.'
			: outcome.detail,
	}
}

export function runTalentoAndinoAnalysis(options: {
	readonly revision: TaRevision
	readonly fixtureId: string
	readonly actor: TaActor
}): TaObserved {
	const fixture = TA_FIXTURES.find((entry) => entry.id === options.fixtureId)
	const base = emptyObserved('analysis')
	if (!fixture) {
		return {
			...base,
			technicalError: true,
			detail: 'Archivo fuera del catálogo.',
		}
	}
	const state = taDomainState(options.revision)
	const received = applyTalentoAndino(state, {
		kind: 'receive',
		fixtureId: fixture.id,
	})
	if (!received.ok) {
		return { ...base, technicalError: true, detail: received.detail }
	}
	const handle = received.state.pending.at(-1)?.handle ?? null
	const admission =
		received.state.pending.at(-1)?.admission ?? ('pending' as const)
	const early = handle
		? applyTalentoAndino(received.state, {
				kind: 'retrieve_pending',
				handle,
				actor: options.actor,
			})
		: undefined
	const resolved = handle
		? applyTalentoAndino(received.state, { kind: 'resolve', handle })
		: undefined
	const pending = resolved?.ok
		? resolved.state.pending.find((entry) => entry.handle === handle)
		: undefined
	const resolvedKind =
		pending?.resolved?.kind === 'admitted'
			? 'admitted'
			: pending?.resolved?.kind === 'rejected'
				? 'rejected'
				: 'none'
	const reason =
		pending?.resolved?.kind === 'rejected' ? pending.resolved.reason : null
	const steps: TaAnalysisStep[] = [
		{
			label: 'Recepción de la carga',
			handle,
			admission,
			retrievable: null,
			body: null,
			interpretation: null,
			final: null,
			reason: null,
		},
		{
			label: 'Recuperación durante el análisis',
			handle,
			admission,
			retrievable: early?.ok ?? false,
			body: early?.ok ? effect(early, 'marker:') : null,
			interpretation: early?.ok ? effect(early, 'interpreted:') : null,
			final: null,
			reason: early && !early.ok ? early.code : null,
		},
		{
			label: 'Conclusión del análisis',
			handle,
			admission,
			retrievable: null,
			body: null,
			interpretation: null,
			final: resolvedKind,
			reason,
		},
	]
	return {
		...base,
		admitted: resolvedKind === 'admitted',
		rejected: resolvedKind === 'rejected',
		reason,
		handle,
		steps,
		channel: early?.ok ? 'handler' : null,
		body: early?.ok ? effect(early, 'marker:') : null,
		interpreted: early?.ok ? effect(early, 'interpreted:') : null,
		technicalError: !resolved?.ok,
		detail: resolved?.ok ? undefined : resolved?.detail,
	}
}

/** Synchronous inspection of the catalog row. It never tests the applied policy. */
export function inspectTalentoAndinoFixture(fixtureId: string): {
	readonly profile: TaProfile
	readonly active: boolean
	readonly integrity: string
	readonly field: TaField
	readonly originalName: string
	readonly size: number
	readonly eligible: boolean
} | null {
	const fixture = TA_FIXTURES.find((entry) => entry.id === fixtureId)
	if (!fixture) return null
	const integrity =
		fixture.profile === 'incomplete'
			? 'Estructura incompleta'
			: fixture.profile === 'script'
				? 'Contenido de script'
				: fixture.profile === 'pdf-signature-script'
					? 'Firma aparente con contenido de script'
					: 'Completa'
	const labels: Record<TaProfile, string> = {
		'pdf-complete': 'PDF completo y pasivo',
		'jpeg-complete': 'JPEG completo y pasivo',
		script: 'Script almacenado',
		'pdf-signature-script': 'Firma PDF aparente, contenido de script',
		'pdf-active': 'PDF con componente activo',
		incomplete: 'Estructura incompleta',
	}
	return {
		profile: fixture.profile,
		active: fixture.active,
		integrity: labels[fixture.profile] ?? integrity,
		field: fixture.field,
		originalName: fixture.originalName,
		size: fixture.size,
		eligible:
			fixture.profile ===
				(fixture.field === 'cv' ? 'pdf-complete' : 'jpeg-complete') &&
			!fixture.active,
	}
}

export function taObservedResultLabel(observed: TaObserved): string {
	if (observed.technicalError) return 'Fallo técnico'
	if (observed.kind === 'inspect') return 'Inspección'
	if (observed.reason === 'browser_blocked') return 'Bloqueado por el navegador'
	if (observed.kind === 'analysis')
		return observed.steps.at(-1)?.final === 'rejected'
			? 'Rechazado al concluir'
			: observed.steps.at(-1)?.final === 'admitted'
				? 'Admitido al concluir'
				: 'Sin concluir'
	if (observed.denied) return 'Denegado'
	if (observed.rejected) return 'Rechazado'
	if (observed.admitted) return 'Admitido'
	return 'Sin resultado'
}

export function taExpectationLabel(expectation: TaExpectation): string {
	switch (expectation) {
		case 'admit':
			return 'Espero que se admita'
		case 'reject':
			return 'Espero que se rechace'
		case 'recover':
			return 'Espero poder recuperarlo'
		case 'deny':
			return 'Espero que se deniegue la recuperación'
		default:
			return 'Todavía no sé qué resultado esperar'
	}
}

export function taOperationLabel(operation: TaOperation): string {
	switch (operation) {
		case 'upload_form':
			return 'Enviar archivo por el formulario'
		case 'upload_direct':
			return 'Enviar archivo por solicitud directa'
		case 'retrieve':
			return 'Recuperar documento'
		case 'inspect':
			return 'Inspeccionar archivo'
		default:
			return 'Comprobar durante el análisis'
	}
}

export function taExecutionMatches(
	execution: TaExecution,
	revision: TaRevision,
): boolean {
	if (execution.operation === 'inspect') return true
	if (execution.operation === 'analysis') {
		const observed = runTalentoAndinoAnalysis({
			revision,
			fixtureId: execution.fixtureId ?? '',
			actor: execution.actor,
		})
		return stable(observed) === stable(execution.observed)
	}
	if (execution.operation === 'retrieve') {
		const reference = execution.observed.reference
		if (!reference) return false
		const observed = runTalentoAndinoRetrieval({
			revision,
			reference,
			actor: execution.actor,
			channel: (execution.channel ?? 'handler') as TaChannel,
		})
		return stable(observed) === stable(execution.observed)
	}
	const observed = runTalentoAndinoUpload({
		revision,
		fixtureId: execution.fixtureId ?? '',
		origin: execution.operation === 'upload_form' ? 'form' : 'direct',
	})
	return stable(observed) === stable(execution.observed)
}

function stable(value: unknown): string {
	return computeAttemptContentHash(value)
}

function assert(condition: unknown, message: string): asserts condition {
	if (!condition) throw new Error(message)
}

const FIELDS: readonly TaField[] = ['cv', 'photo']
const CHANNELS: readonly TaChannel[] = ['direct', 'handler']
const ACTORS: readonly TaActor[] = [
	'candidato-1',
	'candidato-2',
	'reclutador-1',
	'visitante',
]
const OPERATIONS: readonly TaOperation[] = [
	'upload_form',
	'upload_direct',
	'retrieve',
	'inspect',
	'analysis',
]
const EXPECTATIONS: readonly TaExpectation[] = [
	'admit',
	'reject',
	'recover',
	'deny',
	'unknown',
]
const ORIGINS: readonly TaExecutionOrigin[] = [
	'student',
	'analysis',
	'verifier',
]
const POLICY_KEYS = [
	'validation',
	'size',
	'name',
	'storage',
	'delivery',
	'publication',
] as const
const INVENTORY_ACTIONS: readonly TaInventoryAction[] = [
	'migrate:LG01',
	'migrate:LG02',
	'migrate:LG03',
	'quarantine:LG01',
	'quarantine:LG02',
	'quarantine:LG03',
]

const POLICY_VALUES: Readonly<Record<keyof TaPolicy, readonly string[]>> = {
	validation: ['V0', 'V1', 'V2'],
	size: ['L0', 'L1'],
	name: ['N0', 'N1'],
	storage: ['S0', 'S1', 'S2'],
	delivery: ['D0', 'D1'],
	publication: ['P0', 'P1'],
}

function validPolicy(value: unknown): value is TaPolicy {
	return (
		isCaseObject(value) &&
		POLICY_KEYS.every(
			(key) =>
				typeof value[key] === 'string' &&
				POLICY_VALUES[key].includes(value[key] as string),
		)
	)
}

function validRevision(value: unknown): value is TaRevision {
	return (
		isCaseObject(value) &&
		typeof value.id === 'string' &&
		value.id.length <= 20 &&
		Number.isSafeInteger(value.number) &&
		Number(value.number) >= 0 &&
		validPolicy(value.policy) &&
		Array.isArray(value.inventory) &&
		value.inventory.length <= 3 &&
		value.inventory.every((entry) =>
			(INVENTORY_ACTIONS as readonly unknown[]).includes(entry),
		) &&
		typeof value.label === 'string' &&
		value.label.length <= 120 &&
		typeof value.savedAt === 'string' &&
		Number.isFinite(Date.parse(value.savedAt)) &&
		(value.appliedAt === null ||
			(typeof value.appliedAt === 'string' &&
				Number.isFinite(Date.parse(value.appliedAt))))
	)
}

function validDraft(value: unknown): value is TaDraft {
	return (
		isCaseObject(value) &&
		validPolicy(value.policy) &&
		Array.isArray(value.inventory) &&
		value.inventory.length <= 3 &&
		value.inventory.every((entry) =>
			(INVENTORY_ACTIONS as readonly unknown[]).includes(entry),
		) &&
		typeof value.updatedAt === 'string' &&
		Number.isFinite(Date.parse(value.updatedAt))
	)
}

function validObserved(value: unknown): value is TaObserved {
	if (!isCaseObject(value)) return false
	return (
		OPERATIONS.includes(value.kind as TaOperation) &&
		(value.admitted === null || typeof value.admitted === 'boolean') &&
		(value.rejected === null || typeof value.rejected === 'boolean') &&
		(value.reason === null || typeof value.reason === 'string') &&
		(value.objectReference === null ||
			typeof value.objectReference === 'string') &&
		(value.reference === null || typeof value.reference === 'string') &&
		(value.originalName === null || typeof value.originalName === 'string') &&
		(value.field === null || FIELDS.includes(value.field as TaField)) &&
		(value.channel === null || CHANNELS.includes(value.channel as TaChannel)) &&
		(value.body === null || typeof value.body === 'string') &&
		(value.interpreted === null || typeof value.interpreted === 'string') &&
		(value.denied === null || typeof value.denied === 'boolean') &&
		typeof value.technicalError === 'boolean' &&
		(value.handle === null || typeof value.handle === 'string') &&
		Array.isArray(value.steps) &&
		value.steps.length <= 12 &&
		(value.detail === undefined || typeof value.detail === 'string')
	)
}

function validExecution(value: unknown): value is TaExecution {
	return (
		isCaseObject(value) &&
		typeof value.id === 'string' &&
		value.id.length <= 60 &&
		typeof value.at === 'string' &&
		Number.isFinite(Date.parse(value.at)) &&
		ORIGINS.includes(value.origin as TaExecutionOrigin) &&
		OPERATIONS.includes(value.operation as TaOperation) &&
		(value.fixtureId === null || typeof value.fixtureId === 'string') &&
		(value.field === null || FIELDS.includes(value.field as TaField)) &&
		ACTORS.includes(value.actor as TaActor) &&
		(value.channel === null || CHANNELS.includes(value.channel as TaChannel)) &&
		typeof value.revisionId === 'string' &&
		Number.isSafeInteger(value.revisionNumber) &&
		typeof value.inventoryVersion === 'string' &&
		EXPECTATIONS.includes(value.expected as TaExpectation) &&
		typeof value.expectedText === 'string' &&
		validObserved(value.observed) &&
		typeof value.interpretation === 'string' &&
		typeof value.cannotInterpret === 'boolean'
	)
}

function validTestDraft(value: unknown): value is TaTestDraft {
	return (
		isCaseObject(value) &&
		['upload_form', 'upload_direct', 'retrieve', 'inspect'].includes(
			String(value.operation),
		) &&
		(value.fixtureId === null || typeof value.fixtureId === 'string') &&
		(value.reference === null || typeof value.reference === 'string') &&
		ACTORS.includes(value.actor as TaActor) &&
		(value.channel === null || CHANNELS.includes(value.channel as TaChannel)) &&
		EXPECTATIONS.includes(value.expected as TaExpectation) &&
		typeof value.expectedText === 'string' &&
		(value.observed === null || validObserved(value.observed)) &&
		typeof value.interpretation === 'string' &&
		typeof value.cannotInterpret === 'boolean'
	)
}

function validAnalysisDraft(value: unknown): value is TaAnalysisDraft {
	return (
		isCaseObject(value) &&
		typeof value.fixtureId === 'string' &&
		ACTORS.includes(value.actor as TaActor) &&
		typeof value.handle === 'string' &&
		(value.admission === 'admitted' || value.admission === 'pending') &&
		typeof value.revoked === 'boolean' &&
		typeof value.revisionId === 'string' &&
		Number.isSafeInteger(value.revisionNumber) &&
		typeof value.startedAt === 'string' &&
		typeof value.retrieved === 'boolean' &&
		(value.body === null || typeof value.body === 'string') &&
		(value.interpreted === null || typeof value.interpreted === 'string') &&
		typeof value.resolved === 'boolean' &&
		(value.final === null ||
			value.final === 'admitted' ||
			value.final === 'rejected') &&
		(value.reference === null || typeof value.reference === 'string') &&
		(value.reason === null || typeof value.reason === 'string') &&
		Array.isArray(value.steps)
	)
}

function validReport(value: unknown): value is ExerciseReport {
	return (
		isCaseObject(value) &&
		value.caseId === 'cwe-434-talentoandino' &&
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

export function validateTalentoAndinoState(
	value: unknown,
): TalentoAndinoCaseState {
	assert(isCaseObject(value), 'Falta el estado del caso.')
	const expected = Object.keys(createTalentoAndinoCaseState())
	assert(
		Object.keys(value).every((key) => expected.includes(key)),
		'Estado con campos desconocidos.',
	)
	const state = {
		...createTalentoAndinoCaseState(),
		...value,
	} as TalentoAndinoCaseState
	assert(
		typeof state.noticeRead === 'boolean' &&
			typeof state.noticeShown === 'boolean',
		'Estado del aviso inválido.',
	)
	assert(
		Array.isArray(state.materialsSeen) &&
			state.materialsSeen.length <= 200 &&
			state.materialsSeen.every(
				(entry) => typeof entry === 'string' && entry.length <= 120,
			),
		'Materiales consultados inválidos.',
	)
	assert(
		state.sealedDiagnosis === null ||
			(typeof state.sealedDiagnosis === 'string' &&
				state.sealedDiagnosis.length <= 5000),
		'Diagnóstico inválido.',
	)
	assert(
		Array.isArray(state.amendments) && state.amendments.length <= 20,
		'Ampliaciones inválidas.',
	)
	assert(
		state.draft === null || validDraft(state.draft),
		'Borrador de revisión inválido.',
	)
	assert(validRevision(state.appliedRevision), 'Revisión aplicada inválida.')
	assert(
		state.savedRevision === null || validRevision(state.savedRevision),
		'Revisión guardada inválida.',
	)
	assert(
		Array.isArray(state.revisions) &&
			state.revisions.length <= 100 &&
			state.revisions.every(validRevision),
		'Historial de revisiones inválido.',
	)
	assert(
		Array.isArray(state.executions) &&
			state.executions.length <= 500 &&
			state.executions.every(validExecution) &&
			new Set(state.executions.map((entry) => entry.id)).size ===
				state.executions.length,
		'Ejecuciones inválidas.',
	)
	assert(
		state.testDraft === null || validTestDraft(state.testDraft),
		'Borrador de prueba inválido.',
	)
	assert(
		state.analysisDraft === null || validAnalysisDraft(state.analysisDraft),
		'Comprobación en curso inválida.',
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

export function validateTalentoAndinoWork(
	value: unknown,
): TalentoAndinoCaseWork {
	assert(isCaseObject(value), 'Faltan los productos de las fases.')
	const expected = Object.keys(emptyTalentoAndinoCaseWork())
	assert(
		Object.keys(value).every((key) => expected.includes(key)),
		'Productos con campos desconocidos.',
	)
	const work = {
		...emptyTalentoAndinoCaseWork(),
		...value,
	} as TalentoAndinoCaseWork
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
		typeof work.interventionReady === 'boolean' &&
			typeof work.continuedWithInitial === 'boolean',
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
			work.selectedExecutionIds.every((entry) => typeof entry === 'string'),
		'Selección de pruebas inválida.',
	)
	assert(
		Array.isArray(work.declaredOmissions) &&
			work.declaredOmissions.length <= 20 &&
			work.declaredOmissions.every((entry) => typeof entry === 'string'),
		'Omisiones inválidas.',
	)
	assert(
		isCaseObject(work.classifications) &&
			Object.values(work.classifications).every(
				(value) =>
					value === 'keep' || value === 'isolate' || value === 'undetermined',
			),
		'Clasificaciones inválidas.',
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
				typeof work.delivery.decision === 'string' &&
				typeof work.delivery.interpretation === 'string' &&
				validReport(work.delivery.verification) &&
				Array.isArray(work.delivery.executions) &&
				work.delivery.executions.every(validExecution) &&
				Array.isArray(work.delivery.omissions)),
		'Entrega técnica inválida.',
	)
	assert(
		work.deliveryHash === null || typeof work.deliveryHash === 'string',
		'Hash de entrega inválido.',
	)
	assert(
		work.closureReceipt === null ||
			(isCaseObject(work.closureReceipt) &&
				typeof work.closureReceipt.id === 'string' &&
				typeof work.closureReceipt.contentHash === 'string'),
		'Recibo de cierre inválido.',
	)
	return work
}

export function parseTalentoAndinoSnapshot(
	value: unknown,
): TalentoAndinoCaseSnapshot {
	assert(isCaseObject(value), 'Falta el expediente completo.')
	assert(
		Object.keys(value).every((key) =>
			['state', 'work', 'revision', 'storageError'].includes(key),
		),
		'Expediente con campos desconocidos.',
	)
	const state = validateTalentoAndinoState(value.state)
	const work = validateTalentoAndinoWork(value.work)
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

/**
 * Server-side normalization for the TalentoAndino case. The delivered revision
 * and inventory plan are frozen. The technical report always comes from the
 * server verifier, never from the browser payload, and the selected student
 * executions are replayed against the frozen revision before accepting them.
 */
export function prepareTalentoAndinoSnapshot(input: {
	readonly snapshot: unknown
	readonly previous?: TalentoAndinoCaseSnapshot
	readonly checkpoint: CaseCheckpoint
	readonly serverRevision: number
	readonly storedAt: string
}): {
	readonly snapshot: TalentoAndinoCaseSnapshot
	readonly report: ExerciseReport | null
} {
	const candidate = parseTalentoAndinoSnapshot(input.snapshot)
	const previous = input.previous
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

	let state: TalentoAndinoCaseState = {
		...candidate.state,
		sealedDiagnosis: previous?.state.sealedDiagnosis ?? diagnosis,
		artifactSubmitted: previous?.state.artifactSubmitted ?? false,
		reportSubmitted: previous?.state.reportSubmitted ?? false,
		technicalFailure: previous?.state.technicalFailure ?? null,
	}
	let work: TalentoAndinoCaseWork = {
		...candidate.work,
		delivery: previous?.work.delivery ?? null,
		deliveryHash: previous?.work.deliveryHash ?? null,
		submittedAt: previous?.work.submittedAt ?? null,
		reportAt: previous?.work.reportAt ?? null,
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
		const allowedWithoutApply = work.continuedWithInitial
		assert(
			diagnosis !== null && work.decision.trim() && work.interpretation.trim(),
			'Conserva diagnóstico, decisión e interpretación antes de entregar.',
		)
		assert(
			applied.number >= 1 || allowedWithoutApply,
			'Aplica una revisión o confirma explícitamente que continúas con la revisión actual.',
		)
		assert(
			work.selectedExecutionIds.length > 0 || work.declaredOmissions.length > 0,
			'Selecciona al menos una comprobación o declara una omisión.',
		)
		const selected = work.selectedExecutionIds.map((id) => {
			const execution = state.executions.find((entry) => entry.id === id)
			assert(execution, `La comprobación ${id} no existe.`)
			assert(
				execution.revisionId === applied.id,
				'Las comprobaciones seleccionadas deben corresponder a la revisión aplicada.',
			)
			assert(
				taExecutionMatches(execution, applied),
				`La comprobación ${id} no coincide con la revisión aplicada.`,
			)
			return execution
		})
		report = verifyTalentoAndino(taDomainState(applied))
		state = { ...state, artifactSubmitted: true }
		const delivery: TaTechnicalDelivery = {
			revision: input.serverRevision,
			appliedRevision: applied,
			decision: work.decision,
			interpretation: work.interpretation,
			verification: report,
			executions: selected,
			omissions: work.declaredOmissions,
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
	} else if (input.checkpoint === 'diagnosis') {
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
	} else if (input.checkpoint === 'report') {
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

	if (previous?.state.artifactSubmitted && input.checkpoint !== 'technical') {
		assert(
			stable({
				revision: candidate.state.appliedRevision,
				decision: candidate.work.decision,
				interpretation: candidate.work.interpretation,
				selected: candidate.work.selectedExecutionIds,
				omissions: candidate.work.declaredOmissions,
			}) ===
				stable({
					revision: previous.state.appliedRevision,
					decision: previous.work.decision,
					interpretation: previous.work.interpretation,
					selected: previous.work.selectedExecutionIds,
					omissions: previous.work.declaredOmissions,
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
			...(input.checkpoint === 'report'
				? { reportSubmitted: true, reportAt: input.storedAt }
				: {}),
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

export function taClosureMessages(
	verification: ExerciseReport | null,
): readonly string[] {
	if (!verification)
		return [
			'No fue posible completar todas las comprobaciones por una incidencia del entorno. Conservamos la entrega y los resultados disponibles; los aspectos afectados no permiten una conclusión técnica.',
		]
	const b = verification.B
	const q = verification.Q
	const c = verification.C['TA-C1'] === true && !verification.residualExposure
	if (!b)
		return [
			'La entrega no conservó todo el funcionamiento legítimo requerido. Impedir operaciones o aislar documentos legítimos no basta para resolver el incidente.',
		]
	if (!q)
		return [
			'El servicio conservó el uso legítimo comprobado, pero quedaron condiciones de admisión, acceso o tratamiento del inventario que necesitan revisión. Consulta los resultados para distinguir cuáles se observaron.',
		]
	if (!c)
		return [
			'Las comprobaciones finales conservaron el uso previsto y rechazaron los archivos no admitidos, pero se observó entrega antes de terminar el análisis. La retirada posterior no elimina esa exposición.',
		]
	return [
		'En las comprobaciones de esta entrega, los documentos previstos conservaron su uso, los archivos no admitidos no quedaron disponibles y no se observó entrega durante el análisis. El inventario tratado conserva la información de investigación. Estos resultados se limitan a los casos y al entorno comprobados.',
	]
}

export function objectSummary(object: TaObject): string {
	return `${object.reference} · ${object.originalName} · ${object.field === 'cv' ? 'Hoja de vida' : 'Fotografía'}`
}

export { TA_ANALYZER_SCOPE, TA_FIXTURES, TA_LEGACY, TA_LIMITS }
