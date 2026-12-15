// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const registryState = vi.hoisted(() => ({
	status: 'error',
	attemptId: null,
	error:
		'No se pudo iniciar la actividad porque el escenario no está actualizado en el servidor.',
	pendingCount: 0,
	readOnly: false,
	courses: [],
	record: vi.fn(async () => {}),
	retry: vi.fn(),
	setBitacoraOpen: vi.fn(),
}))

vi.mock(
	'../../src/visual/features/activity-registry/ActivityRegistryProvider',
	() => ({
		useActivityRegistry: () => registryState,
	}),
)
vi.mock(
	'../../src/visual/features/activity-registry/components/AnnotationModeControl',
	() => ({ AnnotationModeControl: () => null }),
)
vi.mock(
	'../../src/visual/features/activity-registry/components/AnnotationPanel',
	() => ({ AnnotationPanel: () => null }),
)
vi.mock(
	'../../src/visual/features/activity-registry/components/Bitacora',
	() => ({ Bitacora: () => null }),
)

import { ActivityRegistryHost } from '../../src/visual/features/activity-registry/components/ActivityRegistryHost'

afterEach(() => cleanup())
beforeEach(() => {
	registryState.retry.mockClear()
	registryState.setBitacoraOpen.mockClear()
})

describe('ActivityRegistryHost feedback', () => {
	it('shows registry errors as a persistent alert with an explicit retry action', async () => {
		const user = userEvent.setup()
		render(
			<MemoryRouter>
				<ActivityRegistryHost />
			</MemoryRouter>,
		)

		const alert = screen.getByRole('alert')
		expect(alert.textContent).toContain(
			'No se pudo iniciar el registro de actividad',
		)
		expect(alert.textContent).toContain('escenario no está actualizado')
		expect(alert.textContent).not.toContain('SCENARIO_REVISION_NOT_FOUND')

		await user.click(screen.getByRole('button', { name: 'Reintentar' }))
		expect(registryState.retry).toHaveBeenCalledTimes(1)
	})
})
