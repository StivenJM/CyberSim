import { randomUUID } from 'node:crypto'
import {
	ACTIVITY_EXPORT_SCHEMA_VERSION,
	ACTIVITY_INTERPRETATION_NOTES,
	ACTIVITY_LIMITS,
	ACTIVITY_SCHEMA_VERSION,
	type ActivityAttemptStatus,
	type ActivityEventOrigin,
	type ActivityEventType,
	type ActivityModality,
	type ActivityNoteType,
	type ActivityResourceRef,
	computeActivityHash,
	isCaseObject,
	noteTypeOrDefault,
	validateActivityEvent,
	validateActivityExportDocument,
	validateNoteText,
	validateNoteType,
} from '@cybersim/scenario-contract'

import { attemptPseudonym } from '../../attempt/domain/pseudonym.js'
import { ServiceError } from '../../integrations/config.js'
import type { EventPage, RegistryRepository } from '../domain/ports.js'
import type {
	ActivityAttempt,
	ActivityDelivery,
	ActivityDiagnosis,
	ActivityDraft,
	ActivityEvent,
	ActivityNote,
	ActivitySession,
	CourseInfo,
	LedgerAttemptInfo,
	NoteRevision,
	OperationReceipt,
} from '../domain/types.js'

const SESSION_LEASE_MS = 90_000
const SERVER_EVENT_SEQUENCE_BASE = 2_000_000_000
let serverEventCounter = 0

const SERVER_DERIVED_EVENTS = new Set<ActivityEventType>([
	'attempt.started',
	'session.started',
	'session.resumed',
	'session.paused',
	'session.ended',
	'attempt.abandoned',
	'delivery.confirmed',
	'note.saved',
	'note.revised',
	'note.archived',
	'note.restored',
	'diagnosis.sealed',
	'diagnosis.amended',
	'explanation.recorded',
])

export const INSTRUMENTATION_COVERAGE = {
	version: 'activity-instrumentation-1',
	covered: [
		'scene:entity-selection',
		'scene:context-menu',
		'scene:annotate-action',
		'desktop:window-open-close-focus',
		'andinapay:mail-list-and-message',
		'andinapay:vscode-tree-and-file',
		'andinapay:repository-revision-and-diff',
		'andinapay:crypto-bench-and-test-result',
		'bitacora:notes-activity-diagnosis',
	],
	notCovered: [
		'camera-movement',
		'scroll-and-pointer-coordinates',
		'keyboard-typing-and-clipboard',
		'free-text-search-before-submit',
		'pages-outside-cybersim',
	],
	notes:
		'La ausencia de eventos de una superficie no demuestra que el estudiante no la visitó; sólo indica que esa superficie no está instrumentada.',
} as const

export interface CreateAttemptInput {
	readonly creationKey: string
	readonly scenarioSlug: string
	readonly scenarioRevisionId?: string
	readonly scenarioContentHash?: string
	readonly caseId?: string
	readonly caseLedgerAttemptId?: string
	readonly progressId?: number
	readonly courseId?: number
	readonly modality: ActivityModality
	readonly appVersion: string
	readonly instrumentationVersion: string
	readonly storageVersion: number
	readonly previousAttemptId?: string
}

export interface CreatedAttempt {
	readonly attempt: ActivityAttempt
	readonly replayed: boolean
	readonly course: CourseInfo | null
}

export interface OpenSessionInput {
	readonly sessionId: string
	readonly clientKind?: string
	readonly userAgent?: string
	readonly force?: boolean
}

export interface WriterInput {
	readonly sessionId: string
	readonly generation: number
}

export interface SaveNoteInput {
	readonly operationId: string
	readonly session?: WriterInput
	readonly noteId?: string
	readonly scopeKey: string
	readonly title?: string
	readonly text: string
	readonly noteType?: ActivityNoteType
	readonly resourceRefs: readonly ActivityResourceRef[]
	readonly expectedRevision?: number
	readonly clientCreatedAt?: string
}

export interface SaveNoteOutcome {
	readonly note: ActivityNote
	readonly replayed: boolean
	readonly revisionCreated: boolean
}

export interface NoteStateInput {
	readonly operationId: string
	readonly session?: WriterInput
	readonly expectedRevision: number
}

export interface SaveDiagnosisInput {
	readonly operationId: string
	readonly session?: WriterInput
	readonly kind: 'initial' | 'amendment' | 'explanation'
	readonly text: string
	readonly citedRefs: readonly ActivityResourceRef[]
	readonly context?: Readonly<Record<string, unknown>>
}

export interface ConfirmDeliveryInput {
	readonly operationId: string
	readonly session?: WriterInput
	readonly declaredLimits?: readonly string[]
}

export interface DeliveryPreparation {
	readonly attempt: ActivityAttempt
	readonly ledger: LedgerAttemptInfo | null
	readonly notes: readonly ActivityNote[]
	readonly drafts: readonly ActivityDraft[]
	readonly diagnosis: readonly ActivityDiagnosis[]
	readonly cutoff: Readonly<Record<string, number | null>>
	readonly pendingDrafts: number
	readonly syncNote: string
}

export interface DeliveryResult {
	readonly delivery: ActivityDelivery
	readonly replayed: boolean
}

export interface TeacherAttemptSummary {
	readonly attemptId: string
	readonly studentId: number
	readonly courseId: number | null
	readonly scenarioSlug: string
	readonly status: ActivityAttemptStatus
	readonly modality: ActivityModality
	readonly createdAt: string
	readonly deliveredAt: string | null
	readonly hasRegister: true
}

export interface ExportFile {
	readonly filename: string
	readonly document: Readonly<Record<string, unknown>>
	readonly contentHash: string
	readonly exportKind: 'in-progress' | 'delivered'
}

function nowIso(clock: () => Date): string {
	return clock().toISOString()
}

function isExpired(value: string | null, clock: () => Date): boolean {
	if (!value) return true
	return Date.parse(value) <= clock().getTime()
}

function hashRequest(value: unknown): string {
	return computeActivityHash(value)
}

function eventFingerprint(event: ActivityEvent): string {
	return computeActivityHash({
		eventId: event.eventId,
		attemptId: event.attemptId,
		// Reconnecting can re-stamp the writer and sequence before an acknowledgement arrives.
		type: event.type,
		schemaVersion: event.schemaVersion,
		resourceRefs: event.resourceRefs,
		correlationId: event.correlationId,
		occurredAtClient: event.occurredAtClient,
		elapsedMonotonicMs: event.elapsedMonotonicMs,
		origin: event.origin,
		outcome: event.outcome,
		phaseId: event.phaseId,
		payload: event.payload,
	})
}

function assertStudent(studentId: number | null): number {
	if (studentId === null) throw new ServiceError('AUTH_REQUIRED', 401)
	return studentId
}

function sanitizeSlug(value: string): string {
	return (
		value
			.toLowerCase()
			.replace(/[^a-z0-9._-]+/g, '-')
			.replace(/^-+|-+$/g, '')
			.slice(0, 80) || 'escenario'
	)
}

export class ActivityRegistryService {
	constructor(
		private readonly repo: RegistryRepository,
		private readonly clock: () => Date = () => new Date(),
	) {}

	async getDeliveryForStudent(
		studentId: number | null,
		attemptId: string,
	): Promise<ActivityDelivery | null> {
		await this.getForStudent(studentId, attemptId)
		return this.repo.getDelivery(attemptId)
	}

