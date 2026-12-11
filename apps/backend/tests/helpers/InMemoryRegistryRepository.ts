import type {
	EventPage,
	RegistryRepository,
} from '../../src/activity-registry/domain/ports.js'
import type {
	ActivityArtifact,
	ActivityAttempt,
	ActivityDelivery,
	ActivityDiagnosis,
	ActivityDraft,
	ActivityEvent,
	ActivityNote,
	ActivitySession,
	CourseInfo,
	DeliverySaveInput,
	DiagnosisSaveInput,
	ExportAuditInput,
	LedgerAttemptInfo,
	NoteSaveInput,
	OperationReceipt,
	ProgressInfo,
	ScenarioRevisionInfo,
	StudentInfo,
} from '../../src/activity-registry/domain/types.js'
import { ServiceError } from '../../src/integrations/config.js'

function clone<T>(value: T): T {
	return structuredClone(value)
}

export class InMemoryRegistryRepository implements RegistryRepository {
	private readonly students = new Map<number, StudentInfo>()
	private readonly courses = new Map<number, readonly CourseInfo[]>()
	private readonly enrollments = new Set<string>()
	private readonly progress = new Map<number, ProgressInfo>()
	private readonly ledger = new Map<string, LedgerAttemptInfo>()
	private readonly revisions = new Map<string, ScenarioRevisionInfo>()
	private readonly attempts = new Map<string, ActivityAttempt>()
	private readonly sessions = new Map<string, ActivitySession>()
	private readonly events = new Map<string, ActivityEvent>()
	private readonly notes = new Map<string, ActivityNote>()
	private readonly drafts = new Map<string, ActivityDraft>()
	private readonly diagnosis = new Map<string, ActivityDiagnosis>()
	private readonly operations = new Map<string, OperationReceipt>()
	private readonly deliveries = new Map<string, ActivityDelivery>()
	private readonly artifacts = new Map<string, ActivityArtifact>()
	private readonly exports: ExportAuditInput[] = []
	private sequence = 0

	addStudent(student: StudentInfo, courses: readonly CourseInfo[]): void {
		this.students.set(student.id, student)
		this.courses.set(student.id, courses)
		for (const course of courses) {
			this.enrollments.add(`${student.id}:${course.id}`)
		}
	}

	addProgress(progress: ProgressInfo): void {
		this.progress.set(progress.id, progress)
	}

	addLedger(info: LedgerAttemptInfo): void {
		this.ledger.set(info.id, info)
	}

	addRevision(info: ScenarioRevisionInfo): void {
		this.revisions.set(`${info.slug}:${info.id}`, info)
		if (!this.revisions.has(info.slug)) this.revisions.set(info.slug, info)
	}

	snapshot(): {
		attempts: ActivityAttempt[]
		events: ActivityEvent[]
		notes: ActivityNote[]
		deliveries: ActivityDelivery[]
		exports: ExportAuditInput[]
		sessions: ActivitySession[]
	} {
		return {
			attempts: [...this.attempts.values()].map(clone),
			events: [...this.events.values()].map(clone),
			notes: [...this.notes.values()].map(clone),
			deliveries: [...this.deliveries.values()].map(clone),
			exports: clone(this.exports),
			sessions: [...this.sessions.values()].map(clone),
		}
	}

	async findStudent(studentId: number): Promise<StudentInfo | null> {
		return this.students.get(studentId) ?? null
	}

	async listStudentCourses(studentId: number): Promise<readonly CourseInfo[]> {
		return this.courses.get(studentId) ?? []
	}

	async isStudentEnrolled(
		studentId: number,
		courseId: number,
	): Promise<boolean> {
		return this.enrollments.has(`${studentId}:${courseId}`)
	}

	async teacherHasCourse(
		teacherId: number,
		courseId: number,
	): Promise<boolean> {
		return [...this.courses.values()]
			.flat()
			.some(
				(course) => course.id === courseId && course.profesorId === teacherId,
			)
	}

