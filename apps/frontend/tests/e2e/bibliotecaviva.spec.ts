import {
	createBibliotecaVivaCaseState,
	emptyBibliotecaVivaWork,
} from '@cybersim/exercises'
import { escenarioBibliotecaVivaConsultas } from '../../src/data/escenarios/escenarioEjercicios'
import { expect, test } from './fixtures/test'
import { mockDatosVacios, sembrarSesion } from './helpers/auth'

test.use({ viewport: { width: 1600, height: 900 } })
test.setTimeout(300_000)

async function injectScenario(page: import('@playwright/test').Page) {
	await page.addInitScript(
		(scenario) => {
			;(
				window as unknown as { __E2E_ESCENARIO__?: unknown }
			).__E2E_ESCENARIO__ = scenario
		},
		escenarioBibliotecaVivaConsultas as unknown as object,
	)
}

test.beforeEach(async ({ page }) => {
	await mockDatosVacios(page)
	await sembrarSesion(page, { role: 'estudiante', confirmado: true })
	await page.route('**/api/attempts**', (route) =>
		route.fulfill({ status: 503, json: { code: 'OFFLINE_TEST' } }),
	)
	await page.route('**/api/registro/**', (route) =>
		route.fulfill({ status: 503, json: { code: 'OFFLINE_TEST' } }),
	)
	await injectScenario(page)
})

test('la navegación lateral entra a la oficina desde la partida', async ({
	page,
}) => {
	await page.goto('/fases-partida')
	await expect(
		page.getByRole('heading', { name: 'BibliotecaViva', exact: true }),
	).toBeVisible()
	await page.getByRole('link', { name: 'Oficina', exact: true }).click()
	await expect(page).toHaveURL(/\/$/)
	await expect(page.locator('canvas').first()).toBeVisible()
})

test('sigue el aviso hasta el portal y reproduce la exposición del reporte', {
	tag: '@slow',
}, async ({ page }) => {
	await page.goto('/')
	await expect(page).toHaveURL(/fases-partida/)
	await expect(
		page.getByRole('heading', { name: 'BibliotecaViva', exact: true }),
	).toBeVisible()
	await expect(
		page.getByText(
			'La biblioteca recibió un reporte de resultados inesperados',
		),
	).toBeVisible()
	await expect(
		page.getByRole('button', { name: 'Ir a la oficina' }),
	).toBeVisible()

	const notice = page.getByRole('article', {
		name: 'Nuevo mensaje de la biblioteca',
	})
	await expect(notice).toBeVisible({ timeout: 30_000 })
	await expect(notice.getByRole('button')).toHaveCount(0)
	await page.getByRole('button', { name: 'Abrir Correo' }).click()

	await expect(
		page.getByText('Bandeja de entrada', { exact: true }),
	).toBeVisible({
		timeout: 45_000,
	})
	await page.getByRole('button', { name: /Lucía Herrera · Biblioteca/ }).click()
	await expect(
		page.getByRole('heading', {
			name: 'Resultados inesperados en el historial de préstamos',
		}),
	).toBeVisible()
	await expect(page.getByText('Hola, equipo:')).toBeVisible()
	await expect(
		page.getByRole('button', { name: 'Ver consultas del reporte' }),
	).toBeVisible()

	await page.getByRole('button', { name: 'Abrir BibliotecaViva' }).click()
	await expect(
		page.getByRole('heading', { name: 'BibliotecaViva' }),
	).toBeVisible({
		timeout: 20_000,
	})
	await expect(page.getByText('Ana Demo · S101')).toBeVisible()

	await page.getByLabel('Título').fill('redes')
	await page.getByRole('button', { name: 'Buscar' }).click()
	await expect(page.getByRole('row', { name: /1001/ })).toBeVisible()
	await expect(page.getByRole('row', { name: /1003/ })).toBeVisible()
	await expect(page.getByRole('row', { name: /1007/ })).toBeVisible()
	await expect(page.getByText(/l\.student_id = 'S101'/)).toBeVisible()

	await page.getByRole('button', { name: 'Registro de consultas' }).click()
	await expect(page.getByText('Consulta BV-015')).toBeVisible()
	await expect(page.getByText('Consulta BV-016')).toBeVisible()
	await expect(page.getByText('Consulta BV-017')).toBeVisible()
	await expect(page.getByText('Búsqueda del reporte').first()).toBeVisible()

	const reportEntry = page.locator('details', { hasText: 'Consulta BV-017' })
	await reportEntry.evaluate((element) => {
		;(element as HTMLDetailsElement).open = true
	})
	await expect(reportEntry.getByText('1004')).toBeVisible()
	await reportEntry
		.getByRole('button', { name: 'Usar esta búsqueda' })
		.click({ force: true })

	await expect(page.getByLabel('Título')).toHaveValue("')) > 0 OR 1=1 --")
	await expect(
		page
			.getByRole('region', { name: 'Mis préstamos' })
			.getByRole('heading', { name: 'Resultados', exact: true }),
	).toHaveCount(0)
	await page.getByRole('button', { name: 'Buscar' }).click()
	await expect(page.getByText('otra sesión').first()).toBeVisible()
	await expect(page.getByText('S103')).toBeVisible()
})

