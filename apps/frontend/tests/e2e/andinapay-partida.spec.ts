import { createAndinaPayState, emptyAndinaPayWork } from '@cybersim/exercises'
import { escenarioAndinapayClaveExpuesta } from '../../src/data/escenarios/escenarioEjercicios'
import { expect, test } from './fixtures/test'
import { mockDatosVacios, sembrarSesion } from './helpers/auth'
import { mockActivityRegistry } from './helpers/registry'

test.beforeEach(async ({ page }) => {
	await mockDatosVacios(page)
	await sembrarSesion(page, {})
	await mockActivityRegistry(page, 'cwe-321-andinapay')
	await page.addInitScript((scenario) => {
		;(window as unknown as { __E2E_ESCENARIO__: unknown }).__E2E_ESCENARIO__ =
			scenario
	}, escenarioAndinapayClaveExpuesta)
})

test('muestra primero el encargo sin controles de solución y permite consultar las fases', async ({
	page,
}) => {
	await page.goto('/')
	await expect(page).toHaveURL(/fases-partida/)
	await expect(
		page.getByRole('heading', { name: 'Un aviso por investigar' }),
	).toBeVisible()
	await expect(
		page.getByRole('heading', { name: 'Familiarización', exact: true }),
	).toBeVisible()
	await expect(
		page.getByText('Controles del entorno simulado', { exact: true }),
	).toHaveCount(0)
	await page.getByRole('button', { name: /Intervención justificada/ }).click()
	await expect(
		page.getByText('Sus herramientas se habilitarán', { exact: false }),
	).toBeVisible()
	await expect(
		page.getByRole('button', { name: 'Preparar material', exact: true }),
	).toHaveCount(0)
	await page.getByRole('button', { name: /Familiarización/ }).click()
	await page.screenshot({
		path: 'test-results/andinapay-partida/inicio.png',
		fullPage: true,
	})
	await page.setViewportSize({ width: 600, height: 900 })
	expect(
		await page.evaluate(
			() => document.documentElement.scrollWidth <= innerWidth,
		),
	).toBe(true)
})

test('la intervención se prepara con notas de Acciones y sin controles del entorno', async ({
	page,
}) => {
	await page.addInitScript(
		({ state, work }) => {
			localStorage.setItem(
				'cybersim:andinapay:1:case',
				JSON.stringify({ state, work, noticeRead: true, revision: 3 }),
			)
			localStorage.setItem('cybersim:andinapay:1:notice', '1')
		},
		{
			state: {
				...createAndinaPayState(),
				sealedDiagnosis: 'El token del archivo de liquidaciones se filtró.',
			},
			work: emptyAndinaPayWork(),
		},
	)
	await page.goto('/fases-partida')
	await page.getByRole('button', { name: /Intervención justificada/ }).click()
	await expect(
		page.getByText('Controles del entorno simulado', { exact: true }),
	).toHaveCount(0)
	await expect(
		page.getByRole('button', { name: 'Preparar material', exact: true }),
	).toHaveCount(0)
	await expect(
		page.getByRole('heading', { name: 'Preparar desde mis notas' }),
	).toBeVisible()
	await expect(
		page.getByText(/Selecciona una o varias notas de Acciones/),
	).toBeVisible()
	await expect(
		page.getByLabel('No usar ninguna nota en esta intervención'),
	).toBeVisible()
	await expect(page.getByText(/Cambia el token en/)).toBeVisible()
})

test('la navegación lateral entra a la oficina sin quedar atrapada en la partida', async ({
	page,
}) => {
	await page.goto('/fases-partida')
	await expect(
		page.getByRole('heading', { name: 'Un aviso por investigar' }),
	).toBeVisible()
	await page.getByRole('link', { name: 'Oficina', exact: true }).click()
	await expect(page).toHaveURL(/\/$/)
	await expect(page.locator('canvas').first()).toBeVisible()
})

test('el acceso a Dispositivos desde la partida abre el puesto de trabajo', async ({
	page,
}) => {
	await page.goto('/fases-partida')
	await expect(
		page.getByRole('heading', { name: 'Un aviso por investigar' }),
	).toBeVisible()
	await page.getByRole('button', { name: 'Dispositivos', exact: true }).click()
	await expect(page).toHaveURL(/\/$/)
	await expect(page.locator('canvas').first()).toBeVisible()
})

test('muestra el cierre como revisión docente pendiente y no como aprobación', async ({
	page,
}) => {
	await page.addInitScript(
		({ state, work }) => {
			localStorage.setItem(
				'cybersim:andinapay:1:case',
				JSON.stringify({
					state: { ...state, reportSubmitted: true },
					work,
					revision: 12,
					persistence: {
						activityAttemptId: 'activity-notifications',
						attemptId: 'ledger-1',
						serverRevision: 9,
						contentHash: null,
						status: 'synchronized',
						message: null,
						receipts: [],
						pendingCheckpoint: null,
						finalReceipt: { id: 'delivery-1', contentHash: 'sha256:final' },
					},
				}),
			)
		},
		{ state: createAndinaPayState(), work: emptyAndinaPayWork() },
	)
	await page.goto('/fases-partida')
	await expect(
		page.getByText('Productos entregados · Revisión docente pendiente', {
			exact: true,
		}),
	).toBeVisible()
})

test('consultar el aviso permite avanzar sin adjuntar archivos por separado', {
	tag: '@slow',
}, async ({ page }) => {
	test.setTimeout(180_000)
	await page.goto('/fases-partida')
	await page.getByRole('link', { name: 'Oficina', exact: true }).click()
	await expect(page.locator('canvas').first()).toBeVisible({ timeout: 30_000 })
	await page.getByRole('button', { name: 'Dispositivos', exact: true }).click()
	const icon = page.getByRole('button', {
		name: 'Visual Studio Code',
		exact: true,
	})
	await expect(icon).toBeVisible({ timeout: 40_000 })
	const box = await icon.boundingBox()
	if (!box)
		throw new Error('El escritorio no muestra el icono de Visual Studio Code')
	await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2)
	await page.getByText('Materiales del incidente', { exact: true }).click()
	await page
		.getByRole('button', {
			name: 'data/exportacion_bd_tarjetas.json',
			exact: true,
		})
		.click()
	await expect(
		page.getByRole('button', { name: /Adjuntar.*expediente/ }),
	).toHaveCount(0)
	await page.locator('[data-tour="dock-partida"]').click()
	await expect(
		page.getByRole('heading', {
			name: 'Diagnóstico fundamentado',
			exact: true,
		}),
	).toBeVisible()
	await expect(page.getByText('Al menos una fuente conservada')).toHaveCount(0)
})
