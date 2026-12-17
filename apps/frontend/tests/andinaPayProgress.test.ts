import {
	ANDINAPAY_CASE_VERSIONS,
	ANDINAPAY_LEAKED_TOKEN,
	andinaPayConfigSignature,
	createAndinaPayState,
	emptyAndinaPayWork,
	parseAndinaPaySnapshot,
} from '@cybersim/exercises'
import { describe, expect, it, vi } from 'vitest'
import { ANDINAPAY_AIDS } from '../src/visual/features/andinapay/aids'
import {
	type CaseSubmissionClient,
	CaseSubmissionError,
} from '../src/visual/features/andinapay/state/CaseSubmissionClient'
import {
	createCaseStore,
	currentObservations,
	currentReviews,
	historicalObservations,
	historicalReviews,
	latestCurrentReview,
	phaseIndex,
	phaseRequirements,
} from '../src/visual/features/andinapay/state/caseProgress'

const ROTATED_TOKEN = 'andinapay-demo-only-k2-8f21c4a2'

function setup() {
	const values = new Map<string, string>()
	const storage = {
		getItem: (key: string) => values.get(key) ?? null,
		setItem: (key: string, value: string) => {
			values.set(key, value)
		},
	}
	const key = 'cybersim:andinapay:1:case'
	const store = createCaseStore(key, storage)
	return { store, storage, key }
}

async function diagnosis(store: ReturnType<typeof createCaseStore>) {
	store.markNotice()
	await store.run({ kind: 'record_evidence', reference: 'logs/monitoring.txt' })
	await store.run({
		kind: 'submit_diagnosis',
		text: 'Los materiales permiten una hipótesis que deberá contrastarse.',
	})
	store.updateWork({
		decision:
			'Compararé alternativas y conservaré las operaciones autorizadas.',
	})
}

