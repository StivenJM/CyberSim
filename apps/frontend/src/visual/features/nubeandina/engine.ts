import {
	base64,
	createNubeAndinaState,
	evaluateNubeAndinaReview,
	hmacHex,
	initialPublished,
	isNdProfileDiff,
	ND_FIXTURES_VERSION,
	ND_LEGACY_FIXTURES_VERSION,
	type NdCommit,
	type NdDependency,
	type NdDiff,
	type NdDocument,
	type NdExecution,
	type NdReviewEvaluation,
	type NdRevision,
	type NdSavedSession,
	type NdStoredSession,
	type NdTransport,
	ndSimulatedPickleViewPayload,
	restoreSession,
} from '@cybersim/exercises'

const FIXTURE_VERSION = ND_FIXTURES_VERSION

export type NdSavedFormat = 'workspace' | 'pickle' | 'json'

export function ndSavedFormatForRevision(
	revision: Pick<NdRevision, 'diff'>,
): NdSavedFormat {
	if (!isNdProfileDiff(revision.diff)) return 'workspace'
	return revision.diff === 'P1' || revision.diff === 'P2' ? 'pickle' : 'json'
}

function pad(value: number): string {
	return String(value).padStart(3, '0')
}

export function nextExecutionId(
	executions: readonly NdExecution[],
	prefix = 'NA-EX',
): string {
	return `${prefix}-${pad(executions.length + 1)}`
}
function stateOf(revision: NdRevision) {
	return createNubeAndinaState(
		revision.diff,
		revision.commit,
		revision.dependency,
	)
}

export function storeOf(
	savedSessions: readonly NdSavedSession[],
): Readonly<Record<string, NdStoredSession>> | undefined {
	if (savedSessions.length === 0) return undefined
	return Object.fromEntries(
		savedSessions.map((session) => [session.handle, session.session]),
	)
}

export interface NdCheckInput {
	readonly id: string
	readonly at: string
	readonly fixtureId: string
	readonly revision: NdRevision
	readonly origin: NdExecution['origin']
	readonly protocol: 'blob' | 'handle'
	readonly input: string
	readonly tag: string | null
	readonly sessionRef: string | null
	readonly savedSessions: readonly NdSavedSession[]
	readonly faultAfterFirstField?: boolean
	readonly interpretation?: string
	readonly expected?: string
}

export async function executeNdCheck(
	input: NdCheckInput,
): Promise<NdExecution> {
	const transport: NdTransport =
		input.protocol === 'handle'
			? { kind: 'handle', handle: input.input }
			: { kind: 'blob', payload: input.input, tag: input.tag }
	const base = {
		id: input.id,
		at: input.at,
		fixtureId: input.fixtureId,
		fixtureVersion: isNdProfileDiff(input.revision.diff)
			? FIXTURE_VERSION
			: ND_LEGACY_FIXTURES_VERSION,
		protocol: input.protocol,
		input: input.input,
		tag: input.tag,
		sessionRef: input.sessionRef,
		revisionId: input.revision.id,
		revisionNumber: input.revision.number,
		origin: input.origin,
		interpretation: input.interpretation ?? '',
		expected: input.expected ?? '',
	}
	try {
		const outcome = await restoreSession(stateOf(input.revision), transport, {
			sessionStore: storeOf(input.savedSessions),
			...(input.faultAfterFirstField ? { faultAfterFirstField: true } : {}),
		})
		return {
			...base,
			status: outcome.status,
			reason: outcome.reason,
			trace: outcome.trace,
			before: outcome.before,
			after: outcome.after,
			effects: outcome.effects,
			partial: outcome.partial,
			hooksInvoked: outcome.hooksInvoked,
		}
	} catch (cause) {
		const initial = initialPublished()
		return {
			...base,
			status: 'technical_error',
			reason: 'technical_error',
			trace: [
				{
					step: 'simulador',
					detail:
						cause instanceof Error
							? cause.message.slice(0, 300)
							: 'Fallo del simulador.',
				},
			],
			before: initial,
			after: initial,
			effects: [],
			partial: false,
			hooksInvoked: 0,
		}
	}
}

export function evaluateNdReviewInBrowser(
	revision: NdRevision,
	appliedRevisionId: string,
	savedRevisionId: string | null,
): Promise<NdReviewEvaluation> {
	return evaluateNubeAndinaReview(
		revision,
		appliedRevisionId,
		savedRevisionId,
		'client',
	)
}

export async function executeNdSample(options: {
	readonly id: string
	readonly at: string
	readonly document: NdDocument
	readonly revision: NdRevision
	readonly origin: NdExecution['origin']
	readonly sessionRef?: string | null
	readonly savedSessions: readonly NdSavedSession[]
	readonly faultAfterFirstField?: boolean
	readonly expected?: string
}): Promise<NdExecution> {
	const { document, revision } = options
	const useHandle = revision.diff === 'N4'
	return executeNdCheck({
		id: options.id,
		at: options.at,
		fixtureId: document.id,
		revision,
		origin: options.origin,
		protocol: useHandle ? 'handle' : 'blob',
		input: useHandle ? document.handle : base64(document.json),
		tag: useHandle ? null : document.tag,
		sessionRef: options.sessionRef ?? null,
		savedSessions: options.savedSessions,
		...(options.faultAfterFirstField ? { faultAfterFirstField: true } : {}),
		expected: options.expected,
	})
}

