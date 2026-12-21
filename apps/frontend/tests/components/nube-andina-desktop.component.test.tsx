// @vitest-environment happy-dom

import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

const runtime = vi.hoisted(() => ({
	scenario: {
		id: 105,
		slug: 'nubeandina-sesiones-no-confiables',
		revision: 1,
		contentHash: 'hash-nubeandina-desktop',
		system: 'office-3d',
		exercise: { caseId: 'cwe-502-nubeandina' },
	},
	device: {
		id: 10500,
		entidadId: 10500,
		tipo: 'workstation',
		nombre: 'PC de NubeAndina',
		sistemaOperativo: 'windows',
		hardware: 'Estación de laboratorio',
		software: 'Correo, NubeAndina, Visual Studio Code y Despliegue',
		activos: [],
	},
	record: vi.fn(async (..._args: unknown[]) => undefined),
}))

vi.mock('../../src/visual/common/contexts', () => ({
	useEscenario: () => ({
		escenario: runtime.scenario,
		setEscenario: vi.fn(),
		dispositivoSeleccionado: runtime.device,
		setDispositivoSeleccionado: vi.fn(),
		entidadSeleccionadaId: runtime.device.entidadId,
	}),
}))

vi.mock(
	'../../src/visual/features/escenarios-simulados/context/ECSSceneContext',
	() => ({
		useECSSceneContext: () => ({
			escenarioController: {
				getActivosDeDispositivo: () => [],
				completarObjetivoDeCaso: vi.fn(),
				registrarLogDeCaso: vi.fn(),
				desbloquearReanudacion: vi.fn(),
			},
		}),
	}),
)

vi.mock('../../src/visual/features/hardening-de-dispositivos/hooks', () => ({
	useDispositivos: () => ({ dispositivos: [runtime.device] }),
	useAppsDispositivo: () => ({ appsInstaladas: [], appsDisponibles: [] }),
}))

vi.mock(
	'../../src/visual/features/activity-registry/ActivityRegistryProvider',
	() => ({
		useOptionalActivityRegistry: () => ({
			canWrite: true,
			readOnly: false,
			annotationMode: false,
			notes: [],
			record: runtime.record,
			openAnnotation: vi.fn(async () => undefined),
		}),
	}),
)

vi.mock('../../src/visual/features/activity-registry/annotationTarget', () => ({
	useAnnotationTarget: () => ({}),
}))

import Dispositivos from '../../src/visual/features/hardening-de-dispositivos/pages/Dispositivos'
import { requestNdWindow } from '../../src/visual/features/nubeandina/windowRequests'

const originalDevice = { ...runtime.device }

afterEach(() => {
	cleanup()
	window.localStorage.clear()
	runtime.record.mockClear()
	runtime.device = { ...originalDevice }
	runtime.scenario = {
		...runtime.scenario,
		slug: 'nubeandina-sesiones-no-confiables',
		exercise: { caseId: 'cwe-502-nubeandina' },
	}
})

describe('NubeAndina desktop applications', () => {
	it('shows only Correo, NubeAndina, Visual Studio Code and Despliegue', () => {
		render(<Dispositivos embedded />)
		const access = screen
			.getAllByRole('button')
			.filter((button) => button.dataset.appId)
			.map((button) => ({
				id: button.dataset.appId,
				name: button.getAttribute('aria-label') ?? button.textContent?.trim(),
			}))
		expect(access).toEqual([
			{ id: 'nubeandinaCorreo', name: 'Correo' },
			{ id: 'nubeandinaPortal', name: 'NubeAndina' },
			{ id: 'nubeandinaVsCode', name: 'Visual Studio Code' },
			{ id: 'nubeandinaDespliegue', name: 'Despliegue' },
		])
		expect(
			document.querySelector('[data-app-id="nubeandinaAdministracion"]'),
		).toBeNull()
		expect(screen.queryByText('Administración NubeAndina')).toBeNull()
	})

	it('opens Despliegue with Servicio and Registros tabs', async () => {
		const user = userEvent.setup()
		render(<Dispositivos embedded />)
		await user.dblClick(screen.getByRole('button', { name: 'Despliegue' }))
		await waitFor(() => {
			expect(
				screen.getByRole('heading', { name: 'Servicio de NubeAndina' }),
			).toBeTruthy()
		})
		expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
			'Servicio',
			'Registros',
		])
		expect(screen.queryByText('Administración NubeAndina')).toBeNull()
	})

	it('routes records requests to Despliegue Registros and legacy evidence requests safely', async () => {
		render(<Dispositivos embedded />)
		act(() => {
			requestNdWindow({ window: 'nubeandinaPortal', view: 'records' })
		})
		await waitFor(() => {
			expect(
				screen.getByRole('heading', { name: 'Registros del servicio' }),
			).toBeTruthy()
		})
		expect(
			screen
				.getByRole('tab', { name: 'Registros' })
				.getAttribute('aria-selected'),
		).toBe('true')
		cleanup()

		render(<Dispositivos embedded />)
		act(() => {
			requestNdWindow({ window: 'nubeandinaPortal', view: 'samples' })
		})
		await waitFor(() => {
			expect(
				screen.getByText(
					'Las evidencias preparadas ya no están disponibles como aplicación separada. Se muestran los registros del servicio.',
				),
			).toBeTruthy()
		})
		expect(
			screen.getByRole('heading', { name: 'Registros del servicio' }),
		).toBeTruthy()
		expect(screen.queryByText('Administración NubeAndina')).toBeNull()
	})
})
