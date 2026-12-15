import { describe, expect, it } from 'vitest'
import { ActivityStorage } from '../src/visual/features/activity-registry/core/storage'

describe('ActivityStorage', () => {
	it('clearAttempt removes queued events, operations and drafts for one attempt only', async () => {
		const storage = await ActivityStorage.open('1')
		const now = new Date().toISOString()
		await storage.putEvent({
			id: 'event-1',
			attemptId: 'attempt-1',
			createdAt: now,
			event: {
				eventId: 'event-1',
				sessionId: 'session-1',
				clientSequence: 0,
				type: 'resource.selected',
				schemaVersion: 1,
				resourceRefs: [],
				occurredAtClient: now,
				origin: 'client-observation',
				payload: {},
			},
		})
		await storage.putEvent({
			id: 'event-2',
			attemptId: 'attempt-2',
			createdAt: now,
			event: {
				eventId: 'event-2',
				sessionId: 'session-2',
				clientSequence: 0,
				type: 'resource.selected',
				schemaVersion: 1,
				resourceRefs: [],
				occurredAtClient: now,
				origin: 'client-observation',
				payload: {},
			},
		})
		await storage.putOperation({
			id: 'operation-1',
			attemptId: 'attempt-1',
			kind: 'save-note',
			body: {},
			createdAt: now,
		})
		await storage.putOperation({
			id: 'operation-2',
			attemptId: 'attempt-2',
			kind: 'save-note',
			body: {},
			createdAt: now,
		})
		await storage.putDraft({
			key: 'attempt-1:scope',
			attemptId: 'attempt-1',
			scopeKey: 'scope',
			text: 'Borrador antiguo',
			resourceRefs: [],
			updatedAt: now,
		})
		await storage.putDraft({
			key: 'attempt-2:scope',
			attemptId: 'attempt-2',
			scopeKey: 'scope',
			text: 'Borrador vigente',
			resourceRefs: [],
			updatedAt: now,
		})

		await storage.clearAttempt('attempt-1')

		expect(await storage.listEvents('attempt-1')).toEqual([])
		expect(await storage.listOperations('attempt-1')).toEqual([])
		expect(await storage.listDrafts('attempt-1')).toEqual([])
		expect(await storage.listEvents('attempt-2')).toHaveLength(1)
		expect(await storage.listOperations('attempt-2')).toHaveLength(1)
		expect(await storage.listDrafts('attempt-2')).toHaveLength(1)
	})
})
