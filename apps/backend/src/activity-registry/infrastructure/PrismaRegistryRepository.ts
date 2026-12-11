import { randomUUID } from 'node:crypto'
import { validateAttemptRecord } from '@cybersim/scenario-contract'
import { prisma } from '../../auth/infrastructure/db/prisma.js'
import type { Prisma } from '../../generated/prisma/index.js'
import { ServiceError } from '../../integrations/config.js'
import type { EventPage, RegistryRepository } from '../domain/ports.js'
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
} from '../domain/types.js'

type Json = Prisma.JsonValue

// Server-derived events reserve this base so client sequences stay below it.
const SERVER_EVENT_SEQUENCE_BASE = 2_000_000_000

function json(value: unknown): Prisma.InputJsonValue {
	return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue
}

function isUnique(error: unknown): boolean {
	return (
		typeof error === 'object' &&
		error !== null &&
		(error as { code?: unknown }).code === 'P2002'
	)
}

function mapAttempt(row: {
	id: string
	id_estudiante: number
	id_curso: number | null
	slug_escenario: string
	id_revision_escenario: string | null
	revision_escenario_numero: number | null
	content_hash_escenario: string | null
	case_id: string | null
	id_intento_ledger: string | null
	id_progreso: number | null
	modalidad: string
	estado: string
	previous_attempt_id: string | null
	creation_key: string
	app_version: string
	instrumentation_version: string
	contract_version: number
	storage_version: number
	writer_generation: number
	writer_session_id: string | null
	lease_expires_at: Date | null
	created_at: Date
	updated_at: Date
	finalized_at: Date | null
	delivered_at: Date | null
	abandoned_at: Date | null
}): ActivityAttempt {
	return {
		id: row.id,
		studentId: row.id_estudiante,
		courseId: row.id_curso,
		scenarioSlug: row.slug_escenario,
		scenarioRevisionId: row.id_revision_escenario,
		revisionNumber: row.revision_escenario_numero,
		scenarioContentHash: row.content_hash_escenario,
		caseId: row.case_id,
		ledgerAttemptId: row.id_intento_ledger,
		progressId: row.id_progreso,
		modality: row.modalidad as ActivityAttempt['modality'],
		status: row.estado as ActivityAttempt['status'],
		previousAttemptId: row.previous_attempt_id,
		creationKey: row.creation_key,
		appVersion: row.app_version,
		instrumentationVersion: row.instrumentation_version,
		contractVersion: row.contract_version,
		storageVersion: row.storage_version,
		writerGeneration: row.writer_generation,
		writerSessionId: row.writer_session_id,
		leaseExpiresAt: row.lease_expires_at?.toISOString() ?? null,
		createdAt: row.created_at.toISOString(),
		updatedAt: row.updated_at.toISOString(),
		finalizedAt: row.finalized_at?.toISOString() ?? null,
		deliveredAt: row.delivered_at?.toISOString() ?? null,
		abandonedAt: row.abandoned_at?.toISOString() ?? null,
	}
}

function mapSession(row: {
	id: string
	attempt_id: string
	generation: number
	status: string
	opened_at: Date
	last_seen_at: Date
	lease_expires_at: Date
	closed_at: Date | null
	client_kind: string | null
	user_agent_hash: string | null
}): ActivitySession {
	return {
		id: row.id,
		attemptId: row.attempt_id,
		generation: row.generation,
		status: row.status as ActivitySession['status'],
		openedAt: row.opened_at.toISOString(),
		lastSeenAt: row.last_seen_at.toISOString(),
		leaseExpiresAt: row.lease_expires_at.toISOString(),
		closedAt: row.closed_at?.toISOString() ?? null,
		clientKind: row.client_kind,
		userAgentHash: row.user_agent_hash,
	}
}

function mapEvent(row: {
	event_id: string
	attempt_id: string
	session_id: string
	client_sequence: number
	server_sequence: number
	type: string
	schema_version: number
	resource_refs: Json
	correlation_id: string | null
	occurred_at_client: Date
	elapsed_monotonic_ms: number | null
	received_at_server: Date
	actor_role: string
	origin: string
	outcome: string | null
	phase_id: string | null
	payload: Json
	late: boolean
}): ActivityEvent {
	return {
		eventId: row.event_id,
		attemptId: row.attempt_id,
		sessionId: row.session_id,
		clientSequence: row.client_sequence,
		serverSequence: row.server_sequence,
		type: row.type as ActivityEvent['type'],
		schemaVersion: row.schema_version,
		resourceRefs: row.resource_refs as unknown as ActivityEvent['resourceRefs'],
		correlationId: row.correlation_id,
		occurredAtClient: row.occurred_at_client.toISOString(),
		elapsedMonotonicMs: row.elapsed_monotonic_ms,
		receivedAtServer: row.received_at_server.toISOString(),
		actorRole: row.actor_role as ActivityEvent['actorRole'],
		origin: row.origin as ActivityEvent['origin'],
		outcome: row.outcome as ActivityEvent['outcome'],
		phaseId: row.phase_id,
		payload: row.payload as unknown as ActivityEvent['payload'],
		late: row.late,
	}
}