	async createOrResume(
		studentIdInput: number | null,
		input: CreateAttemptInput,
		actorAuthUserId: number,
	): Promise<CreatedAttempt> {
		const studentId = assertStudent(studentIdInput)
		this.validateCreate(input)
		const existing = await this.repo.findAttemptByCreationKey(
			studentId,
			input.creationKey,
		)
		if (existing) {
			if (existing.scenarioSlug !== input.scenarioSlug) {
				throw new ServiceError('CREATION_CONFLICT', 409)
			}
			if (existing.modality !== input.modality) {
				throw new ServiceError('CREATION_CONFLICT', 409, 'CREATION_CONFLICT', {
					existingAttemptId: existing.id,
				})
			}
			return {
				attempt: existing,
				replayed: true,
				course: await this.courseOf(existing),
			}
		}

		const student = await this.repo.findStudent(studentId)
		if (!student) throw new ServiceError('FORBIDDEN', 403)

		const course = await this.resolveCourse(studentId, input)
		const revision = await this.repo.findScenarioRevision(
			input.scenarioSlug,
			input.scenarioRevisionId,
		)
		if (input.scenarioRevisionId && !revision) {
			throw new ServiceError('SCENARIO_REVISION_NOT_FOUND', 422)
		}
		if (
			input.scenarioContentHash &&
			revision &&
			input.scenarioContentHash !== revision.contentHash
		) {
			throw new ServiceError('SCENARIO_REVISION_MISMATCH', 409)
		}

		let ledger: LedgerAttemptInfo | null = null
		if (input.caseLedgerAttemptId) {
			ledger = await this.repo.findLedgerAttempt(input.caseLedgerAttemptId)
			if (!ledger) throw new ServiceError('LEDGER_NOT_FOUND', 404)
			if (ledger.actorPseudonym !== attemptPseudonym(actorAuthUserId)) {
				throw new ServiceError('FORBIDDEN', 403)
			}
			if (input.caseId && ledger.caseId !== input.caseId) {
				throw new ServiceError('LEDGER_CASE_MISMATCH', 409)
			}
			const linked = await this.repo.findAttemptByLedgerAttempt(ledger.id)
			if (linked) {
				return {
					attempt: linked,
					replayed: true,
					course: await this.courseOf(linked),
				}
			}
		}

		if (input.progressId !== undefined) {
			const progress = await this.repo.findProgress(input.progressId)
			if (
				!progress ||
				progress.studentId !== studentId ||
				progress.slug !== input.scenarioSlug
			) {
				throw new ServiceError('PROGRESS_NOT_VERIFIABLE', 422)
			}
		}

		if (input.previousAttemptId) {
			const previous = await this.repo.getAttempt(input.previousAttemptId)
			if (!previous || previous.studentId !== studentId) {
				throw new ServiceError('PREVIOUS_ATTEMPT_NOT_FOUND', 422)
			}
		}

		const timestamp = nowIso(this.clock)
		const attempt: ActivityAttempt = {
			id: randomUUID(),
			studentId,
			courseId: course?.id ?? null,
			scenarioSlug: input.scenarioSlug,
			scenarioRevisionId: revision?.id ?? null,
			revisionNumber: revision?.numero ?? null,
			scenarioContentHash: revision?.contentHash ?? null,
			caseId: input.caseId ?? ledger?.caseId ?? null,
			ledgerAttemptId: ledger?.id ?? null,
			progressId: input.progressId ?? null,
			modality: input.modality,
			status: 'active',
			previousAttemptId: input.previousAttemptId ?? null,
			creationKey: input.creationKey,
			appVersion: input.appVersion,
			instrumentationVersion: input.instrumentationVersion,
			contractVersion: ACTIVITY_SCHEMA_VERSION,
			storageVersion: input.storageVersion,
			writerGeneration: 0,
			writerSessionId: null,
			leaseExpiresAt: null,
			createdAt: timestamp,
			updatedAt: timestamp,
			finalizedAt: null,
			deliveredAt: null,
			abandonedAt: null,
		}
		const created = await this.repo.createAttempt(attempt)
		return { attempt: created, replayed: false, course }
	}

	private validateCreate(input: CreateAttemptInput): void {
		if (!input.creationKey?.trim() || input.creationKey.length > 128) {
			throw new ServiceError('INVALID_CREATION_KEY', 400)
		}
		if (!input.scenarioSlug?.trim()) {
			throw new ServiceError('INVALID_SCENARIO', 400)
		}
		if (input.modality !== 'evaluation' && input.modality !== 'practice') {
			throw new ServiceError('INVALID_MODALITY', 400)
		}
		if (!Number.isInteger(input.storageVersion) || input.storageVersion < 1) {
			throw new ServiceError('INVALID_STORAGE_VERSION', 400)
		}
		if (!input.appVersion?.trim() || !input.instrumentationVersion?.trim()) {
			throw new ServiceError('INVALID_VERSIONS', 400)
		}
		if (input.modality === 'practice' && input.courseId !== undefined) {
			throw new ServiceError('PRACTICE_CANNOT_JOIN_COURSE', 422)
		}
	}

	private async resolveCourse(
		studentId: number,
		input: CreateAttemptInput,
	): Promise<CourseInfo | null> {
		const courses = await this.repo.listStudentCourses(studentId)
		if (input.courseId !== undefined) {
			const course = courses.find((entry) => entry.id === input.courseId)
			if (!course) throw new ServiceError('COURSE_FORBIDDEN', 403)
			return course
		}
		if (input.modality === 'practice') return null
		if (courses.length === 0) {
			throw new ServiceError('COURSE_REQUIRED_FOR_EVALUATION', 409)
		}
		if (courses.length > 1) {
			throw new ServiceError(
				'COURSE_SELECTION_REQUIRED',
				409,
				'COURSE_SELECTION_REQUIRED',
				{
					courses: courses.map((course) => ({
						id: course.id,
						nombre: course.nombre,
					})),
				},
			)
		}
		return courses[0]
	}

	private async courseOf(attempt: ActivityAttempt): Promise<CourseInfo | null> {
		if (attempt.courseId === null) return null
		const courses = await this.repo.listStudentCourses(attempt.studentId)
		return courses.find((course) => course.id === attempt.courseId) ?? null
	}

	async getForStudent(
		studentIdInput: number | null,
		attemptId: string,
	): Promise<ActivityAttempt> {
		const studentId = assertStudent(studentIdInput)
		const attempt = await this.repo.getAttempt(attemptId)
		if (!attempt) throw new ServiceError('NOT_FOUND', 404)
		if (attempt.studentId !== studentId) {
			throw new ServiceError('FORBIDDEN', 403)
		}
		return attempt
	}

	async linkLedger(
		studentIdInput: number | null,
		attemptId: string,
		ledgerAttemptId: string,
		actorAuthUserId: number,
	): Promise<ActivityAttempt> {
		const studentId = assertStudent(studentIdInput)
		const attempt = await this.getForStudent(studentId, attemptId)
		if (attempt.ledgerAttemptId === ledgerAttemptId) return attempt
		if (attempt.ledgerAttemptId) {
			throw new ServiceError('LEDGER_ALREADY_LINKED', 409)
		}
		if (attempt.status === 'delivered') {
			throw new ServiceError('ATTEMPT_CLOSED', 409)
		}
		const ledger = await this.repo.findLedgerAttempt(ledgerAttemptId)
		if (!ledger) throw new ServiceError('LEDGER_NOT_FOUND', 404)
		if (ledger.actorPseudonym !== attemptPseudonym(actorAuthUserId)) {
			throw new ServiceError('FORBIDDEN', 403)
		}
		if (attempt.caseId && attempt.caseId !== ledger.caseId) {
			throw new ServiceError('LEDGER_CASE_MISMATCH', 409)
		}
		const linked = await this.repo.findAttemptByLedgerAttempt(ledgerAttemptId)
		if (linked && linked.id !== attemptId) {
			throw new ServiceError('LEDGER_ALREADY_LINKED', 409)
		}
		return this.repo.linkLedgerAttempt(attemptId, ledgerAttemptId)
	}

	async listForStudent(
		studentIdInput: number | null,
	): Promise<readonly TeacherAttemptSummary[]> {
		const studentId = assertStudent(studentIdInput)
		const attempts = await this.repo.listAttemptsForStudent(studentId)
		return attempts.map((attempt) => this.summaryOf(attempt))
	}