	async findLedgerAttempt(
		attemptId: string,
	): Promise<LedgerAttemptInfo | null> {
		return this.ledger.get(attemptId) ?? null
	}

	async findScenarioRevision(
		slug: string,
		revisionId?: string,
	): Promise<ScenarioRevisionInfo | null> {
		if (revisionId) {
			const direct = this.revisions.get(`${slug}:${revisionId}`)
			if (direct) return direct
			return (
				[...this.revisions.values()].find(
					(entry) => entry.slug === slug && entry.contentHash === revisionId,
				) ?? null
			)
		}
		return this.revisions.get(slug) ?? null
	}

	async findProgress(progressId: number): Promise<ProgressInfo | null> {
		return this.progress.get(progressId) ?? null
	}

	async findAttemptByCreationKey(
		studentId: number,
		creationKey: string,
	): Promise<ActivityAttempt | null> {
		return (
			[...this.attempts.values()].find(
				(attempt) =>
					attempt.studentId === studentId &&
					attempt.creationKey === creationKey,
			) ?? null
		)
	}

	async findAttemptByLedgerAttempt(
		ledgerAttemptId: string,
	): Promise<ActivityAttempt | null> {
		return (
			[...this.attempts.values()].find(
				(attempt) => attempt.ledgerAttemptId === ledgerAttemptId,
			) ?? null
		)
	}

	async createAttempt(input: ActivityAttempt): Promise<ActivityAttempt> {
		const existing = await this.findAttemptByCreationKey(
			input.studentId,
			input.creationKey,
		)
		if (existing) return clone(existing)
		this.attempts.set(input.id, clone(input))
		return clone(input)
	}

	async getAttempt(attemptId: string): Promise<ActivityAttempt | null> {
		const attempt = this.attempts.get(attemptId)
		return attempt ? clone(attempt) : null
	}

	async updateAttempt(
		attemptId: string,
		patch: Partial<
			Pick<
				ActivityAttempt,
				| 'status'
				| 'writerGeneration'
				| 'writerSessionId'
				| 'leaseExpiresAt'
				| 'finalizedAt'
				| 'deliveredAt'
				| 'abandonedAt'
			>
		>,
		options: { readonly expectedGeneration?: number } = {},
	): Promise<ActivityAttempt> {
		const attempt = this.attempts.get(attemptId)
		if (!attempt) throw new ServiceError('NOT_FOUND', 404)
		if (
			options.expectedGeneration !== undefined &&
			attempt.writerGeneration !== options.expectedGeneration
		) {
			throw new ServiceError('VERSION_CONFLICT', 409)
		}
		const updated: ActivityAttempt = {
			...attempt,
			...patch,
			updatedAt: new Date().toISOString(),
		}
		this.attempts.set(attemptId, updated)
		return clone(updated)
	}

	async linkLedgerAttempt(
		attemptId: string,
		ledgerAttemptId: string,
	): Promise<ActivityAttempt> {
		const attempt = this.attempts.get(attemptId)
		if (!attempt) throw new ServiceError('NOT_FOUND', 404)
		const updated = { ...attempt, ledgerAttemptId }
		this.attempts.set(attemptId, updated)
		return clone(updated)
	}

	async listAttemptsForStudent(
		studentId: number,
	): Promise<readonly ActivityAttempt[]> {
		return [...this.attempts.values()]
			.filter((attempt) => attempt.studentId === studentId)
			.map(clone)
	}

	async listAttemptsForTeacherStudent(
		teacherId: number,
		studentId: number,
	): Promise<readonly ActivityAttempt[]> {
		const courseIds = new Set(
			[...this.courses.values()]
				.flat()
				.filter((course) => course.profesorId === teacherId)
				.map((course) => course.id),
		)
		return [...this.attempts.values()]
			.filter(
				(attempt) =>
					attempt.studentId === studentId &&
					attempt.courseId !== null &&
					courseIds.has(attempt.courseId),
			)
			.map(clone)
	}

	async createSession(session: ActivitySession): Promise<ActivitySession> {
		this.sessions.set(session.id, clone(session))
		return clone(session)
	}

