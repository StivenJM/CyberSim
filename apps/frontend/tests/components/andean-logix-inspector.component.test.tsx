// @vitest-environment happy-dom

import {
	AL_CONFIG_INITIAL,
	AL_INITIAL_REVISION,
	type AlConfig,
	type AlExecution,
	type AlRevision,
	createAndeanLogixCaseState,
	emptyAndeanLogixWork,
} from '@cybersim/exercises'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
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
}))

vi.mock('../../src/visual/common/contexts', () => ({
	useEscenario: () => ({ escenario: null }),
}))

vi.mock('../../src/visual/features/activity-registry/annotationTarget', () => ({
	useAnnotationTarget: () => ({}),
}))

const store = {
	run: vi.fn(async (command: Record<string, unknown>) => {
		const current = runtime.snapshot
		if (!current) throw new Error('missing snapshot')
		if (command.kind === 'record_execution') {
			const execution = command.execution as AlExecution
			runtime.snapshot = {
				...current,
				state: {
					...current.state,
					executions: [...current.state.executions, execution],
				},
			}
		}
		return runtime.snapshot?.state
	}),
	getSnapshot: () => runtime.snapshot,
}

vi.mock(
	'../../src/visual/features/andeanlogix/hooks/useAndeanLogixCase',
	() => ({
		useAndeanLogixCase: () => {
			if (!runtime.snapshot) throw new Error('missing snapshot')
			return { ...runtime.snapshot, store }
		},
	}),
)

import { AndeanLogixInspectorWindow } from '../../src/visual/features/andeanlogix/components/AndeanLogixInspectorWindow'

function snapshot(stateOverrides: Partial<Snapshot['state']> = {}): Snapshot {
	return {
		state: { ...createAndeanLogixCaseState(), ...stateOverrides },
		work: emptyAndeanLogixWork(),
		revision: 1,
		storageError: null,
	}
}

afterEach(() => {
	cleanup()
	runtime.snapshot = null
	window.localStorage.clear()
	vi.clearAllMocks()
})

describe('AndeanLogixInspectorWindow', () => {
	it('uses the operation labels and dispatches on the applied revision, not the saved one', async () => {
		runtime.snapshot = snapshot({
			appliedRevision: REVISION,
			revisions: [REVISION],
			savedRevision: {
				...REVISION,
				id: 'R2',
				number: 2,
				config: AL_CONFIG_INITIAL,
				savedAt: '2026-03-02T09:08:00Z',
				appliedAt: null,
			},
		})
		const user = userEvent.setup()
		render(<AndeanLogixInspectorWindow />)

		expect(screen.getByText(/Versión en uso: Versión 1\./)).toBeTruthy()
		const operation = screen.getByLabelText('Operación') as HTMLSelectElement
		for (const label of [
			'Cancelar envío',
			'Cambiar ruta',
			'Restablecer acceso',
			'Consultar seguimiento',
		])
			expect(
				within(operation).getByRole('option', { name: label }),
			).toBeTruthy()

		await user.click(screen.getByRole('button', { name: 'Ejecutar petición' }))
		expect(store.run).toHaveBeenCalledWith(
			expect.objectContaining({
				kind: 'record_execution',
				execution: expect.objectContaining({
					action: 'tracking',
					revisionId: 'R1',
					revisionNumber: 1,
				}),
			}),
		)
	})
})
