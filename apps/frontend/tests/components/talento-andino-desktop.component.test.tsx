// @vitest-environment happy-dom

import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

const runtime = vi.hoisted(() => {
	const tutorialFiles: Record<string, unknown>[] = []
	return {
		scenario: {
			id: 103,
			slug: 'talentoandino-cargas-seguras',
			revision: 1,
			contentHash: 'hash-desktop',
			system: 'office-3d',
			exercise: { caseId: 'cwe-434-talentoandino' },
		},
		device: {
			id: 10300,
			entidadId: 10300,
			tipo: 'workstation',
			nombre: 'PC de TalentoAndino',
			sistemaOperativo: 'windows',
			hardware: 'Estación de laboratorio',
			software:
				'Correo, Mis archivos, Portal TalentoAndino, Administración TalentoAndino, Visual Studio Code y Despliegue',
			activos: [],
		},
		record: vi.fn(async (..._args: unknown[]) => undefined),
		tutorialFiles,
		controller: {
			getActivosDeDispositivo: () => tutorialFiles,
		},
	}
})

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
			escenarioController: runtime.controller,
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

import { escenarioTalentoAndinoCargas } from '../../src/data/escenarios/escenarioEjercicios'
import { DispositivoComponent } from '../../src/ecs/components'
import { EscenarioController } from '../../src/ecs/controllers/EscenarioController'
import { compileScenario } from '../../src/scenarios'
import ModalExploradorArchivos from '../../src/visual/features/hardening-de-dispositivos/components/ModalExploradorArchivos'
import Dispositivos from '../../src/visual/features/hardening-de-dispositivos/pages/Dispositivos'
import { requestTaWindow } from '../../src/visual/features/talentoandino/windowRequests'

const originalDevice = { ...runtime.device }

afterEach(() => {
	cleanup()
	window.localStorage.clear()
	runtime.record.mockClear()
	runtime.device = { ...originalDevice }
	EscenarioController.reset()
	runtime.scenario = {
		id: 103,
		slug: 'talentoandino-cargas-seguras',
		revision: 1,
		contentHash: 'hash-desktop',
		system: 'office-3d',
		exercise: { caseId: 'cwe-434-talentoandino' },
	}
})

