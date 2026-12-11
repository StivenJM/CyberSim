import type { Page } from '@playwright/test'
import { escenarioAndinapayClaveExpuesta } from '../../src/data/escenarios/escenarioEjercicios'
import { expect, test } from './fixtures/test'
import { mockDatosVacios, usuarioMock } from './helpers/auth'

const attempt = {
	id: 'activity-fixture',
	caseId: 'cwe-321-andinapay',
	ledgerAttemptId: 'ledger-fixture',
	status: 'active',
	modality: 'practice',
}
const invalidToken = {
	error: { code: 'INVALID_TOKEN', message: 'INVALID_TOKEN' },
}
const renewedToken = 'renewed-fixture-token'

async function mockOffice(page: Page) {
	await mockDatosVacios(page)
	await page.addInitScript(
		({ scenario, user }) => {
			;(window as unknown as { __E2E_ESCENARIO__: unknown }).__E2E_ESCENARIO__ =
				scenario
			if (localStorage.getItem('authToken')) return
			localStorage.setItem('authToken', 'original-fixture-token')
			localStorage.setItem('userRole', 'estudiante')
			localStorage.setItem('emailConfirmado', 'true')
			localStorage.setItem('user', JSON.stringify(user))
		},
		{
			scenario: escenarioAndinapayClaveExpuesta,
			user: usuarioMock('estudiante'),
		},
	)
	await page.route('**/api/registro**', (route) => {
		const path = new URL(route.request().url()).pathname
		if (path.endsWith('/sessions')) {
			const { sessionId } = route.request().postDataJSON()
			return route.fulfill({
				json: { session: { id: sessionId, generation: 1 } },
			})
		}
		if (path.endsWith('/notes')) return route.fulfill({ json: { notes: [] } })
		if (path.endsWith('/diagnosis')) {
			return route.fulfill({ json: { diagnosis: [] } })
		}
		if (path.endsWith('/events')) {
			return route.fulfill({ json: { events: [], nextCursor: null } })
		}
		return route.fulfill({ json: { attempt } })
	})
	await page.route('**/api/attempts/ledger-fixture', (route) =>
		route.fulfill({
			json: {
				record: { attemptId: attempt.ledgerAttemptId, caseId: attempt.caseId },
			},
		}),
	)
	await page.route('**/api/attempts/ledger-fixture/case-evidence', (route) =>
		route.fulfill({ status: 503, json: { code: 'OFFLINE_TEST' } }),
	)
}

test('an event batch rejected for authentication is replayed after the same account signs in', async ({
	page,
}) => {
	await mockOffice(page)
	await page.route('**/api/auth/login', (route) =>
		route.fulfill({
			json: {
				success: true,
				data: {
					token: renewedToken,
					role: 'estudiante',
					confirmado: true,
					user: usuarioMock('estudiante'),
				},
			},
		}),
	)
	let requireRenewal = false
	const rejected = new Set<string>()
	const replayed = new Set<string>()
	await page.route('**/api/registro/activity-fixture/events', (route) => {
		const body = route.request().postDataJSON() as {
			events: { eventId: string }[]
		}
		const ids = body.events.map(({ eventId }) => eventId)
		if (
			requireRenewal &&
			route.request().headers().authorization !== `Bearer ${renewedToken}`
		) {
			for (const id of ids) rejected.add(id)
			return route.fulfill({ status: 401, json: invalidToken })
		}
		for (const id of ids) replayed.add(id)
		return route.fulfill({ json: { accepted: ids, rejected: [] } })
	})
	await page.goto('/fases-partida')
	await expect(page.locator('[data-registry-status="ready"]')).toHaveCount(1)
	requireRenewal = true
	await page.getByRole('button', { name: /Familiarización/ }).click()
	const signIn = page
		.getByRole('dialog')
		.getByRole('link', { name: 'Iniciar sesión' })
	await expect(signIn).toBeVisible()
	expect(rejected.size).toBeGreaterThan(0)
	await expect(
		page.getByRole('button', { name: 'Reintentar', exact: true }),
	).toHaveCount(0)
	await signIn.click()
	await page
		.getByPlaceholder('usuario@epn.edu.ec')
		.fill('estudiante@epn.edu.ec')
	await page.getByPlaceholder('••••••••').fill('Password123')
	await page.getByRole('button', { name: 'Iniciar Sesión' }).click()
	await expect(page).toHaveURL(/\/seleccion-niveles$/)
	await page.goto('/fases-partida')
	await expect
		.poll(() => [...rejected].every((id) => replayed.has(id)))
		.toBe(true)
	await expect(signIn).toHaveCount(0)
})

test('a rejected AndinaPay session opens sign-in instead of showing a raw token error', async ({
	page,
}) => {
	await mockOffice(page)
	await page.route('**/api/attempts/ledger-fixture', (route) =>
		route.fulfill({ status: 401, json: invalidToken }),
	)
	await page.goto('/fases-partida')
	await expect(
		page.getByRole('dialog').getByRole('link', { name: 'Iniciar sesión' }),
	).toBeVisible()
	await expect(page.getByText('INVALID_TOKEN', { exact: true })).toHaveCount(0)
})
