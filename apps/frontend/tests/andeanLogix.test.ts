import {
	AL_FIXTURES_VERSION,
	AL_FLOW_VERSION,
	AL_INITIAL_REVISION,
	AL_REVIEW_VERSION,
	AL_VERIFIER_VERSION,
	type AlConfig,
	type AlRevision,
	createAndeanLogixCaseState,
	emptyAndeanLogixWork,
	runAndeanLogixExecution,
} from '@cybersim/exercises'
import { describe, expect, it } from 'vitest'

import {
	createAndeanLogixStore,
	currentAndeanLogixReview,
} from '../src/visual/features/andeanlogix/state/caseProgress'

const REFERENCE: AlConfig = {
	guard: 'server_roles',
	maintenanceBypass: false,
	adminIngress: 'ops_only',
	adminService: true,
	publicTracking: true,
}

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

function store() {
	const storage = memory()
	const instance = createAndeanLogixStore('test:andeanlogix', storage, {
		requireServerConfirmation: false,
	})
	return { instance, storage }
}

function trackingExecution(revision: AlRevision) {
	return runAndeanLogixExecution({
		at: '2026-03-02T10:05:00Z',
		id: 'E1',
		origin: 'student',
		revision,
		request: {
			action: 'tracking',
			method: 'GET',
			network: 'public',
			actor: 'anonymous',
			target: 'SH-301',
		},
		maintenance: false,
		precondition: 'clean',
		expectation: '',
		expectationRecordedAfterRun: false,
	})
}

