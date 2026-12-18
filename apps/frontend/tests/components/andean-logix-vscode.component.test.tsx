// @vitest-environment happy-dom

import {
	AL_CONFIG_INITIAL,
	AL_INITIAL_REVISION,
	type AlConfig,
	type AlRevision,
	createAndeanLogixCaseState,
	emptyAndeanLogixWork,
} from '@cybersim/exercises'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

type Snapshot = {
	state: ReturnType<typeof createAndeanLogixCaseState>
	work: ReturnType<typeof emptyAndeanLogixWork>
	revision: number
	storageError: string | null
}

const REFERENCE: AlConfig = {
	guard: 'server_roles',
	maintenanceBypass: false,
	adminIngress: 'ops_only',
	adminService: true,
	publicTracking: true,
}

const REVISION: AlRevision = {
	...AL_INITIAL_REVISION,
	id: 'R1',
	number: 1,
	config: REFERENCE,
	label: 'Sesión y política del servicio',
	savedAt: '2026-03-02T09:05:00Z',
	appliedAt: '2026-03-02T09:06:00Z',
}

const runtime = vi.hoisted(() => ({
	snapshot: null as Snapshot | null,
	record: vi.fn(async () => undefined),
}))

vi.mock('../../src/visual/common/contexts', () => ({
	useEscenario: () => ({
		escenario: {
			id: 104,
			slug: 'andeanlogix-funciones-criticas',
			revision: 1,
			contentHash: 'hash',
			exercise: { caseId: 'cwe-306-andeanlogix' },
		},
	}),
}))

vi.mock(
	'../../src/visual/features/activity-registry/ActivityRegistryProvider',
	() => ({
		useOptionalActivityRegistry: () => ({
			canWrite: true,
			record: runtime.record,
		}),
	}),
)

vi.mock('../../src/visual/features/activity-registry/annotationTarget', () => ({
	useAnnotationTarget: () => ({}),
}))

vi.mock(
	'../../src/visual/features/andeanlogix/hooks/useAndeanLogixCase',
	() => ({
		useAndeanLogixCase: () => {
			if (!runtime.snapshot) throw new Error('missing snapshot')
			return {
				...runtime.snapshot,
				store: {
					run: vi.fn(),
					updateWork: vi.fn(),
				},
			}
		},
	}),
)

import { AndeanLogixVsCodeWindow } from '../../src/visual/features/andeanlogix/components/AndeanLogixVsCodeWindow'

function snapshot(stateOverrides: Partial<Snapshot['state']> = {}): Snapshot {
	return {
		state: { ...createAndeanLogixCaseState(), ...stateOverrides },
		work: emptyAndeanLogixWork(),
		revision: 1,
		storageError: null,
	}
}

function renderEditor() {
	return render(
		<MemoryRouter>
			<AndeanLogixVsCodeWindow />
		</MemoryRouter>,
	)
}

afterEach(() => {
	cleanup()
	runtime.snapshot = null
	vi.clearAllMocks()
})

describe('AndeanLogixVsCodeWindow', () => {
	it('keeps the project in consultation mode and points configuration to the portal', async () => {
		runtime.snapshot = snapshot()
		const user = userEvent.setup()
		renderEditor()

		expect(
			screen.getByText(
				'Este proyecto representa el servicio de AndeanLogix para el caso de revisión. El seguimiento utiliza el puerto 8080 y el panel interno el 9090. La política de funciones está en el expediente. Puedes consultar el código, la configuración y los registros del servicio; las alternativas describen cómo opera cada control. Los cambios se preparan en Configuración del servicio, dentro del portal.',
			),
		).toBeTruthy()
		expect(
			screen.getByText(
				'Los cambios se preparan en Configuración del servicio, dentro del portal.',
			),
		).toBeTruthy()
		expect(screen.getByText(/Versión en uso: Versión inicial\./)).toBeTruthy()

		await user.click(screen.getByRole('button', { name: /routes\.ts/ }))
		for (const option of [
			'Opción 1',
			'Opción 2',
			'Opción 3',
			'Opción 4',
			'Opción 5',
		])
			expect(screen.getByText(option)).toBeTruthy()
		expect(screen.getByText("const GUARD: Guard = 'ui_only'")).toBeTruthy()
		expect(screen.queryByText('Control de acceso del panel')).toBeNull()
		expect(screen.queryByRole('button', { name: 'Guardar cambios' })).toBeNull()
		expect(screen.queryByRole('button', { name: 'Aplicar cambios' })).toBeNull()
		expect(
			screen.queryByRole('button', { name: 'Conservar revisión inicial' }),
		).toBeNull()
		expect(
			screen.queryByRole('button', { name: /Usar esta alternativa/ }),
		).toBeNull()
	})

	it('shows the code of the revision in use rather than a pending draft', async () => {
		runtime.snapshot = snapshot({
			appliedRevision: REVISION,
			revisions: [REVISION],
			draftRevision: {
				...REVISION,
				id: 'R2',
				number: 2,
				config: AL_CONFIG_INITIAL,
				savedAt: '2026-03-02T09:08:00Z',
				appliedAt: null,
			},
		})
		const user = userEvent.setup()
		renderEditor()
		await user.click(screen.getByRole('button', { name: /routes\.ts/ }))
		expect(screen.getByText("const GUARD: Guard = 'server_roles'")).toBeTruthy()
		expect(screen.getByText(/Versión en uso: Versión 1\./)).toBeTruthy()
	})
})
