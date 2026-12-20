// @vitest-environment happy-dom

import {
	type AlExecution,
	createAndeanLogixCaseState,
	emptyAndeanLogixWork,
} from '@cybersim/exercises'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

type Snapshot = {
	state: ReturnType<typeof createAndeanLogixCaseState>
	work: ReturnType<typeof emptyAndeanLogixWork>
	revision: number
	storageError: string | null
}

const runtime = vi.hoisted(() => ({
	snapshot: null as Snapshot | null,
	record: vi.fn(async (..._args: unknown[]) => undefined),
	failNext: false,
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
		useOptionalActivityRegistry: () => ({ record: runtime.record }),
	}),
)

const store = {
	run: vi.fn(async (command: Record<string, unknown>) => {
		if (runtime.failNext) {
			runtime.failNext = false
			throw new Error('failed')
		}
		const current = runtime.snapshot
		if (!current) throw new Error('missing snapshot')
		if (command.kind === 'record_execution') {
			runtime.snapshot = {
				...current,
				state: {
					...current.state,
					executions: [
						...current.state.executions,
						command.execution as AlExecution,
					],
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

import { AndeanLogixPortalWindow } from '../../src/visual/features/andeanlogix/components/AndeanLogixPortalWindow'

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
	runtime.failNext = false
	runtime.record.mockClear()
	vi.clearAllMocks()
})

describe('AndeanLogixPortalWindow', () => {
	it('shows only the public tracking experience with business copy and no admin data', () => {
		runtime.snapshot = snapshot()
		render(<AndeanLogixPortalWindow />)
		expect(
			screen.getByRole('heading', { name: 'Seguimiento de envíos' }),
		).toBeTruthy()
		expect(screen.getByText('Consulta el estado de tu envío.')).toBeTruthy()
		expect(screen.getByLabelText('Número de envío')).toBeTruthy()
		expect(
			screen.getByRole('button', { name: 'Consultar seguimiento' }),
		).toBeTruthy()
		for (const label of [
			'Panel interno',
			'Expediente',
			'Configuración del servicio',
			'Seguimiento público',
			'andeanlogix.lab.invalid',
		])
			expect(screen.queryByText(label)).toBeNull()
		expect(screen.queryByRole('navigation')).toBeNull()
	})

	it('consults the example shipment and shows the public status without internal data', async () => {
		runtime.snapshot = snapshot()
		const user = userEvent.setup()
		const view = render(<AndeanLogixPortalWindow />)
		await user.click(
			screen.getByRole('button', { name: 'Consultar seguimiento' }),
		)
		expect(store.run).toHaveBeenCalledWith(
			expect.objectContaining({
				kind: 'record_execution',
				execution: expect.objectContaining({
					action: 'tracking',
					origin: 'panel',
					revisionId: 'R0',
				}),
			}),
		)
		view.rerender(<AndeanLogixPortalWindow />)
		expect(screen.getByText('SH-301')).toBeTruthy()
		expect(screen.getByText('En tránsito')).toBeTruthy()
		expect(screen.queryByText(/reason|session|token|json/i)).toBeNull()
	})

	it('tracks current and historical shipment numbers shown in administration', async () => {
		runtime.snapshot = snapshot()
		const user = userEvent.setup()
		const view = render(<AndeanLogixPortalWindow />)
		const input = screen.getByLabelText('Número de envío')
		for (const [number, label] of [
			['SH-302', 'Pendiente'],
			['SH-299', 'Cancelado'],
			['SH-300', 'Cancelado'],
		] as const) {
			await user.clear(input)
			await user.type(input, number)
			await user.click(
				screen.getByRole('button', { name: 'Consultar seguimiento' }),
			)
			view.rerender(<AndeanLogixPortalWindow />)
			expect(screen.getByText(label)).toBeTruthy()
		}
	})

	it('reports a missing shipment and a technical failure with the business messages', async () => {
		runtime.snapshot = snapshot()
		const user = userEvent.setup()
		const view = render(<AndeanLogixPortalWindow />)
		const input = screen.getByLabelText('Número de envío')
		await user.clear(input)
		await user.type(input, 'SH-999')
		await user.click(
			screen.getByRole('button', { name: 'Consultar seguimiento' }),
		)
		expect(
			screen.getByText(
				'No encontramos ese envío. Revisa el número e inténtalo de nuevo.',
			),
		).toBeTruthy()
		expect(store.run).not.toHaveBeenCalled()

		await user.clear(input)
		await user.type(input, 'SH-301')
		runtime.failNext = true
		await user.click(
			screen.getByRole('button', { name: 'Consultar seguimiento' }),
		)
		view.rerender(<AndeanLogixPortalWindow />)
		expect(
			screen.getByText('No pudimos consultar el envío. Inténtalo de nuevo.'),
		).toBeTruthy()
	})

	it('shows the stopped-service message and blocks consultation', () => {
		runtime.snapshot = snapshot({ serviceStatus: 'stopped' })
		render(<AndeanLogixPortalWindow />)
		expect(
			screen.getByText(
				'El servicio está detenido. Puedes iniciarlo desde Despliegue.',
			),
		).toBeTruthy()
		expect(
			screen.getByRole('button', { name: 'Consultar seguimiento' }),
		).toHaveProperty('disabled', true)
	})
})
