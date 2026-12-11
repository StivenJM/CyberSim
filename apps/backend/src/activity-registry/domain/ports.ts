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
} from './types.js'

export interface EventPage {
	readonly events: readonly ActivityEvent[]
	readonly nextCursor: number | null
}

export interface RegistryRepository {
	findStudent(studentId: number): Promise<StudentInfo | null>
	listStudentCourses(studentId: number): Promise<readonly CourseInfo[]>
	isStudentEnrolled(studentId: number, courseId: number): Promise<boolean>
	teacherHasCourse(teacherId: number, courseId: number): Promise<boolean>

	findLedgerAttempt(attemptId: string): Promise<LedgerAttemptInfo | null>
	findScenarioRevision(
		slug: string,
		revisionId?: string,
	): Promise<ScenarioRevisionInfo | null>
	findProgress(progressId: number): Promise<ProgressInfo | null>

	findAttemptByCreationKey(
		studentId: number,
		creationKey: string,
	): Promise<ActivityAttempt | null>
	findAttemptByLedgerAttempt(
		ledgerAttemptId: string,
	): Promise<ActivityAttempt | null>
	createAttempt(input: ActivityAttempt): Promise<ActivityAttempt>
	getAttempt(attemptId: string): Promise<ActivityAttempt | null>
	updateAttempt(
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
		options?: { readonly expectedGeneration?: number },
	): Promise<ActivityAttempt>
	linkLedgerAttempt(
		attemptId: string,
		ledgerAttemptId: string,
	): Promise<ActivityAttempt>
	listAttemptsForStudent(studentId: number): Promise<readonly ActivityAttempt[]>
	listAttemptsForTeacherStudent(
		teacherId: number,
		studentId: number,
	): Promise<readonly ActivityAttempt[]>

	createSession(session: ActivitySession): Promise<ActivitySession>
	getSession(sessionId: string): Promise<ActivitySession | null>
	maxClientSequence(sessionId: string): Promise<number>
	getLatestSession(attemptId: string): Promise<ActivitySession | null>
	updateSession(
		sessionId: string,
		patch: Partial<
			Pick<
				ActivitySession,
				'status' | 'lastSeenAt' | 'leaseExpiresAt' | 'closedAt'
			>
		>,
	): Promise<ActivitySession>
	claimWriter(input: {
		readonly attemptId: string
		readonly session: ActivitySession
		readonly event: ActivityEvent
		readonly leaseExpiresAt: string
		readonly nextStatus: 'active'
		readonly force?: boolean
	}): Promise<ActivityAttempt>
	heartbeatWriter(input: {
		readonly attemptId: string
		readonly sessionId: string
		readonly generation: number
		readonly leaseExpiresAt: string
	}): Promise<ActivityAttempt | null>
	releaseWriter(input: {
		readonly attemptId: string
		readonly sessionId: string
		readonly generation: number
		readonly closedAt: string
		readonly nextStatus: 'paused' | 'finalizing'
		readonly event: ActivityEvent
	}): Promise<ActivityAttempt | null>

	appendEvents(
		events: readonly ActivityEvent[],
	): Promise<readonly ActivityEvent[]>
	findEventsByIds(
		eventIds: readonly string[],
	): Promise<readonly ActivityEvent[]>
	listEvents(
		attemptId: string,
		afterSequence: number,
		limit: number,
	): Promise<EventPage>
	maxEventSequence(attemptId: number | string): Promise<number>

	saveNote(input: NoteSaveInput): Promise<ActivityNote>
	listNotes(
		attemptId: string,
		includeArchived: boolean,
	): Promise<readonly ActivityNote[]>
	getNote(noteId: string): Promise<ActivityNote | null>
	setNoteState(
		noteId: string,
		state: 'active' | 'archived',
		event: ActivityEvent,
		operation: OperationReceipt,
		expectedRevision: number,
	): Promise<ActivityNote>

	upsertDraft(draft: ActivityDraft): Promise<ActivityDraft>
	listDrafts(attemptId: string): Promise<readonly ActivityDraft[]>
	deleteDraft(attemptId: string, scopeKey: string): Promise<void>

	saveDiagnosis(input: DiagnosisSaveInput): Promise<ActivityDiagnosis>
	listDiagnosis(attemptId: string): Promise<readonly ActivityDiagnosis[]>

	getOperation(
		attemptId: string,
		operationId: string,
	): Promise<OperationReceipt | null>
	recordOperation(operation: OperationReceipt): Promise<OperationReceipt>
	getDelivery(attemptId: string): Promise<ActivityDelivery | null>
	saveDelivery(input: DeliverySaveInput): Promise<ActivityDelivery>
	createArtifact(artifact: ActivityArtifact): Promise<ActivityArtifact>
	listArtifacts(attemptId: string): Promise<readonly ActivityArtifact[]>
	recordExport(input: ExportAuditInput): Promise<void>
}
