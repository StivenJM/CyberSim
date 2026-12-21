// @vitest-environment happy-dom

import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({
	registryRequest: vi.fn(),
	downloadRegistryExport: vi.fn(),
	saveBlob: vi.fn(),
}))

vi.mock('../../src/visual/features/activity-registry/core/api', () => api)

import { RegistroActividadSection } from '../../src/visual/features/admin-docente-y-estudiante/components/RegistroActividadSection'

const attempt = {
	attemptId: 'attempt-1',
	studentId: 1,
	courseId: 1,
	scenarioSlug: 'andeanlogix-funciones-criticas',
	status: 'active' as const,
	modality: 'evaluation' as const,
	createdAt: '2026-12-21T04:08:01.000Z',
	deliveredAt: null,
}

afterEach(() => {
	cleanup()
	vi.clearAllMocks()
})

describe('RegistroActividadSection', () => {
	it('lists authorized attempts and downloads the selected registry', async () => {
		api.registryRequest.mockResolvedValue({ attempts: [attempt] })
		api.downloadRegistryExport.mockResolvedValue({
			blob: new Blob(['{}'], { type: 'application/json' }),
			filename: 'registro.json',
		})
		const user = userEvent.setup()
		render(<RegistroActividadSection studentId={1} />)

		await waitFor(() => {
			expect(screen.getByText('Andeanlogix Funciones Criticas')).toBeTruthy()
		})
		expect(api.registryRequest).toHaveBeenCalledWith('/docente/estudiante/1')
		expect(screen.getByText('En curso')).toBeTruthy()

		await user.click(
			screen.getByRole('button', { name: 'Descargar registro JSON' }),
		)

		await waitFor(() => {
			expect(api.downloadRegistryExport).toHaveBeenCalledWith('attempt-1')
		})
		expect(api.saveBlob).toHaveBeenCalledWith(expect.any(Blob), 'registro.json')
	})

	it('shows an empty state, an error alert and recovers through retry', async () => {
		api.registryRequest
			.mockRejectedValueOnce(new Error('network'))
			.mockResolvedValueOnce({ attempts: [] })
		render(<RegistroActividadSection studentId={1} />)

		await waitFor(() => {
			expect(screen.getByRole('alert').textContent).toContain(
				'No se pudieron cargar los registros autorizados.',
			)
		})

		await userEvent
			.setup()
			.click(screen.getByRole('button', { name: 'Reintentar' }))

		await waitFor(() => {
			expect(
				screen.getByText(/Este estudiante no tiene registros de actividad/),
			).toBeTruthy()
		})
		expect(api.registryRequest).toHaveBeenCalledTimes(2)
	})

	it('reports a failed download without hiding the attempt list', async () => {
		api.registryRequest.mockResolvedValue({ attempts: [attempt] })
		api.downloadRegistryExport.mockRejectedValue(new Error('download'))
		render(<RegistroActividadSection studentId={1} />)

		await waitFor(() => {
			expect(screen.getByText('Andeanlogix Funciones Criticas')).toBeTruthy()
		})
		await userEvent
			.setup()
			.click(screen.getByRole('button', { name: 'Descargar registro JSON' }))

		await waitFor(() => {
			expect(screen.getByRole('alert').textContent).toContain(
				'No se pudo descargar el registro. Reintenta.',
			)
		})
		expect(screen.getByText('Andeanlogix Funciones Criticas')).toBeTruthy()
	})
})
