import { validateActivityEvent } from '@cybersim/scenario-contract'
import { escenarioAndinapayClaveExpuesta } from '../../src/data/escenarios/escenarioEjercicios'
import { expect, test } from './fixtures/test'
import { mockDatosVacios, sembrarSesion } from './helpers/auth'

test.use({
	viewport: { width: 1366, height: 768 },
	launchOptions: {
		args: [
			'--use-gl=angle',
			'--use-angle=swiftshader',
			'--enable-unsafe-swiftshader',
		],
	},
	screenshot: 'only-on-failure',
})
test.setTimeout(90_000)

test('right-clicking the analyst PC sends a valid selection event', {
	tag: '@slow',
}, async ({ page }) => {
	const attempt = {
		id: 'activity-selection',
		modality: 'practice',
		status: 'active',
		caseId: 'cwe-321-andinapay',
		ledgerAttemptId: 'ledger-selection',
	}
	await mockDatosVacios(page)
	await sembrarSesion(page)
	await page.addInitScript((scenario) => {
		;(window as unknown as { __E2E_ESCENARIO__: unknown }).__E2E_ESCENARIO__ =
			scenario
	}, escenarioAndinapayClaveExpuesta)
	await page.route('**/api/attempts/**', (route) =>
		route.fulfill({
			json: {
				record: { attemptId: attempt.ledgerAttemptId, caseId: attempt.caseId },
			},
		}),
	)
	let selection: { entityType?: unknown; errors: readonly string[] } | undefined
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
				events: {
					eventId: string
					type: string
					payload: { entityType?: unknown }
				}[]
			}
			const accepted: string[] = []
			const rejected: { eventId: string; errors: readonly string[] }[] = []
			for (const event of events) {
				const validation = validateActivityEvent(event)
				if (event.type === 'entity.selected')
					selection = {
						entityType: event.payload.entityType,
						errors: validation.errors,
					}
				if (validation.ok) accepted.push(event.eventId)
				else
					rejected.push({ eventId: event.eventId, errors: validation.errors })
			}
			return route.fulfill({ json: { accepted, rejected } })
		}
		return route.fulfill({
			json: { attempt, events: [], notes: [], diagnosis: [], nextCursor: null },
		})
	})
	await page.goto('/fases-partida')
	await page.getByRole('button', { name: 'Entendido', exact: true }).click()
	await page.getByRole('link', { name: 'Ir al puesto de trabajo' }).click()
	await expect(page.locator('canvas').first()).toBeVisible()
	await expect(async () => {
		if (!selection) {
			// AndinaPay's initial camera focuses the workstation at this viewport.
			await page.mouse.click(605, 175, { button: 'right' })
			await expect.poll(() => selection, { timeout: 2_500 }).toBeDefined()
		}
	}).toPass({ timeout: 30_000 })
	expect(selection).toEqual({ entityType: 'workstation', errors: [] })
	await expect(
		page.getByText('Algunos eventos fueron rechazados', { exact: false }),
	).toHaveCount(0)

	await page
		.getByRole('button', { name: 'Activar modo anotación', exact: true })
		.click()
	const etiqueta = page.getByRole('button', { name: /Anotar ·/ }).first()
	await expect(etiqueta).toBeVisible({ timeout: 15_000 })
	await etiqueta.click()
	await expect(
		page.getByRole('dialog', { name: 'Anotación', exact: true }),
	).toBeVisible()
	await expect(
		page.getByRole('heading', { name: /Anotación ·/ }).first(),
	).toBeVisible()
})