describe('AndinaPay: investigación, vigencia y entrega', () => {
	it('keeps all activities navigable and presents selected notes without attaching evidence', async () => {
		const { store } = setup()
		expect(phaseIndex(store.getSnapshot())).toBe(0)
		expect(phaseRequirements(store.getSnapshot())[0]).toEqual([
			['Aviso consultado', false],
		])
		store.markNotice()
		expect(phaseIndex(store.getSnapshot())).toBe(1)
		const note = {
			noteId: 'note-1',
			revision: 1,
			noteType: 'observation' as const,
			text: 'Mi observación sobre el código.',
			resourceRefs: [
				{
					resourceId: 'andinapay:file:app/main.py',
					resourceKind: 'file' as const,
					scenarioRevisionId: 'sha256:test',
					label: 'app/main.py',
				},
			],
		}
		store.updateWork({
			diagnosisDraft: note.text,
			deliverableDrafts: {
				...store.getSnapshot().work.deliverableDrafts,
				diagnosis: { notes: [note], additionalText: '', omitNotes: false },
			},
		})
		await store.run({ kind: 'submit_diagnosis', text: note.text })
		expect(store.getSnapshot().state.evidence).toEqual([])
		expect(store.getSnapshot().work.deliverables.diagnosis).toMatchObject({
			notes: [note],
		})
	})

	it('changes the effective token without crediting key rekeying, prevention or exception policy', async () => {
		const { store } = setup()
		await diagnosis(store)
		await store.run({
			kind: 'save_environment',
			environment: { SETTLEMENT_ARCHIVE_TOKEN: '' },
		})
		await expect(store.run({ kind: 'restart_service' })).rejects.toThrow(
			'SETTLEMENT_ARCHIVE_TOKEN',
		)
		await store.run({
			kind: 'save_environment',
			environment: { SETTLEMENT_ARCHIVE_TOKEN: ROTATED_TOKEN },
		})
		expect(store.getSnapshot().state.serviceToken).toBe(ANDINAPAY_LEAKED_TOKEN)
		await store.run({ kind: 'restart_service' })
		expect(store.getSnapshot().state.serviceToken).toBe(ROTATED_TOKEN)
		const report = await store.review()
		expect(report.B).toBe(true)
		expect(report.Q).toBe(true)
		expect(report.C.C4).toBe(false)
		expect(report.C.C1).toBe(true)
		expect(report.operationalExposure).toBe(false)
		expect(report.historicalExposure).toBe(true)
		expect(report.residualExposure).toBe(true)
		const state = store.getSnapshot().state
		expect(state.index.R01).toEqual({ keyId: 'legacy-demo', version: 1 })
		expect(state.writerKey).toBe('legacy-demo')
		expect(state.keySource).toBeNull()
		expect(state.retiredKeys).toEqual([])
		expect(state.prevention).toEqual({
			scope: 'head-only',
			exceptionPolicy: 'silent-bypass',
		})
	})

	it('does not block a baseline instrument before any sealed diagnosis', async () => {
		const { store } = setup()
		expect(store.getSnapshot().state.sealedDiagnosis).toBeNull()
		await store.run({
			kind: 'run_check',
			instrumentId: 'service_state',
			at: '2026-12-15T10:00:00.000Z',
		})
		const observations = store.getSnapshot().state.observations
		expect(observations).toHaveLength(1)
		expect(observations[0]).toMatchObject({
			instrumentId: 'service_state',
			outcome: 'completed',
			result: 'running_with_exposed_token',
			at: '2026-12-15T10:00:00.000Z',
		})
		expect(observations[0]?.effectiveVersion).toBe(
			andinaPayConfigSignature(store.getSnapshot().state),
		)
		expect(store.getSnapshot().state.checks).toEqual([])
	})

	it('keeps one editable diagnosis that can change until final delivery without an earlier seal', async () => {
		const { store } = setup()
		store.markNotice()
		store.updateWork({ diagnosisDraft: 'Primer diagnóstico provisional.' })
		expect(store.getSnapshot().state.sealedDiagnosis).toBeNull()
		expect(phaseRequirements(store.getSnapshot())[1]).toEqual([
			['Diagnóstico registrado', true],
		])
		store.updateWork({
			diagnosisDraft: 'Diagnóstico revisado tras contrastar la evidencia.',
		})
		store.updateWork({
			reportDraft: 'Explicación final vinculada al diagnóstico revisado.',
		})
		await store.run({
			kind: 'submit_delivery',
			text: store.getSnapshot().work.reportDraft,
		})
		expect(store.getSnapshot().work.delivery?.currentConclusion).toBe(
			'Diagnóstico revisado tras contrastar la evidencia.',
		)
		expect(store.getSnapshot().state.sealedDiagnosis).toBe(
			'Diagnóstico revisado tras contrastar la evidencia.',
		)
	})

	it('accepts direct writing for interpretation and report without creating notes', async () => {
		const { store } = setup()
		await diagnosis(store)
		const interpretation = {
			notes: [],
			additionalText: 'Comprobé el acceso y la operación legítima.',
			omitNotes: true,
		}
		const report = {
			notes: [],
			additionalText:
				'Conclusión: no pude revertir la copia histórica; queda pendiente.',
			omitNotes: true,
		}
		store.updateWork({
			currentConclusion:
				'La copia histórica sigue siendo legible; el acceso futuro usa otra credencial.',
			interpretation: interpretation.additionalText,
			reportDraft: report.additionalText,
			deliverableDrafts: {
				...store.getSnapshot().work.deliverableDrafts,
				interpretation,
				report,
			},
		})
		const parsed = parseAndinaPaySnapshot({
			...store.getSnapshot(),
			state: store.getSnapshot().state,
			work: store.getSnapshot().work,
		})
		expect(parsed.work.deliverableDrafts.interpretation).toEqual(interpretation)
		expect(parsed.work.deliverableDrafts.report).toEqual(report)
		expect(parsed.work.deliverableDrafts.report).toMatchObject({
			notes: [],
			omitNotes: true,
		})
	})

	it('reuses a brief test plan across executions and preserves the plan snapshot used before each result', async () => {
		const { store } = setup()
		await store.run({
			kind: 'save_test_plan',
			question: '¿El servicio usa la configuración guardada?',
			expectation: 'Cambio observado tras reiniciar.',
			uncertainty: false,
		})
		await store.run({ kind: 'run_check', instrumentId: 'service_state' })
		await store.run({ kind: 'run_check', instrumentId: 'service_state' })
		expect(store.getSnapshot().work.testPlan?.version).toBe(1)
		const observations = store.getSnapshot().state.observations
		expect(observations).toHaveLength(2)
		expect(observations[0]?.plan?.planId).toBe('plan-1')
		expect(observations[0]?.plan?.question).toContain('configuración guardada')
		expect(observations[1]?.plan?.version).toBe(1)
		await store.run({
			kind: 'save_test_plan',
			question: '¿Cambió el estado tras detener el servicio?',
			expectation: '',
			uncertainty: true,
		})
		expect(store.getSnapshot().work.testPlan?.version).toBe(2)
		await store.run({ kind: 'run_check', instrumentId: 'service_state' })
		const updated = store.getSnapshot().state.observations[2]
		expect(updated?.plan).toMatchObject({ version: 2, uncertainty: true })
		expect(store.getSnapshot().state.observations[0]?.plan).toMatchObject({
			version: 1,
			question: '¿El servicio usa la configuración guardada?',
		})
	})

	it('invalidates current validity when service configuration changes without deleting history or invalidating on text edits', async () => {
		const { store } = setup()
		await store.run({ kind: 'run_check', instrumentId: 'service_state' })
		const observation = store.getSnapshot().state.observations[0]
		expect(currentObservations(store.getSnapshot())).toHaveLength(1)
		expect(historicalObservations(store.getSnapshot())).toHaveLength(0)
		store.updateWork({
			diagnosisDraft: 'Cambiar una nota no cambia la configuración efectiva.',
			currentConclusion: 'Texto revisado.',
		})
		expect(store.getSnapshot().state.observations[0]?.effectiveVersion).toBe(
			observation?.effectiveVersion,
		)
		expect(currentObservations(store.getSnapshot())).toHaveLength(1)
		await store.run({ kind: 'stop_service' })
		expect(store.getSnapshot().state.observations).toHaveLength(1)
		expect(currentObservations(store.getSnapshot())).toHaveLength(0)
		expect(historicalObservations(store.getSnapshot())).toHaveLength(1)
		await store.run({ kind: 'start_service' })
		// Returning to the exact effective configuration makes that observation
		// correspond to the current version again; its original bytes are intact.
		expect(currentObservations(store.getSnapshot())).toHaveLength(1)
		expect(historicalObservations(store.getSnapshot())).toHaveLength(0)
		await store.run({
			kind: 'save_environment',
			environment: { SETTLEMENT_ARCHIVE_TOKEN: ROTATED_TOKEN },
		})
		expect(currentObservations(store.getSnapshot())).toHaveLength(0)
		expect(historicalObservations(store.getSnapshot())).toHaveLength(1)
	})

	it('runs an automatic intervention review with three conditions and persists its history', async () => {
		const { store, key, storage } = setup()
		expect(store.getSnapshot().state.reviews).toEqual([])
		expect(latestCurrentReview(store.getSnapshot())).toBeNull()
		expect(phaseRequirements(store.getSnapshot())[3]).toEqual([
			['Revisión con la configuración actual', false],
			['Revisiones anteriores', false],
		])
		await store.run({
			kind: 'save_environment',
			environment: { SETTLEMENT_ARCHIVE_TOKEN: ROTATED_TOKEN },
		})
		await store.run({ kind: 'restart_service' })
		const reviewed = await store.run({
			kind: 'run_intervention_review',
			at: '2026-12-16T10:00:00.000Z',
			reviewId: 'review-1',
		})
		expect(reviewed.reviews).toHaveLength(1)
		const review = latestCurrentReview(store.getSnapshot())
		expect(review?.conditions).toHaveLength(3)
		expect(review).toMatchObject({
			reviewId: 'review-1',
			kind: 'automatic',
			requestedBy: 'student',
			at: '2026-12-16T10:00:00.000Z',
			verifierVersion: ANDINAPAY_CASE_VERSIONS.review,
			dataVersion: ANDINAPAY_CASE_VERSIONS.fixtures,
			incidents: [],
		})
		expect(
			review?.conditions.every((condition) => condition.status === 'met'),
		).toBe(true)
		expect(currentReviews(store.getSnapshot())).toHaveLength(1)
		expect(historicalReviews(store.getSnapshot())).toHaveLength(0)
		store.updateWork({
			diagnosisDraft: 'Editar texto no invalida la revisión técnica.',
		})
		expect(currentReviews(store.getSnapshot())).toHaveLength(1)
		await store.run({
			kind: 'save_environment',
			environment: { APP_NAME: 'andinapay2' },
		})
		expect(store.getSnapshot().state.reviews).toHaveLength(1)
		expect(currentReviews(store.getSnapshot())).toHaveLength(0)
		expect(latestCurrentReview(store.getSnapshot())).toBeNull()
		expect(historicalReviews(store.getSnapshot())).toHaveLength(1)
		const restored = createCaseStore(key, storage)
		const reloaded = restored.getSnapshot()
		expect(reloaded.state.reviews).toHaveLength(1)
		expect(reloaded.state.reviews[0]?.effectiveVersion).toBe(
			review?.effectiveVersion,
		)
		expect(reloaded.state.environment.APP_NAME).toBe('andinapay2')
		expect(reloaded.state.serviceEnvironment?.APP_NAME).toBe(
			review?.effective.environment.APP_NAME,
		)
		await restored.run({ kind: 'run_intervention_review' })
		expect(
			latestCurrentReview(restored.getSnapshot())?.conditions,
		).toContainEqual(
			expect.objectContaining({
				conditionId: 'saved_configuration',
				status: 'not_met',
			}),
		)
	})

	it('does not present an execution-time configuration change as a current review', async () => {
		const { store, key, storage } = setup()
		const pending = store.run({
			kind: 'run_intervention_review',
			at: '2026-12-16T10:00:00.000Z',
			reviewId: 'review-race',
		})
		await Promise.resolve()
		const current = store.getSnapshot()
		storage.setItem(
			key,
			JSON.stringify({
				...current,
				state: {
					...current.state,
					serviceStatus: 'stopped' as const,
				},
				revision: current.revision + 1,
			}),
		)
		store.reload()
		await pending
		const snapshot = store.getSnapshot()
		expect(snapshot.state.serviceStatus).toBe('stopped')
		expect(snapshot.state.reviews).toHaveLength(1)
		expect(currentReviews(snapshot)).toHaveLength(0)
		expect(latestCurrentReview(snapshot)).toBeNull()
		expect(historicalReviews(snapshot)).toHaveLength(1)
	})

	it('does not turn saving a decision or navigating into a completed intervention', async () => {
		const { store } = setup()
		store.markNotice()
		store.updateWork({ decision: 'Una decisión todavía sin aplicar.' })
		expect(store.getSnapshot().state.artifactSubmitted).toBe(false)
		expect(store.getSnapshot().state.reportSubmitted).toBe(false)
		const requirements = phaseRequirements(store.getSnapshot())
		expect(requirements[2]).toEqual([['Decisión registrada', true]])
		expect(store.getSnapshot().state.serviceStatus).toBe('running')
	})

	it('prepares without freezing, allows further checks and accepts an incomplete final delivery', async () => {
		const { store, key, storage } = setup()
		await diagnosis(store)
		await store.run({ kind: 'run_check', instrumentId: 'service_state' })
		store.updateWork({
			currentConclusion:
				'No conseguí revertir la exposición histórica; el acceso efectivo sigue pendiente.',
			interpretation:
				'El servicio está en ejecución y aún usa la credencial publicada.',
			reportDraft:
				'Conseguí describir el estado; queda pendiente cambiar la credencial y comprobar la diferencia.',
		})
		await store.run({ kind: 'submit_artifact' })
		expect(store.getSnapshot().state.artifactSubmitted).toBe(false)
		expect(store.getSnapshot().state.reportSubmitted).toBe(false)
		// Can still change configuration and run a last check while preparing.
		await store.run({ kind: 'stop_service' })
		await store.run({ kind: 'run_check', instrumentId: 'service_state' })
		expect(store.getSnapshot().state.observations).toHaveLength(2)
		await store.run({
			kind: 'submit_delivery',
			text: store.getSnapshot().work.reportDraft,
		})
		expect(store.getSnapshot().state.reportSubmitted).toBe(true)
		expect(store.getSnapshot().work.delivery?.report).toContain(
			'queda pendiente',
		)
		expect(store.getSnapshot().work.delivery?.tests).toHaveLength(2)
		await expect(store.run({ kind: 'start_service' })).rejects.toThrow(
			'cerrado',
		)
		await expect(
			store.run({ kind: 'run_check', instrumentId: 'service_state' }),
		).rejects.toThrow('cerrado')
		const restored = createCaseStore(key, storage).getSnapshot()
		expect(restored.state.reportSubmitted).toBe(true)
		expect(restored.work.delivery?.report).toContain('queda pendiente')
		expect(restored.work.deliveryHash).toMatch(/^sha256:[a-f0-9]{64}$/)
	})

	it('records aid offers separately from shown content with version, text, time and context', async () => {
		const { store } = setup()
		const aid = ANDINAPAY_AIDS.find(
			(entry) => entry.aidId === 'ap-foco-intervencion',
		)
		if (!aid) throw new Error('missing aid fixture')
		await store.offerAid(aid)
		const offered = store.getSnapshot().work.aids[0]
		expect(offered).toMatchObject({
			aidId: aid.aidId,
			version: aid.version,
			level: 'foco',
			context: aid.context,
			shownAt: null,
			text: '',
		})
		expect(offered?.offeredAt).toBeTruthy()
		await store.showAid(aid)
		const shown = store.getSnapshot().work.aids[0]
		expect(shown).toMatchObject({
			aidId: aid.aidId,
			version: aid.version,
			text: aid.text,
			context: aid.context,
		})
		expect(shown?.shownAt).toBeTruthy()
		expect(shown?.requestedAt).toBeTruthy()
		expect(shown?.effectiveVersion).toBe(
			andinaPayConfigSignature(store.getSnapshot().state),
		)
	})

	it('keeps historical snapshots readable without fabricating plans, aids or current conclusions', async () => {
		const snapshot = {
			state: {
				...createAndinaPayState(),
				sealedDiagnosis: 'Diagnóstico antiguo.',
				artifactSubmitted: true,
			},
			work: {
				briefingAcknowledged: true,
				diagnosisDraft: 'Borrador antiguo.',
				diagnosisEvidence: [],
				decision: '',
				expected: {},
				interpretation: '',
				reportDraft: '',
				interventionReady: false,
				review: null,
				submittedAt: null,
				reportAt: null,
				testHistory: [
					{
						checkId: 'B1',
						expected: 'Lectura',
						passed: true,
						revision: 1,
						at: '2026-12-01T00:00:00.000Z',
						state: createAndinaPayState(),
					},
				],
				delivery: null,
				deliveryHash: null,
			},
			noticeRead: true,
			revision: 3,
			storageError: null,
		}
		const parsed = parseAndinaPaySnapshot(snapshot)
		expect(parsed.work.currentConclusion).toBe('')
		expect(parsed.work.testPlan).toBeNull()
		expect(parsed.work.aids).toEqual([])
		expect(parsed.work.testHistory).toHaveLength(1)
		expect(parsed.state.observations).toEqual([])
		expect(parsed.state.reviews).toEqual([])
		expect(ANDINAPAY_CASE_VERSIONS.fixtures).toBe('andinapay-fixtures-3')
	})

	it('informa un fallo de almacenamiento sin perder el trabajo en memoria', async () => {
		const store = createCaseStore('case', {
			getItem: () => null,
			setItem: () => {
				throw new Error('quota')
			},
		})
		await store.run({ kind: 'record_evidence', reference: 'AP-H2' })
		expect(store.getSnapshot().state.evidence).toContain('AP-H2')
		expect(store.getSnapshot().storageError).toContain('No se pudo guardar')
	})

	it('libera una presentación rechazada por validación para poder corregirla', async () => {
		const values = new Map<string, string>()
		const storage = {
			getItem: (key: string) => values.get(key) ?? null,
			setItem: (key: string, value: string) => {
				values.set(key, value)
			},
		}
		const key = 'cybersim:andinapay:1:case'
		const client = {
			attemptId: 'ledger-1',
			finalReceipt: null,
			load: async () => null,
			submit: async () => {
				throw new CaseSubmissionError(422, 'INVALID_CASE_EVIDENCE', 'Inválido')
			},
		} as unknown as CaseSubmissionClient
		const store = createCaseStore(key, storage, {
			requireServerConfirmation: true,
		})
		await store.connect(client, 'activity-1')
		store.markNotice()
		store.updateWork({
			diagnosisDraft: 'Una observación.',
			deliverableDrafts: {
				...emptyAndinaPayWork().deliverableDrafts,
				diagnosis: {
					notes: [
						{
							noteId: 'note-1',
							revision: 1,
							noteType: 'observation',
							text: 'Una observación.',
							resourceRefs: [],
						},
					],
					additionalText: '',
					omitNotes: false,
				},
			},
		})
		await expect(
			store.run({ kind: 'submit_diagnosis', text: 'Una observación.' }),
		).rejects.toThrow('Inválido')
		expect(store.getSnapshot().persistence?.pendingCheckpoint).toBeNull()
		expect(store.getSnapshot().persistence?.status).toBe('error')
		store.updateWork({ diagnosisDraft: 'Texto corregido.' })
		expect(store.getSnapshot().work.diagnosisDraft).toBe('Texto corregido.')
	})

	it('ignores stale browser state at startup and clears it when the server has no evidence', async () => {
		const values = new Map<string, string>()
		const storage = {
			getItem: (key: string) => values.get(key) ?? null,
			setItem: (key: string, value: string) => {
				values.set(key, value)
			},
		}
		const key = 'cybersim:andinapay:1:case'
		const noticeKey = 'cybersim:andinapay:1:notice'
		const oldSnapshot = {
			state: {
				...createAndinaPayState(),
				sealedDiagnosis: 'Diagnóstico antiguo en el navegador.',
				evidence: ['AP-H2'],
			},
			work: { ...emptyAndinaPayWork(), diagnosisDraft: 'Borrador antiguo.' },
			noticeRead: true,
			revision: 7,
		}
		values.set(key, JSON.stringify(oldSnapshot))
		values.set(noticeKey, '1')
		values.set(
			`${key}:pending:ledger-1`,
			JSON.stringify({
				operationId: 'old-operation',
				checkpoint: 'draft',
				expectedCaseRevision: 0,
				snapshot: oldSnapshot,
			}),
		)
		const submit = vi.fn()
		const client = {
			attemptId: 'ledger-1',
			finalReceipt: null,
			load: async () => null,
			submit,
		} as unknown as CaseSubmissionClient
		const store = createCaseStore(key, storage, {
			requireServerConfirmation: true,
		})
		expect(store.getSnapshot().noticeRead).toBe(false)
		expect(store.getSnapshot().state.sealedDiagnosis).toBeNull()
		expect(store.getSnapshot().work.diagnosisDraft).toBe('')
		await store.connect(client, 'activity-1')
		expect(store.getSnapshot().noticeRead).toBe(false)
		expect(store.getSnapshot().state.sealedDiagnosis).toBeNull()
		expect(store.getSnapshot().state.evidence).toEqual([])
		expect(store.getSnapshot().work.diagnosisDraft).toBe('')
		expect(store.getSnapshot().persistence?.status).toBe('synchronized')
		expect(submit).not.toHaveBeenCalled()
		expect(values.get(noticeKey)).toBe('0')
		expect(values.get(`${key}:pending:ledger-1`)).toBe('null')
		expect(JSON.parse(values.get(key) ?? '{}')).toMatchObject({
			noticeRead: false,
			state: { sealedDiagnosis: null, evidence: [] },
			work: { diagnosisDraft: '' },
		})
	})

	it('overwrites a different browser copy with the server evidence on connect', async () => {
		const values = new Map<string, string>()
		const storage = {
			getItem: (key: string) => values.get(key) ?? null,
			setItem: (key: string, value: string) => {
				values.set(key, value)
			},
		}
		const key = 'cybersim:andinapay:1:case'
		values.set(
			key,
			JSON.stringify({
				state: {
					...createAndinaPayState(),
					sealedDiagnosis: 'Diagnóstico antiguo en el navegador.',
					evidence: ['AP-H2'],
				},
				work: { ...emptyAndinaPayWork(), diagnosisDraft: 'Borrador antiguo.' },
				noticeRead: true,
				revision: 7,
			}),
		)
		const serverSnapshot = {
			state: {
				...createAndinaPayState(),
				sealedDiagnosis: 'Diagnóstico confirmado en el servidor.',
			},
			work: {
				...emptyAndinaPayWork(),
				diagnosisDraft: 'Borrador del servidor.',
			},
			noticeRead: true,
			revision: 3,
			storageError: null,
		}
		const client = {
			attemptId: 'ledger-1',
			finalReceipt: null,
			load: async () => ({
				revision: 2,
				contentHash: 'sha256:server',
				receipts: [],
				checkpoints: [],
				snapshot: serverSnapshot,
			}),
			submit: vi.fn(),
		} as unknown as CaseSubmissionClient
		const store = createCaseStore(key, storage, {
			requireServerConfirmation: true,
		})
		await store.connect(client, 'activity-1')
		expect(store.getSnapshot().noticeRead).toBe(true)
		expect(store.getSnapshot().state.sealedDiagnosis).toBe(
			'Diagnóstico confirmado en el servidor.',
		)
		expect(store.getSnapshot().state.evidence).toEqual([])
		expect(store.getSnapshot().work.diagnosisDraft).toBe(
			'Borrador del servidor.',
		)
		expect(store.getSnapshot().persistence?.serverRevision).toBe(2)
		expect(store.getSnapshot().persistence?.contentHash).toBe('sha256:server')
		expect(values.get('cybersim:andinapay:1:notice')).toBe('1')
		expect(JSON.parse(values.get(key) ?? '{}')).toMatchObject({
			state: { sealedDiagnosis: 'Diagnóstico confirmado en el servidor.' },
			work: { diagnosisDraft: 'Borrador del servidor.' },
			persistence: { serverRevision: 2, contentHash: 'sha256:server' },
		})
	})
})
