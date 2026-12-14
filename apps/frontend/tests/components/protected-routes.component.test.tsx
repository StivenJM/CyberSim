// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, describe, expect, it } from 'vitest'
import ProtectedRoute from '../../src/visual/features/admin-docente-y-estudiante/components/ProtectedRoute'
import ProtectedRouteByRole from '../../src/visual/features/admin-docente-y-estudiante/components/ProtectedRouteByRole'

afterEach(() => {
	cleanup()
	localStorage.clear()
})

function tokenWithExpiry(expirySeconds: number): string {
	const header = Buffer.from(JSON.stringify({ alg: 'HS256' })).toString(
		'base64url',
	)
	const payload = Buffer.from(JSON.stringify({ exp: expirySeconds })).toString(
		'base64url',
	)
	return `${header}.${payload}.signature`
}

function seedSession(options: {
	readonly role?: 'estudiante' | 'profesor'
	readonly confirmed?: boolean
	readonly expired?: boolean
}) {
	const { role = 'estudiante', confirmed = true, expired = false } = options
	const expiry = expired
		? Math.floor(Date.now() / 1000) - 60
		: Math.floor(Date.now() / 1000) + 3600
	localStorage.setItem('authToken', tokenWithExpiry(expiry))
	localStorage.setItem('userRole', role)
	localStorage.setItem('emailConfirmado', String(confirmed))
	localStorage.setItem(
		'user',
		JSON.stringify({
			id: role === 'profesor' ? 'prof-1' : 'est-1',
			nombre_completo: 'Usuario de prueba',
			correo_electronico: `${role}@epn.edu.ec`,
			rol: role,
		}),
	)
}

function renderAt(initialPath: string) {
	return render(
		<MemoryRouter initialEntries={[initialPath]}>
			<Routes>
				<Route path="/login" element={<div>Login</div>} />
				<Route path="/verificar-email" element={<div>Verificar correo</div>} />
				<Route path="/seleccion-niveles" element={<div>Selección</div>} />
				<Route path="/docente" element={<div>Docente</div>} />
				<Route
					path="/"
					element={
						<ProtectedRoute>
							<div>Juego protegido</div>
						</ProtectedRoute>
					}
				/>
				<Route
					path="/solo-docente"
					element={
						<ProtectedRouteByRole requiredRole="profesor">
							<div>Contenido docente</div>
						</ProtectedRouteByRole>
					}
				/>
				<Route
					path="/solo-estudiante"
					element={
						<ProtectedRouteByRole requiredRole="estudiante">
							<div>Contenido estudiante</div>
						</ProtectedRouteByRole>
					}
				/>
			</Routes>
		</MemoryRouter>,
	)
}

describe('ProtectedRoute y ProtectedRouteByRole', () => {
	it('redirige a login sin sesión y con token vencido', () => {
		const first = renderAt('/')
		expect(screen.getByText('Login')).toBeTruthy()
		first.unmount()

		seedSession({ expired: true })
		renderAt('/')
		expect(screen.getByText('Login')).toBeTruthy()
	})

	it('redirige a verificación cuando el correo no está confirmado', () => {
		seedSession({ confirmed: false })
		renderAt('/')
		expect(screen.getByText('Verificar correo')).toBeTruthy()
	})

	it('permite entrar al juego con sesión confirmada', () => {
		seedSession({ confirmed: true })
		renderAt('/')
		expect(screen.getByText('Juego protegido')).toBeTruthy()
	})

	it('redirige por rol de estudiante y permite al docente en su ruta', () => {
		seedSession({ role: 'estudiante' })
		const studentRoute = renderAt('/solo-docente')
		expect(screen.getByText('Selección')).toBeTruthy()
		studentRoute.unmount()

		seedSession({ role: 'profesor' })
		const teacherRoute = renderAt('/solo-docente')
		expect(screen.getByText('Contenido docente')).toBeTruthy()
		teacherRoute.unmount()

		seedSession({ role: 'profesor' })
		renderAt('/solo-estudiante')
		expect(screen.getByText('Docente')).toBeTruthy()
	})
})
