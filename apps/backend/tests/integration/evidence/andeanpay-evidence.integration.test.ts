import { AttemptService } from '@cybersim/attempt-ledger'
import type { AndinaPayCaseSnapshot } from '@cybersim/exercises'
import {
	computeAttemptContentHash,
	validateAttemptRecord,
} from '@cybersim/scenario-contract'
import { describe, expect, it } from 'vitest'
import { ActivityRegistryService } from '../../../src/activity-registry/application/ActivityRegistryService.js'
import { attemptPseudonym } from '../../../src/attempt/domain/pseudonym.js'
import { submitCaseEvidence } from '../../../src/attempt/infrastructure/CaseEvidenceController.js'
import {
	caseHarness,
	diagnosed,
	draft,
	serverTime,
	technical,
} from '../../helpers/CaseEvidenceHarness.js'
import { InMemoryRegistryRepository } from '../../helpers/InMemoryRegistryRepository.js'

describe('full AndinaPay submissions', () => {
	it('persists an explicit diagnosis without notes or additional comment, then accepts the technical checkpoint', async () => {
		const h = await caseHarness()
		const copy = draft()
		const selection = { notes: [], additionalText: '', omitNotes: true }
		const outcome = await h.submit('diagnosis', {
			...copy,
			noticeRead: true,
			state: copy.state,
			work: {
				...copy.work,
				deliverableDrafts: {
					...copy.work.deliverableDrafts,
					diagnosis: selection,
				},
			},
		})
		if (outcome.status === 'rejected') throw new Error(outcome.errors.join(' '))
		expect(outcome.record.diagnosis?.claim).toBe('')
		const saved = outcome.record.caseEvidence
			?.snapshot as unknown as AndinaPayCaseSnapshot
		expect(saved.work.deliverables.diagnosis).toEqual(selection)
		expect(validateAttemptRecord(outcome.record)).toEqual({
			ok: true,
			errors: [],
		})
		expect((await h.submit('technical', technical(saved))).status).not.toBe(
			'rejected',
		)
	})
	it('persists recoverable products, source bytes, independent checks and final explanation', async () => {
		const h = await caseHarness()
		const initial = await diagnosed(h)
		expect(
			initial.artifacts?.find((artifact) => artifact.reference === 'AP-H2')
				?.content,
		).toHaveProperty('files')
		const delivered = await h.submit('technical', technical(initial))
		expect(delivered.status).toBe('applied')
		let record = await h.read()
		expect(
			record.tests
				.filter((test) => test.source === 'student')
				.map((test) => test.testId),
		).toEqual(['B1'])
		expect(
			record.tests.filter((test) => test.source === 'teacher'),
		).toHaveLength(10)
		const copy = record.caseEvidence
			?.snapshot as unknown as AndinaPayCaseSnapshot
		expect(copy.work.review?.Q).toBe(false) // Delivery must also accept an incomplete solution.
		const final = await h.submit('report', {
			...copy,
			work: {
				...copy.work,
				reportDraft:
					'La copia histórica sigue expuesta y no puedo atribuir quién la obtuvo.',
			},
		})
		expect(final.status).toBe('applied')
		const restarted = new AttemptService(h.store, () => serverTime)
		const recovered = await restarted.read('ledger-1', h.actor)
		expect(recovered.status).toBe('ok')
		if (recovered.status !== 'ok') return
		record = recovered.record
		expect(
			record.caseEvidence?.checkpoints.map(
				(checkpoint) => checkpoint.checkpoint,
			),
		).toEqual(['diagnosis', 'technical', 'report'])
		expect(record.explanations.at(-1)?.text).toContain('copia histórica')
		expect(record.caseEvidence?.checkpoints[0].snapshot).toEqual(initial)
		expect(validateAttemptRecord(record)).toEqual({ ok: true, errors: [] })
	})
	it('does not confirm a checkpoint if durable persistence fails', async () => {
		const h = await caseHarness()
		h.store.failSave = true
		const copy = draft()
		const result = await h.submit('diagnosis', {
			...copy,
			noticeRead: true,
			state: { ...copy.state, evidence: ['AP-H2'] },
			work: { ...copy.work, diagnosisDraft: 'Una hipótesis inicial.' },
		})
		expect(result).toMatchObject({
			status: 'rejected',
			code: 'persistence-failure',
		})
		expect((await h.read()).caseEvidence).toBeUndefined()
		expect((await h.read()).diagnosis).toBeUndefined()
	})
	it('is idempotent after a lost response and rejects changed content under the same operation id', async () => {
		const h = await caseHarness()
		const body = {
			operationId: 'stable-operation',
			expectedCaseRevision: 0,
			checkpoint: 'draft',
			snapshot: draft(),
		}
		expect(
			(
				await submitCaseEvidence(
					h.service,
					'ledger-1',
					h.actor,
					body,
					serverTime,
				)
			).status,
		).toBe('applied')
		expect(
			(
				await submitCaseEvidence(
					h.service,
					'ledger-1',
					h.actor,
					body,
					serverTime,
				)
			).status,
		).toBe('replayed')
		expect((await h.read()).caseEvidence?.receipts).toHaveLength(1)
		await expect(
			submitCaseEvidence(h.service, 'ledger-1', h.actor, {
				...body,
				snapshot: { ...draft(), noticeRead: true },
			}),
		).rejects.toMatchObject({ status: 409, code: 'OPERATION_PAYLOAD_CONFLICT' })
	})
	it('rejects stale or concurrent edits instead of overwriting another revision', async () => {
		const h = await caseHarness()
		const results = await Promise.all([
			h.submit('draft', draft(), { expectedCaseRevision: 0 }),
			h.submit(
				'draft',
				{ ...draft(), noticeRead: true },
				{ expectedCaseRevision: 0 },
			),
		])
		expect(
			results.filter((result) => result.status === 'applied'),
		).toHaveLength(1)
		expect(
			results.filter((result) => result.status === 'rejected'),
		).toHaveLength(1)
		expect((await h.read()).caseEvidence?.receipts).toHaveLength(1)
	})
	it('preserves diagnosis and technical snapshot when later products are submitted', async () => {
		const h = await caseHarness()
		const initial = await diagnosed(h)
		await h.submit('technical', technical(initial))
		const before = await h.read()
		const frozen = before.caseEvidence
			?.snapshot as unknown as AndinaPayCaseSnapshot
		await expect(
			h.submit('report', {
				...frozen,
				work: {
					...frozen.work,
					decision: 'Changed after delivery',
					reportDraft: 'Final report',
				},
			}),
		).rejects.toMatchObject({ status: 422 })
		expect((await h.read()).caseEvidence).toEqual(before.caseEvidence)
		const result = await h.service.execute('ledger-1', h.actor, {
			kind: 'record-explanation',
			operationId: 'bypass',
			expectedRevision: 1,
			promptId: 'bypass',
			text: 'Bypass full products',
		})
		expect(result).toMatchObject({ status: 'rejected', code: 'invalid-state' })
	})
	it('checks ownership, rejects invented fields and never accepts a client teacher battery', async () => {
		const h = await caseHarness()
		expect(
			await submitCaseEvidence(h.service, 'ledger-1', 'other-actor', {
				operationId: 'x',
				checkpoint: 'draft',
				expectedCaseRevision: 0,
				snapshot: draft(),
			}),
		).toMatchObject({ status: 'rejected', code: 'forbidden' })
		await expect(
			h.submit('draft', draft(), {
				teacherBattery: { tests: [{ outcome: 'pass' }] },
			}),
		).rejects.toMatchObject({ status: 400 })
		await expect(
			h.submit('draft', {
				...draft(),
				state: { ...draft().state, writerKey: 'invented' },
			} as unknown as AndinaPayCaseSnapshot),
		).rejects.toMatchObject({ status: 422 })
		expect((await h.read()).caseEvidence).toBeUndefined()
	})
	it('detects corrupted full content even if the outer attempt hash is recomputed', async () => {
		const h = await caseHarness()
		await diagnosed(h)
		const record = JSON.parse(JSON.stringify(await h.read()))
		record.caseEvidence.checkpoints[0].snapshot.work.diagnosisDraft = 'Altered'
		record.contentHash = computeAttemptContentHash(record)
		expect(validateAttemptRecord(record).ok).toBe(false)
	})

	it('exports all phase products to the authorized teacher and freezes them only after the final report', async () => {
		const h = await caseHarness(attemptPseudonym(1))
		const initial = await diagnosed(h)
		await h.submit('technical', technical(initial))
		const repo = new InMemoryRegistryRepository()
		repo.addStudent({ id: 1, codigoUnico: 1001, nombre: 'Estudiante' }, [
			{ id: 10, nombre: 'Curso', profesorId: 7 },
		])
		repo.addRevision({
			id: 'revision-1',
			numero: 1,
			contentHash: `sha256:${'a'.repeat(64)}`,
			slug: 'andinapay-clave-expuesta',
		})
		const updateLedger = async () => {
			const record = await h.read()
			repo.addLedger({
				id: record.attemptId,
				actorPseudonym: record.actor.pseudonym,
				caseId: record.caseId,
				status: record.status,
				hasSealedDiagnosis: Boolean(record.diagnosis),
				delivered: Boolean(record.delivery),
				record: record as unknown as Record<string, unknown>,
			})
		}
		await updateLedger()
		const registry = new ActivityRegistryService(
			repo,
			() => new Date(serverTime),
		)
		const created = await registry.createOrResume(
			1,
			{
				creationKey: 'full-products',
				scenarioSlug: 'andinapay-clave-expuesta',
				scenarioRevisionId: 'revision-1',
				caseId: 'cwe-321-andinapay',
				caseLedgerAttemptId: 'ledger-1',
				courseId: 10,
				modality: 'evaluation',
				appVersion: '5',
				instrumentationVersion: 'activity-instrumentation-1',
				storageVersion: 1,
			},
			1,
		)
		const opened = await registry.openSession(1, created.attempt.id, {
			sessionId: 'session-1',
		})
		const session = {
			sessionId: 'session-1',
			generation: opened.session.generation,
		}
		await expect(
			registry.confirmDelivery(1, created.attempt.id, {
				operationId: 'premature',
				session,
			}),
		).rejects.toMatchObject({ code: 'CASE_REPORT_NOT_SUBMITTED', status: 409 })
		const copy = (await h.read()).caseEvidence
			?.snapshot as unknown as AndinaPayCaseSnapshot
		await h.submit('report', {
			...copy,
			work: {
				...copy.work,
				reportDraft:
					'Informe final: persiste la exposición de la copia histórica.',
			},
		})
		await updateLedger()
		await registry.confirmDelivery(1, created.attempt.id, {
			operationId: 'close',
			session,
		})
		const exported = await registry.exportForTeacher(7, created.attempt.id)
		const json = JSON.stringify(exported.document)
		expect(json).toContain('Informe final: persiste la exposición')
		expect(json).toContain('Una clave del historial')
		expect(json).toContain('Conservo esta configuración')
		expect(json).toContain('La aplicación debería leer')
		expect(json).toContain('andinapay-server-bqc-1')
		expect(json).toContain('contentHash')
		await expect(
			registry.exportForTeacher(8, created.attempt.id),
		).rejects.toMatchObject({ status: 403 })
		await expect(
			registry.getForStudent(2, created.attempt.id),
		).rejects.toMatchObject({ status: 403 })
		const again = await registry.exportForTeacher(7, created.attempt.id)
		expect(
			(await registry.getDeliveryForStudent(1, created.attempt.id))
				?.contentHash,
		).toBe((exported.document.delivery as { contentHash: string }).contentHash)
		await expect(
			registry.getDeliveryForStudent(2, created.attempt.id),
		).rejects.toMatchObject({ status: 403 })
		expect(again.document.technicalActions).toEqual(
			exported.document.technicalActions,
		)
	})
})