	async getSession(sessionId: string): Promise<ActivitySession | null> {
		const session = this.sessions.get(sessionId)
		return session ? clone(session) : null
	}

	async maxClientSequence(sessionId: string): Promise<number> {
		return [...this.events.values()]
			.filter(
				(event) =>
					event.sessionId === sessionId && event.clientSequence < 2_000_000_000,
			)
			.reduce((max, event) => Math.max(max, event.clientSequence), 0)
	}

	async getLatestSession(attemptId: string): Promise<ActivitySession | null> {
		const sessions = [...this.sessions.values()]
			.filter((session) => session.attemptId === attemptId)
			.sort((a, b) => b.generation - a.generation)
		return sessions[0] ? clone(sessions[0]) : null
	}

	async updateSession(
		sessionId: string,
		patch: Partial<
			Pick<
				ActivitySession,
				'status' | 'lastSeenAt' | 'leaseExpiresAt' | 'closedAt'
			>
		>,
	): Promise<ActivitySession> {
		const session = this.sessions.get(sessionId)
		if (!session) throw new ServiceError('NOT_FOUND', 404)
		const updated = { ...session, ...patch }
		this.sessions.set(sessionId, updated)
		return clone(updated)
	}

	async claimWriter(input: {
		readonly attemptId: string
		readonly session: ActivitySession
		readonly event: ActivityEvent
		readonly leaseExpiresAt: string
		readonly nextStatus: 'active'
		readonly force?: boolean
	}): Promise<ActivityAttempt> {
		const attempt = this.attempts.get(input.attemptId)
		if (!attempt) throw new ServiceError('NOT_FOUND', 404)
		if (attempt.status === 'delivered' || attempt.status === 'abandoned') {
			throw new ServiceError('ATTEMPT_CLOSED', 409)
		}
		if (
			!input.force &&
			attempt.writerSessionId &&
			attempt.writerSessionId !== input.session.id &&
			attempt.leaseExpiresAt &&
			Date.parse(attempt.leaseExpiresAt) > Date.now()
		) {
			throw new ServiceError('WRITER_CONFLICT', 409)
		}
		const updated: ActivityAttempt = {
			...attempt,
			status: input.nextStatus,
			writerGeneration: input.session.generation,
			writerSessionId: input.session.id,
			leaseExpiresAt: input.leaseExpiresAt,
			updatedAt: new Date().toISOString(),
		}
		this.attempts.set(attempt.id, updated)
		this.sessions.set(input.session.id, clone(input.session))
		await this.appendEvents([input.event])
		return clone(updated)
	}

	async heartbeatWriter(input: {
		readonly attemptId: string
		readonly sessionId: string
		readonly generation: number
		readonly leaseExpiresAt: string
	}): Promise<ActivityAttempt | null> {
		const attempt = this.attempts.get(input.attemptId)
		if (
			!attempt ||
			attempt.writerSessionId !== input.sessionId ||
			attempt.writerGeneration !== input.generation
		) {
			return null
		}
		const updated = {
			...attempt,
			leaseExpiresAt: input.leaseExpiresAt,
			updatedAt: new Date().toISOString(),
		}
		this.attempts.set(attempt.id, updated)
		const session = this.sessions.get(input.sessionId)
		if (session) {
			this.sessions.set(input.sessionId, {
				...session,
				lastSeenAt: new Date().toISOString(),
				leaseExpiresAt: input.leaseExpiresAt,
			})
		}
		return clone(updated)
	}

	async releaseWriter(input: {
		readonly attemptId: string
		readonly sessionId: string
		readonly generation: number
		readonly closedAt: string
		readonly nextStatus: 'paused' | 'finalizing'
		readonly event: ActivityEvent
	}): Promise<ActivityAttempt | null> {
		const attempt = this.attempts.get(input.attemptId)
		if (
			!attempt ||
			attempt.writerSessionId !== input.sessionId ||
			attempt.writerGeneration !== input.generation
		) {
			return null
		}
		const updated: ActivityAttempt = {
			...attempt,
			status: input.nextStatus,
			writerSessionId: null,
			leaseExpiresAt: null,
			updatedAt: input.closedAt,
		}
		this.attempts.set(attempt.id, updated)
		const session = this.sessions.get(input.sessionId)
		if (session) {
			this.sessions.set(input.sessionId, {
				...session,
				status: 'closed',
				closedAt: input.closedAt,
			})
		}
		await this.appendEvents([input.event])
		return clone(updated)
	}