test('aplica una revisión y el portal ejecuta el SQL enlazado', {
	tag: '@slow',
}, async ({ page }) => {
	const revision =
		escenarioBibliotecaVivaConsultas.contentHash ??
		`${escenarioBibliotecaVivaConsultas.slug}@${escenarioBibliotecaVivaConsultas.revision}`
	await page.addInitScript(
		({ snapshot, key }) => {
			localStorage.setItem(key, JSON.stringify(snapshot))
		},
		{
			key: `cybersim:bibliotecaviva:1:${revision}:case`,
			snapshot: {
				state: {
					...createBibliotecaVivaCaseState(),
					noticeRead: true,
					noticeShown: true,
					sealedDiagnosis:
						'El título se inserta dentro de la consulta y puede alterar la condición.',
				},
				work: {
					...emptyBibliotecaVivaWork(),
					briefingAcknowledged: true,
					diagnosisDraft:
						'El título se inserta dentro de la consulta y puede alterar la condición.',
				},
				revision: 1,
				storageError: null,
			},
		},
	)

	await page.goto('/')
	await page.getByRole('button', { name: 'Dispositivos' }).click()
	const vscode = page.getByRole('button', { name: 'Visual Studio Code' })
	await expect(vscode).toBeVisible({ timeout: 40_000 })
	const box = await vscode.boundingBox()
	if (!box) throw new Error('El icono de VS Code no tiene caja visible')
	await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2)

	await expect(page.getByText('historial.py').first()).toBeVisible({
		timeout: 20_000,
	})
	await page.getByRole('button', { name: 'historial.py' }).click()
	await page.getByRole('button', { name: 'Editar consulta' }).click()
	await page
		.getByRole('radio', { name: 'Separar la consulta y sus valores' })
		.check()
	await expect(page.getByText('Vista previa del bloque')).toBeVisible()
	await page.getByRole('button', { name: 'Guardar cambios' }).click()
	await expect(page.getByText('Cambios guardados.')).toBeVisible()
	await page.getByRole('button', { name: 'Aplicar cambios' }).click()
	await expect(page.getByText('Cambios aplicados.')).toBeVisible()
	await expect(page.getByText(/Revisión aplicada R1/).first()).toBeVisible()

	await page.getByTitle('Minimizar').click()
	const portal = page.getByRole('button', { name: 'BibliotecaViva' })
	await expect(portal).toBeVisible({ timeout: 20_000 })
	const portalBox = await portal.boundingBox()
	if (!portalBox) throw new Error('El icono del portal no tiene caja visible')
	await page.mouse.dblclick(
		portalBox.x + portalBox.width / 2,
		portalBox.y + portalBox.height / 2,
	)
	await expect(page.getByText('Ana Demo · S101')).toBeVisible({
		timeout: 20_000,
	})
	await page.getByRole('button', { name: 'Registro de consultas' }).click()
	const reportEntry = page.locator('details', { hasText: 'Consulta BV-017' })
	await reportEntry.evaluate((element) => {
		;(element as HTMLDetailsElement).open = true
	})
	await reportEntry
		.getByRole('button', { name: 'Usar esta búsqueda' })
		.click({ force: true })
	await page.getByRole('button', { name: 'Buscar' }).click()
	await expect(
		page.getByText('No se encontraron préstamos para esa búsqueda.'),
	).toBeVisible()
	await expect(page.getByText(/S101.*1=1/).first()).toBeVisible()
})
