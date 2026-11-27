import { escenarioAndinapayClaveExpuesta } from '../../src/data/escenarios/escenarioEjercicios'
import { expect, test } from './fixtures/test'
import { mockDatosVacios, sembrarSesion } from './helpers/auth'

// El commit de HEAD ya es el arreglo: la lista muestra solo el archivo tocado
// (app/config.py) y el visor pinta el diff con líneas verdes y rojas.
test.use({ viewport: { width: 1600, height: 900 } })
test.setTimeout(180_000)

test('el repositorio muestra el diff del arreglo en app/config.py', {
	tag: '@slow',
}, async ({ page }) => {
	await mockDatosVacios(page)
	await sembrarSesion(page, { role: 'estudiante', confirmado: true })
	await page.addInitScript(
		(esc) => {
			;(
				window as unknown as { __E2E_ESCENARIO__?: unknown }
			).__E2E_ESCENARIO__ = esc
		},
		escenarioAndinapayClaveExpuesta as unknown as object,
	)

	await page.goto('/')
	await page.getByRole('link', { name: 'Ir al puesto de trabajo' }).click()
	await expect(page.locator('canvas').first()).toBeVisible({ timeout: 30_000 })
	await page.getByRole('button', { name: 'Dispositivos' }).click()

	const icono = page.getByRole('button', { name: 'Repositorio' })
	await expect(icono).toBeVisible({ timeout: 40_000 })
	const caja = await icono.boundingBox()
	if (!caja) throw new Error('El icono de Repositorio no tiene caja visible')
	await page.mouse.dblclick(caja.x + caja.width / 2, caja.y + caja.height / 2)

	await expect(page.getByText('Files', { exact: true })).toBeVisible({
		timeout: 15_000,
	})
	await expect(
		page.getByText('fix: remove hardcoded settlement archive credential'),
	).toBeVisible()

	const rama = page.getByRole('button', { name: 'main' }).first()
	await rama.click()
	await expect(
		page.getByRole('option', {
			name: /fix: remove hardcoded settlement archive credential/,
		}),
	).toBeVisible()
	await expect(
		page.getByRole('option', { name: /feat: bootstrap settlement API/ }),
	).toBeVisible()
	await page.screenshot({
		path: 'test-results/andinapay-repositorio/repo-history.png',
		fullPage: false,
	})
	await rama.click()

	const filas = await page.evaluate(() =>
		[...document.querySelectorAll<HTMLElement>('[data-repo-row]')].map(
			(fila) => ({
				path: fila.dataset.repoRow ?? '',
				depth: Number(fila.dataset.repoDepth ?? 0),
			}),
		),
	)
	expect(filas.map((fila) => `${fila.depth}:${fila.path}`)).toEqual([
		'0:app',
		'1:app/config.py',
	])

	const codigo = page.locator(
		'section[aria-label="Contenido de app/config.py"]',
	)
	await expect(
		codigo.locator('[data-diff-kind="context"]').first(),
	).toBeVisible()
	await expect(
		codigo
			.locator('[data-diff-kind="removed"]')
			.filter({ hasText: 'andinapay-demo-only-k1-7d13b59f' }),
	).toHaveCount(1)
	const tokenRemovido = codigo
		.locator('[data-diff-kind="removed"]')
		.filter({ hasText: 'andinapay-demo-only-k1-7d13b59f' })
	await tokenRemovido.scrollIntoViewIfNeeded()
	await expect(
		codigo
			.locator('[data-diff-kind="added"]')
			.filter({ hasText: 'get_settlement_archive_token' })
			.first(),
	).toBeVisible()
	expect(
		await codigo.locator('[data-diff-kind="added"]').count(),
	).toBeGreaterThan(0)
	expect(
		await codigo.locator('[data-diff-kind="removed"]').count(),
	).toBeGreaterThan(0)

	await page.screenshot({
		path: 'test-results/andinapay-repositorio/repo.png',
		fullPage: false,
	})
})