describe('AndeanLogix local case store', () => {
	it('does not run a review while the service is stopped', async () => {
		const { instance } = store()
		await instance.run({ kind: 'stop_service' })
		await expect(
			instance.run({ kind: 'run_intervention_review' }),
		).rejects.toThrow('El servicio está detenido.')
		expect(instance.getSnapshot().state.reviews).toHaveLength(0)
	})

	it('does not exceed the persisted review limit', async () => {
		const { instance, storage } = store()
		await instance.run({ kind: 'run_intervention_review' })
		const snapshot = instance.getSnapshot()
		const firstReview = snapshot.state.reviews[0]
		if (!firstReview) throw new Error('missing review')
		const reviews = Array.from({ length: 100 }, (_, index) => ({
			...firstReview,
			reviewId: `review-${index + 1}`,
			revision: index + 1,
		}))
		storage.setItem(
			'test:limit',
			JSON.stringify({ ...snapshot, state: { ...snapshot.state, reviews } }),
		)
		const limited = createAndeanLogixStore('test:limit', storage, {
			requireServerConfirmation: false,
		})
		await expect(
			limited.run({ kind: 'run_intervention_review' }),
		).rejects.toThrow('Se alcanzó el límite de comprobaciones de este intento.')
		expect(limited.getSnapshot().state.reviews).toHaveLength(100)
	})
	it('edits, saves and applies the five-field configuration without a sealed diagnosis', async () => {
		const { instance } = store()
		expect(instance.getSnapshot().state.sealedDiagnosis).toBeNull()
		expect(instance.getSnapshot().state.appliedRevision.id).toBe('R0')

		await instance.run({
			kind: 'select_draft',
			config: REFERENCE,
			label: 'Sesión y política del servicio',
		})
		expect(instance.getSnapshot().state.draftRevision).toMatchObject({
			id: 'R1',
			number: 1,
			config: REFERENCE,
		})
		expect(instance.getSnapshot().state.appliedRevision.id).toBe('R0')
		await expect(instance.run({ kind: 'apply_revision' })).rejects.toThrow(
			/Hay cambios sin guardar/,
		)

		await instance.run({ kind: 'save_revision' })
		expect(instance.getSnapshot().state.savedRevision?.id).toBe('R1')
		expect(instance.getSnapshot().state.appliedRevision.id).toBe('R0')

		await instance.run({
			kind: 'select_draft',
			config: { ...REFERENCE, publicTracking: false },
			label: 'Sesión y política del servicio',
		})
		expect(instance.getSnapshot().state.draftRevision?.id).toBe('R2')
		await instance.run({ kind: 'discard_draft' })
		expect(instance.getSnapshot().state.draftRevision).toBeNull()
		expect(instance.getSnapshot().state.savedRevision?.id).toBe('R1')

		await instance.run({ kind: 'apply_revision' })
		expect(instance.getSnapshot().state.appliedRevision).toMatchObject({
			id: 'R1',
			config: REFERENCE,
		})
		expect(instance.getSnapshot().state.savedRevision).toBeNull()
	})

	it('keeps drafts while Despliegue starts, stops and loads a saved change', async () => {
		const { instance } = store()
		await instance.run({
			kind: 'select_draft',
			config: REFERENCE,
			label: 'Sesión y política del servicio',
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
			config: { ...REFERENCE, guard: 'session_only' },
			label: 'Borrador',
		})
		await instance.run({ kind: 'start_service' })
		expect(instance.getSnapshot().state.serviceStatus).toBe('running')
		expect(instance.getSnapshot().state.draftRevision?.config.guard).toBe(
			'session_only',
		)
		await instance.run({
			kind: 'mark_material_seen',
			materialId: 'al:admin:envios',
		})
		expect(instance.getSnapshot().state.materialsSeen).toEqual([
			'al:admin:envios',
		])
	})

	it('rejects saving without a draft and discarding without a draft', async () => {
		const { instance } = store()
		await expect(instance.run({ kind: 'save_revision' })).rejects.toThrow(
			/No hay cambios para guardar/,
		)
		await expect(instance.run({ kind: 'discard_draft' })).rejects.toThrow(
			/borrador/,
		)
	})

	it('records the five-condition review and invalidates it only on saved or applied changes', async () => {
		const { instance } = store()
		expect(currentAndeanLogixReview(instance.getSnapshot())).toBeNull()

		await instance.run({
			kind: 'run_intervention_review',
			at: '2026-03-02T10:00:00Z',
			reviewId: 'review-1',
		})
		let review = currentAndeanLogixReview(instance.getSnapshot())
		expect(review).toMatchObject({
			reviewId: 'review-1',
			appliedRevisionId: 'R0',
			appliedRevisionNumber: 0,
			savedRevisionId: null,
			revision: 1,
			incidents: [],
		})
		expect(review?.conditions.map((condition) => condition.status)).toEqual([
			'met',
			'not_met',
			'met',
			'met',
			'met',
		])
		expect(instance.getSnapshot().state.executions).toHaveLength(0)

		instance.updateWork({
			diagnosisDraft: 'Editar una nota no invalida.',
			reportDraft: 'Borrador de informe.',
		})
		await instance.run({
			kind: 'select_draft',
			config: REFERENCE,
			label: 'Sesión y política del servicio',
		})
		expect(currentAndeanLogixReview(instance.getSnapshot())).not.toBeNull()

		await instance.run({ kind: 'save_revision' })
		expect(currentAndeanLogixReview(instance.getSnapshot())).toBeNull()
		expect(instance.getSnapshot().state.reviews).toHaveLength(1)

		await instance.run({ kind: 'apply_revision' })
		expect(currentAndeanLogixReview(instance.getSnapshot())).toBeNull()

		await instance.run({
			kind: 'run_intervention_review',
			at: '2026-03-02T10:10:00Z',
		})
		review = currentAndeanLogixReview(instance.getSnapshot())
		expect(review).toMatchObject({
			reviewId: 'review-2',
			appliedRevisionId: 'R1',
			appliedRevisionNumber: 1,
			revision: 2,
		})
		expect(
			review?.conditions.every((condition) => condition.status === 'met'),
		).toBe(true)
		expect(instance.getSnapshot().state.reviews).toHaveLength(2)
	})

	it('closes once with a captured closure and keeps the initial revision deliverable', async () => {
		const { instance, storage } = store()
		expect(instance.getSnapshot().state.appliedRevision.id).toBe('R0')
		instance.updateWork({ reportDraft: 'Informe con la versión inicial.' })
		await expect(
			instance.run({ kind: 'submit_report', text: '   ' }),
		).rejects.toThrow(/Escribe el informe/)

		await instance.run({
			kind: 'submit_report',
			text: 'Informe con la versión inicial.',
		})
		const snapshot = instance.getSnapshot()
		expect(snapshot.state.artifactSubmitted).toBe(true)
		expect(snapshot.state.reportSubmitted).toBe(true)
		expect(snapshot.work.closure).toMatchObject({
			report: 'Informe con la versión inicial.',
			diagnosis: '',
			decision: '',
			appliedRevision: AL_INITIAL_REVISION,
			deliverables: emptyAndeanLogixWork().deliverables,
			executions: [],
			reviews: [],
			verification: null,
		})
		expect(snapshot.work.closure?.versions).toEqual({
			flow: AL_FLOW_VERSION,
			review: AL_REVIEW_VERSION,
			fixtures: AL_FIXTURES_VERSION,
			verifier: AL_VERIFIER_VERSION,
		})
		const restored = createAndeanLogixStore('test:andeanlogix', storage, {
			requireServerConfirmation: false,
		})
		expect(restored.getSnapshot().state.reportSubmitted).toBe(true)
		expect(restored.getSnapshot().work.closure?.report).toBe(
			'Informe con la versión inicial.',
		)
		await expect(
			restored.run({ kind: 'submit_report', text: 'Otra vez.' }),
		).rejects.toThrow(/cerrado/)
	})

	it('captures editable diagnosis, decision, executions and reviews in the closure', async () => {
		const { instance } = store()
		instance.updateWork({
			diagnosisDraft: 'El panel confía en el rol declarado.',
			decision: 'Aplicaré sesión y rol del servidor.',
		})
		const execution = trackingExecution(
			instance.getSnapshot().state.appliedRevision,
		)
		await instance.run({ kind: 'record_execution', execution })
		await instance.run({
			kind: 'run_intervention_review',
			at: '2026-03-02T10:20:00Z',
		})
		await instance.run({
			kind: 'submit_report',
			text: 'Informe final con evidencia.',
		})
		const closure = instance.getSnapshot().work.closure
		expect(closure).toMatchObject({
			diagnosis: 'El panel confía en el rol declarado.',
			decision: 'Aplicaré sesión y rol del servidor.',
			report: 'Informe final con evidencia.',
			executions: [execution],
		})
		expect(closure?.reviews).toHaveLength(1)
		expect(instance.getSnapshot().state.executions).toEqual([execution])
	})

	it('keeps legacy frozen technical attempts locked and allows only completing their report', async () => {
		const storage = memory()
		const key = 'legacy:andeanlogix'
		const oldSnapshot = {
			state: {
				...createAndeanLogixCaseState(),
				artifactSubmitted: true,
				reportSubmitted: false,
				draftRevision: {
					...AL_INITIAL_REVISION,
					id: 'R1',
					number: 1,
					config: REFERENCE,
					savedAt: '2026-03-02T09:05:00Z',
				},
			},
			work: {
				...emptyAndeanLogixWork(),
				diagnosisDraft: 'Diagnóstico congelado.',
				decision: 'Decisión congelada.',
				interpretation: 'Interpretación congelada.',
				reportDraft: 'Informe en curso.',
			},
			revision: 3,
			storageError: null,
		}
		delete (oldSnapshot.state as Record<string, unknown>).reviews
		delete (oldSnapshot.work as Record<string, unknown>).closure
		storage.setItem(key, JSON.stringify(oldSnapshot))
		const instance = createAndeanLogixStore(key, storage, {
			requireServerConfirmation: false,
		})
		expect(instance.getSnapshot().state.reviews).toEqual([])
		expect(instance.getSnapshot().work.closure).toBeNull()

		await expect(
			instance.run({
				kind: 'select_draft',
				config: REFERENCE,
				label: 'Cambio',
			}),
		).rejects.toThrow(/congelada/)
		expect(instance.getSnapshot().state.draftRevision?.id).toBe('R1')
		await expect(instance.run({ kind: 'discard_draft' })).rejects.toThrow(
			/congelada/,
		)
		expect(instance.getSnapshot().state.draftRevision?.id).toBe('R1')

		instance.updateWork({
			diagnosisDraft: 'No debe cambiar.',
			reportDraft: 'Informe final completado.',
		})
		expect(instance.getSnapshot().work.diagnosisDraft).toBe(
			'Diagnóstico congelado.',
		)
		expect(instance.getSnapshot().work.reportDraft).toBe(
			'Informe final completado.',
		)
		await instance.run({
			kind: 'submit_report',
			text: 'Informe final completado.',
		})
		expect(instance.getSnapshot().state.reportSubmitted).toBe(true)
		expect(instance.getSnapshot().work.closure).toBeNull()
	})

	it('enforces read-only locks for edits while allowing notice acknowledgement', async () => {
		const { instance } = store()
		instance.setWritable(false)
		await expect(
			instance.run({
				kind: 'select_draft',
				config: REFERENCE,
				label: 'Cambio',
			}),
		).rejects.toThrow(/solo lectura/)
		instance.updateWork({ diagnosisDraft: 'No debe cambiar.' })
		expect(instance.getSnapshot().work.diagnosisDraft).toBe('')
		await instance.run({ kind: 'mark_notice_read' })
		expect(instance.getSnapshot().state.noticeRead).toBe(true)
	})
})
