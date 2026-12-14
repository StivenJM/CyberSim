// @vitest-environment happy-dom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import React from 'react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('framer-motion', () => {
	const motion = new Proxy(
		{},
		{
			get: (_target, tag: string) =>
				function MotionMock(
					props: Record<string, unknown> & { children?: React.ReactNode },
				) {
					const {
						initial: _initial,
						animate: _animate,
						exit: _exit,
						transition: _transition,
						variants: _variants,
						custom: _custom,
						...rest
					} = props
					return React.createElement(tag, rest, props.children)
				},
		},
	)
	return {
		AnimatePresence: ({ children }: { children?: React.ReactNode }) =>
			React.createElement(React.Fragment, null, children),
		motion,
	}
})

import AuthPage from '../../src/visual/features/admin-docente-y-estudiante/pages/AuthPage'

afterEach(() => {
	cleanup()
	localStorage.clear()
	vi.unstubAllGlobals()
})

function renderLogin() {
	return render(
		<MemoryRouter initialEntries={['/login']}>
			<Routes>
				<Route path="/login" element={<AuthPage />} />
				<Route path="/seleccion-niveles" element={<div>Selección</div>} />
				<Route path="/docente" element={<div>Docente</div>} />
			</Routes>
		</MemoryRouter>,
	)
}

describe('AuthPage', () => {
	it('inicia sesión de estudiante y navega según el rol confirmado', async () => {
		const user = userEvent.setup()
		vi.stubGlobal(
			'fetch',
			vi.fn(async () =>
				Response.json({
					success: true,
					data: {
						token: 'token-estudiante',
						role: 'estudiante',
						confirmado: true,
						user: {
							id: 'est-1',
							nombre_completo: 'Estudiante Test',
							correo_electronico: 'estudiante@epn.edu.ec',
							rol: 'estudiante',
							id_estudiante: 1,
						},
					},
				}),
			),
		)
		renderLogin()
		await user.type(
			screen.getByPlaceholderText('usuario@epn.edu.ec'),
			'estudiante@epn.edu.ec',
		)
		await user.type(screen.getByPlaceholderText('••••••••'), 'Password123')
		await user.click(screen.getByRole('button', { name: 'Iniciar Sesión' }))
		await waitFor(() => expect(screen.getByText('Selección')).toBeTruthy(), {
			timeout: 2000,
		})
		expect(localStorage.getItem('authToken')).toBe('token-estudiante')
		expect(localStorage.getItem('userRole')).toBe('estudiante')
	})

	it('muestra el error de credenciales inválidas sin guardar token', async () => {
		const user = userEvent.setup()
		vi.stubGlobal(
			'fetch',
			vi.fn(async () =>
				Response.json(
					{ success: false, error: 'Credenciales inválidas' },
					{ status: 401 },
				),
			),
		)
		renderLogin()
		await user.type(
			screen.getByPlaceholderText('usuario@epn.edu.ec'),
			'malo@epn.edu.ec',
		)
		await user.type(screen.getByPlaceholderText('••••••••'), 'incorrecta')
		await user.click(screen.getByRole('button', { name: 'Iniciar Sesión' }))
		await waitFor(() =>
			expect(screen.getByText('Credenciales inválidas')).toBeTruthy(),
		)
		expect(localStorage.getItem('authToken')).toBeNull()
		expect(screen.queryByText('Selección')).toBeNull()
	})
})