	async openSession(
		studentIdInput: number | null,
		attemptId: string,
		input: OpenSessionInput,
	): Promise<{
		attempt: ActivityAttempt
		session: ActivitySession
		lastClientSequence: number
	}> {
		const studentId = assertStudent(studentIdInput)
		const attempt = await this.getForStudent(studentId, attemptId)
		this.assertWritableAttempt(attempt)
		if (!input.sessionId?.trim() || input.sessionId.length > 64) {
			throw new ServiceError('INVALID_SESSION', 400)
		}

		const existingSession = await this.repo.getSession(input.sessionId)
		if (existingSession) {
			if (existingSession.attemptId !== attemptId) {
				throw new ServiceError('SESSION_OWNED_BY_OTHER_ATTEMPT', 409)
			}
			if (
				existingSession.status === 'active' &&
				attempt.writerSessionId === existingSession.id &&
				attempt.writerGeneration === existingSession.generation
			) {
				const resumed = isExpired(attempt.leaseExpiresAt, this.clock)
					? await this.heartbeat(studentId, attemptId, {
							sessionId: existingSession.id,
							generation: existingSession.generation,
						})
					: attempt
				return {
					attempt: resumed,
					session:
						resumed === attempt
							? existingSession
							: {
									...existingSession,
									leaseExpiresAt:
										resumed.leaseExpiresAt ?? existingSession.leaseExpiresAt,
									lastSeenAt: nowIso(this.clock),
								},
					lastClientSequence: await this.repo.maxClientSequence(
						existingSession.id,
					),
				}
			}
			throw new ServiceError('SESSION_CLOSED', 409)
		}

		if (
			attempt.writerSessionId &&
			attempt.writerSessionId !== input.sessionId &&
			!isExpired(attempt.leaseExpiresAt, this.clock) &&
			!input.force
		) {
			throw new ServiceError('WRITER_CONFLICT', 409, 'WRITER_CONFLICT', {
				activeSessionId: attempt.writerSessionId,
				leaseExpiresAt: attempt.leaseExpiresAt,
			})
		}

		const timestamp = nowIso(this.clock)
		const leaseExpiresAt = new Date(
			this.clock().getTime() + SESSION_LEASE_MS,
		).toISOString()
		const generation = attempt.writerGeneration + 1
		const session: ActivitySession = {
			id: input.sessionId,
			attemptId,
			generation,
			status: 'active',
			openedAt: timestamp,
			lastSeenAt: timestamp,
			leaseExpiresAt,
			closedAt: null,
			clientKind: input.clientKind ?? null,
			userAgentHash: input.userAgent
				? computeActivityHash(input.userAgent)
				: null,
		}
		const event = this.serverEvent({
			attemptId,
			sessionId: session.id,
			type: 'session.started',
			payload: { resumed: attempt.status === 'paused' },
			refs: [],
			actorRole: 'student',
		})
		const updated = await this.repo.claimWriter({
			attemptId,
			session,
			event,
			leaseExpiresAt,
			nextStatus: 'active',
			force: input.force,
		})
		return { attempt: updated, session, lastClientSequence: 0 }
	}

	async heartbeat(
		studentIdInput: number | null,
		attemptId: string,
		input: WriterInput,
	): Promise<ActivityAttempt> {
		const studentId = assertStudent(studentIdInput)
		const attempt = await this.getForStudent(studentId, attemptId)
		this.assertWritableAttempt(attempt)
		const leaseExpiresAt = new Date(
			this.clock().getTime() + SESSION_LEASE_MS,
		).toISOString()
		const updated = await this.repo.heartbeatWriter({
			attemptId,
			sessionId: input.sessionId,
			generation: input.generation,
			leaseExpiresAt,
		})
		if (!updated) throw new ServiceError('STALE_WRITER_SESSION', 409)
		return updated
	}

	async closeSession(
		studentIdInput: number | null,
		attemptId: string,
		input: WriterInput & { readonly reason?: string },
	): Promise<ActivityAttempt> {
		const studentId = assertStudent(studentIdInput)
		const attempt = await this.getForStudent(studentId, attemptId)
		if (attempt.status === 'delivered') return attempt
		const timestamp = nowIso(this.clock)
		const event = this.serverEvent({
			attemptId,
			sessionId: input.sessionId,
			type: 'session.ended',
			payload: { reason: input.reason ?? 'closed' },
			refs: [],
			actorRole: 'student',
		})
		const updated = await this.repo.releaseWriter({
			attemptId,
			sessionId: input.sessionId,
			generation: input.generation,
			closedAt: timestamp,
			nextStatus: 'paused',
			event,
		})
		if (!updated) throw new ServiceError('STALE_WRITER_SESSION', 409)
		return updated
	}

	async abandon(
		studentIdInput: number | null,
		attemptId: string,
		input: WriterInput & { readonly reason: string },
	): Promise<ActivityAttempt> {
		const studentId = assertStudent(studentIdInput)
		const attempt = await this.getForStudent(studentId, attemptId)
		if (attempt.status === 'delivered') {
			throw new ServiceError('ATTEMPT_CLOSED', 409)
		}
		const timestamp = nowIso(this.clock)
		const sessionId =
			attempt.writerSessionId ?? (await this.latestSessionId(attemptId))
		const event = this.serverEvent({
			attemptId,
			sessionId,
			type: 'attempt.abandoned',
			payload: { reason: input.reason },
			refs: [],
			actorRole: 'student',
		})
		return this.repo
			.updateAttempt(
				attemptId,
				{
					status: 'abandoned',
					abandonedAt: timestamp,
					writerSessionId: null,
					leaseExpiresAt: null,
				},
				{ expectedGeneration: input.generation },
			)
			.then(async (updated) => {
				await this.repo.appendEvents([event]).catch(() => undefined)
				return updated
			})
	}

	private assertWritableAttempt(attempt: ActivityAttempt): void {
		if (attempt.status === 'delivered') {
			throw new ServiceError('ATTEMPT_CLOSED', 409)
		}
		if (attempt.status === 'abandoned') {
			throw new ServiceError('ATTEMPT_ABANDONED', 409)
		}
	}

	private async latestSessionId(attemptId: string): Promise<string> {
		const session = await this.repo.getLatestSession(attemptId)
		if (!session) throw new ServiceError('SESSION_REQUIRED', 409)
		return session.id
	}

	private assertWriter(
		attempt: ActivityAttempt,
		writer: WriterInput | undefined,
	): void {
		if (!attempt.writerSessionId) return
		if (isExpired(attempt.leaseExpiresAt, this.clock)) return
		if (
			!writer ||
			attempt.writerSessionId !== writer.sessionId ||
			attempt.writerGeneration !== writer.generation
		) {
			throw new ServiceError('WRITER_CONFLICT', 409)
		}
	}

