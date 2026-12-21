import {
	createNubeAndinaCaseState,
	emptyNubeAndinaWork,
	ND_FIXTURES_VERSION,
	ND_INITIAL_REVISION,
	ND_REVIEW_CONDITIONS,
	ND_REVIEW_VERSION,
	type NdReview,
	type NdRevision,
	ndReviewConfigurationSignature,
} from '@cybersim/exercises'
import { describe, expect, it } from 'vitest'

import {
	ND_EVENTS,
	ndActivityPage,
	ndEventAreaLabel,
	ndLatestEventSession,
} from '../src/visual/features/nubeandina/data/events'
import { buildNdVisibleReview } from '../src/visual/features/nubeandina/state/reviewView'

const APPLIED: NdRevision = {
	...ND_INITIAL_REVISION,
	id: 'R1',
	number: 1,
	diff: 'N3',
	commit: 'staged',
	appliedAt: '2026-10-20T10:05:00Z',
}

function review(
	state: ReturnType<typeof createNubeAndinaCaseState>,
	statuses: Partial<
		Record<
			(typeof ND_REVIEW_CONDITIONS)[number]['id'],
			'met' | 'not_met' | 'incident'
		>
	> = {},
): NdReview {
	const conditions = ND_REVIEW_CONDITIONS.map((definition) => ({
		conditionId: definition.id,
		status: statuses[definition.id] ?? 'met',
		summary: `Resumen de ${definition.id}.`,
	}))
	const incidents = conditions
		.filter((condition) => condition.status === 'incident')
		.map((condition) => ({
			conditionId: condition.conditionId,
			source: 'server' as const,
			detail: 'No se pudo comprobar esta condición por un fallo del simulador.',
		}))
	const savedRevisionId = state.savedRevision?.id ?? null
	return {
		reviewId: 'review-1',
		at: '2026-10-20T10:10:00Z',
		verifierVersion: ND_REVIEW_VERSION,
		dataVersion: ND_FIXTURES_VERSION,
		appliedRevisionId: state.appliedRevision.id,
		appliedRevisionNumber: state.appliedRevision.number,
		savedRevisionId,
		configurationSignature: ndReviewConfigurationSignature(
			state.appliedRevision,
			savedRevisionId,
		),
		conditions,
		incidents,
		revision: 1,
	}
}

function snapshot(
	state: Partial<ReturnType<typeof createNubeAndinaCaseState>> = {},
) {
	return {
		state: { ...createNubeAndinaCaseState(), ...state },
		work: emptyNubeAndinaWork(),
		revision: 1,
		storageError: null,
	}
}

describe('NubeAndina event catalog', () => {
	it('offers three coherent events with activities in every area', () => {
		expect(ND_EVENTS.map((event) => event.name)).toEqual([
			'Congreso de tecnología',
			'Taller de seguridad digital',
			'Encuentro de innovación',
		])
		for (const event of ND_EVENTS) {
			expect(event.activities).toHaveLength(12)
			for (const area of ['security', 'design', 'infra'] as const) {
				const page = ndActivityPage(event, area, 2, 1)
				expect(page.total).toBe(4)
				expect(page.totalPages).toBe(2)
				expect(page.items).toHaveLength(2)
				expect(page.items.every((item) => item.area === area)).toBe(true)
				expect(new Set(page.items.map((item) => item.id)).size).toBe(2)
				const second = ndActivityPage(event, area, 2, 2)
				expect(second.page).toBe(2)
				expect(second.from).toBe(3)
				expect(second.to).toBe(4)
				expect(
					second.items.some((item) =>
						page.items.some((entry) => entry.id === item.id),
					),
				).toBe(false)
			}
		}
		expect(ndEventAreaLabel('security')).toBe('Seguridad')
	})

	it('resolves the latest event view without mixing legacy sessions', () => {
		const legacy = { id: 'SAVED-1', sessionName: 'Programa anterior' }
		const first = {
			id: 'SAVED-2',
			sessionName: 'Congreso de tecnología',
			eventId: 'congreso-tecnologia',
		}
		const latest = {
			id: 'SAVED-3',
			sessionName: 'Congreso de tecnología',
			eventId: 'congreso-tecnologia',
		}
		const other = {
			id: 'SAVED-4',
			sessionName: 'Taller de seguridad digital',
			eventId: 'taller-seguridad-digital',
		}
		const sessions = [legacy, first, latest, other] as never
		expect(ndLatestEventSession(sessions, 'congreso-tecnologia')).toBe(latest)
		expect(ndLatestEventSession(sessions, 'taller-seguridad-digital')).toBe(
			other,
		)
		expect(ndLatestEventSession(sessions, 'sin-evento')).toBeUndefined()
	})
})

describe('NubeAndina visible review for event views', () => {
	it('separates deployment, own recovery and each restoration property', () => {
		const base = {
			noticeRead: true,
			appliedRevision: APPLIED,
			revisions: [APPLIED],
		}
		const state = { ...base, reviews: [review(base)] }
		const view = buildNdVisibleReview(snapshot(state))
		expect(
			view.conditions.find(
				(condition) => condition.conditionId === 'deployment',
			),
		).toMatchObject({ status: 'met' })
		expect(
			view.conditions.find(
				(condition) => condition.conditionId === 'own_session',
			),
		).toMatchObject({ status: 'not_met' })
		expect(
			view.conditions.find(
				(condition) => condition.conditionId === 'restoration_valid',
			),
		).toMatchObject({ status: 'met' })
		expect(
			view.conditions.find(
				(condition) => condition.conditionId === 'restoration_invalid',
			),
		).toMatchObject({ status: 'met' })
		expect(
			view.conditions.find(
				(condition) => condition.conditionId === 'restoration_interrupt',
			),
		).toMatchObject({ status: 'met' })
	})

	it('does not mark other properties safe when only the legitimate view works', () => {
		const base = {
			noticeRead: true,
			appliedRevision: APPLIED,
			revisions: [APPLIED],
		}
		const state = {
			...base,
			reviews: [
				review(base, {
					invalid_sessions: 'not_met',
					interrupted_restore: 'not_met',
				}),
			],
		}
		const view = buildNdVisibleReview(snapshot(state))
		expect(
			view.conditions.find(
				(condition) => condition.conditionId === 'restoration_valid',
			)?.status,
		).toBe('met')
		expect(
			view.conditions.find(
				(condition) => condition.conditionId === 'restoration_invalid',
			)?.status,
		).toBe('not_met')
		expect(
			view.conditions.find(
				(condition) => condition.conditionId === 'restoration_interrupt',
			)?.status,
		).toBe('not_met')
		expect(view.automaticObservation).toContain(
			'los datos no válidos produjeron cambios en el espacio',
		)
		expect(view.automaticObservation).not.toContain(
			'los datos no válidos se rechazaron sin cambios',
		)
	})

	it('reports saved changes as pending instead of active', () => {
		const saved = { ...APPLIED, appliedAt: null }
		const state = {
			noticeRead: true,
			appliedRevision: ND_INITIAL_REVISION,
			savedRevision: saved,
			revisions: [saved],
		}
		const view = buildNdVisibleReview(snapshot(state))
		expect(
			view.conditions.find(
				(condition) => condition.conditionId === 'deployment',
			),
		).toMatchObject({
			status: 'not_met',
			summary: 'Hay cambios guardados pendientes de aplicar.',
		})
		expect(view.automaticObservation).toBeNull()
	})
})
