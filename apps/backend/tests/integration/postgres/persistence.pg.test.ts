import { randomUUID } from 'node:crypto'
import { AttemptService } from '@cybersim/attempt-ledger'
import { describe, expect, it } from 'vitest'
import { ActivityRegistryService } from '../../../src/activity-registry/application/ActivityRegistryService.js'
import { PrismaRegistryRepository } from '../../../src/activity-registry/infrastructure/PrismaRegistryRepository.js'
import { PrismaAttemptStore } from '../../../src/attempt/infrastructure/PrismaAttemptStore.js'
import { prisma } from '../../../src/auth/infrastructure/db/prisma.js'
import { PrismaProgresoRepository } from '../../../src/auth/infrastructure/repositories/PrismaProgresoRepository.js'
import { serverTime, versions } from '../../helpers/CaseEvidenceHarness.js'

describe('PostgreSQL real de intentos, progreso y anotaciones', () => {
	it('persiste intentos en intento_evidencia, conserva compare-and-swap y detecta corrupción', async () => {
		const store = new PrismaAttemptStore()
		const service = new AttemptService(store, () => serverTime)
		const attemptId = randomUUID()
		const created = await service.create({
			attemptId,
			caseId: 'cwe-321-andinapay',
			actorPseudonym: 'actor-pg',
			versions,
		})
		expect(created.status).toBe('applied')

		const read = await service.read(attemptId, 'actor-pg')
		expect(read.status).toBe('ok')
		if (read.status !== 'ok') throw new Error('read falló')
		const original = read.record

		const pause = await service.execute(attemptId, 'actor-pg', {
			kind: 'pause',
			operationId: `pg-pause-${attemptId}`,
			expectedRevision: 0,
		})
		expect(pause.status).toBe('applied')

		const stale = await store.save(
			{ ...original, sequence: original.sequence + 1 },
			original.sequence,
		)
		expect(stale).toMatchObject({ ok: false, code: 'revision-conflict' })

		const persisted = await service.read(attemptId, 'actor-pg')
		expect(persisted.status).toBe('ok')
		if (persisted.status === 'ok') expect(persisted.record.sequence).toBe(1)

		const replay = await service.execute(attemptId, 'actor-pg', {
			kind: 'pause',
			operationId: `pg-pause-${attemptId}`,
			expectedRevision: 0,
		})
		expect(replay.status).toBe('replayed')

		await prisma.intento_evidencia.update({
			where: { id_intento: attemptId },
			data: { record: { corrupto: true } },
		})
		await expect(store.load(attemptId)).rejects.toMatchObject({
			code: 'ATTEMPT_CORRUPT',
		})
	})

	it('persiste progreso y resumen sobre el estudiante sembrado', async () => {
		const student = await prisma.estudiante.findUniqueOrThrow({
			where: { codigo_unico: 20240001 },
		})
		await prisma.progreso.deleteMany({
			where: { id_estudiante: student.id_estudiante },
		})
		const repo = new PrismaProgresoRepository()
		await repo.guardarProgresoEstudiante({
			id_estudiante: student.id_estudiante,
			slug_escenario: 'tutorial',
			terminado: false,
			tiempo: 30,
			acciones: '{"accionesEsperadas":[],"accionesRealizadas":[]}',
		})
		await repo.guardarProgresoEstudiante({
			id_estudiante: student.id_estudiante,
			slug_escenario: 'tutorial',
			terminado: true,
			tiempo: 45,
			acciones: '{"accionesEsperadas":[],"accionesRealizadas":[]}',
		})

		expect(
			await repo.getProgresoEstudiante(student.id_estudiante, 'tutorial'),
		).toEqual({ terminado: true, intentos: 2 })
		const history = await repo.getTodosProgresosEstudiante(
			student.id_estudiante,
		)
		expect(history).toHaveLength(2)
		expect(history.map((entry) => entry.slug_escenario)).toEqual([
			'tutorial',
			'tutorial',
		])
	})

	it('persiste sesiones y notas del registro de actividad', async () => {
		const student = await prisma.estudiante.findUniqueOrThrow({
			where: { codigo_unico: 20240001 },
		})
		if (student.id_usuario_auth === null)
			throw new Error(
				'El estudiante sembrado no tiene identidad de autenticación',
			)
		const service = new ActivityRegistryService(new PrismaRegistryRepository())
		const created = await service.createOrResume(
			student.id_estudiante,
			{
				creationKey: `pg-activity-${randomUUID()}`,
				scenarioSlug: 'tutorial',
				modality: 'practice',
				appVersion: 'integration-test',
				instrumentationVersion: 'integration-test',
				storageVersion: 1,
			},
			student.id_usuario_auth,
		)
		expect(created.replayed).toBe(false)
		const sessionId = `pg-session-${randomUUID()}`
		const opened = await service.openSession(
			student.id_estudiante,
			created.attempt.id,
			{ sessionId },
		)
		expect(opened.session.generation).toBe(1)

		const operationId = `pg-note-${randomUUID()}`
		const saved = await service.saveNote(
			student.id_estudiante,
			created.attempt.id,
			{
				operationId,
				session: { sessionId, generation: opened.session.generation },
				scopeKey: 'resource:integration:note',
				title: 'Nota PostgreSQL',
				text: 'Contenido persistido en la base de integración.',
				noteType: 'action',
				resourceRefs: [],
			},
		)
		expect(saved.revisionCreated).toBe(true)
		const replay = await service.saveNote(
			student.id_estudiante,
			created.attempt.id,
			{
				operationId,
				session: { sessionId, generation: opened.session.generation },
				scopeKey: 'resource:integration:note',
				title: 'Nota PostgreSQL',
				text: 'Contenido persistido en la base de integración.',
				noteType: 'action',
				resourceRefs: [],
			},
		)
		expect(replay.replayed).toBe(true)

		const notes = await service.listNotes(
			student.id_estudiante,
			created.attempt.id,
			false,
		)
		expect(notes).toHaveLength(1)
		expect(notes[0]).toMatchObject({
			title: 'Nota PostgreSQL',
			currentRevision: 1,
			state: 'active',
		})
		expect(notes[0].revisions[0]).toMatchObject({
			text: 'Contenido persistido en la base de integración.',
			noteType: 'action',
		})
	})
})