	async appendEvents(
		studentIdInput: number | null,
		attemptId: string,
		input: {
			readonly sessionId: string
			readonly generation: number
			readonly events: readonly unknown[]
		},
	): Promise<{
		readonly accepted: readonly string[]
		readonly rejected: readonly {
			index: number
			eventId: string
			errors: readonly string[]
		}[]
		readonly late: boolean
	}> {
		const studentId = assertStudent(studentIdInput)
		const attempt = await this.getForStudent(studentId, attemptId)
		if (attempt.status === 'abandoned') {
			throw new ServiceError('ATTEMPT_ABANDONED', 409)
		}
		const batch = input.events
		if (!Array.isArray(batch) || batch.length === 0) {
			throw new ServiceError('INVALID_BATCH', 400)
		}
		if (batch.length > ACTIVITY_LIMITS.maxEventsPerBatch) {
			throw new ServiceError('BATCH_TOO_LARGE', 413)
		}
		const session = await this.repo.getSession(input.sessionId)
		if (!session || session.attemptId !== attemptId) {
			throw new ServiceError('STALE_WRITER_SESSION', 409)
		}
		const late =
			attempt.status === 'delivered' ||
			session.generation !== attempt.writerGeneration ||
			isExpired(attempt.leaseExpiresAt, this.clock)

		const rejected: {
			index: number
			eventId: string
			errors: readonly string[]
		}[] = []
		const candidates: ActivityEvent[] = []
		batch.forEach((raw, index) => {
			const validation = validateActivityEvent(raw)
			const eventId =
				raw && typeof raw === 'object' && 'eventId' in raw
					? String((raw as { eventId?: unknown }).eventId ?? '')
					: ''
			if (!validation.ok) {
				rejected.push({ index, eventId, errors: validation.errors })
				return
			}
			const event = raw as Record<string, unknown>
			const type = event.type as ActivityEventType
			if (SERVER_DERIVED_EVENTS.has(type)) {
				rejected.push({
					index,
					eventId,
					errors: [
						'type: server-derived event cannot be submitted by a client',
					],
				})
				return
			}
			if (event.origin !== 'client-observation') {
				rejected.push({
					index,
					eventId,
					errors: ['origin: client events must be client-observation'],
				})
				return
			}
			candidates.push({
				eventId,
				attemptId,
				sessionId: input.sessionId,
				clientSequence: Number(event.clientSequence),
				serverSequence: 0,
				type,
				schemaVersion: ACTIVITY_SCHEMA_VERSION,
				resourceRefs: event.resourceRefs as readonly ActivityResourceRef[],
				correlationId:
					typeof event.correlationId === 'string' ? event.correlationId : null,
				occurredAtClient: String(event.occurredAtClient),
				elapsedMonotonicMs:
					typeof event.elapsedMonotonicMs === 'number'
						? event.elapsedMonotonicMs
						: null,
				receivedAtServer: nowIso(this.clock),
				actorRole: 'student',
				origin: event.origin as ActivityEventOrigin,
				outcome: (typeof event.outcome === 'string'
					? event.outcome
					: null) as ActivityEvent['outcome'],
				phaseId: typeof event.phaseId === 'string' ? event.phaseId : null,
				payload: event.payload as ActivityEvent['payload'],
				late,
			})
		})

		if (candidates.length === 0) {
			return { accepted: [], rejected, late }
		}

		const existing = await this.repo.findEventsByIds(
			candidates.map((event) => event.eventId),
		)
		const existingById = new Map(
			existing.map((event) => [event.eventId, event]),
		)
		const accepted: string[] = []
		const toInsert: ActivityEvent[] = []
		for (const candidate of candidates) {
			const stored = existingById.get(candidate.eventId)
			if (stored) {
				if (eventFingerprint(stored) === eventFingerprint(candidate)) {
					accepted.push(candidate.eventId)
				} else {
					rejected.push({
						index: batch.findIndex(
							(entry) =>
								(entry as { eventId?: unknown })?.eventId === candidate.eventId,
						),
						eventId: candidate.eventId,
						errors: ['eventId: reused with different content'],
					})
				}
				continue
			}
			toInsert.push(candidate)
		}
		if (toInsert.length > 0) {
			const saved = await this.repo.appendEvents(toInsert)
			for (const event of saved) accepted.push(event.eventId)
		}
		return { accepted, rejected, late }
	}

	async listActivity(
		studentIdInput: number | null,
		attemptId: string,
		cursor: number,
		limit: number,
	): Promise<EventPage> {
		const studentId = assertStudent(studentIdInput)
		await this.getForStudent(studentId, attemptId)
		return this.repo.listEvents(
			attemptId,
			Math.max(0, cursor),
			Math.min(Math.max(1, limit), ACTIVITY_LIMITS.maxActivityPage),
		)
	}

	async saveNote(
		studentIdInput: number | null,
		attemptId: string,
		input: SaveNoteInput,
	): Promise<SaveNoteOutcome> {
		const studentId = assertStudent(studentIdInput)
		const attempt = await this.getForStudent(studentId, attemptId)
		this.assertWritableAttempt(attempt)
		this.assertWriter(attempt, input.session)
		if (!input.operationId?.trim()) {
			throw new ServiceError('INVALID_OPERATION', 400)
		}
		const textErrors = validateNoteText(input.text)
		if (textErrors.length > 0) throw new ServiceError('INVALID_NOTE', 422)
		if (input.noteType !== undefined) {
			const typeErrors = validateNoteType(input.noteType)
			if (typeErrors.length > 0)
				throw new ServiceError('INVALID_NOTE_TYPE', 422)
		}
		const noteType = noteTypeOrDefault(input.noteType)
		if (input.resourceRefs.length > ACTIVITY_LIMITS.maxReferencesPerNote) {
			throw new ServiceError('TOO_MANY_REFERENCES', 422)
		}

		const requestHash = hashRequest({
			action: 'save-note',
			noteId: input.noteId ?? null,
			scopeKey: input.scopeKey,
			title: input.title ?? null,
			text: input.text,
			noteType,
			resourceRefs: input.resourceRefs,
			expectedRevision: input.expectedRevision ?? null,
		})
		const replay = await this.replayOperation(
			attemptId,
			input.operationId,
			requestHash,
			async (receipt) => {
				const noteId = String(receipt.result.noteId)
				const note = await this.repo.getNote(noteId)
				if (!note) throw new ServiceError('NOT_FOUND', 404)
				return {
					note,
					replayed: true,
					revisionCreated: Boolean(receipt.result.revisionCreated),
				}
			},
		)
		if (replay) return replay

		const timestamp = nowIso(this.clock)
		const sessionId = await this.resolveSessionId(attempt, input.session)
		const base = input.noteId
			? await this.requireNote(attemptId, input.noteId)
			: null
		if (base?.state === 'archived') {
			throw new ServiceError('NOTE_ARCHIVED', 409)
		}
		if (base && input.expectedRevision === undefined) {
			throw new ServiceError('EXPECTED_REVISION_REQUIRED', 409)
		}
		if (base && input.expectedRevision !== base.currentRevision) {
			throw new ServiceError('VERSION_CONFLICT', 409, 'VERSION_CONFLICT', {
				currentRevision: base.currentRevision,
			})
		}

		const current = base?.revisions.at(-1)
		if (
			base &&
			current &&
			current.text === input.text &&
			current.noteType === noteType &&
			computeActivityHash(current.resourceRefs) ===
				computeActivityHash(input.resourceRefs)
		) {
			const receipt: OperationReceipt = {
				attemptId,
				operationId: input.operationId,
				kind: 'save-note',
				requestHash,
				result: {
					noteId: base.id,
					revision: base.currentRevision,
					revisionCreated: false,
				},
				createdAt: timestamp,
			}
			await this.repo.recordOperation(receipt)
			return { note: base, replayed: false, revisionCreated: false }
		}

		const revisionNumber = base ? base.currentRevision + 1 : 1
		const noteId = base?.id ?? randomUUID()
		const revision: NoteRevision = {
			id: randomUUID(),
			noteId,
			revision: revisionNumber,
			text: input.text,
			noteType,
			resourceRefs: input.resourceRefs,
			authorRole: 'student',
			operationId: input.operationId,
			clientCreatedAt: input.clientCreatedAt ?? null,
			createdAtServer: timestamp,
			previousRevision: base?.currentRevision ?? null,
			context: {
				phaseId: null,
				source: 'student-editor',
			},
		}
		const note: ActivityNote = {
			id: noteId,
			attemptId,
			scopeKey: input.scopeKey,
			title: input.title ?? base?.title ?? null,
			state: 'active',
			currentRevision: revisionNumber,
			createdAt: base?.createdAt ?? timestamp,
			updatedAt: timestamp,
			archivedAt: null,
			revisions: [...(base?.revisions ?? []), revision],
		}
		const operation: OperationReceipt = {
			attemptId,
			operationId: input.operationId,
			kind: 'save-note',
			requestHash,
			result: { noteId, revision: revisionNumber, revisionCreated: true },
			createdAt: timestamp,
		}
		const event = this.serverEvent({
			attemptId,
			sessionId,
			type: base ? 'note.revised' : 'note.saved',
			payload: { noteId, revision: revisionNumber, noteType },
			refs: input.resourceRefs,
			actorRole: 'student',
		})
		const saved = await this.repo.saveNote({
			note,
			revision,
			event,
			operation,
			expectedRevision: base?.currentRevision ?? null,
		})
		return { note: saved, replayed: false, revisionCreated: true }
	}

