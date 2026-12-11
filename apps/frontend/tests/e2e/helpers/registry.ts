import type { Page } from '@playwright/test'

/**
 * Minimal activity-registry mock for E2E specs that exercise the case UI
 * without a backend. It keeps the registry out of the `auth-required` gate so
 * the page stays interactive, and reports the attempt as active practice.
 */
export async function mockActivityRegistry(
	page: Page,
	caseId: string,
	openedTools: readonly string[] = [],
) {
	const attempt = {
		id: 'activity-notifications',
		modality: 'practice',
		status: 'active',
		caseId,
		ledgerAttemptId: null,
	}
	const openedEvents = openedTools.map((toolId) => ({
		type: 'tool.opened',
		payload: { toolId },
	}))
	await page.route('**/api/registro**', (route) => {
		const request = route.request()
		const path = new URL(request.url()).pathname
		if (path.endsWith('/sessions')) {
			return route.fulfill({
				json: {
					session: { id: request.postDataJSON().sessionId, generation: 1 },
				},
			})
		}
		if (path.endsWith('/events') && request.method() === 'POST') {
			const { events } = request.postDataJSON() as {
				events: { eventId: string }[]
			}
			return route.fulfill({
				json: { accepted: events.map((event) => event.eventId), rejected: [] },
			})
		}
		if (path.endsWith('/events') && request.method() === 'GET') {
			return route.fulfill({
				json: { events: openedEvents, nextCursor: null },
			})
		}
		return route.fulfill({
			json: { attempt, events: [], notes: [], diagnosis: [], nextCursor: null },
		})
	})
	await page.route('**/api/attempts**', (route) =>
		route.fulfill({ status: 503, json: { code: 'OFFLINE_TEST' } }),
	)
}
