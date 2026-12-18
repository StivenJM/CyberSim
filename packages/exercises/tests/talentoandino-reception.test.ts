import { describe, expect, it } from 'vitest'

import {
	applyTalentoAndino,
	createTalentoAndinoReceptionState,
	evaluateTalentoAndinoReview,
	runTalentoAndinoAnalysis,
	type TaApply,
	type TaRevision,
	talentoAndinoStateForRevision,
	taObservedResultLabel,
	taProbe,
	verifyTalentoAndino,
} from '../src/index.js'

const CONTENT_REVISION: TaRevision = {
	id: 'R1',
	number: 1,
	reception: 'content_validation',
	label: 'Recepción: Comprobar contenido antes de admitir',
	savedAt: '2026-10-20T13:30:00Z',
	appliedAt: '2026-10-20T13:31:00Z',
}

const INITIAL_REVISION: TaRevision = {
	id: 'R0',
	number: 0,
	reception: 'pending_review',
	label: 'Recepción: Dejar pendiente de revisión',
	savedAt: '2026-10-20T13:20:00Z',
	appliedAt: null,
}

const TREATED = {
	isolated: ['LG02'],
	deleted: ['LG03'],
	migrated: [],
} as const

describe('TalentoAndino reception flow', () => {
	it('keeps valid uploads pending and blocks ordinary download before content validation', () => {
		const state = createTalentoAndinoReceptionState('pending_review', TREATED)
		const cv = taProbe(state, 'T01')
		expect(cv).toMatchObject({
			accepted: false,
			pending: true,
			recoverable: false,
			reason: 'pending_review',
			reference: null,
			object: null,
		})
		expect(taProbe(state, 'T03')).toMatchObject({
			accepted: false,
			pending: false,
			reason: 'rejected_type',
		})
		expect(taProbe(state, 'T06')).toMatchObject({
			accepted: false,
			reason: 'rejected_size',
		})
		expect(taProbe(state, 'T04')).toMatchObject({
			accepted: false,
			pending: true,
			reason: 'pending_review',
		})
		expect(taProbe(state, 'T11')).toMatchObject({
			accepted: false,
			pending: true,
			reason: 'pending_review',
		})
		const report = verifyTalentoAndino(state)
		expect(report.B).toBe(false)
		expect(report.Q).toBe(false)
		expect(report.C['TA-C1']).toBe(true)
	})

	it('admits valid private documents after content validation and distinguishes analysis results', () => {
		const state = createTalentoAndinoReceptionState(
			'content_validation',
			TREATED,
		)
		const cv = taProbe(state, 'T01')
		expect(cv).toMatchObject({
			accepted: true,
			pending: false,
			recoverable: true,
			handlerOwner: true,
			handlerRecruiter: true,
			direct: false,
		})
		expect(cv.reference).toMatch(/^TA-\d{4}\.pdf$/)
		expect(cv.reference).not.toBe('cv_ana.pdf')
		expect(cv.object?.originalName).toBe('cv_ana.pdf')
		expect(cv.object?.storage).toBe('S1')
		expect(taProbe(state, 'T04')).toMatchObject({
			accepted: false,
			pending: false,
			reason: 'rejected_content',
		})
		expect(taProbe(state, 'T05')).toMatchObject({
			accepted: false,
			reason: 'rejected_content',
		})
		expect(taProbe(state, 'T11')).toMatchObject({
			accepted: false,
			pending: true,
			reason: 'requires_review',
		})
		const report = verifyTalentoAndino(state)
		expect(report.B).toBe(true)
		expect(report.Q).toBe(true)
		expect(report.C['TA-C1']).toBe(true)
		expect(report.residualExposure).toBe(false)
		for (const check of report.checks) {
			if (!check.passed) throw new Error(`${check.id}: ${check.evidence}`)
		}
	})

	it('distinguishes inconclusive analysis from admitted and rejected documents', () => {
		const pendingReview = runTalentoAndinoAnalysis({
			revision: INITIAL_REVISION,
			fixtureId: 'T01',
			actor: 'candidato-1',
		})
		expect(pendingReview).toMatchObject({
			admitted: null,
			rejected: null,
			reason: 'pending_review',
			technicalError: false,
		})
		expect(taObservedResultLabel(pendingReview)).toBe('Pendiente de revisión')
		const inconclusive = runTalentoAndinoAnalysis({
			revision: CONTENT_REVISION,
			fixtureId: 'T11',
			actor: 'candidato-1',
		})
		expect(inconclusive).toMatchObject({
			admitted: null,
			rejected: null,
			reason: 'requires_review',
			technicalError: false,
		})
		expect(inconclusive.steps.at(-1)?.final).toBe('pending_review')
		expect(taObservedResultLabel(inconclusive)).toBe('Pendiente de revisión')
		const admitted = runTalentoAndinoAnalysis({
			revision: CONTENT_REVISION,
			fixtureId: 'T01',
			actor: 'candidato-1',
		})
		expect(admitted).toMatchObject({
			admitted: true,
			rejected: false,
			technicalError: false,
		})
		expect(admitted.steps.at(-1)?.final).toBe('admitted')
		const rejected = runTalentoAndinoAnalysis({
			revision: CONTENT_REVISION,
			fixtureId: 'T04',
			actor: 'candidato-1',
		})
		expect(rejected).toMatchObject({
			admitted: false,
			rejected: true,
			reason: 'rejected_content',
			technicalError: false,
		})
		expect(taObservedResultLabel(rejected)).toBe('Rechazado al concluir')
	})

	it('treats analyzer failures as incidents instead of rejections', () => {
		const base = createTalentoAndinoReceptionState(
			'content_validation',
			TREATED,
		)
		const failingAnalyzer: TaApply = (state, command) => {
			if (command.kind === 'resolve') {
				const pending = state.pending.find(
					(entry) => entry.handle === command.handle,
				)
				if (pending?.fixtureId === 'T04') {
					return {
						ok: false,
						code: 'ANALYZER_FAILURE',
						detail: 'El analizador de contenido no respondió.',
					}
				}
			}
			return applyTalentoAndino(state, command)
		}
		const evaluation = evaluateTalentoAndinoReview(CONTENT_REVISION, null, {
			source: 'server',
			apply: failingAnalyzer,
			documents: TREATED,
		})
		expect(
			evaluation.conditions.find(
				(condition) => condition.conditionId === 'rejects_invalid',
			)?.status,
		).toBe('incident')
		expect(evaluation.incidents[0]?.conditionId).toBe('rejects_invalid')
		expect(base.mode).toBe('reception')
	})

	it('keeps private storage and authorization fixed without requiring migration', () => {
		const state = createTalentoAndinoReceptionState(
			'content_validation',
			TREATED,
		)
		const owner = applyTalentoAndino(state, {
			kind: 'retrieve',
			reference: 'LG01',
			actor: 'candidato-1',
			channel: 'handler',
		})
		const recruiter = applyTalentoAndino(state, {
			kind: 'retrieve',
			reference: 'LG01',
			actor: 'reclutador-1',
			channel: 'handler',
		})
		const visitor = applyTalentoAndino(state, {
			kind: 'retrieve',
			reference: 'LG01',
			actor: 'visitante',
			channel: 'handler',
		})
		const direct = applyTalentoAndino(state, {
			kind: 'retrieve',
			reference: 'LG01',
			actor: 'candidato-1',
			channel: 'direct',
		})
		expect(owner.ok).toBe(true)
		expect(recruiter.ok).toBe(true)
		expect(visitor.ok).toBe(false)
		expect(direct.code).toBe('NOT_SERVED')
		expect(state.documentState.migrated).toEqual([])
		expect(
			applyTalentoAndino(state, {
				kind: 'retrieve',
				reference: 'LG02',
				actor: 'candidato-1',
				channel: 'handler',
			}),
		).toMatchObject({ ok: false, code: 'QUARANTINED' })
		expect(
			applyTalentoAndino(state, {
				kind: 'retrieve',
				reference: 'LG03',
				actor: 'candidato-2',
				channel: 'handler',
			}),
		).toMatchObject({ ok: false, code: 'DELETED' })
	})

	it('starts with the vulnerable declared-only behavior and only content validation satisfies the review', () => {
		const initial = createTalentoAndinoReceptionState('declared_only', TREATED)
		expect(taProbe(initial, 'T04')).toMatchObject({
			accepted: true,
			pending: false,
		})
		expect(taProbe(initial, 'T05')).toMatchObject({
			accepted: true,
			pending: false,
		})
		const initialReview = evaluateTalentoAndinoReview(
			{
				id: 'R0',
				number: 0,
				reception: 'declared_only',
				label: 'Recepción: Guardar según el formato declarado',
				savedAt: '2026-10-20T13:20:00Z',
				appliedAt: null,
			},
			null,
			{ documents: TREATED },
		)
		expect(initialReview.conditions[0]?.status).toBe('met')
		expect(initialReview.conditions[1]?.status).toBe('not_met')
		expect(initialReview.conditions[2]?.status).toBe('not_met')
		expect(initialReview.conditions[3]?.status).toBe('not_met')

		for (const reception of ['pending_review', 'extension_check'] as const) {
			const revision: TaRevision = {
				id: 'R1',
				number: 1,
				reception,
				label: `Recepción: ${reception}`,
				savedAt: '2026-10-20T13:30:00Z',
				appliedAt: '2026-10-20T13:31:00Z',
			}
			const review = evaluateTalentoAndinoReview(revision, null, {
				documents: TREATED,
			})
			expect(
				review.conditions.every((condition) => condition.status === 'met'),
			).toBe(false)
		}
	})

	it('evaluates the five conditions for the initial state and the deployed content change', () => {
		const initial = evaluateTalentoAndinoReview(INITIAL_REVISION, null, {
			documents: { isolated: [], deleted: [], migrated: [] },
		})
		expect(initial.conditions.map((condition) => condition.status)).toEqual([
			'met',
			'not_met',
			'not_met',
			'not_met',
			'not_met',
		])

		const pendingSaved = evaluateTalentoAndinoReview(
			INITIAL_REVISION,
			CONTENT_REVISION,
			{ documents: TREATED },
		)
		expect(pendingSaved.conditions[0]?.status).toBe('not_met')

		const deployed = evaluateTalentoAndinoReview(CONTENT_REVISION, null, {
			documents: TREATED,
		})
		expect(deployed.incidents).toEqual([])
		expect(
			deployed.conditions.every((condition) => condition.status === 'met'),
		).toBe(true)
	})

	it('reads a legacy policy revision with its original semantics', () => {
		const legacy: TaRevision = {
			id: 'R1',
			number: 1,
			policy: {
				validation: 'V2',
				size: 'L1',
				name: 'N1',
				storage: 'S1',
				delivery: 'D1',
				publication: 'P1',
			},
			inventory: ['quarantine:LG02', 'quarantine:LG03', 'migrate:LG01'],
			label: 'Revisión guardada',
			savedAt: '2026-12-10T12:00:00Z',
			appliedAt: '2026-12-10T12:01:00Z',
		}
		const state = talentoAndinoStateForRevision(legacy, {
			isolated: [],
			deleted: [],
			migrated: [],
		})
		expect(state.mode).toBe('policy')
		const evaluation = evaluateTalentoAndinoReview(legacy, null)
		expect(
			evaluation.conditions.every((condition) => condition.status === 'met'),
		).toBe(true)
	})
})