describe('TalentoAndino desktop applications', () => {
	it('shows Correo, Portal, Administración and Visual Studio Code in order and opens separate windows', async () => {
		const user = userEvent.setup()
		render(<Dispositivos embedded />)

		const access = screen
			.getAllByRole('button')
			.filter((button) => button.dataset.appId)
			.map((button) => ({
				id: button.dataset.appId,
				name: button.getAttribute('aria-label') ?? button.textContent?.trim(),
			}))
		expect(access).toEqual([
			{ id: 'talentoandinoCorreo', name: 'Correo' },
			{ id: 'archivos', name: 'Mis archivos' },
			{ id: 'talentoandinoPortal', name: 'Portal TalentoAndino' },
			{
				id: 'talentoandinoAdministracion',
				name: 'Administración TalentoAndino',
			},
			{ id: 'talentoandinoVsCode', name: 'Visual Studio Code' },
			{ id: 'talentoandinoDespliegue', name: 'Despliegue' },
		])
		expect(document.querySelectorAll('[data-example-app]')).toHaveLength(0)

		await user.dblClick(
			screen.getByRole('button', { name: 'Portal TalentoAndino' }),
		)
		await waitFor(() => {
			expect(
				screen.getByRole('heading', {
					name: 'Postula a Asistente de Operaciones',
				}),
			).toBeTruthy()
		})
		expect(
			screen.queryByRole('heading', { name: 'Administración TalentoAndino' }),
		).toBeNull()

		await user.dblClick(
			screen.getByRole('button', { name: 'Administración TalentoAndino' }),
		)
		await waitFor(() => {
			expect(
				screen.getByRole('heading', { name: 'Administración TalentoAndino' }),
			).toBeTruthy()
		})
		expect(screen.getByRole('heading', { name: 'Archivos' })).toBeTruthy()
		expect(
			screen.getByRole('heading', {
				name: 'Postula a Asistente de Operaciones',
			}),
		).toBeTruthy()
	})

	it('routes legacy internal view requests to Despliegue and Registros', async () => {
		render(<Dispositivos embedded />)
		act(() => {
			requestTaWindow({
				window: 'talentoandinoPortal',
				view: 'service',
			} as never)
		})
		await waitFor(() => {
			expect(screen.getByText('Servicio web de TalentoAndino')).toBeTruthy()
		})
		expect(
			screen.getByRole('heading', { name: 'Despliegue del servicio' }),
		).toBeTruthy()
		cleanup()
		render(<Dispositivos embedded />)
		act(() => {
			requestTaWindow({
				window: 'talentoandinoPortal',
				view: 'checks',
			} as never)
		})
		await waitFor(() => {
			expect(
				screen.getByRole('heading', { name: 'Administración TalentoAndino' }),
			).toBeTruthy()
		})
		expect(screen.getByRole('heading', { name: 'Registros' })).toBeTruthy()
	})

	it('opens Mis archivos with the two virtual documents and keeps the Tutorial explorer behavior', async () => {
		const user = userEvent.setup()
		render(<Dispositivos embedded />)
		await user.dblClick(screen.getByRole('button', { name: 'Mis archivos' }))
		await waitFor(() => {
			expect(screen.getByRole('button', { name: /cv_ana\.pdf/ })).toBeTruthy()
		})
		expect(screen.getByRole('button', { name: /foto\.jpg/ })).toBeTruthy()
		expect(screen.getByText('250 KB')).toBeTruthy()
		expect(screen.getByText('125 KB')).toBeTruthy()
		expect(screen.getAllByText(/Documentos/).length).toBeGreaterThan(0)

		cleanup()
		runtime.tutorialFiles.push({
			nombre: 'reporte_mensual.docx',
			contenido: 'Reporte de actividades del mes',
			tipo: 'doc',
		})
		render(<ModalExploradorArchivos />)
		await waitFor(() => {
			expect(
				screen.getByRole('button', { name: /reporte_mensual\.docx/ }),
			).toBeTruthy()
		})
		expect(screen.getByText('Documento')).toBeTruthy()
	})

	it('does not show TalentoAndino applications on a different case or ignore the Talento PC', () => {
		runtime.scenario = {
			...runtime.scenario,
			slug: 'andinapay-clave-expuesta',
			exercise: { caseId: 'cwe-321-andinapay' },
		}
		render(<Dispositivos embedded />)
		const access = screen
			.getAllByRole('button')
			.filter((button) => button.dataset.appId)
			.map((button) => button.dataset.appId)
		expect(access).not.toContain('talentoandinoPortal')
		expect(access).not.toContain('talentoandinoAdministracion')
	})

	it('includes the TalentoAndino servers in the desktop device list', () => {
		const controller = EscenarioController.getInstance(
			compileScenario(escenarioTalentoAndinoCargas),
		)
		controller.iniciarEscenario()
		const names = controller.getWorkstationsYServers().map((entidad) => {
			const container = controller.ecsManager.getComponentes(entidad)
			return container?.get(DispositivoComponent)?.nombre
		})
		expect(names).toEqual([
			'PC de TalentoAndino',
			'Servidor Talento',
			'Datos Talento',
			'Respaldo Talento',
			'Soporte Talento',
		])
	})

	it('gives every secondary TalentoAndino computer or server a unique purple desktop with no actions', () => {
		const secondaryDevices = [
			{
				nombre: 'Servidor Talento',
				tipo: 'server',
				theme: 'escritorioTalentoServidor',
			},
			{
				nombre: 'Datos Talento',
				tipo: 'server',
				theme: 'escritorioTalentoDatos',
			},
			{
				nombre: 'Respaldo Talento',
				tipo: 'server',
				theme: 'escritorioTalentoRespaldo',
			},
			{
				nombre: 'Soporte Talento',
				tipo: 'workstation',
				theme: 'escritorioTalentoSoporte',
			},
		] as const
		const seenThemes = new Set<string>()
		for (const [index, device] of secondaryDevices.entries()) {
			runtime.device = {
				...originalDevice,
				id: 10301 + index,
				entidadId: 10301 + index,
				tipo: device.tipo,
				nombre: device.nombre,
				sistemaOperativo: 'CyberSim Lab',
			}
			render(<Dispositivos embedded />)
			expect(
				document.querySelector(`[class*="${device.theme}"]`),
			).not.toBeNull()
			seenThemes.add(device.theme)
			const actions = screen
				.queryAllByRole('button')
				.filter((button) => button.dataset.appId)
			expect(actions).toHaveLength(0)
			expect(document.querySelectorAll('[data-example-app]')).toHaveLength(6)
			for (const label of [
				'Este PC',
				'Archivos',
				'Apps',
				'Configuracion',
				'VPN',
				'Consola',
			])
				expect(screen.getByText(label)).toBeTruthy()
			cleanup()
		}
		expect(seenThemes.size).toBe(secondaryDevices.length)
	})
})