type NoteRow = {
	id: string
	attempt_id: string
	scope_key: string
	title: string | null
	state: string
	current_revision: number
	created_at: Date
	updated_at: Date
	archived_at: Date | null
	revisions?: {
		id: string
		note_id: string
		revision: number
		text: string
		note_type: string
		resource_refs: Json
		author_role: string
		operation_id: string
		client_created_at: Date | null
		created_at_server: Date
		previous_revision: number | null
		context: Json
	}[]
}

function mapNote(row: NoteRow): ActivityNote {
	return {
		id: row.id,
		attemptId: row.attempt_id,
		scopeKey: row.scope_key,
		title: row.title,
		state: row.state as ActivityNote['state'],
		currentRevision: row.current_revision,
		createdAt: row.created_at.toISOString(),
		updatedAt: row.updated_at.toISOString(),
		archivedAt: row.archived_at?.toISOString() ?? null,
		revisions: (row.revisions ?? []).map((revision) => ({
			id: revision.id,
			noteId: revision.note_id,
			revision: revision.revision,
			text: revision.text,
			noteType: (revision.note_type ?? 'observation') as
				| 'observation'
				| 'action',
			resourceRefs:
				revision.resource_refs as unknown as ActivityNote['revisions'][number]['resourceRefs'],
			authorRole: revision.author_role as 'student',
			operationId: revision.operation_id,
			clientCreatedAt: revision.client_created_at?.toISOString() ?? null,
			createdAtServer: revision.created_at_server.toISOString(),
			previousRevision: revision.previous_revision,
			context: revision.context as unknown as Readonly<Record<string, unknown>>,
		})),
	}
}

function mapDraft(row: {
	id: string
	attempt_id: string
	scope_key: string
	text: string
	note_type: string
	resource_refs: Json
	version: number
	created_at: Date
	updated_at: Date
}): ActivityDraft {
	return {
		id: row.id,
		attemptId: row.attempt_id,
		scopeKey: row.scope_key,
		text: row.text,
		noteType: (row.note_type ?? 'observation') as 'observation' | 'action',
		resourceRefs: row.resource_refs as unknown as ActivityDraft['resourceRefs'],
		version: row.version,
		createdAt: row.created_at.toISOString(),
		updatedAt: row.updated_at.toISOString(),
	}
}

function mapDiagnosis(row: {
	id: string
	attempt_id: string
	kind: string
	revision: number
	text: string
	cited_refs: Json
	context: Json
	operation_id: string
	sealed_at_server: Date
	previous_diagnosis_id: string | null
}): ActivityDiagnosis {
	return {
		id: row.id,
		attemptId: row.attempt_id,
		kind: row.kind as ActivityDiagnosis['kind'],
		revision: row.revision,
		text: row.text,
		citedRefs: row.cited_refs as unknown as ActivityDiagnosis['citedRefs'],
		context: row.context as unknown as Readonly<Record<string, unknown>>,
		operationId: row.operation_id,
		sealedAtServer: row.sealed_at_server.toISOString(),
		previousDiagnosisId: row.previous_diagnosis_id,
	}
}

function mapDelivery(row: {
	id: string
	attempt_id: string
	delivered_at_server: Date
	snapshot_version: number
	snapshot: Json
	content_hash: string
	cutoff_server_sequence: number
	receipt: Json
	limites: Json
}): ActivityDelivery {
	return {
		id: row.id,
		attemptId: row.attempt_id,
		deliveredAtServer: row.delivered_at_server.toISOString(),
		snapshotVersion: row.snapshot_version,
		snapshot: row.snapshot as unknown as Readonly<Record<string, unknown>>,
		contentHash: row.content_hash,
		cutoffServerSequence: row.cutoff_server_sequence,
		receipt: row.receipt as unknown as Readonly<Record<string, unknown>>,
		limits: row.limites as unknown as Readonly<Record<string, unknown>>,
	}
}

function mapArtifact(row: {
	id: string
	attempt_id: string
	kind: string
	content_hash: string
	content: Json
	created_at: Date
}): ActivityArtifact {
	return {
		id: row.id,
		attemptId: row.attempt_id,
		kind: row.kind,
		contentHash: row.content_hash,
		content: row.content as unknown as Readonly<Record<string, unknown>>,
		createdAt: row.created_at.toISOString(),
	}
}

