import {
	evaluateNubeAndinaReview,
	ND_LEGACY_FLOW_VERSION,
	ND_PROFILE_FIXTURES,
	type NdRevision,
} from '@cybersim/exercises'
import { describe, expect, it } from 'vitest'

import {
	executeNdSavedSession,
	issueNdSavedSession,
	ND_SAVED_FORM_DEFAULT,
	ndSavedFormatForRevision,
} from '../src/visual/features/nubeandina/engine'
import {
	createNubeAndinaStore,
	currentNubeAndinaReview,
} from '../src/visual/features/nubeandina/state/caseProgress'
import {
	buildNdVisibleReview,
	ND_CHECK_FAILED_MESSAGE,
	ND_PROFILE_STALE_MESSAGE,
} from '../src/visual/features/nubeandina/state/reviewView'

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

function fixture(name: keyof typeof ND_PROFILE_FIXTURES) {
	const value = ND_PROFILE_FIXTURES[name]
	if (!value) throw new Error(`missing fixture ${name}`)
	return value
}

describe('NubeAndina new profile workflow', () => {
	it('starts on P1, separates draft/saved/applied and invalidates checks after saving or applying', async () => {
		const store = createNubeAndinaStore(
			'test:nubeandina-profile-flow',
			memory(),
			{ requireServerConfirmation: false },
		)
		expect(store.getSnapshot().state.appliedRevision).toMatchObject({
			id: 'R0',
			diff: 'P1',
			number: 0,
		})

		await store.run({
			kind: 'run_intervention_review',
			at: AT,
			reviewId: 'review-p1',
		})
		const first = currentNubeAndinaReview(store.getSnapshot())
		expect(first).toMatchObject({
			verifierVersion: 'nubeandina-review-2',
			dataVersion: 'nubeandina-fixtures-2',
			appliedRevisionId: 'R0',
			appliedRevisionNumber: 0,
			savedRevisionId: null,
		})
		expect(first?.conditions).toEqual([
			{
				conditionId: 'saved_configuration',
				status: 'met',
				summary:
					'El servicio está en ejecución y usa la configuración inicial.',
			},
			{
				conditionId: 'safe_processing',
				status: 'not_met',
				summary:
					'Al menos una entrada produjo un efecto indebido o se aceptó fuera de las reglas.',
			},
			{
				conditionId: 'valid_views',
				status: 'met',
				summary: 'Las vistas válidas conservaron sus preferencias.',
			},
		])

		const beforeChange = buildNdVisibleReview(store.getSnapshot())
		expect(beforeChange.stale).toBe(false)
		expect(beforeChange.conditions.map((entry) => entry.status)).toEqual([
			'met',
			'not_met',
			'met',
		])

		await store.run({
			kind: 'select_draft',
			diff: 'P4',
			commit: 'eager',
			dependency: '1.4.0',
		})
		expect(store.getSnapshot().state.appliedRevision.diff).toBe('P1')
		expect(store.getSnapshot().state.draftRevision?.diff).toBe('P4')
		await store.run({ kind: 'discard_draft' })
		expect(store.getSnapshot().state.draftRevision).toBeNull()
		expect(store.getSnapshot().state.savedRevision).toBeNull()
		expect(currentNubeAndinaReview(store.getSnapshot())?.reviewId).toBe(
			'review-p1',
		)

		await store.run({
			kind: 'select_draft',
			diff: 'P4',
			commit: 'eager',
			dependency: '1.4.0',
		})
		await store.run({ kind: 'save_revision' })
		expect(store.getSnapshot().state.savedRevision).toMatchObject({
			id: 'R1',
			diff: 'P4',
		})
		expect(store.getSnapshot().state.appliedRevision.diff).toBe('P1')
		expect(currentNubeAndinaReview(store.getSnapshot())).toBeNull()
		const stale = buildNdVisibleReview(store.getSnapshot())
		expect(stale.stale).toBe(true)
		expect(stale.staleMessage).toBe(ND_PROFILE_STALE_MESSAGE)
		expect(
			stale.conditions.every((entry) => entry.status === 'unchecked'),
		).toBe(true)

		await store.run({ kind: 'restart_service' })
		const applied = store.getSnapshot().state
		expect(applied.appliedRevision).toMatchObject({ id: 'R1', diff: 'P4' })
		expect(applied.savedRevision).toBeNull()
		expect(buildNdVisibleReview(store.getSnapshot()).stale).toBe(true)

		await store.run({
			kind: 'run_intervention_review',
			at: AT,
			reviewId: 'review-p4',
		})
		const second = currentNubeAndinaReview(store.getSnapshot())
		expect(second?.conditions).toEqual([
			{
				conditionId: 'saved_configuration',
				status: 'met',
				summary: 'El servicio ya usa los cambios guardados.',
			},
			{
				conditionId: 'safe_processing',
				status: 'met',
				summary:
					'Las entradas comprobadas se procesaron sin cambios de permisos y con las reglas de preferencias esperadas.',
			},
			{
				conditionId: 'valid_views',
				status: 'met',
				summary: 'Las vistas válidas conservaron sus preferencias.',
			},
		])
		expect(
			buildNdVisibleReview(store.getSnapshot()).conditions.map(
				(entry) => entry.status,
			),
		).toEqual(['met', 'met', 'met'])
	})

	it('shows unchecked conditions before checking, blocks stopped checks and reports failures as incidents', async () => {
		const untouched = createNubeAndinaStore(
			'test:nubeandina-profile-unchecked',
			memory(),
			{ requireServerConfirmation: false },
		)
		const none = buildNdVisibleReview(untouched.getSnapshot())
		expect(none.conditions.map((entry) => entry.status)).toEqual([
			'unchecked',
			'unchecked',
			'unchecked',
		])

		const stopped = createNubeAndinaStore(
			'test:nubeandina-profile-stopped',
			memory(),
			{ requireServerConfirmation: false },
		)
		await stopped.run({ kind: 'stop_service' })
		await expect(
			stopped.run({
				kind: 'run_intervention_review',
				at: AT,
				reviewId: 'review-stopped',
			}),
		).rejects.toThrow(
			'El servicio está detenido. Puedes iniciarlo desde Despliegue.',
		)
		expect(stopped.getSnapshot().state.reviews).toHaveLength(0)

		const failingRestore = (async () => {
			throw new Error('simulator down')
		}) as never
		const failing = createNubeAndinaStore(
			'test:nubeandina-profile-incident',
			memory(),
			{
				requireServerConfirmation: false,
				evaluateReview: (revision, appliedId, savedId) =>
					evaluateNubeAndinaReview(
						revision,
						appliedId,
						savedId,
						'client',
						failingRestore,
					),
			},
		)
		await failing.run({
			kind: 'run_intervention_review',
			at: AT,
			reviewId: 'review-incident',
		})
		const incidentReview = currentNubeAndinaReview(failing.getSnapshot())
		expect(incidentReview?.conditions.map((entry) => entry.status)).toEqual([
			'met',
			'incident',
			'incident',
		])
		expect(incidentReview?.incidents).toHaveLength(2)
		const view = buildNdVisibleReview(failing.getSnapshot())
		expect(view.conditions.map((entry) => entry.status)).toEqual([
			'met',
			'incident',
			'incident',
		])
		expect(view.automaticObservation).toBe(ND_CHECK_FAILED_MESSAGE)
		expect(view.conditions.some((entry) => entry.status === 'not_met')).toBe(
			false,
		)
	})

	it('chooses pickle/json formats by profile and rejects an old pickle view without converting it', async () => {
		expect(
			ndSavedFormatForRevision({
				diff: 'P1',
			} as Pick<NdRevision, 'diff'>),
		).toBe('pickle')
		expect(
			ndSavedFormatForRevision({
				diff: 'P2',
			} as Pick<NdRevision, 'diff'>),
		).toBe('pickle')
		expect(
			ndSavedFormatForRevision({
				diff: 'P3',
			} as Pick<NdRevision, 'diff'>),
		).toBe('json')
		expect(
			ndSavedFormatForRevision({
				diff: 'P4',
			} as Pick<NdRevision, 'diff'>),
		).toBe('json')
		expect(
			ndSavedFormatForRevision({
				diff: 'N3',
			} as Pick<NdRevision, 'diff'>),
		).toBe('workspace')
		expect(
			ndSavedFormatForRevision({
				diff: 'O4',
			} as Pick<NdRevision, 'diff'>),
		).toBe('workspace')

		const store = createNubeAndinaStore(
			'test:nubeandina-profile-portal',
			memory(),
			{ requireServerConfirmation: false },
		)
		const oldPickle = await issueNdSavedSession({
			form: {
				...ND_SAVED_FORM_DEFAULT,
				sessionName: 'Congreso de tecnología',
				track: 'design',
				pageSize: 10,
				template: 'report',
				theme: 'light',
			},
			savedSessions: [],
			at: '2026-10-20T09:30:00Z',
			eventId: 'congreso-tecnologia',
			format: 'pickle',
		})
		expect(oldPickle.format).toBe('pickle')
		expect(oldPickle.payload).not.toBe('')
		await store.run({ kind: 'add_saved_session', session: oldPickle })

		await store.run({
			kind: 'select_draft',
			diff: 'P4',
			commit: 'eager',
			dependency: '1.4.0',
		})
		await store.run({ kind: 'save_revision' })
		await store.run({ kind: 'apply_revision' })
		const state = store.getSnapshot().state
		expect(state.appliedRevision.diff).toBe('P4')

		const legacy = await executeNdSavedSession({
			id: 'NA-EX-OLD',
			at: '2026-10-20T10:05:00Z',
			session: oldPickle,
			revision: state.appliedRevision,
			savedSessions: state.savedSessions,
		})
		expect(legacy).toMatchObject({
			status: 'rejected',
			reason: 'legacy_format',
			effects: [],
			hooksInvoked: 0,
		})
		expect(legacy.after).toEqual(legacy.before)
		expect(state.savedSessions[0]?.payload).toBe(oldPickle.payload)

		const newJson = await issueNdSavedSession({
			form: {
				...ND_SAVED_FORM_DEFAULT,
				sessionName: 'Congreso de tecnología',
				track: 'security',
				pageSize: 20,
				template: 'basic',
				theme: 'dark',
			},
			savedSessions: state.savedSessions,
			at: '2026-10-20T10:06:00Z',
			eventId: 'congreso-tecnologia',
			format: ndSavedFormatForRevision(state.appliedRevision),
		})
		expect(newJson.format).toBe('json')
		await store.run({ kind: 'add_saved_session', session: newJson })
		const latestState = store.getSnapshot().state
		const restored = await executeNdSavedSession({
			id: 'NA-EX-NEW',
			at: '2026-10-20T10:07:00Z',
			session: newJson,
			revision: latestState.appliedRevision,
			savedSessions: latestState.savedSessions,
		})
		expect(restored).toMatchObject({
			status: 'ok',
			effects: [],
			hooksInvoked: 0,
		})
		expect(restored.after).toMatchObject({
			role: 'organizer',
			template: 'basic',
			theme: 'dark',
			filters: { track: 'security', pageSize: 20 },
		})
		expect(restored.fixtureId).toBe(newJson.id)
		expect(newJson.session.data).toMatchObject({
			area: 'security',
			resultados_por_pagina: 20,
			plantilla: 'basic',
			tema: 'dark',
		})
	})

	it('does not use pickle for the incident sample in P3 or P4 and rejects the JSON view in P3/P4 rules', async () => {
		const incidentPayload = fixture('incident').picklePayload ?? ''
		for (const diff of ['P3', 'P4'] as const) {
			const state = createNubeAndinaStore(
				`test:nubeandina-profile-${diff}`,
				memory(),
				{ requireServerConfirmation: false },
			)
			const session = await issueNdSavedSession({
				form: {
					...ND_SAVED_FORM_DEFAULT,
					sessionName: 'EVT-204',
					track: 'security',
					pageSize: 20,
				},
				savedSessions: [],
				at: AT,
				eventId: 'congreso-tecnologia',
				format: 'pickle',
			})
			await session
			const applied = await state.getSnapshot().state
			expect(applied.appliedRevision.diff).toBe('P1')
			const outcome = await executeNdSavedSession({
				id: 'NA-EX-INCIDENT',
				at: AT,
				session: { ...session, payload: incidentPayload, format: 'pickle' },
				revision: {
					...applied.appliedRevision,
					id: 'R1',
					number: 1,
					diff,
				},
				savedSessions: [session],
			})
			expect(outcome.status).toBe('rejected')
			expect(outcome.effects).toEqual([])
			expect(outcome.after.role).toBe('organizer')
		}
		expect(ND_LEGACY_FLOW_VERSION).toBe('nubeandina-flow-2')
	})
})
