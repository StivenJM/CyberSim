import { createAndinaPayState } from '@cybersim/exercises'
import { escenarioAndinapayClaveExpuesta } from '../../src/data/escenarios/escenarioEjercicios'
import { expect, test } from './fixtures/test'
import { mockDatosVacios, sembrarSesion } from './helpers/auth'

test.beforeEach(async ({ page }) => {
	await mockDatosVacios(page)
	await sembrarSesion(page, {})
	await page.route('**/api/attempts**', (route) =>
		route.fulfill({ status: 503, json: { code: 'OFFLINE_TEST' } }),
	)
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

test('conserva borradores, contrasta una entrega con fallos y cierra sin simular aprobación', async ({
	page,
}) => {
	const initial = createAndinaPayState()
	await page.addInitScript((state) => {
		if (!localStorage.getItem('cybersim:andinapay:1:case')) {
			localStorage.setItem(
				'cybersim:andinapay:1:case',
				JSON.stringify({
					state: { ...state, evidence: ['logs/monitoring.txt'] },
				}),
			)
			localStorage.setItem('cybersim:andinapay:1:notice', '1')
		}
	}, initial)
	await page.goto('/fases-partida')
	await page
		.getByLabel('Tu diagnóstico inicial', { exact: true })
		.fill(
			'Los materiales respaldan una hipótesis inicial; aún desconozco el origen de las copias. Fuente: logs/monitoring.txt.',
		)
	await page.reload()
	await expect(
		page.getByLabel('Tu diagnóstico inicial', { exact: true }),
	).toHaveValue(/hipótesis inicial/)
	await page
		.getByLabel('Conservar esta versión como diagnóstico inicial.', {
			exact: false,
		})
		.check()
	await page.getByRole('button', { name: 'Sellar diagnóstico inicial' }).click()
	await page
		.getByLabel('Decisión y justificación', { exact: true })
		.fill(
			'Conservo provisionalmente la configuración para contrastar sus propiedades y explicitar lo pendiente.',
		)
	await page.getByRole('button', { name: 'Pasar a verificación' }).click()
	await page
		.getByText('Q1 · Acceso a la copia operativa', { exact: false })
		.click()
	await page
		.locator('#ap-expected-Q1')
		.fill('Quiero comprobar si se conserva acceso a los registros operativos.')
	await page.getByRole('button', { name: 'Ejecutar Q1', exact: true }).click()
	await page
		.getByLabel('Interpretación de tus pruebas', { exact: true })
		.fill(
			'La propiedad no se cumple. Esta versión conserva exposición y requiere una intervención adicional.',
		)
	await page.getByRole('button', { name: 'Revisar versión actual' }).click()
	await expect(
		page
			.getByRole('region', { name: 'Resultado técnico' })
			.getByText('No se cumple', { exact: true })
			.first(),
	).toBeVisible()
	await page
		.getByLabel(
			'Conservar la configuración, las notas seleccionadas y mis pruebas',
			{
				exact: false,
			},
		)
		.check()
	await page
		.getByRole('button', { name: 'Entregar versión técnica', exact: true })
		.click()
	await page
		.getByLabel('Informe de alcance y cierre', { exact: true })
		.fill(
			'Los resultados muestran propiedades pendientes; no atribuyo el origen del incidente sin evidencia. Mi entrega conserva los contrastes y sus límites.',
		)
	await page.getByRole('button', { name: 'Entregar informe final' }).click()
	await expect(
		page.getByText('Productos entregados · Revisión docente pendiente', {
			exact: true,
		}),
	).toBeVisible()
	await page.reload()
	await expect(
		page.getByLabel('Informe de alcance y cierre', { exact: true }),
	).toBeDisabled()
	await page
		.getByRole('button', { name: /Verificación y entrega técnica/ })
		.click()
	await expect(
		page.getByRole('region', { name: 'Resultado técnico' }),
	).toBeVisible()
	await expect(
		page.getByRole('button', { name: 'Entregar versión técnica', exact: true }),
	).toHaveCount(0)
	await page.screenshot({
		path: 'test-results/andinapay-partida/entrega.png',
		fullPage: true,
	})
})

test('consultar el aviso permite avanzar sin adjuntar archivos por separado', {
	tag: '@slow',
}, async ({ page }) => {
	test.setTimeout(180_000)
	await page.goto('/fases-partida')
	await page.getByRole('link', { name: 'Ir al puesto de trabajo' }).click()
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
