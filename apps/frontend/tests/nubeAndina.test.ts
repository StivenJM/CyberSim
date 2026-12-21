import {
	createNubeAndinaCaseState,
	documentById,
	emptyNubeAndinaWork,
	evaluateNubeAndinaReview,
	ND_FIXTURES_VERSION,
	ND_FLOW_VERSION,
	ND_INITIAL_REVISION,
	ND_REVIEW_CONDITIONS,
	ND_REVIEW_VERSION,
	ND_VERIFIER_VERSION,
	type NdReviewConditionResult,
	type NdReviewEvaluation,
} from '@cybersim/exercises'
import { describe, expect, it } from 'vitest'

import { executeNdSample } from '../src/visual/features/nubeandina/engine'
import {
	createNubeAndinaStore,
	currentNubeAndinaReview,
} from '../src/visual/features/nubeandina/state/caseProgress'

const AT = '2026-10-20T10:05:00Z'

function memory() {
	const values = new Map<string, string>()
	return {
		values,
		getItem: (key: string) => values.get(key) ?? null,
		setItem: (key: string, value: string) => {
			values.set(key, value)
		},
	}
}

function fakeEvaluation(savedRevisionId: string | null): NdReviewEvaluation {
	const saved: NdReviewConditionResult =
		savedRevisionId === null
			? {
					conditionId: 'saved_configuration',
					status: 'met',
					summary: 'La aplicación usa la revisión guardada.',
				}
			: {
					conditionId: 'saved_configuration',
					status: 'not_met',
					summary: 'Hay un cambio guardado que la aplicación todavía no usa.',
				}
	const conditions: readonly NdReviewConditionResult[] = [
		saved,
		{
			conditionId: 'valid_sessions',
			status: 'met',
			summary:
				'Las sesiones válidas recuperaron sus datos y conservaron sus permisos.',
		},
		{
			conditionId: 'invalid_sessions',
			status: 'met',
			summary:
				'Las sesiones inválidas se rechazaron y el espacio quedó intacto.',
		},
		{
			conditionId: 'interrupted_restore',
			status: 'met',
			summary:
				'Cuando se interrumpió la restauración, el espacio anterior quedó intacto.',
		},
	]
	return { conditions, incidents: [] }
}

function store(
	evaluateReview = async (
		_revision: unknown,
		_appliedId: string,
		savedId: string | null,
	) => fakeEvaluation(savedId),
) {
	const storage = memory()
	const instance = createNubeAndinaStore('test:nubeandina', storage, {
		requireServerConfirmation: false,
		evaluateReview: evaluateReview as never,
	})
	return { instance, storage }
}

