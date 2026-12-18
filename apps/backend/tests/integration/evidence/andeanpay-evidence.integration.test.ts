import { AttemptService } from '@cybersim/attempt-ledger'
import {
	type AndinaPayCaseSnapshot,
	andinaPayConfigSignature,
	evaluateAndinaPayReview,
} from '@cybersim/exercises'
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
	finalCandidate,
	interventionReview,
	observation,
	serverTime,
	technical,
	versions,
} from '../../helpers/CaseEvidenceHarness.js'
import { InMemoryRegistryRepository } from '../../helpers/InMemoryRegistryRepository.js'

describe('full AndinaPay submissions', () => {
	it('preserves the dataset provenance and original bytes of a prior observation', async () => {
		const h = await caseHarness()
		const initial = await diagnosed(h)
		const old = {
			...observation(initial.state, {
				instrumentId: 'read_record',
				target: 'R01',
				result: 'read_ok',
				summary: 'La aplicación devolvió el registro R01.',
			}),
			instrumentVersion: 'andinapay-instruments-1',
		}
		const candidate = finalCandidate(initial)
		expect(
			(
				await h.submit('report', {
					...candidate,
					state: { ...candidate.state, observations: [old] },
				})
			).status,
		).toBe('applied')
		const record = await h.read()
		const saved = record.caseEvidence
			?.snapshot as unknown as AndinaPayCaseSnapshot
		expect(saved.work.delivery?.tests[0]).toEqual(old)
		expect(saved.work.delivery?.observationReplays[0]).toMatchObject({
			matchesOriginal: true,
		})
		expect(
			record.tests.find((entry) => entry.source === 'student')?.fixtureId,
		).toMatch(/^andinapay-fixtures-2:/)
	})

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
	it('validates each review version and records it as an automatic student request', async () => {
		const h = await caseHarness()
		const base = draft()
		const review = { ...(await interventionReview(base.state)), revision: 4 }
		const legacyEffective = { ...review.effective }
		delete legacyEffective.serviceEnvironment
		const previousReviews = await Promise.all(
			(
				[
					'andinapay-review-1',
					'andinapay-review-2',
					'andinapay-review-3',
				] as const
			).map(async (verifierVersion, index) => ({
				...review,
				...(await evaluateAndinaPayReview(legacyEffective, {
					verifierVersion,
				})),
				effective: legacyEffective,
				effectiveVersion: andinaPayConfigSignature(legacyEffective),
				reviewId: `previous-review-${index + 1}`,
				revision: index + 1,
				verifierVersion,
			})),
		)
		const withReview: AndinaPayCaseSnapshot = {
			...base,
			state: { ...base.state, reviews: [...previousReviews, review] },
		}
		const saved = await h.submit('draft', withReview)
		expect(saved.status).toBe('applied')
		const persisted = (await h.read()).caseEvidence
			?.snapshot as unknown as AndinaPayCaseSnapshot
		expect(previousReviews.map(({ conditions }) => conditions.length)).toEqual([
			4, 3, 3,
		])
		expect(review.conditions).toHaveLength(3)
		expect(persisted.state.reviews).toEqual([...previousReviews, review])
		const tamperedReview = {
			...review,
			conditions: review.conditions.map((condition, index) =>
				index === 1 ? { ...condition, status: 'met' as const } : condition,
			),
		}
		await expect(
			h.submit('draft', {
				...persisted,
				state: {
					...persisted.state,
					reviews: [...previousReviews, tamperedReview],
				},
			}),
		).rejects.toMatchObject({ status: 422 })
		const final = await h.submit('report', {
			...finalCandidate(persisted),
			work: {
				...persisted.work,
				diagnosisDraft: 'Diagnóstico conservado.',
				decision: 'Decisión conservada.',
				reportDraft: 'Informe final con revisión automática.',
				currentConclusion: 'Diagnóstico conservado.',
			},
		})
		expect(final.status).toBe('applied')
		const record = await h.read()
		const studentTests = record.tests.filter(
			(entry) => entry.source === 'student',
		)
		expect(studentTests).toHaveLength(4)
		expect(
			studentTests.find(
				(entry) => entry.testId === 'review-1:automatic_intervention_review',
			),
		).toMatchObject({
			instrumentId: 'automatic_intervention_review',
			input: 'automatic',
			outcome: 'fail',
		})
		expect(
			record.tests.filter((entry) => entry.source === 'teacher'),
		).toHaveLength(8)
		expect(validateAttemptRecord(record)).toEqual({ ok: true, errors: [] })
	})

	it('persists recoverable products, source bytes, independent checks and final explanation', async () => {
		const h = await caseHarness()
		const initial = await diagnosed(h)
		expect(
			initial.artifacts?.find((artifact) => artifact.reference === 'AP-H2')
				?.content,
		).toHaveProperty('files')
		const prepared = await h.submit('technical', technical(initial))
		expect(prepared.status).toBe('applied')
		let record = await h.read()
		expect(
			record.tests.filter((test) => test.source === 'student'),
		).toHaveLength(0)
		expect(record.delivery).toBeUndefined()
		const preview = record.caseEvidence
			?.snapshot as unknown as AndinaPayCaseSnapshot
		const final = await h.submit('report', {
			...finalCandidate(
				preview,
				'La copia histórica sigue expuesta y no puedo atribuir quién la obtuvo.',
			),
		})
		expect(final.status).toBe('applied')
		record = await h.read()
		const studentTests = record.tests.filter(
			(test) => test.source === 'student',
		)
		expect(studentTests).toHaveLength(1)
		expect(studentTests[0]).toMatchObject({
			instrumentId: 'service_state',
			input: 'none',
			observedResult: 'running_with_exposed_token',
			outcome: 'fail',
		})
		expect(studentTests[0]?.testId).toContain('obs-1:service_state')
		expect(
			record.tests.filter((test) => test.source === 'teacher'),
		).toHaveLength(8)
		const copy = record.caseEvidence
			?.snapshot as unknown as AndinaPayCaseSnapshot
		expect(copy.work.review?.Q).toBe(false) // Delivery must also accept an incomplete solution.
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
	it('allows editing during preparation and freezes the confirmed set only at final presentation', async () => {
		const h = await caseHarness()
		const initial = await diagnosed(h)
		await h.submit('technical', technical(initial))
		const before = await h.read()
		const preview = before.caseEvidence
			?.snapshot as unknown as AndinaPayCaseSnapshot
		const final = await h.submit('report', {
			...preview,
			work: {
				...preview.work,
				decision: 'Changed while preparing before final presentation',
				reportDraft: 'Final report with pending work declared.',
			},
		})
		expect(final.status).toBe('applied')
		const after = await h.read()
		const frozen = after.caseEvidence
			?.snapshot as unknown as AndinaPayCaseSnapshot
		expect(frozen.work.decision).toContain('Changed while preparing')
		expect(after.caseEvidence?.checkpoints[0].snapshot).toEqual(initial)
		const closed = await h.submit('draft', frozen)
		expect(closed).toMatchObject({ status: 'rejected', code: 'invalid-state' })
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
	it('accepts a single final report directly after diagnosis and keeps historical versions out of new rules', async () => {
		const h = await caseHarness()
		const initial = await diagnosed(h)
		const final = await h.submit('report', finalCandidate(initial))
		expect(final.status).toBe('applied')
		const record = await h.read()
		expect(
			record.caseEvidence?.checkpoints.map((entry) => entry.checkpoint),
		).toEqual(['diagnosis', 'report'])
		expect(record.delivery).toBeDefined()
		expect(validateAttemptRecord(record)).toEqual({ ok: true, errors: [] })

		for (const revision of [1, 2]) {
			const legacyId = `legacy-${revision}`
			const legacy = await h.service.create({
				attemptId: legacyId,
				caseId: 'cwe-321-andinapay',
				actorPseudonym: h.actor,
				versions: {
					...versions,
					fixtures: `andinapay-fixtures-${revision}`,
					verifier: `andinapay-verifier-${revision}`,
				},
			})
			expect(legacy.status).toBe('applied')
			await expect(
				submitCaseEvidence(h.service, legacyId, h.actor, {
					operationId: 'legacy-op',
					expectedCaseRevision: 0,
					checkpoint: 'draft',
					snapshot: draft(),
				}),
			).rejects.toMatchObject({ status: 409, code: 'CASE_VERSION_MISMATCH' })
			const legacyRead = await h.service.read(legacyId, h.actor)
			expect(legacyRead.status).toBe('ok')
		}
	})

	it('presents a single current diagnosis at final closure without requiring an earlier seal', async () => {
		const h = await caseHarness()
		const base = draft()
		const final = await h.submit(
			'report',
			finalCandidate(
				{
					...base,
					noticeRead: true,
					work: {
						...base.work,
						diagnosisDraft:
							'Diagnóstico actualizado justo antes de presentar el trabajo.',
					},
				},
				'Informe final con diagnóstico revisado.',
			),
		)
		expect(final.status).toBe('applied')
		const record = await h.read()
		expect(record.diagnosis?.claim).toBe(
			'Diagnóstico actualizado justo antes de presentar el trabajo.',
		)
		expect(
			record.caseEvidence?.checkpoints.map((entry) => entry.checkpoint),
		).toEqual(['report'])
		const copy = record.caseEvidence
			?.snapshot as unknown as AndinaPayCaseSnapshot
		expect(copy.state.sealedDiagnosis).toBe(
			'Diagnóstico actualizado justo antes de presentar el trabajo.',
		)
		expect(copy.work.delivery?.currentConclusion).toBe(
			'Diagnóstico actualizado justo antes de presentar el trabajo.',
		)
		expect(validateAttemptRecord(record)).toEqual({ ok: true, errors: [] })
	})

	it('replays a final presentation idempotently without duplicating checkpoints or delivery', async () => {
		const h = await caseHarness()
		const initial = await diagnosed(h)
		const first = await h.submit('report', finalCandidate(initial), {
			operationId: 'final-stable',
			expectedCaseRevision: 1,
		})
		expect(first.status).toBe('applied')
		const replay = await h.submit('report', finalCandidate(initial), {
			operationId: 'final-stable',
			expectedCaseRevision: 1,
		})
		expect(replay.status).toBe('replayed')
		const record = await h.read()
		expect(record.caseEvidence?.checkpoints).toHaveLength(2)
		expect(record.caseEvidence?.receipts).toHaveLength(2)
		const copy = record.caseEvidence
			?.snapshot as unknown as AndinaPayCaseSnapshot
		expect(copy.work.delivery?.versions.fixtures).toBe('andinapay-fixtures-3')
		expect(copy.work.delivery?.versions.batteryId).toBe(
			'andinapay-server-bqc-3',
		)
		expect(copy.work.delivery?.aids).toEqual([])
		expect(validateAttemptRecord(record)).toEqual({ ok: true, errors: [] })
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
		).rejects.toMatchObject({ status: 409 })
		const copy = (await h.read()).caseEvidence
			?.snapshot as unknown as AndinaPayCaseSnapshot
		await h.submit(
			'report',
			finalCandidate(
				copy,
				'Informe final: persiste la exposición de la copia histórica.',
			),
		)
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
		expect(json).toContain('La credencial efectiva sigue')
		expect(json).toContain('service_state')
		expect(json).toContain('andinapay-server-bqc-3')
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