	async appendEvents(
		events: readonly ActivityEvent[],
	): Promise<readonly ActivityEvent[]> {
		const saved: ActivityEvent[] = []
		for (const event of events) {
			if (this.events.has(event.eventId)) {
				throw new ServiceError('EVENT_CONFLICT', 409)
			}
			for (const existing of this.events.values()) {
				if (
					existing.sessionId === event.sessionId &&
					existing.clientSequence === event.clientSequence
				) {
					throw new ServiceError('EVENT_CONFLICT', 409)
				}
			}
			this.sequence += 1
			const next = { ...event, serverSequence: this.sequence }
			this.events.set(next.eventId, next)
			saved.push(clone(next))
		}
		return saved
	}

	async findEventsByIds(
		eventIds: readonly string[],
	): Promise<readonly ActivityEvent[]> {
		return eventIds
			.map((id) => this.events.get(id))
			.filter((event): event is ActivityEvent => Boolean(event))
			.map(clone)
	}

	async listEvents(
		attemptId: string,
		afterSequence: number,
		limit: number,
	): Promise<EventPage> {
		const events = [...this.events.values()]
			.filter(
				(event) =>
					event.attemptId === attemptId && event.serverSequence > afterSequence,
			)
			.sort((a, b) => a.serverSequence - b.serverSequence)
		const page = events.slice(0, limit)
		return {
			events: page.map(clone),
			nextCursor:
				events.length > limit ? (page.at(-1)?.serverSequence ?? null) : null,
		}
	}

	async maxEventSequence(attemptId: number | string): Promise<number> {
		return [...this.events.values()]
			.filter((event) => event.attemptId === String(attemptId))
			.reduce((max, event) => Math.max(max, event.serverSequence), 0)
	}

	async saveNote(input: NoteSaveInput): Promise<ActivityNote> {
		const existing = this.notes.get(input.note.id)
		if (input.expectedRevision === null) {
			if (existing) throw new ServiceError('VERSION_CONFLICT', 409)
		} else if (
			!existing ||
			existing.currentRevision !== input.expectedRevision
		) {
			throw new ServiceError('VERSION_CONFLICT', 409)
		}
		const note: ActivityNote = {
			...(existing ?? input.note),
			title: input.note.title,
			currentRevision: input.note.currentRevision,
			updatedAt: input.note.updatedAt,
			revisions: [...(existing?.revisions ?? []), input.revision],
		}
		this.notes.set(note.id, note)
		await this.appendEvents([input.event])
		await this.recordOperation(input.operation)
		return clone(note)
	}

	async listNotes(
		attemptId: string,
		includeArchived: boolean,
	): Promise<readonly ActivityNote[]> {
		return [...this.notes.values()]
			.filter(
				(note) =>
					note.attemptId === attemptId &&
					(includeArchived || note.state === 'active'),
			)
			.map(clone)
	}

	async getNote(noteId: string): Promise<ActivityNote | null> {
		const note = this.notes.get(noteId)
		return note ? clone(note) : null
	}

	async setNoteState(
		noteId: string,
		state: 'active' | 'archived',
		event: ActivityEvent,
		operation: OperationReceipt,
		expectedRevision: number,
	): Promise<ActivityNote> {
		const note = this.notes.get(noteId)
		if (!note) throw new ServiceError('NOT_FOUND', 404)
		if (note.currentRevision !== expectedRevision) {
			throw new ServiceError('VERSION_CONFLICT', 409)
		}
		const updated: ActivityNote = {
			...note,
			state,
			archivedAt: state === 'archived' ? new Date().toISOString() : null,
		}
		this.notes.set(noteId, updated)
		await this.appendEvents([event])
		await this.recordOperation(operation)
		return clone(updated)
	}