describe('NubeAndina local case store', () => {
	it('keeps draft, saved and applied revisions distinct as a single revision', async () => {
		const { instance } = store()
		expect(instance.getSnapshot().state.appliedRevision.id).toBe('R0')

		await instance.run({
			kind: 'select_draft',
			diff: 'N3',
			commit: 'staged',
			dependency: '1.4.0',
		})
		expect(instance.getSnapshot().state.draftRevision?.id).toBe('R1')
		expect(instance.getSnapshot().state.appliedRevision.id).toBe('R0')

		await instance.run({ kind: 'save_revision' })
		expect(instance.getSnapshot().state.savedRevision?.id).toBe('R1')
		expect(instance.getSnapshot().state.appliedRevision.id).toBe('R0')

		await instance.run({
			kind: 'select_draft',
			diff: 'N3',
			commit: 'staged',
			dependency: '1.5.0',
		})
		expect(instance.getSnapshot().state.draftRevision).toMatchObject({
			id: 'R2',
			diff: 'N3',
			commit: 'staged',
			dependency: '1.5.0',
		})
		await instance.run({ kind: 'save_revision' })
		expect(instance.getSnapshot().state.savedRevision).toMatchObject({
			id: 'R2',
			diff: 'N3',
			commit: 'staged',
			dependency: '1.5.0',
		})
		await instance.run({ kind: 'apply_revision' })
		const state = instance.getSnapshot().state
		expect(state.appliedRevision).toMatchObject({
			id: 'R2',
			diff: 'N3',
			commit: 'staged',
			dependency: '1.5.0',
		})
		expect(state.savedRevision).toBeNull()
	})

	it('saves an option revision and loads it only from Despliegue', async () => {
		const { instance } = store()
		await instance.run({
			kind: 'select_draft',
			diff: 'O4',
			commit: 'staged',
			dependency: '1.4.0',
		})
		expect(instance.getSnapshot().state.draftRevision).toMatchObject({
			diff: 'O4',
			commit: 'staged',
			label: 'Opción 4',
		})
		await instance.run({ kind: 'save_revision' })
		expect(instance.getSnapshot().state.savedRevision).toMatchObject({
			diff: 'O4',
			label: 'Opción 4',
		})
		expect(instance.getSnapshot().state.appliedRevision.diff).toBe('N0')
		await instance.run({ kind: 'restart_service' })
		expect(instance.getSnapshot().state.appliedRevision).toMatchObject({
			diff: 'O4',
			commit: 'staged',
			label: 'Opción 4',
		})
		expect(instance.getSnapshot().state.savedRevision).toBeNull()
	})

	it('keeps drafts while Despliegue starts, stops and loads a saved change', async () => {
		const { instance } = store()
		await instance.run({
			kind: 'select_draft',
			diff: 'N3',
			commit: 'staged',
			dependency: '1.4.0',
		})
		await instance.run({ kind: 'save_revision' })
		expect(instance.getSnapshot().state.savedRevision?.id).toBe('R1')
		expect(instance.getSnapshot().state.appliedRevision.id).toBe('R0')
		await instance.run({ kind: 'restart_service' })
		expect(instance.getSnapshot().state.appliedRevision.id).toBe('R1')
		expect(instance.getSnapshot().state.savedRevision).toBeNull()
		await instance.run({ kind: 'stop_service' })
		expect(instance.getSnapshot().state.serviceStatus).toBe('stopped')
		await instance.run({
			kind: 'select_draft',
			diff: 'N3',
			commit: 'eager',
			dependency: '1.4.0',
		})
		await instance.run({ kind: 'start_service' })
		expect(instance.getSnapshot().state.serviceStatus).toBe('running')
		expect(instance.getSnapshot().state.draftRevision?.commit).toBe('eager')
		await instance.run({
			kind: 'mark_material_seen',
			materialId: 'nd:evidence:S04',
		})
		expect(instance.getSnapshot().state.materialsSeen).toEqual([
			'nd:evidence:S04',
		])
	})

	it('records real service operations and accepts legacy snapshots without the log', async () => {
		const { instance } = store()
		await instance.run({ kind: 'stop_service' })
		await instance.run({ kind: 'start_service' })
		await instance.run({
			kind: 'record_service_operation',
			action: 'restart',
			outcome: 'error',
		})
		expect(instance.getSnapshot().state.serviceOperations).toEqual([
			{
				id: 'SVC-1',
				at: expect.any(String),
				action: 'stop',
				outcome: 'success',
			},
			{
				id: 'SVC-2',
				at: expect.any(String),
				action: 'start',
				outcome: 'success',
			},
			{
				id: 'SVC-3',
				at: expect.any(String),
				action: 'restart',
				outcome: 'error',
			},
		])
		const legacyStorage = memory()
		const legacyState: Partial<ReturnType<typeof createNubeAndinaCaseState>> = {
			...createNubeAndinaCaseState(),
		}
		delete legacyState.serviceOperations
		legacyStorage.setItem(
			'legacy:nubeandina-service',
			JSON.stringify({
				state: {
					...legacyState,
					serviceStatus: 'stopped',
				},
				work: emptyNubeAndinaWork(),
				revision: 1,
				storageError: null,
			}),
		)
		const legacy = createNubeAndinaStore(
			'legacy:nubeandina-service',
			legacyStorage,
			{ requireServerConfirmation: false },
		)
		expect(legacy.getSnapshot().state.serviceStatus).toBe('stopped')
		expect(legacy.getSnapshot().state.serviceOperations).toEqual([])
	})

	it('requires a draft to save and a saved revision without draft to apply', async () => {
		const { instance } = store()
		await expect(instance.run({ kind: 'save_revision' })).rejects.toThrow(
			/No hay cambios para guardar/,
		)
		await expect(instance.run({ kind: 'discard_draft' })).rejects.toThrow(
			/borrador/,
		)
		await expect(instance.run({ kind: 'apply_revision' })).rejects.toThrow(
			/Guarda una revisión/,
		)
		await instance.run({
			kind: 'select_draft',
			diff: 'N3',
			commit: 'staged',
			dependency: '1.4.0',
		})
		await expect(instance.run({ kind: 'apply_revision' })).rejects.toThrow(
			/Hay cambios sin guardar/,
		)
		await instance.run({ kind: 'discard_draft' })
		expect(instance.getSnapshot().state.draftRevision).toBeNull()
	})

	it('blocks revisions and text in a read-only attempt', async () => {
		const { instance } = store()
		instance.setWritable(false)
		await expect(
			instance.run({
				kind: 'select_draft',
				diff: 'N3',
				commit: 'staged',
				dependency: '1.4.0',
			}),
		).rejects.toThrow(/solo lectura/)
		instance.updateWork({ diagnosisDraft: 'No debe cambiar.' })
		expect(instance.getSnapshot().work.diagnosisDraft).toBe('')
	})

	it('records automatic reviews and invalidates them only on saved or applied changes', async () => {
		const { instance } = store()
		expect(currentNubeAndinaReview(instance.getSnapshot())).toBeNull()
		await instance.run({
			kind: 'run_intervention_review',
			at: AT,
			reviewId: 'review-1',
		})
		let review = currentNubeAndinaReview(instance.getSnapshot())
		expect(review).toMatchObject({
			reviewId: 'review-1',
			appliedRevisionId: 'R0',
			appliedRevisionNumber: 0,
			savedRevisionId: null,
			verifierVersion: ND_REVIEW_VERSION,
			dataVersion: ND_FIXTURES_VERSION,
			revision: 1,
			incidents: [],
		})
		expect(review?.conditions.map((entry) => entry.conditionId)).toEqual(
			ND_REVIEW_CONDITIONS.map((entry) => entry.id),
		)

		instance.updateWork({ diagnosisDraft: 'Editar una nota no invalida.' })
		await instance.run({
			kind: 'select_draft',
			diff: 'N3',
			commit: 'staged',
			dependency: '1.4.0',
		})
		expect(currentNubeAndinaReview(instance.getSnapshot())).not.toBeNull()

		await instance.run({ kind: 'save_revision' })
		expect(currentNubeAndinaReview(instance.getSnapshot())).toBeNull()
		expect(instance.getSnapshot().state.reviews).toHaveLength(1)

		await instance.run({ kind: 'apply_revision' })
		expect(currentNubeAndinaReview(instance.getSnapshot())).toBeNull()
		await instance.run({ kind: 'run_intervention_review', at: AT })
		review = currentNubeAndinaReview(instance.getSnapshot())
		expect(review).toMatchObject({
			reviewId: 'review-2',
			appliedRevisionId: 'R1',
			appliedRevisionNumber: 1,
			revision: 2,
		})
		expect(instance.getSnapshot().state.reviews).toHaveLength(2)
	})

	it('marks a saved configuration as not met in the review and keeps unique review ids', async () => {
		const { instance } = store()
		await instance.run({
			kind: 'select_draft',
			diff: 'N3',
			commit: 'staged',
			dependency: '1.4.0',
		})
		await instance.run({ kind: 'save_revision' })
		await instance.run({
			kind: 'run_intervention_review',
			at: AT,
			reviewId: 'review-x',
		})
		const review = currentNubeAndinaReview(instance.getSnapshot())
		expect(review?.savedRevisionId).toBe('R1')
		expect(review?.conditions[0]).toMatchObject({
			conditionId: 'saved_configuration',
			status: 'not_met',
		})
		await instance.run({
			kind: 'run_intervention_review',
			at: AT,
			reviewId: 'review-x',
		})
		expect(
			instance.getSnapshot().state.reviews.map((entry) => entry.reviewId),
		).toEqual(['review-x', 'review-x-2'])
		await instance.run({ kind: 'apply_revision' })
		expect(currentNubeAndinaReview(instance.getSnapshot())).toBeNull()

		const real = await evaluateNubeAndinaReview(
			{ diff: 'N3', commit: 'staged', dependency: '1.4.0' },
			'R1',
			null,
		)
		expect(real.conditions.every((entry) => entry.status === 'met')).toBe(true)
	})

	it('closes once with a captured closure and keeps the stored copy immutable', async () => {
		const { instance, storage } = store()
		instance.updateWork({
			diagnosisDraft: 'Diagnóstico actual.',
			decision: 'Aplicar restauración segura.',
		})
		const document = documentById('S01')
		if (!document) throw new Error('missing S01')
		const execution = await executeNdSample({
			id: 'NA-EX-001',
			at: AT,
			document,
			revision: ND_INITIAL_REVISION,
			origin: 'student',
			savedSessions: [],
		})
		await instance.run({ kind: 'record_execution', execution })
		await instance.run({
			kind: 'run_intervention_review',
			at: AT,
			reviewId: 'review-1',
		})
		expect(instance.getSnapshot().state.reportSubmitted).toBe(false)
		expect(instance.getSnapshot().work.closure).toBeNull()
		await instance.run({
			kind: 'submit_report',
			text: 'Informe final del incidente.',
		})
		const snapshot = instance.getSnapshot()
		expect(snapshot.state.artifactSubmitted).toBe(true)
		expect(snapshot.state.reportSubmitted).toBe(true)
		expect(snapshot.state.sealedDiagnosis).toBeNull()
		expect(snapshot.work.closure).toMatchObject({
			report: 'Informe final del incidente.',
			diagnosis: 'Diagnóstico actual.',
			decision: 'Aplicar restauración segura.',
			appliedRevision: snapshot.state.appliedRevision,
			verification: null,
			versions: {
				flow: ND_FLOW_VERSION,
				review: ND_REVIEW_VERSION,
				fixtures: ND_FIXTURES_VERSION,
				verifier: ND_VERIFIER_VERSION,
			},
		})
		expect(snapshot.work.closure?.executions).toHaveLength(1)
		expect(snapshot.work.closure?.reviews).toHaveLength(1)
		const restored = createNubeAndinaStore('test:nubeandina', storage, {
			requireServerConfirmation: false,
		})
		expect(restored.getSnapshot().state.reportSubmitted).toBe(true)
		expect(restored.getSnapshot().work.closure?.report).toBe(
			'Informe final del incidente.',
		)
		await expect(
			restored.run({ kind: 'submit_report', text: 'Otra vez.' }),
		).rejects.toThrow(/cerrado/)
	})

	it('keeps the legacy frozen technical delivery and completes only its report', async () => {
		const storage = memory()
		storage.setItem(
			'legacy:nubeandina',
			JSON.stringify({
				state: {
					...createNubeAndinaCaseState(),
					sealedDiagnosis: 'Diagnóstico inicial.',
					artifactSubmitted: true,
					reportSubmitted: false,
				},
				work: {
					...emptyNubeAndinaWork(),
					diagnosisDraft: 'Diagnóstico congelado.',
					decision: 'Decisión congelada.',
					reportDraft: 'Informe en curso.',
				},
				revision: 2,
				storageError: null,
			}),
		)
		const legacy = createNubeAndinaStore('legacy:nubeandina', storage, {
			requireServerConfirmation: false,
		})
		legacy.updateWork({
			diagnosisDraft: 'No debe cambiar.',
			decision: 'No debe cambiar.',
			reportDraft: 'Informe final completado.',
		})
		expect(legacy.getSnapshot().work.diagnosisDraft).toBe(
			'Diagnóstico congelado.',
		)
		expect(legacy.getSnapshot().work.decision).toBe('Decisión congelada.')
		expect(legacy.getSnapshot().work.reportDraft).toBe(
			'Informe final completado.',
		)
		await expect(
			legacy.run({
				kind: 'select_draft',
				diff: 'N3',
				commit: 'staged',
				dependency: '1.4.0',
			}),
		).rejects.toThrow(/congelada/)
		await expect(legacy.run({ kind: 'discard_draft' })).rejects.toThrow(
			/congelada/,
		)
		await legacy.run({
			kind: 'submit_report',
			text: 'Informe final completado.',
		})
		expect(legacy.getSnapshot().state.reportSubmitted).toBe(true)
		expect(legacy.getSnapshot().work.closure).toBeNull()
	})
})
