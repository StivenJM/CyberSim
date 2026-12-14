import { ND_INITIAL_REVISION, type NdRevision } from '@cybersim/exercises'
import { describe, expect, it } from 'vitest'
import {
	executeNdSavedSession,
	issueNdSavedSession,
	ND_SAVED_FORM_DEFAULT,
} from '../src/visual/features/nubeandina/engine'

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

	it('refuses a non-integer page size before issuing a session', async () => {
		await expect(
			issueNdSavedSession({
				form: { ...ND_SAVED_FORM_DEFAULT, pageSize: 10.5 },
				savedSessions: [],
				at: '2026-10-20T10:05:00Z',
			}),
		).rejects.toThrow(/entero/)
	})
})
