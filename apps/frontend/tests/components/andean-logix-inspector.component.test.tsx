// @vitest-environment happy-dom

import {
	AL_INITIAL_REVISION,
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

vi.mock('../../src/visual/features/activity-registry/annotationTarget', () => ({
	useAnnotationTarget: () => ({}),
}))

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

import { AndeanLogixInspectorWindow } from '../../src/visual/features/andeanlogix/components/AndeanLogixInspectorWindow'

const APPLIED: AlRevision = {
	...AL_INITIAL_REVISION,
	id: 'R1',
	number: 1,
	config: {
		guard: 'server_roles',
		maintenanceBypass: false,
		adminIngress: 'ops_only',
		adminService: true,
		publicTracking: true,
	},
	savedAt: '2026-03-02T09:05:00Z',
	appliedAt: '2026-03-02T09:06:00Z',
}

function snapshot(stateOverrides: Partial<Snapshot['state']> = {}): Snapshot {
	return {
		state: {
			...createAndeanLogixCaseState(),
			appliedRevision: APPLIED,
			revisions: [APPLIED],
			...stateOverrides,
		},
		work: emptyAndeanLogixWork(),
		revision: 1,
		storageError: null,
	}
}

function lastExecution(): AlExecution {
	const calls = store.run.mock.calls.filter(
		([command]) => (command as { kind?: string }).kind === 'record_execution',
	)
	const command = calls.at(-1)?.[0] as { execution: AlExecution } | undefined
	if (!command) throw new Error('missing execution')
	return command.execution
}

afterEach(() => {
	cleanup()
	runtime.snapshot = null
	runtime.failNext = false
	runtime.record.mockClear()
	vi.clearAllMocks()
})

describe('AndeanLogixInspectorWindow', () => {
	it('presents closed checks without arbitrary request inputs or internal labels', () => {
		runtime.snapshot = snapshot()
		render(<AndeanLogixInspectorWindow />)
		expect(screen.getByText('Comprobaciones AndeanLogix')).toBeTruthy()
		expect(
			screen.getByText(
				'Consulta el resultado de una comprobación del servicio.',
			),
		).toBeTruthy()
		const select = screen.getByLabelText(
			'Qué quieres comprobar',
		) as HTMLSelectElement
		for (const option of [
			'Seguimiento de un envío',
			'Operación autorizada',
			'Restricción de una cuenta',
		])
			expect(within(select).getByRole('option', { name: option })).toBeTruthy()
		expect(screen.queryByLabelText('Método')).toBeNull()
		expect(screen.queryByLabelText('Red de origen')).toBeNull()
		expect(screen.queryByLabelText('Encabezado de rol opcional')).toBeNull()
		expect(screen.queryByLabelText('Plantilla de cuerpo')).toBeNull()
		expect(screen.queryByLabelText('Estado inicial de la prueba')).toBeNull()
		expect(screen.getByRole('button', { name: 'Comprobar' })).toBeTruthy()
		expect(
			screen.getByText('Todavía no has hecho comprobaciones.'),
		).toBeTruthy()
		expect(screen.queryByText(/Versión en uso/)).toBeNull()
		expect(screen.queryByText(/Inspector de peticiones/)).toBeNull()
	})

	it('runs the predefined checks on the applied revision with the correct business results', async () => {
		runtime.snapshot = snapshot({
			savedRevision: {
				...APPLIED,
				id: 'R2',
				number: 2,
				config: { ...APPLIED.config, guard: 'ui_only' },
				appliedAt: null,
			},
		})
		const user = userEvent.setup()
		render(<AndeanLogixInspectorWindow />)
		await user.click(screen.getByRole('button', { name: 'Comprobar' }))
		expect(lastExecution()).toMatchObject({
			action: 'tracking',
			revisionId: 'R1',
			origin: 'student',
		})

		await user.selectOptions(
			screen.getByLabelText('Qué quieres comprobar'),
			'authorized',
		)
		await user.click(screen.getByRole('button', { name: 'Comprobar' }))
		expect(lastExecution()).toMatchObject({
			action: 'reassign',
			actor: 'dispatcher',
			network: 'ops',
			payload: { route: 'R3' },
			outcome: { status: 200 },
		})

		await user.selectOptions(
			screen.getByLabelText('Qué quieres comprobar'),
			'restriction',
		)
		await user.click(screen.getByRole('button', { name: 'Comprobar' }))
		const restricted = lastExecution()
		expect(restricted).toMatchObject({
			action: 'reassign',
			actor: 'customer',
			target: 'SH-302',
			payload: { route: 'R2' },
			outcome: { status: 403, changedFields: [] },
		})
		expect(restricted.outcome.before).toEqual(restricted.outcome.after)
	})

	it('keeps the restriction contrast closed without mutating on a vulnerable guard', async () => {
		runtime.snapshot = snapshot({
			appliedRevision: {
				...APPLIED,
				id: 'R0',
				number: 0,
				config: {
					guard: 'ui_only',
					maintenanceBypass: false,
					adminIngress: 'ops_only',
					adminService: true,
					publicTracking: true,
				},
				appliedAt: null,
			},
			revisions: [],
		})
		const user = userEvent.setup()
		render(<AndeanLogixInspectorWindow />)
		await user.selectOptions(
			screen.getByLabelText('Qué quieres comprobar'),
			'restriction',
		)
		await user.click(screen.getByRole('button', { name: 'Comprobar' }))
		const restricted = lastExecution()
		expect(restricted.outcome.status).toBe(409)
		expect(restricted.outcome.changedFields).toEqual([])
		expect(restricted.outcome.before).toEqual(restricted.outcome.after)
		expect(
			screen.getAllByText('El acceso no fue denegado.').length,
		).toBeGreaterThan(0)
		expect(
			screen.getByText(
				'Comprobación cerrada de autorización sobre datos sintéticos; no ejecuta la operación.',
			),
		).toBeTruthy()
	})

	it('reports tool failures, stopped service and technical failure in the result', async () => {
		runtime.snapshot = snapshot()
		const user = userEvent.setup()
		const view = render(<AndeanLogixInspectorWindow />)
		runtime.failNext = true
		await user.click(screen.getByRole('button', { name: 'Comprobar' }))
		expect(
			screen.getByText(
				'No se pudo realizar la comprobación. Inténtalo de nuevo.',
			),
		).toBeTruthy()

		cleanup()
		runtime.snapshot = snapshot({ serviceStatus: 'stopped' })
		render(<AndeanLogixInspectorWindow />)
		expect(
			screen.getByText(
				'El servicio está detenido. Puedes iniciarlo desde Despliegue.',
			),
		).toBeTruthy()
		expect(screen.getByRole('button', { name: 'Comprobar' })).toHaveProperty(
			'disabled',
			true,
		)
		view.unmount()
	})
})
