import {
	BV_CODE_REFERENCE,
	BV_REFERENCE_CONFIG,
	type BvReviewConditionResult,
	type BvReviewEvaluation,
	createBibliotecaVivaCaseState,
	emptyBibliotecaVivaWork,
} from '@cybersim/exercises'
import { describe, expect, it, vi } from 'vitest'

import {
	createBibliotecaVivaStore,
	currentBibliotecaVivaReview,
} from '../src/visual/features/bibliotecaviva/state/caseProgress'
import { lineDiff } from '../src/visual/features/bibliotecaviva/utils/diff'

function memory() {
	const values = new Map<string, string>()
	return {
		values,
		getItem: (key: string) => values.get(key) ?? null,
		setItem: vi.fn((key: string, value: string) => {
			values.set(key, value)
		}),
	}
}

function fakeEvaluation(savedRevisionId: string | null): BvReviewEvaluation {
	const saved: BvReviewConditionResult =
		savedRevisionId === null
			? {
					conditionId: 'saved_version',
					status: 'met',
					summary: 'El portal usa los cambios guardados.',
				}
			: {
					conditionId: 'saved_version',
					status: 'not_met',
					summary: 'Hay un cambio guardado que el portal todavía no usa.',
				}
	const conditions: readonly BvReviewConditionResult[] = [
		saved,
		{
			conditionId: 'privacy',
			status: 'met',
			summary: 'La búsqueda respetó el historial de cada sesión comprobada.',
		},
		{
			conditionId: 'usual_searches',
			status: 'met',
			summary: 'Las búsquedas habituales devolvieron los préstamos esperados.',
		},
	]
	return { conditions, incidents: [] }
}

function store() {
	const storage = memory()
	const instance = createBibliotecaVivaStore('test:bibliotecaviva', storage, {
		requireServerConfirmation: false,
		evaluateReview: async (_config, _appliedId, savedId) =>
			fakeEvaluation(savedId),
	})
	return { instance, storage }
}

