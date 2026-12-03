import type { Page } from '@playwright/test'
import { escenarioAndinapayClaveExpuesta } from '../../src/data/escenarios/escenarioEjercicios'
import { expect, test } from './fixtures/test'
import { mockDatosVacios, sembrarSesion } from './helpers/auth'

const id = 'resumed-attempt'
const ledger = 'resumed-ledger'
const attempt = {
	id,
	caseId: 'cwe-321-andinapay',
	ledgerAttemptId: ledger,
	status: 'active',
	modality: 'practice',
}

async function prepare(page: Page, staleSession?: string) {
	await mockDatosVacios(page)
	await sembrarSesion(page)
	await page.addInitScript(
		({ scenario, session, attemptId }) => {
			;(window as unknown as { __E2E_ESCENARIO__: unknown }).__E2E_ESCENARIO__ =
				scenario
			if (session)
				sessionStorage.setItem(
					`cybersim:registro:session:${attemptId}`,
					session,
				)
		},
		{
			scenario: escenarioAndinapayClaveExpuesta,
			session: staleSession,
			attemptId: id,
		},
	)
	await page.route('**/api/attempts/**', (route) =>
		route.fulfill({
			json: { record: { attemptId: ledger, caseId: attempt.caseId } },
		}),
	)
}

test('a clean browser resumes the server-owned practice attempt instead of creating an evaluation', async ({
	page,
}) => {
	await prepare(page)
	let createRequests = 0
	const opened: string[] = []
	await page.route('**/api/registro**', (route) => {
		const path = new URL(route.request().url()).pathname
		if (path === '/api/registro/') {
			createRequests++
			return route.fulfill({
				status: 409,
				json: {
					error: {
						code: 'CREATION_CONFLICT',
						details: { existingAttemptId: id },
					},
				},
			})
		}
		if (path.endsWith('/sessions')) {
			opened.push(path)
			return route.fulfill({
				json: {
					session: {
						id: route.request().postDataJSON().sessionId,
						generation: 2,
					},
				},
			})
		}
		return route.fulfill({
			json: { attempt, events: [], notes: [], diagnosis: [], nextCursor: null },
		})
	})
	await page.goto('/fases-partida')
	await expect(
		page.getByRole('heading', { name: 'Registro de tu recorrido' }),
	).toBeVisible()
	expect(createRequests).toBe(1)
	expect(opened).toEqual([`/api/registro/${id}/sessions`])
	const mode = await page.evaluate(
		() =>
			Object.entries(localStorage).find(([key]) =>
				key.includes(':modality:'),
			)?.[1],
	)
	expect(mode).toBe('practice')
})

test('after a stale writer ID, the browser rotates it once and does not silently take over another device', async ({
	page,
}) => {
	await prepare(page, 'closed-writer')
	const opened: { sessionId: string; force?: boolean }[] = []
	await page.route('**/api/registro**', (route) => {
		const path = new URL(route.request().url()).pathname
		if (path.endsWith('/sessions')) {
			opened.push(route.request().postDataJSON())
			return route.fulfill({
				status: 409,
				json: {
					error: {
						code: opened.length === 1 ? 'SESSION_CLOSED' : 'WRITER_CONFLICT',
					},
				},
			})
		}
		return route.fulfill({
			json: { attempt, events: [], notes: [], diagnosis: [], nextCursor: null },
		})
	})
	await page.goto('/fases-partida')
	await expect(
		page.getByRole('heading', {
			name: 'Este intento está abierto en otra sesión.',
		}),
	).toBeVisible()
	expect(opened).toHaveLength(2)
	expect(opened[0].sessionId).toBe('closed-writer')
	expect(opened[1].sessionId).not.toBe('closed-writer')
	expect(opened.some(({ force }) => force)).toBe(false)
})
