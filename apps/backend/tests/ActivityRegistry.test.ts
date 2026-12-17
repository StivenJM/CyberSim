import {
	ACTIVITY_SCHEMA_VERSION,
	validateActivityExportDocument,
} from '@cybersim/scenario-contract'
import { describe, expect, it } from 'vitest'

import { ActivityRegistryService } from '../src/activity-registry/application/ActivityRegistryService.js'
import { attemptPseudonym } from '../src/attempt/domain/pseudonym.js'
import { InMemoryRegistryRepository } from './helpers/InMemoryRegistryRepository.js'

const scenarioRevisionId = `sha256:${'a'.repeat(64)}`

function setup(options: { courses?: number; ledgerDelivered?: boolean } = {}) {
	const repo = new InMemoryRegistryRepository()
	repo.addStudent(
		{ id: 1, codigoUnico: 1001, nombre: 'Ana Estudiante' },
		options.courses === 2
			? [
					{ id: 10, nombre: 'Curso A', profesorId: 7 },
					{ id: 11, nombre: 'Curso B', profesorId: 8 },
				]
			: [{ id: 10, nombre: 'Curso A', profesorId: 7 }],
	)
	repo.addRevision({
		id: 'rev-1',
		numero: 3,
		contentHash: scenarioRevisionId,
		slug: 'andinapay-clave-expuesta',
	})
	repo.addLedger({
		id: 'ledger-1',
		actorPseudonym: attemptPseudonym(1),
		caseId: 'cwe-321-andinapay',
		status: options.ledgerDelivered ? 'delivered' : 'in-progress',
		hasSealedDiagnosis: false,
		delivered: options.ledgerDelivered ?? false,
		record: { attemptId: 'ledger-1', status: 'in-progress' },
	})
	let now = Date.parse('2026-11-27T10:00:00.000Z')
	const service = new ActivityRegistryService(repo, () => new Date(now))
	return {
		repo,
		service,
		advance: (ms: number) => {
			now += ms
		},
		now: () => new Date(now),
	}
}

function createInput(overrides: Record<string, unknown> = {}) {
	return {
		creationKey: 'student-1:andinapay:course-10',
		scenarioSlug: 'andinapay-clave-expuesta',
		scenarioRevisionId: 'rev-1',
		scenarioContentHash: scenarioRevisionId,
		caseId: 'cwe-321-andinapay',
		caseLedgerAttemptId: 'ledger-1',
		courseId: 10,
		modality: 'evaluation' as const,
		appVersion: '5.0.0',
		instrumentationVersion: 'activity-instrumentation-1',
		storageVersion: 1,
		...overrides,
	}
}

function event(overrides: Record<string, unknown> = {}) {
	return {
		eventId: 'evt-1',
		sessionId: 'session-1',
		clientSequence: 0,
		type: 'material.shown',
		schemaVersion: ACTIVITY_SCHEMA_VERSION,
		resourceRefs: [
			{
				resourceId: 'mail/incident-1',
				resourceKind: 'mail',
				scenarioRevisionId,
				label: 'Aviso de soporte',
			},
		],
		occurredAtClient: '2026-11-27T10:00:01.000Z',
		origin: 'client-observation',
		outcome: 'success',
		payload: { materialId: 'mail/incident-1', revision: 'v1' },
		...overrides,
	}
}

async function prepared() {
	const context = setup()
	const created = await context.service.createOrResume(1, createInput(), 1)
	const opened = await context.service.openSession(1, created.attempt.id, {
		sessionId: 'session-1',
	})
	return { ...context, attemptId: created.attempt.id, opened }
}