	async setNoteState(
		studentIdInput: number | null,
		attemptId: string,
		noteId: string,
		state: 'active' | 'archived',
		input: NoteStateInput,
	): Promise<ActivityNote> {
		const studentId = assertStudent(studentIdInput)
		const attempt = await this.getForStudent(studentId, attemptId)
		this.assertWritableAttempt(attempt)
		this.assertWriter(attempt, input.session)
		const note = await this.requireNote(attemptId, noteId)
		if (note.currentRevision !== input.expectedRevision) {
			throw new ServiceError('VERSION_CONFLICT', 409, 'VERSION_CONFLICT', {
				currentRevision: note.currentRevision,
			})
		}
		const requestHash = hashRequest({ action: 'note-state', noteId, state })
		const replay = await this.replayOperation(
			attemptId,
			input.operationId,
			requestHash,
			async () =>
				this.repo.getNote(noteId).then((value) => value as ActivityNote),
		)
		if (replay) return replay
		if (note.state === state) return note
		const timestamp = nowIso(this.clock)
		const sessionId = await this.resolveSessionId(attempt, input.session)
		const event = this.serverEvent({
			attemptId,
			sessionId,
			type: state === 'archived' ? 'note.archived' : 'note.restored',
			payload: { noteId },
			refs: note.revisions.at(-1)?.resourceRefs ?? [],
			actorRole: 'student',
		})
		const operation: OperationReceipt = {
			attemptId,
			operationId: input.operationId,
			kind: 'note-state',
			requestHash,
			result: { noteId, state },
			createdAt: timestamp,
		}
		return this.repo.setNoteState(
			noteId,
			state,
			event,
			operation,
			input.expectedRevision,
		)
	}

	async listNotes(
		studentIdInput: number | null,
		attemptId: string,
		includeArchived: boolean,
	): Promise<readonly ActivityNote[]> {
		const studentId = assertStudent(studentIdInput)
		await this.getForStudent(studentId, attemptId)
		return this.repo.listNotes(attemptId, includeArchived)
	}

	async getNote(
		studentIdInput: number | null,
		attemptId: string,
		noteId: string,
	): Promise<ActivityNote> {
		const studentId = assertStudent(studentIdInput)
		await this.getForStudent(studentId, attemptId)
		return this.requireNote(attemptId, noteId)
	}

	private async requireNote(
		attemptId: string,
		noteId: string,
	): Promise<ActivityNote> {
		const note = await this.repo.getNote(noteId)
		if (!note || note.attemptId !== attemptId) {
			throw new ServiceError('NOT_FOUND', 404)
		}
		return note
	}

	async saveDiagnosis(
		studentIdInput: number | null,
		attemptId: string,
		input: SaveDiagnosisInput,
	): Promise<ActivityDiagnosis> {
		const studentId = assertStudent(studentIdInput)
		const attempt = await this.getForStudent(studentId, attemptId)
		this.assertWritableAttempt(attempt)
		this.assertWriter(attempt, input.session)
		const linkedLedger =
			input.kind === 'initial' && attempt.ledgerAttemptId
				? await this.repo.findLedgerAttempt(attempt.ledgerAttemptId)
				: null
		const withoutNotes =
			input.kind === 'initial' &&
			input.context?.omitNotes === true &&
			linkedLedger?.hasSealedDiagnosis &&
			isCaseObject(linkedLedger.record.diagnosis) &&
			linkedLedger.record.diagnosis.claim === '' &&
			linkedLedger.record.diagnosis.withoutNotes === true
		if (!input.text.trim() && !withoutNotes)
			throw new ServiceError('DIAGNOSIS_REQUIRED', 422)
		const requestHash = hashRequest({
			action: 'diagnosis',
			kind: input.kind,
			text: input.text,
			citedRefs: input.citedRefs,
			context: input.context ?? {},
		})
		const replay = await this.replayOperation(
			attemptId,
			input.operationId,
			requestHash,
			async (receipt) => {
				const diagnosis = await this.repo.listDiagnosis(attemptId)
				const found = diagnosis.find(
					(entry) => entry.id === receipt.result.diagnosisId,
				)
				if (!found) throw new ServiceError('NOT_FOUND', 404)
				return found
			},
		)
		if (replay) return replay

		const existing = await this.repo.listDiagnosis(attemptId)
		if (
			input.kind === 'initial' &&
			existing.some((entry) => entry.kind === 'initial')
		) {
			throw new ServiceError('DIAGNOSIS_ALREADY_SEALED', 409)
		}
		if (input.kind === 'initial' && attempt.ledgerAttemptId) {
			if (!linkedLedger?.hasSealedDiagnosis) {
				throw new ServiceError('LEDGER_DIAGNOSIS_REQUIRED', 409)
			}
		}
		const timestamp = nowIso(this.clock)
		const sessionId = await this.resolveSessionId(attempt, input.session)
		const revision =
			existing.filter((entry) => entry.kind === input.kind).length + 1
		const previous = existing.at(-1)
		const diagnosis: ActivityDiagnosis = {
			id: randomUUID(),
			attemptId,
			kind: input.kind,
			revision,
			text: input.text,
			citedRefs: input.citedRefs,
			context: input.context ?? {},
			operationId: input.operationId,
			sealedAtServer: timestamp,
			previousDiagnosisId: previous?.id ?? null,
		}
		const event = this.serverEvent({
			attemptId,
			sessionId,
			type:
				input.kind === 'initial'
					? 'diagnosis.sealed'
					: input.kind === 'amendment'
						? 'diagnosis.amended'
						: 'explanation.recorded',
			payload: { diagnosisId: diagnosis.id },
			refs: input.citedRefs,
			actorRole: 'student',
		})
		const operation: OperationReceipt = {
			attemptId,
			operationId: input.operationId,
			kind: 'diagnosis',
			requestHash,
			result: { diagnosisId: diagnosis.id },
			createdAt: timestamp,
		}
		return this.repo.saveDiagnosis({ diagnosis, event, operation })
	}

	async listDiagnosis(
		studentIdInput: number | null,
		attemptId: string,
	): Promise<readonly ActivityDiagnosis[]> {
		const studentId = assertStudent(studentIdInput)
		await this.getForStudent(studentId, attemptId)
		return this.repo.listDiagnosis(attemptId)
	}

	async putDraft(
		studentIdInput: number | null,
		attemptId: string,
		scopeKey: string,
		input: {
			readonly text: string
			readonly noteType?: ActivityNoteType
			readonly resourceRefs: readonly ActivityResourceRef[]
		},
	): Promise<ActivityDraft> {
		const studentId = assertStudent(studentIdInput)
		const attempt = await this.getForStudent(studentId, attemptId)
		this.assertWritableAttempt(attempt)
		const errors = validateNoteText(input.text)
		if (errors.length > 0) throw new ServiceError('INVALID_DRAFT', 422)
		if (input.noteType !== undefined) {
			const typeErrors = validateNoteType(input.noteType)
			if (typeErrors.length > 0) throw new ServiceError('INVALID_DRAFT', 422)
		}
		const timestamp = nowIso(this.clock)
		return this.repo.upsertDraft({
			id: randomUUID(),
			attemptId,
			scopeKey,
			text: input.text,
			noteType: noteTypeOrDefault(input.noteType),
			resourceRefs: input.resourceRefs,
			version: 1,
			createdAt: timestamp,
			updatedAt: timestamp,
		})
	}

