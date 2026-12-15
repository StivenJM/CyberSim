// @vitest-environment happy-dom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import PreparationStatus, {
	RoutePreparationStatus,
} from '../../src/visual/common/components/PreparationStatus'

afterEach(() => {
	cleanup()
	vi.unstubAllGlobals()
})

describe('PreparationStatus', () => {
	it('announces a persistent development status and names the services requiring configuration', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () =>
				Response.json({
					state: 'requiere_configuracion',
					components: {
						openai: 'requires_configuration',
						smtp: 'requires_configuration',
						database: 'ready',
					},
				}),
			),
		)
		const user = userEvent.setup()
		render(<PreparationStatus />)

		await waitFor(() => {
			expect(screen.getByRole('status').textContent).toContain(
				'Entorno de desarrollo: falta configurar OpenAI, Correo',
			)
		})
		expect(screen.getByRole('status').textContent).not.toContain(
			'requiere_configuracion',
		)
		await user.click(
			screen.getByRole('button', { name: /Entorno de desarrollo/ }),
		)
		expect(screen.getByText('Base de datos')).toBeTruthy()
		expect(screen.getByText(/Revisa la guía de desarrollo local/)).toBeTruthy()
		expect(
			screen.getByRole('button', { name: 'Cerrar aviso de desarrollo' }),
		).toBeTruthy()
	})

	it('shows the development status on the first screen', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () =>
				Response.json({
					state: 'requiere_configuracion',
					components: { workflows: 'requires_configuration' },
				}),
			),
		)
		render(
			<MemoryRouter initialEntries={['/seleccion-niveles']}>
				<Routes>
					<Route path="*" element={<RoutePreparationStatus />} />
				</Routes>
			</MemoryRouter>,
		)

		await waitFor(() => {
			expect(screen.getByRole('status').textContent).toContain(
				'Entorno de desarrollo: falta configurar Workflows',
			)
		})
	})

	it('hides the development status after entering a scenario', () => {
		const fetchMock = vi.fn()
		vi.stubGlobal('fetch', fetchMock)
		render(
			<MemoryRouter initialEntries={['/fases-partida']}>
				<Routes>
					<Route path="*" element={<RoutePreparationStatus />} />
				</Routes>
			</MemoryRouter>,
		)

		expect(screen.queryByRole('status')).toBeNull()
		expect(fetchMock).not.toHaveBeenCalled()
	})
})
