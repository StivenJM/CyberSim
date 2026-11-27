import { escenarioMock } from './fixtures/escenarioMock'
import { expect, test } from './fixtures/test'
import { mockDatosVacios, sembrarSesion } from './helpers/auth'

test.describe('Anotaciones fuera de la escena 3D (con mock)', () => {
	test.beforeEach(async ({ page }) => {
		await mockDatosVacios(page)
		await sembrarSesion(page, { role: 'estudiante', confirmado: true })
		await page.addInitScript((esc) => {
			;(
				window as unknown as { __E2E_ESCENARIO__?: unknown }
			).__E2E_ESCENARIO__ = esc
		}, escenarioMock as object)
	})

	test('la topología permite anotar un nodo con el menú contextual', {
		tag: '@slow',
	}, async ({ page }) => {
		await page.goto('/redes')

		const nodo = page.getByText('PC Director').first()
		await expect(nodo).toBeVisible({ timeout: 15_000 })

		await nodo.click({ button: 'right' })
		await expect(page.getByRole('menuitem', { name: 'Anotar' })).toBeVisible()
	})

	test('la zona y el nodo Internet también abren el menú de anotación', {
		tag: '@slow',
	}, async ({ page }) => {
		await page.goto('/redes')

		const zona = page.getByText('Consultora E2E').first()
		await expect(zona).toBeVisible({ timeout: 15_000 })
		await zona.click({ button: 'right' })
		await expect(page.getByRole('menuitem', { name: 'Anotar' })).toBeVisible()

		await page.keyboard.press('Escape')
		await page.mouse.click(600, 400)

		const internet = page.getByText('Internet').first()
		await internet.click({ button: 'right' })
		await expect(page.getByRole('menuitem', { name: 'Anotar' })).toBeVisible()
	})

	test('el escritorio permite anotar un icono con el menú contextual', async ({
		page,
	}) => {
		await page.goto('/dispositivos')

		const icono = page
			.getByRole('button', { name: 'Este PC', exact: true })
			.first()
		await expect(icono).toBeVisible({ timeout: 15_000 })

		await icono.click({ button: 'right' })
		await expect(page.getByRole('menuitem', { name: 'Anotar' })).toBeVisible()
	})
})