	async listDrafts(
		studentIdInput: number | null,
		attemptId: string,
	): Promise<readonly ActivityDraft[]> {
		const studentId = assertStudent(studentIdInput)
		await this.getForStudent(studentId, attemptId)
		return this.repo.listDrafts(attemptId)
	}

	async deleteDraft(
		studentIdInput: number | null,
		attemptId: string,
		scopeKey: string,
	): Promise<void> {
		const studentId = assertStudent(studentIdInput)
		await this.getForStudent(studentId, attemptId)
		await this.repo.deleteDraft(attemptId, scopeKey)
	}

	async prepareDelivery(
		studentIdInput: number | null,
		attemptId: string,
	): Promise<DeliveryPreparation> {
		const studentId = assertStudent(studentIdInput)
		const attempt = await this.getForStudent(studentId, attemptId)
		const ledger = attempt.ledgerAttemptId
			? await this.repo.findLedgerAttempt(attempt.ledgerAttemptId)
			: null
		const notes = await this.repo.listNotes(attemptId, true)
		const drafts = await this.repo.listDrafts(attemptId)
		const diagnosis = await this.repo.listDiagnosis(attemptId)
		const maxSequence = await this.repo.maxEventSequence(attemptId)
		const maxRevision = notes.reduce(
			(max, note) => Math.max(max, note.currentRevision),
			0,
		)
		const updated =
			attempt.status === 'active' || attempt.status === 'paused'
				? await this.repo.updateAttempt(attemptId, { status: 'finalizing' })
				: attempt
		return {
			attempt: updated,
			ledger,
			notes,
			drafts,
			diagnosis,
			cutoff: { serverSequence: maxSequence, noteRevision: maxRevision },
			pendingDrafts: drafts.length,
			syncNote:
				drafts.length > 0
					? 'Hay borradores sin guardar como nota. Resuélvelos antes de confirmar la entrega.'
					: 'No hay borradores pendientes de resolución.',
		}
	}

	async cancelFinalize(
		studentIdInput: number | null,
		attemptId: string,
	): Promise<ActivityAttempt> {
		const studentId = assertStudent(studentIdInput)
		const attempt = await this.getForStudent(studentId, attemptId)
		if (attempt.status !== 'finalizing') return attempt
		return this.repo.updateAttempt(attemptId, { status: 'active' })
	}

	async confirmDelivery(
		studentIdInput: number | null,
		attemptId: string,
		input: ConfirmDeliveryInput,
	): Promise<DeliveryResult> {
		const studentId = assertStudent(studentIdInput)
		const attempt = await this.getForStudent(studentId, attemptId)
		if (attempt.status === 'abandoned') {
			throw new ServiceError('ATTEMPT_ABANDONED', 409)
		}
		const requestHash = hashRequest({
			action: 'confirm-delivery',
			attemptId,
			limits: input.declaredLimits ?? [],
		})
		const existingDelivery = await this.repo.getDelivery(attemptId)
		if (existingDelivery) {
			return { delivery: existingDelivery, replayed: true }
		}
		const replay = await this.replayOperation(
			attemptId,
			input.operationId,
			requestHash,
			async (_receipt) => {
				const delivery = await this.repo.getDelivery(attemptId)
				if (!delivery) throw new ServiceError('NOT_FOUND', 404)
				return { delivery, replayed: true }
			},
		)
		if (replay) return replay

		const ledger = attempt.ledgerAttemptId
			? await this.repo.findLedgerAttempt(attempt.ledgerAttemptId)
			: null
		if (attempt.ledgerAttemptId && !ledger?.delivered) {
			throw new ServiceError('LEDGER_NOT_DELIVERED', 409)
		}
		const caseProducts = ledger?.record.caseEvidence as
			| { checkpoints?: readonly { checkpoint?: string }[] }
			| undefined
		if (
			caseProducts &&
			!caseProducts.checkpoints?.some((entry) => entry.checkpoint === 'report')
		) {
			throw new ServiceError(
				'CASE_REPORT_NOT_SUBMITTED',
				409,
				'La entrega técnica está guardada; presenta el informe final en Partida antes de cerrar el registro.',
			)
		}

		const notes = await this.repo.listNotes(attemptId, true)
		const revisionsIncluded = notes
			.filter((note) => note.state === 'active')
			.map((note) => ({
				noteId: note.id,
				revision: note.currentRevision,
			}))
		const sessionId = await this.resolveSessionId(attempt, input.session)
		const timestamp = nowIso(this.clock)
		const snapshotVersion = 1
		const cutoff = await this.repo.maxEventSequence(attemptId)
		const deliveryId = randomUUID()
		const baseReceipt: Record<string, unknown> = {
			deliveryId,
			attemptId,
			deliveredAtServer: timestamp,
			snapshotVersion,
			contentHash: '',
			cutoff: {
				serverSequence: cutoff,
				noteRevision: notes.reduce(
					(max, note) => Math.max(max, note.currentRevision),
					0,
				),
			},
			revisionsIncluded,
			knownLimits: [
				'Una caída abrupta puede impedir registrar el último evento.',
				'La exportación depende de los eventos efectivamente recibidos.',
				...(input.declaredLimits ?? []),
			],
		}
		const provisional: ActivityDelivery = {
			id: deliveryId,
			attemptId,
			deliveredAtServer: timestamp,
			snapshotVersion,
			snapshot: {},
			contentHash: '',
			cutoffServerSequence: cutoff,
			receipt: baseReceipt,
			limits: {
				snapshotVersion,
				revisionsIncluded,
				sessionsUnclosed: 0,
				declared: input.declaredLimits ?? [],
			},
		}
		const document = await this.buildExportDocument({
			attempt: { ...attempt, status: 'delivered', deliveredAt: timestamp },
			exportKind: 'delivered',
			exportId: randomUUID(),
			generatedAt: timestamp,
			cutoffOverride: cutoff,
			deliveryReceipt: provisional,
		})
		const hashable = {
			...document,
			export: {
				...(document.export as Record<string, unknown>),
				hash: '',
			},
		}
		const contentHash = computeActivityHash(hashable)
		const finalReceipt = { ...baseReceipt, contentHash }
		const finalDocument = await this.buildExportDocument({
			attempt: { ...attempt, status: 'delivered', deliveredAt: timestamp },
			exportKind: 'delivered',
			exportId: randomUUID(),
			generatedAt: timestamp,
			cutoffOverride: cutoff,
			deliveryReceipt: {
				...provisional,
				contentHash,
				receipt: finalReceipt,
			},
		})
		const documentWithHash = {
			...finalDocument,
			export: {
				...(finalDocument.export as Record<string, unknown>),
				hash: contentHash,
			},
		}
		const finalDelivery: ActivityDelivery = {
			...provisional,
			snapshot: documentWithHash,
			contentHash,
			receipt: finalReceipt,
		}
		const event = this.serverEvent({
			attemptId,
			sessionId,
			type: 'delivery.confirmed',
			payload: { deliveryId },
			refs: [],
			actorRole: 'student',
		})
		const operation: OperationReceipt = {
			attemptId,
			operationId: input.operationId,
			kind: 'delivery',
			requestHash,
			result: { deliveryId },
			createdAt: timestamp,
		}
		const saved = await this.repo.saveDelivery({
			delivery: finalDelivery,
			operation,
			finalSequence: cutoff,
			snapshotVersion,
			event,
		})
		return { delivery: saved, replayed: false }
	}