function mapOperation(row: {
	attempt_id: string
	operation_id: string
	kind: string
	request_hash: string
	result: Json
	created_at: Date
}): OperationReceipt {
	return {
		attemptId: row.attempt_id,
		operationId: row.operation_id,
		kind: row.kind,
		requestHash: row.request_hash,
		result: row.result as unknown as Readonly<Record<string, unknown>>,
		createdAt: row.created_at.toISOString(),
	}
}

function eventRow(
	event: ActivityEvent,
): Prisma.registro_eventoUncheckedCreateInput {
	return {
		event_id: event.eventId,
		attempt_id: event.attemptId,
		session_id: event.sessionId,
		client_sequence: event.clientSequence,
		type: event.type,
		schema_version: event.schemaVersion,
		resource_refs: json(event.resourceRefs),
		correlation_id: event.correlationId,
		occurred_at_client: new Date(event.occurredAtClient),
		elapsed_monotonic_ms: event.elapsedMonotonicMs,
		received_at_server: new Date(event.receivedAtServer),
		actor_role: event.actorRole,
		origin: event.origin,
		outcome: event.outcome,
		phase_id: event.phaseId,
		payload: json(event.payload),
		late: event.late,
	}
}

function operationRow(
	operation: OperationReceipt,
): Prisma.registro_operacionUncheckedCreateInput {
	return {
		id: randomUUID(),
		attempt_id: operation.attemptId,
		operation_id: operation.operationId,
		kind: operation.kind,
		request_hash: operation.requestHash,
		result: json(operation.result),
		created_at: new Date(operation.createdAt),
	}
}

export class PrismaRegistryRepository implements RegistryRepository {
	async findStudent(studentId: number): Promise<StudentInfo | null> {
		const row = await prisma.estudiante.findUnique({
			where: { id_estudiante: studentId },
		})
		if (!row) return null
		return {
			id: row.id_estudiante,
			codigoUnico: row.codigo_unico,
			nombre: [
				row.primernombre,
				row.segundo_nombre,
				row.primer_apellido,
				row.segundo_apellido,
			]
				.filter(Boolean)
				.join(' '),
		}
	}

	async listStudentCourses(studentId: number): Promise<readonly CourseInfo[]> {
		const rows = await prisma.matricula.findMany({
			where: { id_estudiante: studentId },
			include: { curso: true },
		})
		return rows.map((row) => ({
			id: row.curso.id_curso,
			nombre: row.curso.nombre,
			profesorId: row.curso.id_profesor,
		}))
	}

	async isStudentEnrolled(
		studentId: number,
		courseId: number,
	): Promise<boolean> {
		const row = await prisma.matricula.findFirst({
			where: { id_estudiante: studentId, id_curso: courseId },
			select: { id_matricula: true },
		})
		return Boolean(row)
	}

	async teacherHasCourse(
		teacherId: number,
		courseId: number,
	): Promise<boolean> {
		const row = await prisma.curso.findFirst({
			where: { id_curso: courseId, id_profesor: teacherId },
			select: { id_curso: true },
		})
		return Boolean(row)
	}

	async findLedgerAttempt(
		attemptId: string,
	): Promise<LedgerAttemptInfo | null> {
		const row = await prisma.intento_evidencia.findUnique({
			where: { id_intento: attemptId },
		})
		if (!row) return null
		const record = row.record as Record<string, unknown>
		if (record.caseEvidence) {
			const validation = validateAttemptRecord(record)
			if (!validation.ok)
				throw new ServiceError(
					'CASE_EVIDENCE_CORRUPT',
					500,
					validation.errors.join('; '),
				)
		}
		return {
			id: row.id_intento,
			actorPseudonym: row.actor_pseudonym,
			caseId: row.case_id,
			status: row.status,
			hasSealedDiagnosis: Boolean(record.diagnosis),
			delivered: row.status === 'delivered' || Boolean(record.delivery),
			record,
		}
	}

