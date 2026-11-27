import { escenarioAndinapayClaveExpuesta } from '../../src/data/escenarios/escenarioEjercicios'
import { expect, test } from './fixtures/test'
import { mockDatosVacios, sembrarSesion } from './helpers/auth'

// El expediente del caso AndinaPay imita el explorador de Visual Studio Code:
// íconos del tema Seti y un árbol con la geometría real (fila de 22px, sangría
// de 8px por nivel, twistie de 16px). Este spec abre el caso con el escenario
// real, verifica esa geometría y deja capturas para comparar contra VS Code.
// Se corre aparte del pipeline normal porque depende de WebGL (SwiftShader en CI
// headless).
test.use({ viewport: { width: 1600, height: 900 } })
// Monta la escena 3D y el escritorio del PC Analista: necesita más presupuesto
// que el timeout global cuando corre en paralelo con el resto de la suite.
test.setTimeout(180_000)

interface FilaArbol {
	path: string
	kind: string
	depth: number
	icono: string | null
	iconoX: number
	filaX: number
	etiquetaX: number
	alto: number
	texto: string
}

test('el explorador del expediente calca la geometría y los íconos de VS Code', {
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

	const iconoVscode = page.getByRole('button', { name: 'Visual Studio Code' })
	await expect(iconoVscode).toBeVisible({ timeout: 40_000 })
	const caja = await iconoVscode.boundingBox()
	if (!caja) throw new Error('El icono de VS Code no tiene caja visible')
	// El escritorio 3D anima la entrada: un doble clic real por coordenadas evita
	// la espera de estabilidad de Playwright sin falsear el gesto.
	await page.mouse.dblclick(caja.x + caja.width / 2, caja.y + caja.height / 2)

	await expect(page.getByText('Explorador', { exact: true })).toBeVisible({
		timeout: 15_000,
	})

	// La fuente de glifos Seti debe estar cargada: si no, los íconos saldrían como
	// cajas vacías (tofu) y el explorador dejaría de parecerse a VS Code.
	expect(
		await page.evaluate(() => document.fonts.check('20px CyberSimSeti')),
	).toBe(true)

	const filas = await page.evaluate<FilaArbol[]>(() => {
		return [...document.querySelectorAll<HTMLElement>('[data-vscode-row]')].map(
			(fila) => {
				const icono = fila.querySelector<HTMLElement>('[data-vscode-icon]')
				const etiqueta = fila.querySelector<HTMLElement>(
					'[class*="vscodeLabel"]',
				)
				const cajaFila = fila.getBoundingClientRect()
				return {
					path: fila.dataset.path ?? '',
					kind: fila.dataset.kind ?? '',
					depth: Number(fila.dataset.depth ?? 0),
					icono: icono?.dataset.vscodeIcon ?? null,
					iconoX: icono ? icono.getBoundingClientRect().x : -1,
					filaX: cajaFila.x,
					etiquetaX: etiqueta ? etiqueta.getBoundingClientRect().x : -1,
					alto: Math.round(cajaFila.height),
					texto: etiqueta?.textContent ?? '',
				}
			},
		)
	})

	// Orden de VS Code: primero carpetas, después archivos, cada grupo alfabético,
	// y los hijos de cada carpeta justo debajo de ella.
	expect(filas.map((fila) => `${fila.kind}:${fila.path}`)).toEqual([
		'folder:app',
		'folder:app/api',
		'folder:app/api/routes',
		'file:app/api/routes/__init__.py',
		'file:app/api/routes/health.py',
		'file:app/api/routes/payments.py',
		'file:app/api/__init__.py',
		'file:app/api/dependencies.py',
		'file:app/api/router.py',
		'folder:app/core',
		'file:app/core/__init__.py',
		'file:app/core/errors.py',
		'file:app/core/settings.py',
		'folder:app/data',
		'file:app/data/settlement_archive.json',
		'folder:app/models',
		'file:app/models/__init__.py',
		'file:app/models/payment.py',
		'folder:app/repositories',
		'file:app/repositories/__init__.py',
		'file:app/repositories/payment_repository.py',
		'folder:app/schemas',
		'file:app/schemas/__init__.py',
		'file:app/schemas/errors.py',
		'file:app/schemas/health.py',
		'file:app/schemas/payments.py',
		'folder:app/services',
		'file:app/services/__init__.py',
		'file:app/services/payment_service.py',
		'file:app/__init__.py',
		'file:app/__main__.py',
		'file:app/config.py',
		'file:app/main.py',
		'folder:data',
		'file:data/current-index.csv',
		'file:data/partial-v1.json',
		'folder:docs',
		'file:docs/archive-encryption.md',
		'file:docs/service-notes.md',
		'folder:incident',
		'file:incident/notice.txt',
		'folder:keys',
		'file:keys/inventory.csv',
		'folder:logs',
		'file:logs/application.log',
		'file:logs/monitoring.txt',
		'folder:recovery',
		'file:recovery/policy.txt',
		'file:.env',
		'file:.env.example',
		'file:.gitignore',
		'file:README.md',
		'file:requirements.txt',
	])

	const porPath = new Map(filas.map((fila) => [fila.path, fila]))
	expect(porPath.get('app')?.depth).toBe(0)
	expect(porPath.get('app/api')?.depth).toBe(1)
	expect(porPath.get('app/api/routes')?.depth).toBe(2)
	expect(porPath.get('app/api/routes/health.py')?.depth).toBe(3)
	expect(porPath.get('app/config.py')?.depth).toBe(1)

	for (const fila of filas) {
		// Fila de 22px, como en el explorador de VS Code.
		expect(fila.alto, `alto de ${fila.path}`).toBe(22)
		// Sangría de 8px por nivel: twistie de 16px + separación de 4px.
		expect(
			Math.round(fila.iconoX - fila.filaX),
			`posición del icono de ${fila.path}`,
		).toBe(24 + fila.depth * 8)
		// La etiqueta arranca siempre 20px después del icono (16px + 4px).
		expect(
			Math.round(fila.etiquetaX - fila.iconoX),
			`posición de la etiqueta de ${fila.path}`,
		).toBe(20)
		// Sin badges de texto: la etiqueta es exactamente el nombre del archivo.
		expect(fila.texto).toBe(fila.path.split('/').pop())
	}

	// Íconos Seti resueltos por nombre/extensión, igual que en VS Code.
	expect(
		Object.fromEntries(
			[
				'README.md',
				'.env',
				'.env.example',
				'.gitignore',
				'requirements.txt',
				'app/config.py',
				'app/api/routes/health.py',
				'app/data/settlement_archive.json',
				'docs/service-notes.md',
				'keys/inventory.csv',
				'logs/application.log',
				'logs/monitoring.txt',
				'incident/notice.txt',
				'app',
			].map((path) => [path, porPath.get(path)?.icono]),
		),
	).toEqual({
		'README.md': 'info',
		'.env': 'config',
		'.env.example': 'config',
		'.gitignore': 'git',
		'requirements.txt': 'default',
		'app/config.py': 'python',
		'app/api/routes/health.py': 'python',
		'app/data/settlement_archive.json': 'json',
		'docs/service-notes.md': 'markdown',
		'keys/inventory.csv': 'csv',
		'logs/application.log': 'default',
		'logs/monitoring.txt': 'default',
		'incident/notice.txt': 'default',
		app: 'folder',
	})

	const explorador = page.getByTestId('andinapay-vscode')
	await explorador.screenshot({
		path: 'test-results/andinapay-vscode/expediente.png',
	})
	await page.screenshot({
		path: 'test-results/andinapay-vscode/pantalla.png',
		fullPage: false,
	})
})