export async function executeNdSavedSession(options: {
	readonly id: string
	readonly at: string
	readonly session: NdSavedSession
	readonly revision: NdRevision
	readonly savedSessions: readonly NdSavedSession[]
}): Promise<NdExecution> {
	const useHandle = options.revision.diff === 'N4'
	return executeNdCheck({
		id: options.id,
		at: options.at,
		fixtureId: options.session.id,
		revision: options.revision,
		origin: 'student',
		protocol: useHandle ? 'handle' : 'blob',
		input: useHandle ? options.session.handle : options.session.payload,
		tag: useHandle ? null : options.session.tag,
		sessionRef: options.session.id,
		savedSessions: options.savedSessions,
	})
}

export interface NdSessionForm {
	readonly sessionName: string
	readonly track: 'security' | 'design' | 'infra'
	readonly pageSize: number
	readonly template: 'basic' | 'report'
	readonly theme: 'light' | 'dark'
}

export const ND_SAVED_FORM_DEFAULT: NdSessionForm = {
	sessionName: 'Programa del encuentro',
	track: 'security',
	pageSize: 20,
	template: 'basic',
	theme: 'dark',
}

/**
 * Bijective base-26 suffix for session handles. Index 0 maps to C so the
 * historical SID-7-A/SID-7-B fixtures are never reused; 25 maps to AA.
 */
export function handleSuffix(index: number): string {
	let value = Math.max(0, index) + 3
	let suffix = ''
	while (value > 0) {
		const remainder = (value - 1) % 26
		suffix = String.fromCharCode(65 + remainder) + suffix
		value = Math.floor((value - 1) / 26)
	}
	return suffix
}

function normalizeSessionName(name: string): string {
	const trimmed = name.trim()
	if (!trimmed) return 'Vista de trabajo'
	return trimmed.length <= 80 ? trimmed : trimmed.slice(0, 80)
}

export async function issueNdSavedSession(options: {
	readonly form: NdSessionForm
	readonly savedSessions: readonly NdSavedSession[]
	readonly at: string
	readonly eventId?: string
	readonly format?: NdSavedFormat
}): Promise<NdSavedSession> {
	const { form, savedSessions, at, eventId } = options
	const format = options.format ?? 'workspace'
	if (
		!Number.isInteger(form.pageSize) ||
		form.pageSize < 1 ||
		form.pageSize > 50
	)
		throw new Error(
			'Los resultados por página deben ser un entero entre 1 y 50.',
		)
	const index = savedSessions.length
	const sessionName = normalizeSessionName(form.sessionName)
	const viewValues = {
		area: form.track,
		resultados_por_pagina: form.pageSize,
		plantilla: form.template,
		tema: form.theme,
	}
	const json = JSON.stringify({
		type: 'WorkspaceSession',
		owner: 'org-7',
		expiresAt: '2026-10-20T11:00:00Z',
		filters: { track: form.track, pageSize: form.pageSize },
		template: form.template,
		preferences: { theme: form.theme },
		extensions: [],
	})
	const payload =
		format === 'pickle'
			? ndSimulatedPickleViewPayload(viewValues)
			: format === 'json'
				? base64(JSON.stringify(viewValues))
				: base64(json)
	const tag = format === 'workspace' ? await hmacHex(payload) : null
	const handle = `SID-7-${handleSuffix(index)}`
	const id = `SAVED-${index + 1}`
	const label = `${sessionName} · guardada ${index + 1}`.slice(0, 120)
	return {
		id,
		label,
		sessionName,
		...(eventId ? { eventId } : {}),
		...(format !== 'workspace' ? { format } : {}),
		protocol: 'blob',
		payload,
		tag,
		handle,
		session: {
			owner: 'org-7',
			expiresAt: '2026-10-20T11:00:00Z',
			data:
				format === 'workspace'
					? (JSON.parse(json) as Readonly<Record<string, unknown>>)
					: (viewValues as unknown as Readonly<Record<string, unknown>>),
		},
		savedAt: at,
	}
}

export const ND_BASE_SESSIONS = [
	{
		id: 'S01',
		name: 'Programa del encuentro',
		owner: 'org-7',
		track: 'security',
		pageSize: 20,
		template: 'basic',
		theme: 'dark',
		documentId: 'S01',
	},
	{
		id: 'S02',
		name: 'Informe de actividades',
		owner: 'org-7',
		track: 'design',
		pageSize: 10,
		template: 'report',
		theme: 'dark',
		documentId: 'S02',
	},
] as const

export function protocolOf(diff: NdDiff): 'blob' | 'handle' {
	return diff === 'N4' ? 'handle' : 'blob'
}

export function publicationLabel(commit: NdCommit): string {
	return commit === 'eager'
		? 'A medida que se recuperan'
		: 'Al terminar la restauración'
}

export function dependencyLabel(dependency: NdDependency): string {
	return dependency === '1.5.0' ? '1.5.0 · catálogo local' : '1.4.0 · registro'
}