	async listForTeacherStudent(
		teacherIdInput: number | null,
		studentId: number,
	): Promise<readonly TeacherAttemptSummary[]> {
		const teacherId = this.assertTeacher(teacherIdInput)
		const attempts = await this.repo.listAttemptsForTeacherStudent(
			teacherId,
			studentId,
		)
		return attempts.map((attempt) => this.summaryOf(attempt))
	}

	async exportForTeacher(
		teacherIdInput: number | null,
		attemptId: string,
	): Promise<ExportFile> {
		const teacherId = this.assertTeacher(teacherIdInput)
		const attempt = await this.repo.getAttempt(attemptId)
		if (!attempt) throw new ServiceError('NOT_FOUND', 404)
		if (attempt.courseId === null) {
			throw new ServiceError('FORBIDDEN_PERSONAL_PRACTICE', 403)
		}
		if (!(await this.repo.teacherHasCourse(teacherId, attempt.courseId))) {
			throw new ServiceError('FORBIDDEN', 403)
		}
		const timestamp = nowIso(this.clock)
		const existing = await this.repo.getDelivery(attemptId)
		let document: Readonly<Record<string, unknown>>
		let exportKind: 'in-progress' | 'delivered'
		if (existing) {
			exportKind = 'delivered'
			const late = await this.lateSupplement(
				attemptId,
				existing.cutoffServerSequence,
			)
			document = {
				...(existing.snapshot as Record<string, unknown>),
				export: {
					...((existing.snapshot as Record<string, unknown>).export as Record<
						string,
						unknown
					>),
					exportId: randomUUID(),
					generatedAtServer: timestamp,
					exportKind,
				},
				lateSupplement: late,
			}
		} else {
			exportKind = 'in-progress'
			document = await this.buildExportDocument({
				attempt,
				exportKind,
				exportId: randomUUID(),
				generatedAt: timestamp,
				deliveryReceipt: null,
			})
		}
		const contentHash = computeActivityHash(document)
		const withHash = {
			...document,
			export: {
				...((document.export as Record<string, unknown>) ?? {}),
				hash: contentHash,
				hashMethod: 'sha256-stable-json',
			},
		}
		const validation = validateActivityExportDocument(withHash)
		if (!validation.ok) {
			throw new ServiceError(
				'EXPORT_CONTRACT_VIOLATION',
				500,
				validation.errors.join('; '),
			)
		}
		await this.repo.recordExport({
			id: randomUUID(),
			attemptId,
			teacherId,
			exportKind,
			generatedAt: timestamp,
			cutoff: {
				serverSequence: (withHash.export as { consistencyCutoff?: unknown })
					.consistencyCutoff,
				exportKind,
			},
			contentHash,
		})
		const filename = `cybersim-registro-${sanitizeSlug(
			attempt.scenarioSlug,
		)}-${attempt.id}-${timestamp.replace(/[:.]/g, '-')}.json`
		return {
			filename,
			document: withHash,
			contentHash,
			exportKind,
		}
	}

	private assertTeacher(teacherId: number | null): number {
		if (teacherId === null) throw new ServiceError('FORBIDDEN', 403)
		return teacherId
	}

	private summaryOf(attempt: ActivityAttempt): TeacherAttemptSummary {
		return {
			attemptId: attempt.id,
			studentId: attempt.studentId,
			courseId: attempt.courseId,
			scenarioSlug: attempt.scenarioSlug,
			status: attempt.status,
			modality: attempt.modality,
			createdAt: attempt.createdAt,
			deliveredAt: attempt.deliveredAt,
			hasRegister: true,
		}
	}

	private async buildExportDocument(options: {
		readonly attempt: ActivityAttempt
		readonly exportKind: 'in-progress' | 'delivered'
		readonly exportId: string
		readonly generatedAt: string
		readonly cutoffOverride?: number
		readonly deliveryReceipt: ActivityDelivery | null
	}): Promise<Readonly<Record<string, unknown>>> {
		const { attempt } = options
		const student = await this.repo.findStudent(attempt.studentId)
		const notes = await this.repo.listNotes(attempt.id, true)
		const drafts = await this.repo.listDrafts(attempt.id)
		const diagnosis = await this.repo.listDiagnosis(attempt.id)
		const artifacts = await this.repo.listArtifacts(attempt.id)
		const ledger = attempt.ledgerAttemptId
			? await this.repo.findLedgerAttempt(attempt.ledgerAttemptId)
			: null
		// Los eventos se leen al final: el corte cubre cualquier revisión de nota
		// que ya estuviera persistida cuando se tomó la lectura.
		const events = await this.allEvents(attempt.id)
		const delivery = options.deliveryReceipt
		const cutoffSequence =
			options.cutoffOverride ?? (await this.repo.maxEventSequence(attempt.id))
		const includedEvents = events.filter(
			(event) => event.serverSequence <= cutoffSequence,
		)
		const sessionsForCutoff = await this.allSessions(attempt.id, includedEvents)
		const resourceRefs = dedupeResources([
			...includedEvents.flatMap((event) => event.resourceRefs),
			...notes.flatMap((note) =>
				note.revisions.flatMap((revision) => revision.resourceRefs),
			),
			...diagnosis.flatMap((entry) => entry.citedRefs),
		])
		const noteRevision = notes.reduce(
			(max, note) => Math.max(max, note.currentRevision),
			0,
		)
		const lateEvents = events.filter(
			(event) => event.serverSequence > cutoffSequence,
		)
		const cutoffConfirmed = events.every(
			(event) => event.serverSequence <= cutoffSequence,
		)
		const consistencyCutoff = {
			serverSequence: cutoffSequence,
			noteRevision,
			deliveredSnapshotVersion: delivery?.snapshotVersion ?? null,
		}
		const document = {
			export: {
				schemaVersion: ACTIVITY_EXPORT_SCHEMA_VERSION,
				exportId: options.exportId,
				generatedAtServer: options.generatedAt,
				exportKind: options.exportKind,
				consistencyCutoff,
				hash: '',
				hashMethod: 'sha256-stable-json',
				limitations: [
					'La exportación de un intento activo es parcial y refleja sólo lo recibido hasta el corte.',
					'El servidor no puede conocer pérdidas locales que nunca fueron comunicadas.',
					'Los eventos de origen cliente son observaciones reportadas por el navegador.',
					...(attempt.status === 'technical-incident'
						? ['El intento registra una incidencia técnica.']
						: []),
				],
			},
			context: {
				attemptId: attempt.id,
				student: student
					? {
							id: student.id,
							codigoUnico: student.codigoUnico,
							nombre: student.nombre,
						}
					: { id: attempt.studentId },
				course:
					attempt.courseId === null
						? null
						: { id: attempt.courseId, kind: 'course-activity' },
				scenario: {
					slug: attempt.scenarioSlug,
					revisionId: attempt.scenarioRevisionId,
					revision: attempt.revisionNumber,
					contentHash: attempt.scenarioContentHash,
				},
				caseId: attempt.caseId,
				ledgerAttemptId: attempt.ledgerAttemptId,
				progressId: attempt.progressId,
				modality: attempt.modality,
				status: attempt.status,
				createdAt: attempt.createdAt,
				deliveredAt: attempt.deliveredAt,
				previousAttemptId: attempt.previousAttemptId,
				versions: {
					contract: attempt.contractVersion,
					storage: attempt.storageVersion,
					application: attempt.appVersion,
					instrumentation: attempt.instrumentationVersion,
				},
			},
			coverage: {
				instrumentation: INSTRUMENTATION_COVERAGE,
				sessionsOpened: sessionsForCutoff.length,
				sessionsClosed: sessionsForCutoff.filter(
					(session) => session.status !== 'active',
				).length,
				unclosedSessions: sessionsForCutoff
					.filter((session) => session.status === 'active')
					.map((session) => session.id),
				lateEvents: lateEvents.map((event) => event.eventId),
				eventCount: includedEvents.length,
				cutoffConfirmed,
				knownIncidents: includedEvents
					.filter((event) => event.type === 'technical.incident')
					.map((event) => event.eventId),
				pendingDrafts: drafts.length,
				draftScopes: drafts.map((draft) => draft.scopeKey),
				historicalData: null,
				confirmationState: delivery
					? 'snapshot-confirmed'
					: 'partial-server-accepted',
				warning:
					'El servidor no puede observar trabajo local perdido antes de ser enviado.',
			},
			resources: resourceRefs.map((ref) => ({
				...ref,
				recoverable: Boolean(ref.artifactVersion || ref.locator),
				availability: 'reference-and-version',
				artifactIds: artifacts
					.filter(
						(artifact) =>
							(artifact.content as { resourceId?: unknown }).resourceId ===
							ref.resourceId,
					)
					.map((artifact) => artifact.id),
			})),
			sessions: sessionsForCutoff.map((session) => ({
				id: session.id,
				generation: session.generation,
				status: session.status,
				openedAt: session.openedAt,
				lastSeenAt: session.lastSeenAt,
				closedAt: session.closedAt,
				clientKind: session.clientKind,
				order: 'local-order-per-session',
			})),
			events: includedEvents.map((event) => ({
				eventId: event.eventId,
				type: event.type,
				origin: event.origin,
				actorRole: event.actorRole,
				resourceRefs: event.resourceRefs,
				correlationId: event.correlationId,
				local: {
					sessionId: event.sessionId,
					clientSequence: event.clientSequence,
					occurredAtClient: event.occurredAtClient,
					elapsedMonotonicMs: event.elapsedMonotonicMs,
				},
				server: {
					sequence: event.serverSequence,
					receivedAt: event.receivedAtServer,
					late: event.late,
				},
				outcome: event.outcome,
				phaseId: event.phaseId,
				payload: event.payload,
			})),
			notes: notes.map((note) => ({
				id: note.id,
				scopeKey: note.scopeKey,
				title: note.title,
				state: note.state,
				currentRevision: note.currentRevision,
				createdAt: note.createdAt,
				updatedAt: note.updatedAt,
				archivedAt: note.archivedAt,
				revisions: note.revisions,
			})),
			diagnosis,
			technicalActions: {
				artifacts,
				tests: includedEvents
					.filter((event) => event.type === 'test.executed')
					.map((event) => ({
						eventId: event.eventId,
						payload: event.payload,
						origin: event.origin,
						receivedAtServer: event.receivedAtServer,
					})),
				changes: includedEvents
					.filter((event) => event.type === 'change.applied')
					.map((event) => ({
						eventId: event.eventId,
						payload: event.payload,
						resourceRefs: event.resourceRefs,
					})),
				aids: includedEvents
					.filter((event) => event.type === 'aid.shown')
					.map((event) => ({
						eventId: event.eventId,
						payload: event.payload,
					})),
				feedback: includedEvents
					.filter((event) => event.type === 'feedback.shown')
					.map((event) => ({
						eventId: event.eventId,
						payload: event.payload,
					})),
				ledger: ledger
					? {
							attemptId: ledger.id,
							status: ledger.status,
							delivered: ledger.delivered,
							record: ledger.record,
						}
					: null,
			},
			delivery: delivery
				? {
						receipt: delivery.receipt,
						deliveredAtServer: delivery.deliveredAtServer,
						snapshotVersion: delivery.snapshotVersion,
						contentHash: delivery.contentHash,
						cutoffServerSequence: delivery.cutoffServerSequence,
						limits: delivery.limits,
						verifierState: ledger?.status ?? 'not-linked',
					}
				: null,
			lateSupplement: {
				events: lateEvents.map((event) => ({
					eventId: event.eventId,
					type: event.type,
					receivedAtServer: event.receivedAtServer,
					serverSequence: event.serverSequence,
				})),
				note: 'Los datos posteriores al corte no modifican la entrega; se conservan separados.',
			},
			interpretation: [...ACTIVITY_INTERPRETATION_NOTES],
		}
		return document
	}

