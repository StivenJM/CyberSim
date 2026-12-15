// @vitest-environment happy-dom
import { cleanup, render } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
	inspectDevice: vi.fn(),
	clearInspect: vi.fn(),
	processEntities: vi.fn(),
	startZoom: vi.fn(),
	escenario: {
		id: 101,
		exercise: { caseId: 'cwe-321-andinapay' as string | undefined },
	},
}))

vi.mock('../../src/visual/common/contexts', () => ({
	useEscenario: () => ({
		setDispositivoSeleccionado: vi.fn(),
		entidadSeleccionadaId: null,
		escenario: mocks.escenario,
	}),
	useModal: () => ({ openModal: vi.fn() }),
}))

vi.mock('../../src/visual/common/contexts/ScreenTransitionContext', () => ({
	useScreenTransition: () => ({
		startZoom: mocks.startZoom,
		isZooming: false,
		desktopMode: false,
	}),
}))

vi.mock(
	'../../src/visual/features/activity-registry/ActivityRegistryProvider',
	() => ({
		useOptionalActivityRegistry: () => undefined,
	}),
)

vi.mock(
	'../../src/visual/features/escenarios-simulados/context/ECSSceneContext',
	() => ({
		useECSSceneContext: () => ({
			processEntities: mocks.processEntities,
			inspectDevice: mocks.inspectDevice,
			clearInspect: mocks.clearInspect,
		}),
	}),
)

vi.mock(
	'../../src/visual/features/escenarios-simulados/components/Model3D',
	() => ({
		default: () => null,
	}),
)

vi.mock(
	'../../src/visual/features/simulacion-redes/components/ModalFirewall',
	() => ({ default: () => null }),
)

vi.mock(
	'../../src/visual/features/simulacion-redes/components/ModalVPN',
	() => ({ default: () => null }),
)

import ECSSceneRenderer from '../../src/visual/features/escenarios-simulados/components/ECSSceneRenderer'

beforeEach(() => {
	mocks.inspectDevice.mockClear()
	mocks.clearInspect.mockClear()
	mocks.processEntities.mockClear()
	mocks.startZoom.mockClear()
	mocks.processEntities.mockReturnValue([
		{
			entidadId: 7,
			objetoConTipo: { tipo: 'workstation', nombre: 'PC Analista' },
			position: [1, 2, 3],
			rotacionY: 0,
			entidadCompleta: {},
			esInteractiva: true,
		},
	])
})

afterEach(() => cleanup())

describe('ECSSceneRenderer', () => {
	it.each(['cwe-321-andinapay', 'cwe-89-bibliotecaviva'])(
		'enters the %s office without focusing the workstation automatically',
		(caseId) => {
			mocks.escenario.exercise.caseId = caseId
			render(
				<MemoryRouter>
					<ECSSceneRenderer />
				</MemoryRouter>,
			)

			expect(mocks.inspectDevice).not.toHaveBeenCalled()
		},
	)
})