	async findScenarioRevision(
		slug: string,
		revisionId?: string,
	): Promise<ScenarioRevisionInfo | null> {
		const isUuid = Boolean(
			revisionId &&
				/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
					revisionId,
				),
		)
		const row = await prisma.revision_escenario.findFirst({
			where: {
				escenario: { slug },
				...(revisionId
					? isUuid
						? {
								OR: [
									{ id_revision_escenario: revisionId },
									{ content_hash: revisionId },
								],
							}
						: { content_hash: revisionId }
					: {}),
			},
			orderBy: { numero: 'desc' },
		})
		if (!row) return null
		return {
			id: row.id_revision_escenario,
			numero: row.numero,
			contentHash: row.content_hash,
			slug,
		}
	}

	async findProgress(progressId: number): Promise<ProgressInfo | null> {
		const row = await prisma.progreso.findUnique({
			where: { id_progreso: progressId },
		})
		if (!row) return null
		return {
			id: row.id_progreso,
			studentId: row.id_estudiante,
			slug: row.slug_escenario,
			revisionNumber: row.revision_escenario_numero,
		}
	}

	async findAttemptByCreationKey(
		studentId: number,
		creationKey: string,
	): Promise<ActivityAttempt | null> {
		const row = await prisma.registro_intento.findUnique({
			where: {
				id_estudiante_creation_key: {
					id_estudiante: studentId,
					creation_key: creationKey,
				},
			},
		})
		return row ? mapAttempt(row) : null
	}

	async findAttemptByLedgerAttempt(
		ledgerAttemptId: string,
	): Promise<ActivityAttempt | null> {
		const row = await prisma.registro_intento.findUnique({
			where: { id_intento_ledger: ledgerAttemptId },
		})
		return row ? mapAttempt(row) : null
	}

	async createAttempt(input: ActivityAttempt): Promise<ActivityAttempt> {
		try {
			const row = await prisma.registro_intento.create({
				data: {
					id: input.id,
					id_estudiante: input.studentId,
					id_curso: input.courseId,
					slug_escenario: input.scenarioSlug,
					id_revision_escenario: input.scenarioRevisionId,
					revision_escenario_numero: input.revisionNumber,
					content_hash_escenario: input.scenarioContentHash,
					case_id: input.caseId,
					id_intento_ledger: input.ledgerAttemptId,
					id_progreso: input.progressId,
					modalidad: input.modality,
					estado: input.status,
					previous_attempt_id: input.previousAttemptId,
					creation_key: input.creationKey,
					app_version: input.appVersion,
					instrumentation_version: input.instrumentationVersion,
					contract_version: input.contractVersion,
					storage_version: input.storageVersion,
					writer_generation: input.writerGeneration,
					writer_session_id: input.writerSessionId,
					lease_expires_at: input.leaseExpiresAt
						? new Date(input.leaseExpiresAt)
						: null,
					created_at: new Date(input.createdAt),
					updated_at: new Date(input.updatedAt),
					finalized_at: input.finalizedAt ? new Date(input.finalizedAt) : null,
					delivered_at: input.deliveredAt ? new Date(input.deliveredAt) : null,
					abandoned_at: input.abandonedAt ? new Date(input.abandonedAt) : null,
				},
			})
			return mapAttempt(row)
		} catch (error) {
			if (isUnique(error)) {
				const existing = await this.findAttemptByCreationKey(
					input.studentId,
					input.creationKey,
				)
				if (existing) return existing
			}
			throw error
		}
	}

	async getAttempt(attemptId: string): Promise<ActivityAttempt | null> {
		const row = await prisma.registro_intento.findUnique({
			where: { id: attemptId },
		})
		return row ? mapAttempt(row) : null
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
		const updated = await prisma.registro_intento.updateMany({
			where: {
				id: attemptId,
				...(options.expectedGeneration !== undefined
					? { writer_generation: options.expectedGeneration }
					: {}),
			},
			data: {
				...(patch.status !== undefined ? { estado: patch.status } : {}),
				...(patch.writerGeneration !== undefined
					? { writer_generation: patch.writerGeneration }
					: {}),
				...(patch.writerSessionId !== undefined
					? { writer_session_id: patch.writerSessionId }
					: {}),
				...(patch.leaseExpiresAt !== undefined
					? {
							lease_expires_at: patch.leaseExpiresAt
								? new Date(patch.leaseExpiresAt)
								: null,
						}
					: {}),
				...(patch.finalizedAt !== undefined
					? {
							finalized_at: patch.finalizedAt
								? new Date(patch.finalizedAt)
								: null,
						}
					: {}),
				...(patch.deliveredAt !== undefined
					? {
							delivered_at: patch.deliveredAt
								? new Date(patch.deliveredAt)
								: null,
						}
					: {}),
				...(patch.abandonedAt !== undefined
					? {
							abandoned_at: patch.abandonedAt
								? new Date(patch.abandonedAt)
								: null,
						}
					: {}),
			},
		})
		if (updated.count === 0) {
			throw new ServiceError('VERSION_CONFLICT', 409)
		}
		const row = await prisma.registro_intento.findUnique({
			where: { id: attemptId },
		})
		if (!row) throw new ServiceError('NOT_FOUND', 404)
		return mapAttempt(row)
	}

	async linkLedgerAttempt(
		attemptId: string,
		ledgerAttemptId: string,
	): Promise<ActivityAttempt> {
		try {
			const row = await prisma.registro_intento.update({
				where: { id: attemptId },
				data: { id_intento_ledger: ledgerAttemptId },
			})
			return mapAttempt(row)
		} catch (error) {
			if (isUnique(error)) {
				throw new ServiceError('LEDGER_ALREADY_LINKED', 409)
			}
			throw error
		}
	}

	async listAttemptsForStudent(
		studentId: number,
	): Promise<readonly ActivityAttempt[]> {
		const rows = await prisma.registro_intento.findMany({
			where: { id_estudiante: studentId },
			orderBy: { created_at: 'desc' },
		})
		return rows.map(mapAttempt)
	}

	async listAttemptsForTeacherStudent(
		teacherId: number,
		studentId: number,
	): Promise<readonly ActivityAttempt[]> {
		const courses = await prisma.curso.findMany({
			where: { id_profesor: teacherId },
			select: { id_curso: true },
		})
		if (courses.length === 0) return []
		const rows = await prisma.registro_intento.findMany({
			where: {
				id_estudiante: studentId,
				id_curso: { in: courses.map((course) => course.id_curso) },
			},
			orderBy: { created_at: 'desc' },
		})
		return rows.map(mapAttempt)
	}

	async createSession(session: ActivitySession): Promise<ActivitySession> {
		const row = await prisma.registro_sesion_uso.create({
			data: {
				id: session.id,
				attempt_id: session.attemptId,
				generation: session.generation,
				status: session.status,
				opened_at: new Date(session.openedAt),
				last_seen_at: new Date(session.lastSeenAt),
				lease_expires_at: new Date(session.leaseExpiresAt),
				closed_at: session.closedAt ? new Date(session.closedAt) : null,
				client_kind: session.clientKind,
				user_agent_hash: session.userAgentHash,
			},
		})
		return mapSession(row)
	}

	async getSession(sessionId: string): Promise<ActivitySession | null> {
		const row = await prisma.registro_sesion_uso.findUnique({
			where: { id: sessionId },
		})
		return row ? mapSession(row) : null
	}

	async maxClientSequence(sessionId: string): Promise<number> {
		const result = await prisma.registro_evento.aggregate({
			where: {
				session_id: sessionId,
				client_sequence: { lt: SERVER_EVENT_SEQUENCE_BASE },
			},
			_max: { client_sequence: true },
		})
		return result._max.client_sequence ?? 0
	}

	async getLatestSession(attemptId: string): Promise<ActivitySession | null> {
		const row = await prisma.registro_sesion_uso.findFirst({
			where: { attempt_id: attemptId },
			orderBy: { generation: 'desc' },
		})
		return row ? mapSession(row) : null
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
		const row = await prisma.registro_sesion_uso.update({
			where: { id: sessionId },
			data: {
				...(patch.status !== undefined ? { status: patch.status } : {}),
				...(patch.lastSeenAt !== undefined
					? { last_seen_at: new Date(patch.lastSeenAt) }
					: {}),
				...(patch.leaseExpiresAt !== undefined
					? { lease_expires_at: new Date(patch.leaseExpiresAt) }
					: {}),
				...(patch.closedAt !== undefined
					? {
							closed_at: patch.closedAt ? new Date(patch.closedAt) : null,
						}
					: {}),
			},
		})
		return mapSession(row)
	}

	async claimWriter(input: {
		readonly attemptId: string
		readonly session: ActivitySession
		readonly event: ActivityEvent
		readonly leaseExpiresAt: string
		readonly nextStatus: 'active'
		readonly force?: boolean
	}): Promise<ActivityAttempt> {
		return prisma.$transaction(async (tx) => {
			const current = await tx.registro_intento.findUnique({
				where: { id: input.attemptId },
			})
			if (!current) throw new ServiceError('NOT_FOUND', 404)
			if (current.estado === 'delivered' || current.estado === 'abandoned') {
				throw new ServiceError('ATTEMPT_CLOSED', 409)
			}
			if (
				!input.force &&
				current.writer_session_id &&
				current.writer_session_id !== input.session.id &&
				current.lease_expires_at &&
				current.lease_expires_at.getTime() > Date.now()
			) {
				throw new ServiceError('WRITER_CONFLICT', 409, 'WRITER_CONFLICT', {
					activeSessionId: current.writer_session_id,
					leaseExpiresAt: current.lease_expires_at.toISOString(),
				})
			}
			const updated = await tx.registro_intento.update({
				where: { id: input.attemptId },
				data: {
					writer_generation: input.session.generation,
					writer_session_id: input.session.id,
					lease_expires_at: new Date(input.leaseExpiresAt),
					estado: input.nextStatus,
				},
			})
			await tx.registro_sesion_uso.create({
				data: {
					id: input.session.id,
					attempt_id: input.session.attemptId,
					generation: input.session.generation,
					status: 'active',
					opened_at: new Date(input.session.openedAt),
					last_seen_at: new Date(input.session.lastSeenAt),
					lease_expires_at: new Date(input.session.leaseExpiresAt),
					client_kind: input.session.clientKind,
					user_agent_hash: input.session.userAgentHash,
				},
			})
			await tx.registro_evento.create({ data: eventRow(input.event) })
			return mapAttempt(updated)
		})
	}

	async heartbeatWriter(input: {
		readonly attemptId: string
		readonly sessionId: string
		readonly generation: number
		readonly leaseExpiresAt: string
	}): Promise<ActivityAttempt | null> {
		return prisma.$transaction(async (tx) => {
			const updated = await tx.registro_intento.updateMany({
				where: {
					id: input.attemptId,
					writer_session_id: input.sessionId,
					writer_generation: input.generation,
					estado: { notIn: ['delivered', 'abandoned'] },
				},
				data: { lease_expires_at: new Date(input.leaseExpiresAt) },
			})
			if (updated.count === 0) return null
			await tx.registro_sesion_uso.update({
				where: { id: input.sessionId },
				data: {
					last_seen_at: new Date(),
					lease_expires_at: new Date(input.leaseExpiresAt),
				},
			})
			const row = await tx.registro_intento.findUnique({
				where: { id: input.attemptId },
			})
			return row ? mapAttempt(row) : null
		})
	}

	async releaseWriter(input: {
		readonly attemptId: string
		readonly sessionId: string
		readonly generation: number
		readonly closedAt: string
		readonly nextStatus: 'paused' | 'finalizing'
		readonly event: ActivityEvent
	}): Promise<ActivityAttempt | null> {
		return prisma.$transaction(async (tx) => {
			const updated = await tx.registro_intento.updateMany({
				where: {
					id: input.attemptId,
					writer_session_id: input.sessionId,
					writer_generation: input.generation,
				},
				data: {
					writer_session_id: null,
					lease_expires_at: null,
					estado: input.nextStatus,
				},
			})
			if (updated.count === 0) return null
			await tx.registro_sesion_uso.update({
				where: { id: input.sessionId },
				data: { status: 'closed', closed_at: new Date(input.closedAt) },
			})
			await tx.registro_evento.create({ data: eventRow(input.event) })
			const row = await tx.registro_intento.findUnique({
				where: { id: input.attemptId },
			})
			return row ? mapAttempt(row) : null
		})
	}

	async appendEvents(
		events: readonly ActivityEvent[],
	): Promise<readonly ActivityEvent[]> {
		return prisma.$transaction(async (tx) => {
			const saved: ActivityEvent[] = []
			for (const event of events) {
				try {
					const row = await tx.registro_evento.create({
						data: eventRow(event),
					})
					saved.push(mapEvent(row))
				} catch (error) {
					if (isUnique(error)) {
						throw new ServiceError('EVENT_CONFLICT', 409)
					}
					throw error
				}
			}
			return saved
		})
	}

	async findEventsByIds(
		eventIds: readonly string[],
	): Promise<readonly ActivityEvent[]> {
		if (eventIds.length === 0) return []
		const rows = await prisma.registro_evento.findMany({
			where: { event_id: { in: [...eventIds] } },
		})
		return rows.map(mapEvent)
	}

	async listEvents(
		attemptId: string,
		afterSequence: number,
		limit: number,
	): Promise<EventPage> {
		const rows = await prisma.registro_evento.findMany({
			where: { attempt_id: attemptId, server_sequence: { gt: afterSequence } },
			orderBy: { server_sequence: 'asc' },
			take: limit + 1,
		})
		const hasMore = rows.length > limit
		const page = hasMore ? rows.slice(0, limit) : rows
		return {
			events: page.map(mapEvent),
			nextCursor: hasMore ? (page.at(-1)?.server_sequence ?? null) : null,
		}
	}

	async maxEventSequence(attemptId: number | string): Promise<number> {
		const result = await prisma.registro_evento.aggregate({
			where: { attempt_id: String(attemptId) },
			_max: { server_sequence: true },
		})
		return result._max.server_sequence ?? 0
	}

	async saveNote(input: NoteSaveInput): Promise<ActivityNote> {
		try {
			return await prisma.$transaction(async (tx) => {
				if (input.expectedRevision === null) {
					await tx.registro_nota.create({
						data: {
							id: input.note.id,
							attempt_id: input.note.attemptId,
							scope_key: input.note.scopeKey,
							title: input.note.title,
							state: input.note.state,
							current_revision: input.note.currentRevision,
							created_at: new Date(input.note.createdAt),
							updated_at: new Date(input.note.updatedAt),
						},
					})
				} else {
					const updated = await tx.registro_nota.updateMany({
						where: {
							id: input.note.id,
							attempt_id: input.note.attemptId,
							current_revision: input.expectedRevision,
						},
						data: {
							title: input.note.title,
							current_revision: input.note.currentRevision,
							updated_at: new Date(input.note.updatedAt),
						},
					})
					if (updated.count === 0) {
						throw new ServiceError('VERSION_CONFLICT', 409)
					}
				}
				await tx.registro_nota_revision.create({
					data: {
						id: input.revision.id,
						note_id: input.revision.noteId,
						attempt_id: input.note.attemptId,
						revision: input.revision.revision,
						text: input.revision.text,
						note_type: input.revision.noteType,
						resource_refs: json(input.revision.resourceRefs),
						author_role: input.revision.authorRole,
						operation_id: input.revision.operationId,
						client_created_at: input.revision.clientCreatedAt
							? new Date(input.revision.clientCreatedAt)
							: null,
						created_at_server: new Date(input.revision.createdAtServer),
						previous_revision: input.revision.previousRevision,
						context: json(input.revision.context),
					},
				})
				await tx.registro_evento.create({ data: eventRow(input.event) })
				await tx.registro_operacion.create({
					data: operationRow(input.operation),
				})
				const row = await tx.registro_nota.findUnique({
					where: { id: input.note.id },
					include: { revisions: { orderBy: { revision: 'asc' } } },
				})
				if (!row) throw new ServiceError('NOT_FOUND', 404)
				return mapNote(row)
			})
		} catch (error) {
			if (isUnique(error)) {
				const existing = await this.getOperation(
					input.operation.attemptId,
					input.operation.operationId,
				)
				if (existing) {
					const note = await this.getNote(input.note.id)
					if (note) return note
				}
				throw new ServiceError('VERSION_CONFLICT', 409)
			}
			throw error
		}
	}

	async listNotes(
		attemptId: string,
		includeArchived: boolean,
	): Promise<readonly ActivityNote[]> {
		const rows = await prisma.registro_nota.findMany({
			where: {
				attempt_id: attemptId,
				...(includeArchived ? {} : { state: 'active' }),
			},
			include: { revisions: { orderBy: { revision: 'asc' } } },
			orderBy: { updated_at: 'desc' },
		})
		return rows.map(mapNote)
	}

	async getNote(noteId: string): Promise<ActivityNote | null> {
		const row = await prisma.registro_nota.findUnique({
			where: { id: noteId },
			include: { revisions: { orderBy: { revision: 'asc' } } },
		})
		return row ? mapNote(row) : null
	}

	async setNoteState(
		noteId: string,
		state: 'active' | 'archived',
		event: ActivityEvent,
		operation: OperationReceipt,
		expectedRevision: number,
	): Promise<ActivityNote> {
		return prisma.$transaction(async (tx) => {
			const updated = await tx.registro_nota.updateMany({
				where: { id: noteId, current_revision: expectedRevision },
				data: {
					state,
					archived_at: state === 'archived' ? new Date() : null,
				},
			})
			if (updated.count === 0) {
				throw new ServiceError('VERSION_CONFLICT', 409)
			}
			await tx.registro_evento.create({ data: eventRow(event) })
			await tx.registro_operacion.create({ data: operationRow(operation) })
			const row = await tx.registro_nota.findUnique({
				where: { id: noteId },
				include: { revisions: { orderBy: { revision: 'asc' } } },
			})
			if (!row) throw new ServiceError('NOT_FOUND', 404)
			return mapNote(row)
		})
	}

	async upsertDraft(draft: ActivityDraft): Promise<ActivityDraft> {
		const row = await prisma.registro_borrador.upsert({
			where: {
				attempt_id_scope_key: {
					attempt_id: draft.attemptId,
					scope_key: draft.scopeKey,
				},
			},
			create: {
				id: draft.id,
				attempt_id: draft.attemptId,
				scope_key: draft.scopeKey,
				text: draft.text,
				note_type: draft.noteType,
				resource_refs: json(draft.resourceRefs),
				version: 1,
			},
			update: {
				text: draft.text,
				note_type: draft.noteType,
				resource_refs: json(draft.resourceRefs),
				version: { increment: 1 },
			},
		})
		return mapDraft(row)
	}

	async listDrafts(attemptId: string): Promise<readonly ActivityDraft[]> {
		const rows = await prisma.registro_borrador.findMany({
			where: { attempt_id: attemptId },
			orderBy: { updated_at: 'desc' },
		})
		return rows.map(mapDraft)
	}

	async deleteDraft(attemptId: string, scopeKey: string): Promise<void> {
		await prisma.registro_borrador.deleteMany({
			where: { attempt_id: attemptId, scope_key: scopeKey },
		})
	}

	async saveDiagnosis(input: DiagnosisSaveInput): Promise<ActivityDiagnosis> {
		return prisma.$transaction(async (tx) => {
			const row = await tx.registro_diagnostico.create({
				data: {
					id: input.diagnosis.id,
					attempt_id: input.diagnosis.attemptId,
					kind: input.diagnosis.kind,
					revision: input.diagnosis.revision,
					text: input.diagnosis.text,
					cited_refs: json(input.diagnosis.citedRefs),
					context: json(input.diagnosis.context),
					operation_id: input.diagnosis.operationId,
					sealed_at_server: new Date(input.diagnosis.sealedAtServer),
					previous_diagnosis_id: input.diagnosis.previousDiagnosisId,
				},
			})
			await tx.registro_evento.create({ data: eventRow(input.event) })
			await tx.registro_operacion.create({
				data: operationRow(input.operation),
			})
			return mapDiagnosis(row)
		})
	}

	async listDiagnosis(
		attemptId: string,
	): Promise<readonly ActivityDiagnosis[]> {
		const rows = await prisma.registro_diagnostico.findMany({
			where: { attempt_id: attemptId },
			orderBy: { sealed_at_server: 'asc' },
		})
		return rows.map(mapDiagnosis)
	}

	async getOperation(
		attemptId: string,
		operationId: string,
	): Promise<OperationReceipt | null> {
		const row = await prisma.registro_operacion.findUnique({
			where: {
				attempt_id_operation_id: {
					attempt_id: attemptId,
					operation_id: operationId,
				},
			},
		})
		return row ? mapOperation(row) : null
	}

	async recordOperation(
		operation: OperationReceipt,
	): Promise<OperationReceipt> {
		try {
			const row = await prisma.registro_operacion.create({
				data: operationRow(operation),
			})
			return mapOperation(row)
		} catch (error) {
			if (isUnique(error)) {
				const existing = await this.getOperation(
					operation.attemptId,
					operation.operationId,
				)
				if (existing) return existing
			}
			throw error
		}
	}

	async getDelivery(attemptId: string): Promise<ActivityDelivery | null> {
		const row = await prisma.registro_entrega.findUnique({
			where: { attempt_id: attemptId },
		})
		return row ? mapDelivery(row) : null
	}

	async saveDelivery(input: DeliverySaveInput): Promise<ActivityDelivery> {
		try {
			return await prisma.$transaction(async (tx) => {
				const row = await tx.registro_entrega.create({
					data: {
						id: input.delivery.id,
						attempt_id: input.delivery.attemptId,
						delivered_at_server: new Date(input.delivery.deliveredAtServer),
						snapshot_version: input.delivery.snapshotVersion,
						snapshot: json(input.delivery.snapshot),
						content_hash: input.delivery.contentHash,
						cutoff_server_sequence: input.delivery.cutoffServerSequence,
						receipt: json(input.delivery.receipt),
						limites: json(input.delivery.limits),
					},
				})
				await tx.registro_intento.update({
					where: { id: input.delivery.attemptId },
					data: {
						estado: 'delivered',
						delivered_at: new Date(input.delivery.deliveredAtServer),
						finalized_at: new Date(input.delivery.deliveredAtServer),
						writer_session_id: null,
						lease_expires_at: null,
					},
				})
				await tx.registro_sesion_uso.updateMany({
					where: {
						attempt_id: input.delivery.attemptId,
						status: 'active',
					},
					data: { status: 'closed', closed_at: new Date() },
				})
				await tx.registro_borrador.deleteMany({
					where: { attempt_id: input.delivery.attemptId },
				})
				await tx.registro_evento.create({ data: eventRow(input.event) })
				await tx.registro_operacion.create({
					data: operationRow(input.operation),
				})
				return mapDelivery(row)
			})
		} catch (error) {
			if (isUnique(error)) {
				const existing = await this.getDelivery(input.delivery.attemptId)
				if (existing) return existing
			}
			throw error
		}
	}

	async createArtifact(artifact: ActivityArtifact): Promise<ActivityArtifact> {
		const row = await prisma.registro_artefacto.create({
			data: {
				id: artifact.id,
				attempt_id: artifact.attemptId,
				kind: artifact.kind,
				content_hash: artifact.contentHash,
				content: json(artifact.content),
				created_at: new Date(artifact.createdAt),
			},
		})
		return mapArtifact(row)
	}

	async listArtifacts(attemptId: string): Promise<readonly ActivityArtifact[]> {
		const rows = await prisma.registro_artefacto.findMany({
			where: { attempt_id: attemptId },
			orderBy: { created_at: 'asc' },
		})
		return rows.map(mapArtifact)
	}

	async recordExport(input: ExportAuditInput): Promise<void> {
		await prisma.registro_exportacion.create({
			data: {
				id: input.id,
				attempt_id: input.attemptId,
				id_profesor: input.teacherId,
				export_kind: input.exportKind,
				generated_at: new Date(input.generatedAt),
				cutoff: json(input.cutoff),
				content_hash: input.contentHash,
			},
		})
	}
}