describe('ActivityRegistryService', () => {
	it('mirrors an explicitly empty diagnosis only when the linked ledger confirms it', async () => {
		const { service, repo, attemptId } = await prepared()
		const input = {
			operationId: 'empty-diagnosis',
			kind: 'initial' as const,
			text: '',
			citedRefs: [],
			context: { omitNotes: true },
			session: { sessionId: 'session-1', generation: 1 },
		}
		await expect(
			service.saveDiagnosis(1, attemptId, input),
		).rejects.toMatchObject({ code: 'DIAGNOSIS_REQUIRED' })
		repo.addLedger({
			id: 'ledger-1',
			actorPseudonym: attemptPseudonym(1),
			caseId: 'cwe-321-andinapay',
			status: 'in-progress',
			hasSealedDiagnosis: true,
			delivered: false,
			record: { diagnosis: { claim: '', withoutNotes: true } },
		})
		const saved = await service.saveDiagnosis(1, attemptId, input)
		expect(saved.text).toBe('')
		expect(saved.context).toEqual({ omitNotes: true })
		expect((await service.listDiagnosis(1, attemptId))[0].id).toBe(saved.id)
	})
	it('creates idempotently and never trusts a client owner', async () => {
		const { service } = setup()
		const first = await service.createOrResume(1, createInput(), 1)
		const second = await service.createOrResume(1, createInput(), 1)
		expect(first.replayed).toBe(false)
		expect(second.replayed).toBe(true)
		expect(second.attempt.id).toBe(first.attempt.id)
		expect(first.attempt.studentId).toBe(1)
		expect(first.attempt.courseId).toBe(10)
	})

	it('requires a course selection for multiple enrolments', async () => {
		const { service } = setup({ courses: 2 })
		await expect(
			service.createOrResume(1, createInput({ courseId: undefined }), 1),
		).rejects.toMatchObject({ code: 'COURSE_SELECTION_REQUIRED' })
		const chosen = await service.createOrResume(
			1,
			createInput({ courseId: 11, creationKey: 'k2' }),
			1,
		)
		expect(chosen.attempt.courseId).toBe(11)
	})

	it('requires a course for an evaluation but allows a personal practice', async () => {
		const repo = setup()
		repo.repo.addStudent({ id: 2, codigoUnico: 2, nombre: 'Sin curso' }, [])
		await expect(
			repo.service.createOrResume(
				2,
				createInput({
					courseId: undefined,
					creationKey: 'k3',
					caseLedgerAttemptId: undefined,
				}),
				2,
			),
		).rejects.toMatchObject({ code: 'COURSE_REQUIRED_FOR_EVALUATION' })
		const practice = await repo.service.createOrResume(
			2,
			createInput({
				courseId: undefined,
				creationKey: 'k4',
				modality: 'practice',
				caseLedgerAttemptId: undefined,
			}),
			2,
		)
		expect(practice.attempt.modality).toBe('practice')
		expect(practice.attempt.courseId).toBeNull()
		expect(practice.attempt.id).toBeTruthy()
	})

	it('rejects a ledger attempt owned by another pseudonym', async () => {
		const context = setup()
		context.repo.addLedger({
			id: 'ledger-other',
			actorPseudonym: attemptPseudonym(99),
			caseId: 'cwe-321-andinapay',
			status: 'in-progress',
			hasSealedDiagnosis: false,
			delivered: false,
			record: {},
		})
		await expect(
			context.service.createOrResume(
				1,
				createInput({
					caseLedgerAttemptId: 'ledger-other',
					creationKey: 'other-ledger',
				}),
				1,
			),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	it('links a ledger owned by the auth account even when its id differs from the student id', async () => {
		const context = setup()
		context.repo.addLedger({
			id: 'ledger-auth',
			actorPseudonym: attemptPseudonym(2),
			caseId: 'cwe-321-andinapay',
			status: 'in-progress',
			hasSealedDiagnosis: false,
			delivered: false,
			record: {},
		})
		const created = await context.service.createOrResume(
			1,
			createInput({
				caseLedgerAttemptId: 'ledger-auth',
				creationKey: 'auth-ledger',
			}),
			2,
		)
		expect(created.attempt.ledgerAttemptId).toBe('ledger-auth')
	})

	it('enforces a single writer and fences a superseded session', async () => {
		const { service, attemptId, advance } = await prepared()
		await expect(
			service.openSession(1, attemptId, { sessionId: 'session-2' }),
		).rejects.toMatchObject({ code: 'WRITER_CONFLICT' })
		const closed = await service.closeSession(1, attemptId, {
			sessionId: 'session-1',
			generation: 1,
		})
		expect(closed.status).toBe('paused')
		advance(1_000)
		const reopened = await service.openSession(1, attemptId, {
			sessionId: 'session-2',
		})
		expect(reopened.session.generation).toBe(2)
		await expect(
			service.heartbeat(1, attemptId, {
				sessionId: 'session-1',
				generation: 1,
			}),
		).rejects.toMatchObject({ code: 'STALE_WRITER_SESSION' })
	})

	it('reports the last client sequence when the writer session is reopened', async () => {
		const { service, attemptId } = await prepared()
		await service.appendEvents(1, attemptId, {
			sessionId: 'session-1',
			generation: 1,
			events: [event({ eventId: 'evt-seq', clientSequence: 9 })],
		})
		const reopened = await service.openSession(1, attemptId, {
			sessionId: 'session-1',
		})
		expect(reopened.session.id).toBe('session-1')
		expect(reopened.lastClientSequence).toBe(9)
	})

	it('accepts valid events, rejects server-derived ones and dedupes by id', async () => {
		const { service, attemptId } = await prepared()
		const first = await service.appendEvents(1, attemptId, {
			sessionId: 'session-1',
			generation: 1,
			events: [
				event(),
				event({
					eventId: 'evt-2',
					clientSequence: 1,
					type: 'note.saved',
					payload: { noteId: 'x', revision: 1 },
				}),
			],
		})
		expect(first.accepted).toEqual(['evt-1'])
		expect(first.rejected).toHaveLength(1)
		const replay = await service.appendEvents(1, attemptId, {
			sessionId: 'session-1',
			generation: 1,
			events: [event()],
		})
		expect(replay.accepted).toEqual(['evt-1'])
		const conflict = await service.appendEvents(1, attemptId, {
			sessionId: 'session-1',
			generation: 1,
			events: [event({ payload: { materialId: 'other' } })],
		})
		expect(conflict.rejected[0].errors[0]).toContain('different content')
	})

	it('acknowledges an unchanged event re-stamped after a lost response without rewriting it', async () => {
		const { service, repo, attemptId, advance } = await prepared()
		const original = event({ clientSequence: 2 })
		await service.appendEvents(1, attemptId, {
			sessionId: 'session-1',
			generation: 1,
			events: [original],
		})
		const stored = await repo.findEventsByIds(['evt-1'])
		const sameSession = await service.appendEvents(1, attemptId, {
			sessionId: 'session-1',
			generation: 1,
			events: [{ ...original, clientSequence: 3 }],
		})
		expect(sameSession).toMatchObject({ accepted: ['evt-1'], rejected: [] })
		advance(3 * 86_400_000)
		const { session } = await service.openSession(1, attemptId, {
			sessionId: 'returned-days-later',
		})
		const newSession = await service.appendEvents(1, attemptId, {
			sessionId: session.id,
			generation: session.generation,
			events: [{ ...original, sessionId: session.id, clientSequence: 1 }],
		})
		expect(newSession).toMatchObject({
			accepted: ['evt-1'],
			rejected: [],
			late: false,
		})
		expect(await repo.findEventsByIds(['evt-1'])).toEqual(stored)
	})

	it('does not acknowledge an event ID owned by another attempt', async () => {
		const { service, repo, attemptId } = await prepared()
		await service.appendEvents(1, attemptId, {
			sessionId: 'session-1',
			generation: 1,
			events: [event()],
		})
		const stored = await repo.findEventsByIds(['evt-1'])
		const next = await service.createOrResume(
			1,
			createInput({
				creationKey: 'other-practice',
				modality: 'practice',
				caseLedgerAttemptId: undefined,
				courseId: undefined,
			}),
			1,
		)
		const { session } = await service.openSession(1, next.attempt.id, {
			sessionId: 'different-attempt',
		})
		const replay = await service.appendEvents(1, next.attempt.id, {
			sessionId: session.id,
			generation: session.generation,
			events: [event({ sessionId: session.id })],
		})
		expect(replay.accepted).toEqual([])
		expect(replay.rejected[0].errors).toEqual([
			'eventId: reused with different content',
		])
		expect(await repo.findEventsByIds(['evt-1'])).toEqual(stored)
	})

	it('renews the same writer when reopening an attempt after days away', async () => {
		const { service, attemptId, advance, now } = await prepared()
		advance(3 * 86_400_000)
		const reopened = await service.openSession(1, attemptId, {
			sessionId: 'session-1',
		})
		expect(reopened.session.id).toBe('session-1')
		expect(Date.parse(reopened.session.leaseExpiresAt)).toBeGreaterThan(
			now().getTime(),
		)
		const result = await service.appendEvents(1, attemptId, {
			sessionId: 'session-1',
			generation: reopened.session.generation,
			events: [event()],
		})
		expect(result).toMatchObject({
			accepted: ['evt-1'],
			rejected: [],
			late: false,
		})
	})

	it('identifies the existing same-scenario attempt when the browser defaults to the wrong modality', async () => {
		const { service } = setup()
		const input = createInput({
			modality: 'practice',
			caseLedgerAttemptId: undefined,
			courseId: undefined,
		})
		const first = await service.createOrResume(1, input, 1)
		await expect(
			service.createOrResume(1, { ...input, modality: 'evaluation' }, 1),
		).rejects.toMatchObject({
			code: 'CREATION_CONFLICT',
			status: 409,
			details: { existingAttemptId: first.attempt.id },
		})
		await expect(
			service.createOrResume(
				1,
				{ ...input, scenarioSlug: 'unrelated-case' },
				1,
			),
		).rejects.toMatchObject({
			code: 'CREATION_CONFLICT',
			status: 409,
			details: undefined,
		})
		expect(await service.getForStudent(1, first.attempt.id)).toMatchObject({
			modality: 'practice',
		})
	})

	it('saves notes, appends immutable revisions and survives double clicks', async () => {
		const { service, attemptId } = await prepared()
		const note = await service.saveNote(1, attemptId, {
			operationId: 'op-note-1',
			scopeKey: 'resource:mail/incident-1',
			text: 'Veo una clave retirada en el historial.',
			resourceRefs: [
				{
					resourceId: 'mail/incident-1',
					resourceKind: 'mail',
					scenarioRevisionId,
					label: 'Aviso',
				},
			],
			session: { sessionId: 'session-1', generation: 1 },
		})
		expect(note.note.currentRevision).toBe(1)
		const replay = await service.saveNote(1, attemptId, {
			operationId: 'op-note-1',
			scopeKey: 'resource:mail/incident-1',
			text: 'Veo una clave retirada en el historial.',
			resourceRefs: note.note.revisions[0].resourceRefs,
			session: { sessionId: 'session-1', generation: 1 },
		})
		expect(replay.replayed).toBe(true)
		expect(replay.note.currentRevision).toBe(1)
		const noChange = await service.saveNote(1, attemptId, {
			operationId: 'op-note-2',
			noteId: note.note.id,
			scopeKey: note.note.scopeKey,
			text: note.note.revisions[0].text,
			resourceRefs: note.note.revisions[0].resourceRefs,
			expectedRevision: 1,
			session: { sessionId: 'session-1', generation: 1 },
		})
		expect(noChange.revisionCreated).toBe(false)
		expect(noChange.note.currentRevision).toBe(1)
		const revised = await service.saveNote(1, attemptId, {
			operationId: 'op-note-3',
			noteId: note.note.id,
			scopeKey: note.note.scopeKey,
			text: 'Además, la clave aparece en el archivo de configuración.',
			resourceRefs: note.note.revisions[0].resourceRefs,
			expectedRevision: 1,
			session: { sessionId: 'session-1', generation: 1 },
		})
		expect(revised.note.currentRevision).toBe(2)
		expect(revised.note.revisions.map((entry) => entry.revision)).toEqual([
			1, 2,
		])
		await expect(
			service.saveNote(1, attemptId, {
				operationId: 'op-note-4',
				noteId: note.note.id,
				scopeKey: note.note.scopeKey,
				text: 'stale',
				resourceRefs: [],
				expectedRevision: 1,
				session: { sessionId: 'session-1', generation: 1 },
			}),
		).rejects.toMatchObject({ code: 'VERSION_CONFLICT' })
		const archived = await service.setNoteState(
			1,
			attemptId,
			note.note.id,
			'archived',
			{
				operationId: 'op-archive',
				expectedRevision: 2,
				session: { sessionId: 'session-1', generation: 1 },
			},
		)
		expect(archived.state).toBe('archived')
		await expect(
			service.saveNote(1, attemptId, {
				operationId: 'op-note-5',
				noteId: note.note.id,
				scopeKey: note.note.scopeKey,
				text: 'after archive',
				resourceRefs: [],
				expectedRevision: 2,
				session: { sessionId: 'session-1', generation: 1 },
			}),
		).rejects.toMatchObject({ code: 'NOTE_ARCHIVED' })
	})

	it('persists the note label and creates a revision when only the label changes', async () => {
		const { service, attemptId } = await prepared()
		const refs = [
			{
				resourceId: 'scene:device:1',
				resourceKind: 'device' as const,
				scenarioRevisionId,
				label: 'PC Analista',
			},
		]
		const first = await service.saveNote(1, attemptId, {
			operationId: 'op-type-1',
			scopeKey: 'resource:scene:device:1',
			text: 'Propondré retirar la clave del historial.',
			noteType: 'action',
			resourceRefs: refs,
			session: { sessionId: 'session-1', generation: 1 },
		})
		expect(first.note.revisions[0].noteType).toBe('action')
		const legacy = await service.saveNote(1, attemptId, {
			operationId: 'op-type-2',
			scopeKey: 'resource:other',
			text: 'Observación sin etiqueta explícita.',
			resourceRefs: refs,
			session: { sessionId: 'session-1', generation: 1 },
		})
		expect(legacy.note.revisions[0].noteType).toBe('observation')
		const relabeled = await service.saveNote(1, attemptId, {
			operationId: 'op-type-3',
			noteId: first.note.id,
			scopeKey: first.note.scopeKey,
			text: first.note.revisions[0].text,
			noteType: 'observation',
			resourceRefs: refs,
			expectedRevision: 1,
			session: { sessionId: 'session-1', generation: 1 },
		})
		expect(relabeled.revisionCreated).toBe(true)
		expect(relabeled.note.currentRevision).toBe(2)
		expect(relabeled.note.revisions.map((entry) => entry.noteType)).toEqual([
			'action',
			'observation',
		])
		const draft = await service.putDraft(1, attemptId, 'general', {
			text: 'Borrador con etiqueta.',
			noteType: 'action',
			resourceRefs: refs,
		})
		expect(draft.noteType).toBe('action')
		expect((await service.listDrafts(1, attemptId))[0]?.noteType).toBe('action')
	})

	it('blocks delivery until the linked ledger is delivered, then freezes a snapshot', async () => {
		const context = setup()
		const created = await context.service.createOrResume(1, createInput(), 1)
		await context.service.openSession(1, created.attempt.id, {
			sessionId: 'session-1',
		})
		const attemptId = created.attempt.id
		await context.service.saveNote(1, attemptId, {
			operationId: 'op-1',
			scopeKey: 'general',
			text: 'Hipótesis inicial.',
			resourceRefs: [],
			session: { sessionId: 'session-1', generation: 1 },
		})
		await expect(
			context.service.confirmDelivery(1, attemptId, {
				operationId: 'deliver-1',
				session: { sessionId: 'session-1', generation: 1 },
			}),
		).rejects.toMatchObject({ code: 'LEDGER_NOT_DELIVERED' })

		context.repo.addLedger({
			id: 'ledger-1',
			actorPseudonym: attemptPseudonym(1),
			caseId: 'cwe-321-andinapay',
			status: 'delivered',
			hasSealedDiagnosis: true,
			delivered: true,
			record: { attemptId: 'ledger-1', status: 'delivered' },
		})
		const preparation = await context.service.prepareDelivery(1, attemptId)
		expect(preparation.notes).toHaveLength(1)
		const delivered = await context.service.confirmDelivery(1, attemptId, {
			operationId: 'deliver-2',
			session: { sessionId: 'session-1', generation: 1 },
		})
		expect(delivered.replayed).toBe(false)
		expect(delivered.delivery.snapshotVersion).toBe(1)
		expect(delivered.delivery.contentHash).toMatch(/^sha256:[a-f0-9]{64}$/)
		const validation = validateActivityExportDocument(
			delivered.delivery.snapshot,
		)
		expect(validation.errors).toEqual([])

		const replay = await context.service.confirmDelivery(1, attemptId, {
			operationId: 'deliver-3',
			session: { sessionId: 'session-1', generation: 1 },
		})
		expect(replay.replayed).toBe(true)
		expect(replay.delivery.id).toBe(delivered.delivery.id)
		await expect(
			context.service.heartbeat(1, attemptId, {
				sessionId: 'session-1',
				generation: 1,
			}),
		).rejects.toMatchObject({ code: 'ATTEMPT_CLOSED' })

		const late = await context.service.appendEvents(1, attemptId, {
			sessionId: 'session-1',
			generation: 1,
			events: [event({ eventId: 'late-1', clientSequence: 10 })],
		})
		expect(late.late).toBe(true)
		expect(late.accepted).toEqual(['late-1'])

		const snapshot = delivered.delivery.snapshot as {
			notes: { revisions: unknown[] }[]
		}
		expect(snapshot.notes[0].revisions).toHaveLength(1)
		expect(
			context.repo
				.snapshot()
				.attempts.find((attempt) => attempt.id === attemptId)?.status,
		).toBe('delivered')
	})

	it('authorizes the teacher through the historical course relationship', async () => {
		const context = setup()
		const created = await context.service.createOrResume(1, createInput(), 1)
		await context.service.openSession(1, created.attempt.id, {
			sessionId: 'session-1',
		})
		const teacher = await context.service.listForTeacherStudent(7, 1)
		expect(teacher.map((entry) => entry.attemptId)).toContain(
			created.attempt.id,
		)
		expect(await context.service.listForTeacherStudent(8, 1)).toEqual([])
		const file = await context.service.exportForTeacher(7, created.attempt.id)
		expect(file.exportKind).toBe('in-progress')
		expect(file.filename).toMatch(
			/^cybersim-registro-andinapay-clave-expuesta-.+\.json$/,
		)
		expect(validateActivityExportDocument(file.document).errors).toEqual([])
		await expect(
			context.service.exportForTeacher(8, created.attempt.id),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
		expect(context.repo.snapshot().exports).toHaveLength(1)
	})

	it('takes over a session explicitly and fences the previous writer', async () => {
		const { service, attemptId } = await prepared()
		const forced = await service.openSession(1, attemptId, {
			sessionId: 'session-2',
			force: true,
		})
		expect(forced.session.generation).toBe(2)
		await expect(
			service.heartbeat(1, attemptId, {
				sessionId: 'session-1',
				generation: 1,
			}),
		).rejects.toMatchObject({ code: 'STALE_WRITER_SESSION' })
	})

	it('never exposes a personal practice through the teacher export', async () => {
		const context = setup()
		context.repo.addStudent({ id: 2, codigoUnico: 2, nombre: 'Práctica' }, [])
		const practice = await context.service.createOrResume(
			2,
			createInput({
				creationKey: 'practice-key',
				courseId: undefined,
				modality: 'practice',
				caseLedgerAttemptId: undefined,
			}),
			2,
		)
		await context.service.openSession(2, practice.attempt.id, {
			sessionId: 'practice-session',
		})
		await expect(
			context.service.exportForTeacher(7, practice.attempt.id),
		).rejects.toMatchObject({ code: 'FORBIDDEN_PERSONAL_PRACTICE' })
	})

	it('keeps drafts separate from saved notes and resolves them before delivery', async () => {
		const { service, attemptId } = await prepared()
		const draft = await service.putDraft(1, attemptId, 'general', {
			text: 'borrador',
			resourceRefs: [],
		})
		expect(draft.text).toBe('borrador')
		expect(await service.listNotes(1, attemptId, true)).toEqual([])
		const preparation = await service.prepareDelivery(1, attemptId)
		expect(preparation.pendingDrafts).toBe(1)
		await service.deleteDraft(1, attemptId, 'general')
		expect(await service.listDrafts(1, attemptId)).toEqual([])
	})
})
