import { escenarioAndinapayClaveExpuesta } from '../../src/data/escenarios/escenarioEjercicios'
import { expect, test } from './fixtures/test'
import { mockDatosVacios, sembrarSesion } from './helpers/auth'

// El repositorio simulado comparte el árbol anidado del expediente: carpetas
// primero, después archivos, con la misma profundidad que en VS Code. También
// comprueba que el archivo abierto es el código Python real del proyecto.
test.use({ viewport: { width: 1600, height: 900 } })
test.setTimeout(180_000)

test('el repositorio anida el proyecto y muestra el código real', {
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

	const filas = await page.evaluate(() =>
		[...document.querySelectorAll<HTMLElement>('[data-repo-row]')].map(
			(fila) => ({
				path: fila.dataset.repoRow ?? '',
				depth: Number(fila.dataset.repoDepth ?? 0),
				texto: fila.textContent ?? '',
			}),
		),
	)
	const paths = filas.map((fila) => fila.path)

	expect(filas.slice(0, 6).map((fila) => `${fila.depth}:${fila.path}`)).toEqual(
		[
			'0:app',
			'1:app/api',
			'2:app/api/routes',
			'3:app/api/routes/__init__.py',
			'3:app/api/routes/health.py',
			'3:app/api/routes/payments.py',
		],
	)
	expect(paths).toEqual(
		expect.arrayContaining([
			'app/config.py',
			'app/main.py',
			'app/data/settlement_archive.json',
			'docs/service-notes.md',
			'README.md',
			'requirements.txt',
			'.env.example',
			'.gitignore',
		]),
	)
	expect(paths).not.toContain('.env')
	expect(paths).not.toContain('src/server.ts')
	expect(paths).not.toContain('package.json')
	expect(paths).not.toContain('tsconfig.json')

	const abierto = filas.find((fila) => fila.path === 'app/config.py')
	expect(abierto?.texto).toContain('config.py')
	const codigo = page.locator(
		'section[aria-label="Contenido de app/config.py"]',
	)
	await expect(codigo).toContainText('SETTLEMENT_ARCHIVE_TOKEN')
	await expect(codigo).toContainText('andinapay-demo-only-k1-7d13b59f')

	await page.screenshot({
		path: 'test-results/andinapay-repositorio/repo.png',
		fullPage: false,
	})
})