	async upsertDraft(draft: ActivityDraft): Promise<ActivityDraft> {
		const key = `${draft.attemptId}:${draft.scopeKey}`
		const existing = this.drafts.get(key)
		const next: ActivityDraft = existing
			? {
					...existing,
					text: draft.text,
					resourceRefs: draft.resourceRefs,
					version: existing.version + 1,
					updatedAt: draft.updatedAt,
				}
			: draft
		this.drafts.set(key, next)
		return clone(next)
	}

	async listDrafts(attemptId: string): Promise<readonly ActivityDraft[]> {
		return [...this.drafts.values()]
			.filter((draft) => draft.attemptId === attemptId)
			.map(clone)
	}

	async deleteDraft(attemptId: string, scopeKey: string): Promise<void> {
		this.drafts.delete(`${attemptId}:${scopeKey}`)
	}

	async saveDiagnosis(input: DiagnosisSaveInput): Promise<ActivityDiagnosis> {
		this.diagnosis.set(input.diagnosis.id, clone(input.diagnosis))
		await this.appendEvents([input.event])
		await this.recordOperation(input.operation)
		return clone(input.diagnosis)
	}

	async listDiagnosis(
		attemptId: string,
	): Promise<readonly ActivityDiagnosis[]> {
		return [...this.diagnosis.values()]
			.filter((entry) => entry.attemptId === attemptId)
			.map(clone)
	}

	async getOperation(
		attemptId: string,
		operationId: string,
	): Promise<OperationReceipt | null> {
		const receipt = this.operations.get(`${attemptId}:${operationId}`)
		return receipt ? clone(receipt) : null
	}

	async recordOperation(
		operation: OperationReceipt,
	): Promise<OperationReceipt> {
		const key = `${operation.attemptId}:${operation.operationId}`
		const existing = this.operations.get(key)
		if (existing) return clone(existing)
		this.operations.set(key, clone(operation))
		return clone(operation)
	}

	async getDelivery(attemptId: string): Promise<ActivityDelivery | null> {
		const delivery = [...this.deliveries.values()].find(
			(entry) => entry.attemptId === attemptId,
		)
		return delivery ? clone(delivery) : null
	}

	async saveDelivery(input: DeliverySaveInput): Promise<ActivityDelivery> {
		const existing = await this.getDelivery(input.delivery.attemptId)
		if (existing) return existing
		this.deliveries.set(input.delivery.id, clone(input.delivery))
		const attempt = this.attempts.get(input.delivery.attemptId)
		if (!attempt) throw new ServiceError('NOT_FOUND', 404)
		this.attempts.set(attempt.id, {
			...attempt,
			status: 'delivered',
			deliveredAt: input.delivery.deliveredAtServer,
			finalizedAt: input.delivery.deliveredAtServer,
			writerSessionId: null,
			leaseExpiresAt: null,
		})
		for (const [id, session] of this.sessions) {
			if (session.attemptId === attempt.id && session.status === 'active') {
				this.sessions.set(id, {
					...session,
					status: 'closed',
					closedAt: input.delivery.deliveredAtServer,
				})
			}
		}
		for (const key of [...this.drafts.keys()]) {
			if (key.startsWith(`${attempt.id}:`)) this.drafts.delete(key)
		}
		await this.appendEvents([input.event])
		await this.recordOperation(input.operation)
		return clone(input.delivery)
	}

	async createArtifact(artifact: ActivityArtifact): Promise<ActivityArtifact> {
		this.artifacts.set(artifact.id, clone(artifact))
		return clone(artifact)
	}

	async listArtifacts(attemptId: string): Promise<readonly ActivityArtifact[]> {
		return [...this.artifacts.values()]
			.filter((artifact) => artifact.attemptId === attemptId)
			.map(clone)
	}

	async recordExport(input: ExportAuditInput): Promise<void> {
		this.exports.push(clone(input))
	}
}
