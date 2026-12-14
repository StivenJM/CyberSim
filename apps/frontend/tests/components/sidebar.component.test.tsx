// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
	startZoom: vi.fn(),
	requestZoomToDevice: vi.fn(),
	exitDesktopMode: vi.fn(),
	processEntities: vi.fn(),
	navigateReset: vi.fn(),
	toggleChat: vi.fn(),
}))

vi.mock('../../src/visual/features/chat/context/ChatContext', () => ({
	useChatContext: () => ({
		isChatOpen: false,
		toggleChat: mocks.toggleChat,
	}),
}))

vi.mock('../../src/visual/features/chat/components/ChatContainer', () => ({
	default: () => null,
}))

vi.mock(
	'../../src/visual/features/escenarios-simulados/context/ECSSceneContext',
	() => ({
		useECSSceneContext: () => ({
			avanzar: vi.fn(),
			haySiguiente: false,
			processEntities: mocks.processEntities,
		}),
	}),
)

vi.mock('../../src/visual/common/contexts/ScreenTransitionContext', () => ({
	useScreenTransition: () => ({
		startZoom: mocks.startZoom,
		requestZoomToDevice: mocks.requestZoomToDevice,
		exitDesktopMode: mocks.exitDesktopMode,
		isZooming: false,
		desktopMode: false,
	}),
}))

vi.mock('../../src/visual/common/contexts', () => ({
	useEscenario: () => ({
		entidadSeleccionadaId: null,
		escenario: { exercise: undefined },
	}),
}))

vi.mock('../../src/visual/features/activity-registry/core/resources', () => ({
	scenarioRevisionId: () => 'revision-test',
}))

vi.mock('../../src/ecs/controllers/EscenarioController', () => ({
	EscenarioController: { reset: mocks.navigateReset },
}))

import Sidebar from '../../src/visual/common/components/Sidebar'

afterEach(() => cleanup())

beforeEach(() => {
	for (const fn of Object.values(mocks)) fn.mockClear()
	mocks.processEntities.mockReturnValue([
		{
			entidadId: 7,
			objetoConTipo: { tipo: 'workstation', nombre: 'PC Analista' },
			position: [1, 2, 3],
			rotacionY: 0,
			esInteractiva: true,
		},
	])
})

function LocationProbe() {
	const location = useLocation()
	return <output data-testid="path">{location.pathname}</output>
}

function renderSidebar(path: string) {
	return render(
		<MemoryRouter initialEntries={[path]}>
			<Sidebar />
			<LocationProbe />
		</MemoryRouter>,
	)
}

describe('Sidebar', () => {
	it('desde Partida solicita el dispositivo y navega a la oficina', async () => {
		const user = userEvent.setup()
		renderSidebar('/fases-partida')
		expect(screen.getByText('/fases-partida')).toBeTruthy()
		await user.click(screen.getByRole('button', { name: 'Dispositivos' }))
		expect(mocks.requestZoomToDevice).toHaveBeenCalledWith([1, 2, 3], 0)
		expect(mocks.startZoom).not.toHaveBeenCalled()
		expect(screen.getByTestId('path').textContent).toBe('/')
	})

	it('desde la oficina inicia el zoom al dispositivo y expone navegación principal', async () => {
		const user = userEvent.setup()
		renderSidebar('/')
		expect(screen.getByRole('link', { name: 'Oficina' })).toBeTruthy()
		expect(screen.getByRole('link', { name: 'Redes' })).toBeTruthy()
		expect(screen.getByRole('link', { name: 'Partida' })).toBeTruthy()
		await user.click(screen.getByRole('button', { name: 'Dispositivos' }))
		expect(mocks.startZoom).toHaveBeenCalledWith([1, 2, 3], 0)
		expect(mocks.requestZoomToDevice).not.toHaveBeenCalled()
	})
})