	private async lateSupplement(
		attemptId: string,
		cutoff: number,
	): Promise<Readonly<Record<string, unknown>>> {
		const events = (await this.allEvents(attemptId)).filter(
			(event) => event.serverSequence > cutoff,
		)
		return {
			events: events.map((event) => ({
				eventId: event.eventId,
				type: event.type,
				receivedAtServer: event.receivedAtServer,
				serverSequence: event.serverSequence,
			})),
			reason: 'events-received-after-delivery-cutoff',
			note: 'Estos datos no cambian la versión entregada; se muestran como suplemento tardío.',
		}
	}

	private async allEvents(
		attemptId: string,
	): Promise<readonly ActivityEvent[]> {
		const collected: ActivityEvent[] = []
		let cursor = 0
		while (collected.length < ACTIVITY_LIMITS.maxExportEventsPerPage) {
			const page = await this.repo.listEvents(
				attemptId,
				cursor,
				Math.min(
					ACTIVITY_LIMITS.maxActivityPage,
					ACTIVITY_LIMITS.maxExportEventsPerPage - collected.length,
				),
			)
			collected.push(...page.events)
			if (page.nextCursor === null) break
			cursor = page.nextCursor
		}
		return collected
	}

	private async allSessions(
		attemptId: string,
		events: readonly ActivityEvent[],
	): Promise<readonly ActivitySession[]> {
		const ids = [...new Set(events.map((event) => event.sessionId))]
		const sessions: ActivitySession[] = []
		for (const id of ids) {
			const session = await this.repo.getSession(id)
			if (session && session.attemptId === attemptId) sessions.push(session)
		}
		return sessions.sort((a, b) => a.openedAt.localeCompare(b.openedAt))
	}

	private async resolveSessionId(
		attempt: ActivityAttempt,
		writer?: WriterInput,
	): Promise<string> {
		if (writer) return writer.sessionId
		if (attempt.writerSessionId) return attempt.writerSessionId
		return this.latestSessionId(attempt.id)
	}

	private async replayOperation<T>(
		attemptId: string,
		operationId: string,
		requestHash: string,
		read: (receipt: OperationReceipt) => Promise<T>,
	): Promise<T | null> {
		if (!operationId?.trim() || operationId.length > 64) {
			throw new ServiceError('INVALID_OPERATION', 400)
		}
		const existing = await this.repo.getOperation(attemptId, operationId)
		if (!existing) return null
		if (existing.requestHash !== requestHash) {
			throw new ServiceError('IDEMPOTENCY_CONFLICT', 409)
		}
		return read(existing)
	}

	private serverEvent(options: {
		readonly attemptId: string
		readonly sessionId: string
		readonly type: ActivityEventType
		readonly payload: ActivityEvent['payload']
		readonly refs: readonly ActivityResourceRef[]
		readonly actorRole: 'student' | 'system'
	}): ActivityEvent {
		const timestamp = nowIso(this.clock)
		return {
			eventId: randomUUID(),
			attemptId: options.attemptId,
			sessionId: options.sessionId,
			clientSequence:
				SERVER_EVENT_SEQUENCE_BASE + (serverEventCounter++ % 147_000_000),
			serverSequence: 0,
			type: options.type,
			schemaVersion: ACTIVITY_SCHEMA_VERSION,
			resourceRefs: options.refs,
			correlationId: null,
			occurredAtClient: timestamp,
			elapsedMonotonicMs: null,
			receivedAtServer: timestamp,
			actorRole: options.actorRole,
			origin: 'server-confirmed',
			outcome: 'success',
			phaseId: null,
			payload: options.payload,
			late: false,
		}
	}
}

function dedupeResources(
	refs: readonly ActivityResourceRef[],
): readonly ActivityResourceRef[] {
	const byId = new Map<string, ActivityResourceRef>()
	for (const ref of refs) {
		const key = `${ref.resourceKind}:${ref.resourceId}`
		if (!byId.has(key)) byId.set(key, ref)
	}
	return [...byId.values()]
}
