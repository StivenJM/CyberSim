import {
	documentById,
	ND_INITIAL_REVISION,
	type NdRevision,
} from '@cybersim/exercises'
import { describe, expect, it } from 'vitest'
import {
	executeNdSample,
	executeNdSavedSession,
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
			diff: 'N3',
			commit: 'staged',
			dependency: '1.4.0',
		})
		await store.run({ kind: 'save_revision' })
		await store.run({ kind: 'apply_revision' })
		const after = store.getSnapshot().state
		expect(after.appliedRevision).toMatchObject({
			id: 'R1',
			diff: 'N3',
			commit: 'staged',
			dependency: '1.4.0',
		})
		expect(after.savedSessions).toHaveLength(1)
		const afterExecution = await executeNdSavedSession({
			id: 'NA-EX-002',
			at: '2026-10-20T10:07:00Z',
			session: after.savedSessions[0] ?? session,
			revision: after.appliedRevision,
			savedSessions: after.savedSessions,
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
			fixtureId: 'SAVED-1',
			effects: [],
		})
		expect(afterExecution.after.filters).toEqual({
			track: 'design',
			pageSize: 33,
		})
		expect(store.getSnapshot().state.executions).toHaveLength(2)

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
})