describe('BibliotecaViva local case store', () => {
	it('loads the saved version only on restart and restores it from storage', async () => {
		const { instance, storage } = store()
		expect(instance.getSnapshot().state.appliedRevision.id).toBe('R0')

		await instance.run({
			kind: 'select_draft',
			config: BV_REFERENCE_CONFIG,
			code: BV_CODE_REFERENCE,
		})
		expect(instance.getSnapshot().state.draftRevision).not.toBeNull()
		expect(instance.getSnapshot().state.appliedRevision.id).toBe('R0')

		await instance.run({ kind: 'save_revision' })
		expect(instance.getSnapshot().state.savedRevision?.id).toBe('R1')
		expect(instance.getSnapshot().state.appliedRevision.id).toBe('R0')

		await instance.run({ kind: 'restart_service' })
		expect(instance.getSnapshot().state.appliedRevision.id).toBe('R1')
		expect(
			instance.getSnapshot().state.appliedRevision.config.constructor,
		).toBe('positional')
		expect(instance.getSnapshot().state.savedRevision).toBeNull()
		const restored = createBibliotecaVivaStore('test:bibliotecaviva', storage, {
			requireServerConfirmation: false,
		})
		expect(restored.getSnapshot().state.appliedRevision.id).toBe('R1')
		expect(restored.getSnapshot().state.savedRevision).toBeNull()
	})

	it('leaves a draft in the editor even if the service restarts', async () => {
		const { instance } = store()
		await instance.run({
			kind: 'select_draft',
			config: BV_REFERENCE_CONFIG,
			code: BV_CODE_REFERENCE,
		})
		await instance.run({ kind: 'restart_service' })
		expect(instance.getSnapshot().state.appliedRevision.id).toBe('R0')
		await instance.run({ kind: 'save_revision' })
		await instance.run({
			kind: 'select_draft',
			config: BV_REFERENCE_CONFIG,
			code: BV_CODE_REFERENCE,
		})
		await instance.run({ kind: 'restart_service' })
		expect(instance.getSnapshot().state.appliedRevision.id).toBe('R1')
		expect(instance.getSnapshot().state.draftRevision?.id).toBe('R2')
	})

	it('restores a stopped service and loads only saved changes when started', async () => {
		const { instance, storage } = store()
		await instance.run({ kind: 'stop_service' })
		await instance.run({
			kind: 'select_draft',
			config: BV_REFERENCE_CONFIG,
			code: BV_CODE_REFERENCE,
		})
		await instance.run({ kind: 'save_revision' })
		const resumed = createBibliotecaVivaStore('test:bibliotecaviva', storage, {
			requireServerConfirmation: false,
		})
		expect(resumed.getSnapshot().state).toMatchObject({
			serviceStatus: 'stopped',
			appliedRevision: { id: 'R0' },
			savedRevision: { id: 'R1' },
		})
		await expect(
			resumed.run({ kind: 'run_intervention_review' }),
		).rejects.toThrow(/servicio.*detenido/)
		await resumed.run({ kind: 'start_service' })
		expect(resumed.getSnapshot().state).toMatchObject({
			serviceStatus: 'running',
			appliedRevision: { id: 'R1' },
			savedRevision: null,
		})
		await resumed.run({ kind: 'stop_service' })
		await resumed.run({ kind: 'restart_service' })
		expect(resumed.getSnapshot().state).toMatchObject({
			serviceStatus: 'running',
			appliedRevision: { id: 'R1' },
		})
	})

	it('keeps the previous version in use when restart cannot be saved and allows retry', async () => {
		const { instance, storage } = store()
		await instance.run({
			kind: 'select_draft',
			config: BV_REFERENCE_CONFIG,
			code: BV_CODE_REFERENCE,
		})
		await instance.run({ kind: 'save_revision' })
		storage.setItem.mockImplementationOnce(() => {
			throw new Error('storage unavailable')
		})
		await expect(instance.run({ kind: 'restart_service' })).rejects.toThrow(
			/No se pudo guardar/,
		)
		expect(instance.getSnapshot().state.appliedRevision.id).toBe('R0')
		expect(instance.getSnapshot().state.savedRevision?.id).toBe('R1')
		await instance.run({ kind: 'restart_service' })
		expect(instance.getSnapshot().state.appliedRevision.id).toBe('R1')
	})

	it('edits, saves and discards historial.py from a new attempt with an empty diagnosis until the service loads it', async () => {
		const { instance } = store()
		expect(instance.getSnapshot().state.noticeRead).toBe(false)
		expect(instance.getSnapshot().work.diagnosisDraft).toBe('')
		await instance.run({
			kind: 'select_draft',
			config: BV_REFERENCE_CONFIG,
			code: BV_CODE_REFERENCE,
		})
		expect(instance.getSnapshot().state.draftRevision?.id).toBe('R1')
		await instance.run({ kind: 'save_revision' })
		expect(instance.getSnapshot().state.savedRevision?.id).toBe('R1')
		expect(instance.getSnapshot().state.appliedRevision.id).toBe('R0')

		await instance.run({
			kind: 'select_draft',
			config: BV_REFERENCE_CONFIG,
			code: BV_CODE_REFERENCE,
		})
		expect(instance.getSnapshot().state.draftRevision?.id).toBe('R2')
		await instance.run({ kind: 'discard_draft' })
		expect(instance.getSnapshot().state.draftRevision).toBeNull()
		expect(instance.getSnapshot().state.savedRevision?.id).toBe('R1')
		expect(instance.getSnapshot().work.diagnosisDraft).toBe('')

		await instance.run({ kind: 'restart_service' })
		expect(instance.getSnapshot().state.appliedRevision.id).toBe('R1')
		expect(instance.getSnapshot().state.savedRevision).toBeNull()
	})

	it('persists direct diagnosis and decision text and restores them from storage', async () => {
		const { instance, storage } = store()
		await instance.run({ kind: 'mark_notice_read' })
		instance.updateWork({
			diagnosisDraft: 'El título se inserta dentro de la consulta.',
			decision: 'Separaré los valores de la consulta.',
		})
		const snapshot = instance.getSnapshot()
		expect(snapshot.state.noticeRead).toBe(true)
		expect(snapshot.work.diagnosisDraft).toContain('consulta')

		const restored = createBibliotecaVivaStore('test:bibliotecaviva', storage, {
			requireServerConfirmation: false,
		})
		expect(restored.getSnapshot().state.noticeRead).toBe(true)
		expect(restored.getSnapshot().work.diagnosisDraft).toContain('consulta')
		expect(restored.getSnapshot().work.decision).toContain('Separaré')
	})

	it('records automatic reviews and invalidates them only on saved or applied changes', async () => {
		const { instance } = store()
		expect(currentBibliotecaVivaReview(instance.getSnapshot())).toBeNull()
		await instance.run({
			kind: 'run_intervention_review',
			at: '2026-10-26T10:00:00.000Z',
			reviewId: 'review-1',
		})
		let review = currentBibliotecaVivaReview(instance.getSnapshot())
		expect(review).toMatchObject({
			reviewId: 'review-1',
			appliedRevisionId: 'R0',
			appliedRevisionNumber: 0,
			savedRevisionId: null,
			revision: 1,
			incidents: [],
		})
		expect(
			review?.conditions.every((condition) => condition.status === 'met'),
		).toBe(true)
		await instance.run({ kind: 'stop_service' })
		expect(currentBibliotecaVivaReview(instance.getSnapshot())).toBeNull()
		await instance.run({ kind: 'start_service' })
		expect(currentBibliotecaVivaReview(instance.getSnapshot())).toBe(review)

		instance.updateWork({ diagnosisDraft: 'Editar una nota no invalida.' })
		await instance.run({
			kind: 'select_draft',
			config: BV_REFERENCE_CONFIG,
			code: BV_CODE_REFERENCE,
		})
		expect(currentBibliotecaVivaReview(instance.getSnapshot())).not.toBeNull()

		await instance.run({ kind: 'save_revision' })
		expect(currentBibliotecaVivaReview(instance.getSnapshot())).toBeNull()
		expect(instance.getSnapshot().state.reviews).toHaveLength(1)

		await instance.run({ kind: 'restart_service' })
		expect(currentBibliotecaVivaReview(instance.getSnapshot())).toBeNull()
		await instance.run({
			kind: 'run_intervention_review',
			at: '2026-10-26T10:10:00.000Z',
		})
		review = currentBibliotecaVivaReview(instance.getSnapshot())
		expect(review).toMatchObject({
			appliedRevisionId: 'R1',
			appliedRevisionNumber: 1,
			revision: 2,
		})
		expect(instance.getSnapshot().state.reviews).toHaveLength(2)
	})

	it('closes once with a captured closure and keeps drafts as drafts before that', async () => {
		const { instance, storage } = store()
		instance.updateWork({
			diagnosisDraft: 'El texto se inserta en la consulta.',
			decision: 'Separé los valores.',
			reportDraft: 'El historial respeta cada sesión.',
		})
		await instance.run({
			kind: 'run_intervention_review',
			at: '2026-10-26T10:00:00.000Z',
		})
		expect(instance.getSnapshot().state.reportSubmitted).toBe(false)
		expect(instance.getSnapshot().work.closure).toBeNull()
		await instance.run({
			kind: 'submit_report',
			text: 'El historial respeta cada sesión.',
		})
		const snapshot = instance.getSnapshot()
		expect(snapshot.state.artifactSubmitted).toBe(true)
		expect(snapshot.state.reportSubmitted).toBe(true)
		expect(snapshot.work.closure).toMatchObject({
			diagnosis: 'El texto se inserta en la consulta.',
			decision: 'Separé los valores.',
			report: 'El historial respeta cada sesión.',
			appliedRevision: snapshot.state.appliedRevision,
		})
		expect(snapshot.work.closure?.reviews).toHaveLength(1)
		const restored = createBibliotecaVivaStore('test:bibliotecaviva', storage, {
			requireServerConfirmation: false,
		})
		expect(restored.getSnapshot().state.reportSubmitted).toBe(true)
		expect(restored.getSnapshot().work.closure?.report).toBe(
			'El historial respeta cada sesión.',
		)
		await expect(
			restored.run({ kind: 'submit_report', text: 'Otra vez.' }),
		).rejects.toThrow(/cerrado/)
	})

	it('enforces read-only locks for query edits and keeps report editing for a frozen technical attempt', async () => {
		const { instance } = store()
		instance.setWritable(false)
		await expect(
			instance.run({
				kind: 'select_draft',
				config: BV_REFERENCE_CONFIG,
				code: BV_CODE_REFERENCE,
			}),
		).rejects.toThrow(/solo lectura/)
		instance.updateWork({ diagnosisDraft: 'No debe cambiar.' })
		expect(instance.getSnapshot().work.diagnosisDraft).toBe('')

		const locked = store().instance
		await locked.run({
			kind: 'select_draft',
			config: BV_REFERENCE_CONFIG,
			code: BV_CODE_REFERENCE,
		})
		locked.setWritable(false)
		await expect(locked.run({ kind: 'save_revision' })).rejects.toThrow(
			/solo lectura/,
		)
		await expect(locked.run({ kind: 'discard_draft' })).rejects.toThrow(
			/solo lectura/,
		)
		expect(locked.getSnapshot().state.draftRevision?.id).toBe('R1')

		const legacyStorage = memory()
		legacyStorage.setItem(
			'legacy:bibliotecaviva',
			JSON.stringify({
				state: {
					...createBibliotecaVivaCaseState(),
					artifactSubmitted: true,
					reportSubmitted: false,
				},
				work: {
					...emptyBibliotecaVivaWork(),
					diagnosisDraft: 'Diagnóstico congelado.',
					decision: 'Decisión congelada.',
					reportDraft: 'Informe en curso.',
				},
				revision: 2,
				storageError: null,
			}),
		)
		const legacy = createBibliotecaVivaStore(
			'legacy:bibliotecaviva',
			legacyStorage,
			{
				requireServerConfirmation: false,
				evaluateReview: async () => fakeEvaluation(null),
			},
		)
		legacy.updateWork({
			diagnosisDraft: 'No debe cambiar.',
			reportDraft: 'Informe final completado.',
		})
		expect(legacy.getSnapshot().work.diagnosisDraft).toBe(
			'Diagnóstico congelado.',
		)
		expect(legacy.getSnapshot().work.reportDraft).toBe(
			'Informe final completado.',
		)
		await legacy.run({
			kind: 'submit_report',
			text: 'Informe final completado.',
		})
		expect(legacy.getSnapshot().state.reportSubmitted).toBe(true)
		expect(legacy.getSnapshot().work.closure).toBeNull()
	})
})

describe('BibliotecaViva diff', () => {
	it('marks the changed query line while keeping the rest stable', () => {
		const rows = lineDiff(
			['def f():', "  sql = 'a'", '  return sql'],
			['def f():', '  sql = ?', '  return sql'],
		)
		expect(rows.filter((row) => row.kind === 'removed')).toHaveLength(1)
		expect(rows.filter((row) => row.kind === 'added')).toHaveLength(1)
		expect(rows.filter((row) => row.kind === 'same')).toHaveLength(2)
	})
})
