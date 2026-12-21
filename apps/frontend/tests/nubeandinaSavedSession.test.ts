import {
	documentById,
	ND_INITIAL_REVISION,
	type NdRevision,
} from '@cybersim/exercises'
import { describe, expect, it } from 'vitest'
import {
	executeNdSample,
	executeNdSavedSession,
	handleSuffix,
	issueNdSavedSession,
	ND_SAVED_FORM_DEFAULT,
} from '../src/visual/features/nubeandina/engine'
import {
	createNubeAndinaStore,
	currentNubeAndinaReview,
} from '../src/visual/features/nubeandina/state/caseProgress'

const N4_REVISION: NdRevision = {
	...ND_INITIAL_REVISION,
	id: 'R1',
	number: 1,
	diff: 'N4',
	commit: 'staged',
	appliedAt: '2026-10-20T10:05:00Z',
}

const N3_REVISION: NdRevision = {
	...ND_INITIAL_REVISION,
	id: 'R2',
	number: 2,
	diff: 'N3',
	commit: 'staged',
	appliedAt: '2026-10-20T10:06:00Z',
}

describe('NubeAndina saved sessions', () => {
	it('issues a legitimate session and retakes it through the applied revision', async () => {
		const session = await issueNdSavedSession({
			form: { ...ND_SAVED_FORM_DEFAULT, pageSize: 33, track: 'design' },
			savedSessions: [],
			at: '2026-10-20T10:05:00Z',
		})
		expect(session.handle).toBe('SID-7-C')
		expect(session.sessionName).toBe('Programa del encuentro')

		for (const revision of [ND_INITIAL_REVISION, N3_REVISION, N4_REVISION]) {
			const execution = await executeNdSavedSession({
				id: 'NA-EX-001',
				at: '2026-10-20T10:06:00Z',
				session,
				revision,
				savedSessions: [session],
			})
			if (execution.status !== 'ok')
				throw new Error(
					`${revision.diff}: ${execution.status}/${execution.reason}`,
				)
			expect(execution.after.filters).toEqual({
				track: 'design',
				pageSize: 33,
			})
			expect(execution.after.role).toBe('organizer')
			expect(execution.effects).toEqual([])
		}
	})

	it('runs benign closed checks without effects and links interruption to staged publication', async () => {
		const expiredDocument = documentById('S06')
		const validDocument = documentById('S02')
		if (!expiredDocument || !validDocument) throw new Error('missing fixture')
		const expired = await executeNdSample({
			id: 'NA-CHECK-S06',
			at: '2026-10-20T10:06:00Z',
			document: expiredDocument,
			revision: N3_REVISION,
			origin: 'student',
			savedSessions: [],
		})
		expect(expired).toMatchObject({
			status: 'rejected',
			reason: 'expiry',
			effects: [],
			hooksInvoked: 0,
			partial: false,
		})
		expect(expired.after).toEqual(expired.before)

		const interrupted = await executeNdSample({
			id: 'NA-CHECK-FAULT',
			at: '2026-10-20T10:06:00Z',
			document: validDocument,
			revision: N3_REVISION,
			origin: 'student',
			faultAfterFirstField: true,
			savedSessions: [],
		})
		expect(interrupted).toMatchObject({
			status: 'rejected',
			reason: 'fault',
			effects: [],
			hooksInvoked: 0,
			partial: false,
		})
		expect(interrupted.after).toEqual(interrupted.before)

		const eager = await executeNdSample({
			id: 'NA-CHECK-EAGER',
			at: '2026-10-20T10:06:00Z',
			document: validDocument,
			revision: {
				...N3_REVISION,
				id: 'R3',
				number: 3,
				commit: 'eager',
			},
			origin: 'student',
			faultAfterFirstField: true,
			savedSessions: [],
		})
		expect(eager.status).toBe('rejected')
		expect(eager.reason).toBe('fault')
		expect(eager.partial).toBe(true)
	})

	it('refuses a non-integer page size before issuing a session', async () => {
		await expect(
			issueNdSavedSession({
				form: { ...ND_SAVED_FORM_DEFAULT, pageSize: 10.5 },
				savedSessions: [],
				at: '2026-10-20T10:05:00Z',
			}),
		).rejects.toThrow(/entero/)
	})

	it('saves and retakes the own session before and after applying a revision', async () => {
		const values = new Map<string, string>()
		const store = createNubeAndinaStore(
			'test:nubeandina-saved',
			{
				getItem: (key) => values.get(key) ?? null,
				setItem: (key, value) => {
					values.set(key, value)
				},
			},
			{ requireServerConfirmation: false },
		)
		const session = await issueNdSavedSession({
			form: { ...ND_SAVED_FORM_DEFAULT, track: 'design', pageSize: 33 },
			savedSessions: [],
			at: '2026-10-20T10:05:00Z',
			format: 'pickle',
		})
		await store.run({ kind: 'add_saved_session', session })
		const before = store.getSnapshot().state
		const beforeExecution = await executeNdSavedSession({
			id: 'NA-EX-001',
			at: '2026-10-20T10:06:00Z',
			session,
			revision: before.appliedRevision,
			savedSessions: before.savedSessions,
		})
		await store.run({
			kind: 'record_execution',
			execution: beforeExecution,
		})
		expect(beforeExecution).toMatchObject({
			status: 'ok',
			origin: 'student',
			revisionId: 'R0',
			revisionNumber: 0,
			fixtureId: 'SAVED-1',
		})

		await store.run({
			kind: 'select_draft',
			diff: 'P4',
			commit: 'eager',
			dependency: '1.4.0',
		})
		await store.run({ kind: 'save_revision' })
		await store.run({ kind: 'apply_revision' })
		const after = store.getSnapshot().state
		expect(after.appliedRevision).toMatchObject({
			id: 'R1',
			diff: 'P4',
			commit: 'eager',
			dependency: '1.4.0',
		})
		expect(after.savedSessions).toHaveLength(1)
		const legacyExecution = await executeNdSavedSession({
			id: 'NA-EX-LEGACY',
			at: '2026-10-20T10:06:30Z',
			session,
			revision: after.appliedRevision,
			savedSessions: after.savedSessions,
		})
		expect(legacyExecution).toMatchObject({
			status: 'rejected',
			reason: 'legacy_format',
		})
		await store.run({
			kind: 'record_execution',
			execution: legacyExecution,
		})

		const jsonSession = await issueNdSavedSession({
			form: { ...ND_SAVED_FORM_DEFAULT, track: 'design', pageSize: 33 },
			savedSessions: after.savedSessions,
			at: '2026-10-20T10:07:00Z',
			format: 'json',
		})
		await store.run({ kind: 'add_saved_session', session: jsonSession })
		const afterExecution = await executeNdSavedSession({
			id: 'NA-EX-002',
			at: '2026-10-20T10:07:00Z',
			session: jsonSession,
			revision: after.appliedRevision,
			savedSessions: store.getSnapshot().state.savedSessions,
		})
		await store.run({
			kind: 'record_execution',
			execution: afterExecution,
		})
		expect(afterExecution).toMatchObject({
			status: 'ok',
			origin: 'student',
			revisionId: 'R1',
			revisionNumber: 1,
			fixtureId: 'SAVED-2',
			effects: [],
		})
		expect(afterExecution.after.filters).toEqual({
			track: 'design',
			pageSize: 33,
		})
		expect(store.getSnapshot().state.executions).toHaveLength(3)

		await store.run({
			kind: 'run_intervention_review',
			at: '2026-10-20T10:08:00Z',
			reviewId: 'review-1',
		})
		const review = currentNubeAndinaReview(store.getSnapshot())
		expect(review).toMatchObject({
			appliedRevisionId: 'R1',
			appliedRevisionNumber: 1,
			savedRevisionId: null,
		})
		expect(review?.conditions.every((entry) => entry.status === 'met')).toBe(
			true,
		)
	})

	it('keeps each event view separate and preserves legacy sessions without eventId', async () => {
		const values = new Map<string, string>()
		const store = createNubeAndinaStore(
			'test:nubeandina-events',
			{
				getItem: (key) => values.get(key) ?? null,
				setItem: (key, value) => {
					values.set(key, value)
				},
			},
			{ requireServerConfirmation: false },
		)
		const legacy = await issueNdSavedSession({
			form: { ...ND_SAVED_FORM_DEFAULT, sessionName: 'Programa anterior' },
			savedSessions: [],
			at: '2026-10-20T09:30:00Z',
		})
		expect(legacy.eventId).toBeUndefined()
		await store.run({ kind: 'add_saved_session', session: legacy })

		const congress = await issueNdSavedSession({
			form: {
				...ND_SAVED_FORM_DEFAULT,
				sessionName: 'Congreso de tecnología',
				track: 'security',
				pageSize: 4,
			},
			savedSessions: store.getSnapshot().state.savedSessions,
			at: '2026-10-20T10:05:00Z',
			eventId: 'congreso-tecnologia',
		})
		await store.run({ kind: 'add_saved_session', session: congress })
		const workshop = await issueNdSavedSession({
			form: {
				...ND_SAVED_FORM_DEFAULT,
				sessionName: 'Taller de seguridad digital',
				track: 'design',
				pageSize: 2,
			},
			savedSessions: store.getSnapshot().state.savedSessions,
			at: '2026-10-20T10:06:00Z',
			eventId: 'taller-seguridad-digital',
		})
		await store.run({ kind: 'add_saved_session', session: workshop })
		expect(congress.handle).not.toBe(workshop.handle)
		expect(congress.id).not.toBe(workshop.id)
		expect(legacy.eventId).toBeUndefined()
		expect(store.getSnapshot().state.savedSessions).toHaveLength(3)

		for (const revision of [ND_INITIAL_REVISION, N3_REVISION, N4_REVISION]) {
			const state = store.getSnapshot().state
			const congressRun = await executeNdSavedSession({
				id: 'NA-EX-CONGRESS',
				at: '2026-10-20T10:07:00Z',
				session: congress,
				revision,
				savedSessions: state.savedSessions,
			})
			const workshopRun = await executeNdSavedSession({
				id: 'NA-EX-WORKSHOP',
				at: '2026-10-20T10:07:00Z',
				session: workshop,
				revision,
				savedSessions: state.savedSessions,
			})
			expect(congressRun.status).toBe('ok')
			expect(congressRun.after.filters).toEqual({
				track: 'security',
				pageSize: 4,
			})
			expect(workshopRun.status).toBe('ok')
			expect(workshopRun.after.filters).toEqual({
				track: 'design',
				pageSize: 2,
			})
		}
	})

	it('allocates unique session handles beyond single letters', () => {
		expect(handleSuffix(0)).toBe('C')
		expect(handleSuffix(23)).toBe('Z')
		expect(handleSuffix(24)).toBe('AA')
		const handles = Array.from({ length: 200 }, (_, index) =>
			handleSuffix(index),
		)
		expect(new Set(handles).size).toBe(200)
		expect(handles.some((handle) => handle === 'A' || handle === 'B')).toBe(
			false,
		)
	})
})
