import type {
	ActivityAttemptStatus,
	ActivityEventOrigin,
	ActivityEventOutcome,
	ActivityEventPayload,
	ActivityEventType,
	ActivityModality,
	ActivityNoteType,
	ActivityResourceRef,
} from '@cybersim/scenario-contract'

export interface StudentInfo {
	readonly id: number
	readonly codigoUnico: number
	readonly nombre: string
}

export interface CourseInfo {
	readonly id: number
	readonly nombre: string
	readonly profesorId: number
}

export interface LedgerAttemptInfo {
	readonly id: string
	readonly actorPseudonym: string
	readonly caseId: string
	readonly status: string
	readonly hasSealedDiagnosis: boolean
	readonly delivered: boolean
	readonly record: Readonly<Record<string, unknown>>
}

export interface ScenarioRevisionInfo {
	readonly id: string
	readonly numero: number
	readonly contentHash: string
	readonly slug: string
}

export interface ProgressInfo {
	readonly id: number
	readonly studentId: number
	readonly slug: string
	readonly revisionNumber: number | null
}

export interface ActivityAttempt {
	readonly id: string
	readonly studentId: number
	readonly courseId: number | null
	readonly scenarioSlug: string
	readonly scenarioRevisionId: string | null
	readonly revisionNumber: number | null
	readonly scenarioContentHash: string | null
	readonly caseId: string | null
	readonly ledgerAttemptId: string | null
	readonly progressId: number | null
	readonly modality: ActivityModality
	readonly status: ActivityAttemptStatus
	readonly previousAttemptId: string | null
	readonly creationKey: string
	readonly appVersion: string
	readonly instrumentationVersion: string
	readonly contractVersion: number
	readonly storageVersion: number
	readonly writerGeneration: number
	readonly writerSessionId: string | null
	readonly leaseExpiresAt: string | null
	readonly createdAt: string
	readonly updatedAt: string
	readonly finalizedAt: string | null
	readonly deliveredAt: string | null
	readonly abandonedAt: string | null
}

export interface ActivitySession {
	readonly id: string
	readonly attemptId: string
	readonly generation: number
	readonly status: 'active' | 'closed' | 'superseded' | 'expired'
	readonly openedAt: string
	readonly lastSeenAt: string
	readonly leaseExpiresAt: string
	readonly closedAt: string | null
	readonly clientKind: string | null
	readonly userAgentHash: string | null
}

export interface ActivityEvent {
	readonly eventId: string
	readonly attemptId: string
	readonly sessionId: string
	readonly clientSequence: number
	readonly serverSequence: number
	readonly type: ActivityEventType
	readonly schemaVersion: number
	readonly resourceRefs: readonly ActivityResourceRef[]
	readonly correlationId: string | null
	readonly occurredAtClient: string
	readonly elapsedMonotonicMs: number | null
	readonly receivedAtServer: string
	readonly actorRole: 'student' | 'system'
	readonly origin: ActivityEventOrigin
	readonly outcome: ActivityEventOutcome | null
	readonly phaseId: string | null
	readonly payload: ActivityEventPayload
	readonly late: boolean
}

export interface NoteRevision {
	readonly id: string
	readonly noteId: string
	readonly revision: number
	readonly text: string
	readonly noteType: ActivityNoteType
	readonly resourceRefs: readonly ActivityResourceRef[]
	readonly authorRole: 'student'
	readonly operationId: string
	readonly clientCreatedAt: string | null
	readonly createdAtServer: string
	readonly previousRevision: number | null
	readonly context: Readonly<Record<string, unknown>>
}

export interface ActivityNote {
	readonly id: string
	readonly attemptId: string
	readonly scopeKey: string
	readonly title: string | null
	readonly state: 'active' | 'archived'
	readonly currentRevision: number
	readonly createdAt: string
	readonly updatedAt: string
	readonly archivedAt: string | null
	readonly revisions: readonly NoteRevision[]
}

export interface ActivityDraft {
	readonly id: string
	readonly attemptId: string
	readonly scopeKey: string
	readonly text: string
	readonly noteType: ActivityNoteType
	readonly resourceRefs: readonly ActivityResourceRef[]
	readonly version: number
	readonly createdAt: string
	readonly updatedAt: string
}

export interface ActivityDiagnosis {
	readonly id: string
	readonly attemptId: string
	readonly kind: 'initial' | 'amendment' | 'explanation'
	readonly revision: number
	readonly text: string
	readonly citedRefs: readonly ActivityResourceRef[]
	readonly context: Readonly<Record<string, unknown>>
	readonly operationId: string
	readonly sealedAtServer: string
	readonly previousDiagnosisId: string | null
}

export interface ActivityDelivery {
	readonly id: string
	readonly attemptId: string
	readonly deliveredAtServer: string
	readonly snapshotVersion: number
	readonly snapshot: Readonly<Record<string, unknown>>
	readonly contentHash: string
	readonly cutoffServerSequence: number
	readonly receipt: Readonly<Record<string, unknown>>
	readonly limits: Readonly<Record<string, unknown>>
}

export interface OperationReceipt {
	readonly attemptId: string
	readonly operationId: string
	readonly kind: string
	readonly requestHash: string
	readonly result: Readonly<Record<string, unknown>>
	readonly createdAt: string
}

export interface ActivityArtifact {
	readonly id: string
	readonly attemptId: string
	readonly kind: string
	readonly contentHash: string
	readonly content: Readonly<Record<string, unknown>>
	readonly createdAt: string
}

export interface NoteSaveInput {
	readonly note: ActivityNote
	readonly revision: NoteRevision
	readonly event: ActivityEvent
	readonly operation: OperationReceipt
	readonly expectedRevision: number | null
}

export interface DiagnosisSaveInput {
	readonly diagnosis: ActivityDiagnosis
	readonly event: ActivityEvent
	readonly operation: OperationReceipt
}

export interface DeliverySaveInput {
	readonly delivery: ActivityDelivery
	readonly operation: OperationReceipt
	readonly finalSequence: number
	readonly snapshotVersion: number
	readonly event: ActivityEvent
}

export interface ExportAuditInput {
	readonly id: string
	readonly attemptId: string
	readonly teacherId: number
	readonly exportKind: 'in-progress' | 'delivered'
	readonly generatedAt: string
	readonly cutoff: Readonly<Record<string, unknown>>
	readonly contentHash: string
}
