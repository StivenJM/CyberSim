import { expect, test } from './fixtures/test'
import {
	mockDatosVacios,
	mockLogin,
	mockLoginInvalido,
	usuarioMock,
} from './helpers/auth'

test.describe('Autenticación', () => {
	test('login válido de estudiante redirige a selección de niveles', async ({
		page,
	}) => {
		await mockDatosVacios(page)
		await mockLogin(page, { role: 'estudiante', confirmado: true })

		await page.goto('/login')
		await page
			.getByPlaceholder('usuario@epn.edu.ec')
			.fill('estudiante@epn.edu.ec')
		await page.getByPlaceholder('••••••••').fill('Password123')
		await page.getByRole('button', { name: 'Iniciar Sesión' }).click()

		await expect(page).toHaveURL(/\/seleccion-niveles/)
	})

	test('login válido de profesor redirige al panel docente', async ({
		page,
	}) => {
		await mockDatosVacios(page)
		await mockLogin(page, { role: 'profesor', confirmado: true })

		await page.goto('/login')
		await page
			.getByPlaceholder('usuario@epn.edu.ec')
			.fill('profesor@epn.edu.ec')
		await page.getByPlaceholder('••••••••').fill('Password123')
		await page.getByRole('button', { name: 'Iniciar Sesión' }).click()

		await expect(page).toHaveURL(/\/docente/)
	})

	test('login inválido muestra error y no guarda token', async ({ page }) => {
		await mockLoginInvalido(page)

		await page.goto('/login')
		await page.getByPlaceholder('usuario@epn.edu.ec').fill('malo@epn.edu.ec')
		await page.getByPlaceholder('••••••••').fill('incorrecta')
		await page.getByRole('button', { name: 'Iniciar Sesión' }).click()

		await expect(page.getByText('Credenciales inválidas')).toBeVisible()
		await expect(page).toHaveURL(/\/login/)

		const token = await page.evaluate(() => localStorage.getItem('authToken'))
		expect(token).toBeNull()
	})

	test('un token que vence en el selector no llega a abrir la oficina', async ({
		page,
	}) => {
		const expiry = 1_900_000_000
		const header = Buffer.from(JSON.stringify({ alg: 'HS256' })).toString(
			'base64url',
		)
		const payload = Buffer.from(JSON.stringify({ exp: expiry })).toString(
			'base64url',
		)
		const token = `${header}.${payload}.e2e-signature`
		await page.clock.setFixedTime(new Date((expiry - 1) * 1000))
		await page.addInitScript(
			({ token, user }) => {
				localStorage.setItem('authToken', token)
				localStorage.setItem('userRole', 'estudiante')
				localStorage.setItem('emailConfirmado', 'true')
				localStorage.setItem('user', JSON.stringify(user))
			},
			{ token, user: usuarioMock('estudiante') },
		)
		await mockDatosVacios(page)
		let registryRequests = 0
		await page.route(/\/api\/registro(?:[/?]|$)/, (route) => {
			registryRequests++
			return route.fulfill({
				status: 401,
				json: { error: { code: 'INVALID_TOKEN' } },
			})
		})

		await page.goto('/seleccion-niveles')
		const start = page.getByRole('button', { name: 'Empezar' })
		await expect(start).toBeVisible()
		await page.clock.setFixedTime(new Date(expiry * 1000))
		await start.click()

		await expect(page).toHaveURL(/\/login$/)
		await expect(
			page.getByRole('heading', { name: 'Iniciar Sesión' }),
		).toBeVisible()
		expect(registryRequests).toBe(0)
	})
})
