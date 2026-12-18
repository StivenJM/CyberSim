// @vitest-environment happy-dom

import {
	BV_INITIAL_REVISION,
	BV_REPORT_TITLE,
	type BvExecution,
	createBibliotecaVivaCaseState,
	emptyBibliotecaVivaWork,
} from '@cybersim/exercises'
import {
	act,
	cleanup,
	render,
	screen,
	waitFor,
	within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

type Snapshot = {
	state: ReturnType<typeof createBibliotecaVivaCaseState>
	work: ReturnType<typeof emptyBibliotecaVivaWork>
}

const runtime = vi.hoisted(() => ({
	snapshot: null as Snapshot | null,
	record: vi.fn(async () => undefined),
	execute: vi.fn(),
}))

vi.mock('../../src/visual/common/contexts', () => ({
	useEscenario: () => ({ escenario: null }),
}))

vi.mock(
	'../../src/visual/features/activity-registry/ActivityRegistryProvider',
	() => ({
		useOptionalActivityRegistry: () => ({
			record: runtime.record,
		}),
	}),
)

vi.mock('../../src/visual/features/activity-registry/annotationTarget', () => ({
	useAnnotationTarget: () => ({}),
}))

vi.mock(
	'../../src/visual/features/bibliotecaviva/hooks/useBibliotecaVivaSeeds',
	() => ({
		useBibliotecaVivaSeeds: () => undefined,
	}),
)

vi.mock('../../src/visual/features/bibliotecaviva/engine', () => ({
	executeBvSearch: runtime.execute,
	nextExecutionId: (count: number) =>
		`BV-${String(15 + count).padStart(3, '0')}`,
}))

const store = {
	getSnapshot: () => {
		if (!runtime.snapshot) throw new Error('missing snapshot')
		return runtime.snapshot
	},
	run: vi.fn(async (command: Record<string, unknown>) => {
		const current = runtime.snapshot
		if (!current) throw new Error('missing snapshot')
		if (command.kind === 'record_execution') {
			const execution = command.execution as BvExecution
			runtime.snapshot = {
				...current,
				state: {
					...current.state,
					executions: [...current.state.executions, execution],
				},
			}
		} else if (command.kind === 'set_session') {
			runtime.snapshot = {
				...current,
				state: {
					...current.state,
					sessionId: command.sessionId as string | null,
				},
			}
		}
		if (!runtime.snapshot) throw new Error('missing snapshot')
		return runtime.snapshot.state
	}),
}

vi.mock(
	'../../src/visual/features/bibliotecaviva/hooks/useBibliotecaVivaCase',
	() => ({
		useBibliotecaVivaCase: () => {
			if (!runtime.snapshot) throw new Error('missing snapshot')
			return { ...runtime.snapshot, store }
		},
	}),
)

import { BibliotecaVivaAppWindow } from '../../src/visual/features/bibliotecaviva/components/BibliotecaVivaAppWindow'

function snapshot(stateOverrides: Partial<Snapshot['state']> = {}): Snapshot {
	return {
		state: { ...createBibliotecaVivaCaseState(), ...stateOverrides },
		work: emptyBibliotecaVivaWork(),
	}
}

function renderApp(view: 'loans' | 'registry', onViewChange = vi.fn()) {
	return render(
		<BibliotecaVivaAppWindow view={view} onViewChange={onViewChange} />,
	)
}

function execution(overrides: Partial<BvExecution> = {}): BvExecution {
	return {
		id: 'BV-015',
		at: '2026-10-26T09:08:00-05:00',
		session: 'S101',
		title: 'redes',
		revisionId: 'R0',
		revisionNumber: 0,
		origin: 'student',
		sql: 'select 1',
		params: null,
		rows: [
			{
				loan_id: 1001,
				student_id: 'S101',
				title: 'Redes de datos',
				author: 'Autora',
				loan_date: '2026-09-01',
			},
		],
		status: 'ok',
		...overrides,
	}
}

afterEach(() => {
	cleanup()
	runtime.snapshot = null
	runtime.execute.mockReset()
	runtime.record.mockClear()
	store.run.mockClear()
})

describe('BibliotecaVivaAppWindow', () => {
	it('disables new searches while the service is stopped and preserves the register', async () => {
		runtime.snapshot = snapshot({
			serviceStatus: 'stopped',
			seedReady: true,
			executions: [execution()],
		})
		const user = userEvent.setup()
		const view = renderApp('loans')
		const search = screen.getByRole('button', { name: 'Buscar' })
		expect(search).toHaveProperty('disabled', true)
		expect(screen.getByRole('status').textContent).toMatch(/servicio.*detenido/)
		await user.click(search)
		expect(runtime.execute).not.toHaveBeenCalled()
		view.rerender(
			<BibliotecaVivaAppWindow view="registry" onViewChange={vi.fn()} />,
		)
		expect(
			screen.getByRole('button', { name: 'Copiar a Mis préstamos' }),
		).toBeTruthy()

		runtime.snapshot = snapshot({ serviceStatus: 'running' })
		view.rerender(
			<BibliotecaVivaAppWindow view="loans" onViewChange={vi.fn()} />,
		)
		expect(screen.getByRole('button', { name: 'Buscar' })).toHaveProperty(
			'disabled',
			false,
		)
	})

	it('shows the literal header, session, policy and version and searches the applied revision', async () => {
		runtime.snapshot = snapshot({ sessionId: 'S101' })
		const onViewChange = vi.fn()
		const result = execution()
		runtime.execute.mockResolvedValue(result)
		const user = userEvent.setup()
		renderApp('loans', onViewChange)

		expect(screen.getByRole('heading', { name: 'BibliotecaViva' })).toBeTruthy()
		expect(screen.queryByText(/^Sesión:/)).toBeNull()
		expect(screen.getByRole('button', { name: 'Mis préstamos' })).toBeTruthy()
		expect(
			screen.getByRole('button', { name: 'Registro de consultas' }),
		).toBeTruthy()
		expect(
			screen.getByText(
				'Realiza la busqueda de tus prestamos. Con el título vacío, se muestra todo tu historial.',
			),
		).toBeTruthy()
		expect(screen.queryByText(/Versión en uso|Última versión/)).toBeNull()
		expect(screen.queryByText('Hora')).toBeNull()

		await user.type(screen.getByLabelText('Título'), 'redes')
		await user.click(screen.getByRole('button', { name: 'Buscar' }))
		expect(runtime.execute).toHaveBeenCalledWith(
			expect.objectContaining({
				config: BV_INITIAL_REVISION.config,
				title: 'redes',
				sessionId: 'S101',
				revisionId: 'R0',
				revisionNumber: 0,
				origin: 'student',
			}),
		)
		expect(store.run).toHaveBeenCalledWith({
			kind: 'record_execution',
			execution: result,
		})
		expect(screen.getByRole('heading', { name: 'Resultados' })).toBeTruthy()
		expect(screen.getByRole('columnheader', { name: 'Título' })).toBeTruthy()
		expect(screen.getByRole('columnheader', { name: 'Autor' })).toBeTruthy()
		expect(
			screen.getByRole('columnheader', { name: 'Estudiante' }),
		).toBeTruthy()
		expect(screen.getByText('Ana')).toBeTruthy()
		expect(screen.queryByText('S101')).toBeNull()
		expect(screen.queryByText('Hora')).toBeNull()
	})

	it('distinguishes empty results, missing session, query error, simulator failure and unsaved searches', async () => {
		const user = userEvent.setup()
		runtime.execute.mockResolvedValueOnce(execution({ rows: [] }))
		runtime.snapshot = snapshot()
		renderApp('loans')
		await user.click(screen.getByRole('button', { name: 'Buscar' }))
		await waitFor(() =>
			expect(
				screen.getByText('No se encontraron préstamos para esa búsqueda.'),
			).toBeTruthy(),
		)
		cleanup()

		runtime.execute.mockResolvedValueOnce(
			execution({ status: 'unauthenticated', sql: null, rows: [] }),
		)
		runtime.snapshot = snapshot({ sessionId: null })
		renderApp('loans')
		expect(screen.queryByText(/^Sesión:/)).toBeNull()
		await user.click(screen.getByRole('button', { name: 'Buscar' }))
		await waitFor(() =>
			expect(
				screen.getByText('Inicia una sesión de prueba para buscar.'),
			).toBeTruthy(),
		)
		cleanup()

		runtime.execute.mockResolvedValueOnce(
			execution({ status: 'query_error', rows: [], detail: 'no such column' }),
		)
		runtime.snapshot = snapshot()
		renderApp('loans')
		await user.click(screen.getByRole('button', { name: 'Buscar' }))
		await waitFor(() =>
			expect(
				screen.getByText(
					'El buscador no pudo completar esta consulta. Puedes ver el detalle en el Registro de consultas.',
				),
			).toBeTruthy(),
		)
		cleanup()

		runtime.execute.mockResolvedValueOnce(
			execution({ status: 'technical_error', rows: [], detail: 'worker down' }),
		)
		runtime.snapshot = snapshot()
		renderApp('loans')
		await user.click(screen.getByRole('button', { name: 'Buscar' }))
		await waitFor(() =>
			expect(
				screen.getByText(
					'No se pudo ejecutar la búsqueda por un fallo del simulador.',
				),
			).toBeTruthy(),
		)
		cleanup()

		runtime.execute.mockResolvedValueOnce(execution())
		runtime.snapshot = snapshot()
		store.run.mockRejectedValueOnce(new Error('save failed'))
		runtime.record.mockClear()
		renderApp('loans')
		await user.click(screen.getByRole('button', { name: 'Buscar' }))
		await waitFor(() =>
			expect(
				screen.getByText('No se pudo guardar esta búsqueda en el registro.'),
			).toBeTruthy(),
		)
		expect(runtime.record).not.toHaveBeenCalledWith(
			'test.executed',
			expect.anything(),
			expect.anything(),
		)
	})

	it('links a pending search to the revision it used even if another revision is applied meanwhile', async () => {
		const initial = snapshot()
		runtime.snapshot = initial
		let resolveSearch: ((value: BvExecution) => void) | undefined
		const pending = new Promise<BvExecution>((resolve) => {
			resolveSearch = resolve
		})
		runtime.execute.mockReturnValue(pending)
		const user = userEvent.setup()
		const { rerender } = renderApp('loans')
		await user.click(screen.getByRole('button', { name: 'Buscar' }))

		const nextRevision = {
			...BV_INITIAL_REVISION,
			id: 'R1',
			number: 1,
			config: { constructor: 'positional' as const },
			code: 'code',
			savedAt: '2026-10-26T10:00:00-05:00',
			appliedAt: '2026-10-26T10:01:00-05:00',
		}
		runtime.snapshot = {
			...initial,
			state: { ...initial.state, appliedRevision: nextRevision },
		}
		rerender(<BibliotecaVivaAppWindow view="loans" onViewChange={vi.fn()} />)
		const result = execution({ revisionId: 'R0', revisionNumber: 0 })
		await act(async () => {
			resolveSearch?.(result)
			await pending
		})
		await waitFor(() => expect(store.run).toHaveBeenCalled())
		expect(store.run).toHaveBeenCalledWith({
			kind: 'record_execution',
			execution: result,
		})
		expect(
			screen.getByText(
				'Este resultado es de una búsqueda anterior al último cambio. Vuelve a buscar para ver el resultado actual',
			),
		).toBeTruthy()
		expect(screen.queryByText(/Versión en uso|Versión inicial/)).toBeNull()
	})

	it('shows loading and error states and details only inside the expandable registry entry', async () => {
		runtime.snapshot = snapshot({ seedReady: false })
		const user = userEvent.setup()
		renderApp('registry')
		expect(screen.getByText('Cargando las búsquedas del aviso…')).toBeTruthy()
		expect(
			screen.getByText(
				'Aquí están las búsquedas del aviso y las que hagas en el portal.',
			),
		).toBeTruthy()
		cleanup()

		runtime.snapshot = snapshot({ seedReady: true, executions: [] })
		renderApp('registry')
		expect(
			screen.getByText('No se pudieron cargar las búsquedas del aviso.'),
		).toBeTruthy()
		cleanup()

		const unauthenticated = execution({
			id: 'BV-016',
			origin: 'seed',
			session: null,
			title: '',
			status: 'unauthenticated',
			sql: null,
			params: null,
			rows: [],
		})
		const incident = execution({
			id: 'BV-017',
			origin: 'seed',
			title: BV_REPORT_TITLE,
		})
		const repeated = execution({
			id: 'BV-018',
			origin: 'student',
			title: BV_REPORT_TITLE,
			status: 'query_error',
			rows: [],
			detail: 'no such column: titulo',
		})
		runtime.snapshot = snapshot({
			seedReady: true,
			executions: [unauthenticated, incident, repeated],
		})
		const { container } = renderApp('registry')
		expect(screen.queryByText(/Consulta BV-/)).toBeNull()
		expect(screen.queryByText('Búsqueda del aviso')).toBeNull()
		const registryEntries = container.querySelectorAll('details')
		const entry = registryEntries[0] as HTMLElement
		expect(
			within(entry.querySelector('summary') as HTMLElement).getByText(
				'Campo vacío',
			),
		).toBeTruthy()
		expect(
			screen.queryByRole('combobox', { name: 'Sesión de prueba' }),
		).toBeNull()
		await user.click(entry.querySelector('summary') as HTMLElement)
		for (const label of [
			'Hora',
			'Sesión',
			'Texto buscado',
			'Consulta ejecutada',
			'Préstamos devueltos',
		])
			expect(within(entry).getByText(label)).toBeTruthy()
		for (const removed of ['Valores de la consulta', 'Versión usada', 'Estado'])
			expect(within(entry).queryByText(removed)).toBeNull()
		expect(within(entry).getAllByText('Campo vacío').length).toBeGreaterThan(0)
		expect(within(entry).getByText('No se ejecutó una consulta')).toBeTruthy()
		expect(within(entry).queryByText('Sin valores separados')).toBeNull()
		expect(within(entry).getByText('Ninguno')).toBeTruthy()
		expect(within(entry).queryByText('Versión inicial')).toBeNull()
		expect(within(entry).queryByText('Detalle del error')).toBeNull()

		const errorEntry = registryEntries[1] as HTMLElement
		expect(
			within(errorEntry.querySelector('summary') as HTMLElement).getByText(
				'Completada',
			),
		).toBeTruthy()
		await user.click(errorEntry.querySelector('summary') as HTMLElement)
		expect(within(errorEntry).queryByText('Estado')).toBeNull()
		await user.click(
			within(errorEntry).getByRole('button', {
				name: 'Copiar a Mis préstamos',
			}),
		)
		const failedEntry = registryEntries[2] as HTMLElement
		expect(
			within(failedEntry.querySelector('summary') as HTMLElement).getByText(
				'Error de consulta',
			),
		).toBeTruthy()
		await user.click(failedEntry.querySelector('summary') as HTMLElement)
		expect(within(failedEntry).getByText('Detalle del error')).toBeTruthy()
		expect(within(failedEntry).getByText('no such column: titulo')).toBeTruthy()
		expect(within(failedEntry).queryByText('Estado')).toBeNull()
		const onViewChange = vi.fn()
		cleanup()
		runtime.snapshot = snapshot({
			seedReady: true,
			sessionId: 'S102',
			executions: [incident],
		})
		const { rerender, container: incidentContainer } = renderApp(
			'registry',
			onViewChange,
		)
		const incidentEntry = incidentContainer.querySelector(
			'details',
		) as HTMLElement
		await user.click(incidentEntry.querySelector('summary') as HTMLElement)
		await user.click(
			screen.getByRole('button', { name: 'Copiar a Mis préstamos' }),
		)
		expect(onViewChange).toHaveBeenCalledWith('loans')
		rerender(
			<BibliotecaVivaAppWindow view="loans" onViewChange={onViewChange} />,
		)
		expect(screen.getByLabelText('Título')).toHaveProperty(
			'value',
			BV_REPORT_TITLE,
		)
		expect(screen.queryByText(/^Sesión:/)).toBeNull()
		expect(runtime.execute).not.toHaveBeenCalled()
	})

	it('keeps a closed delivery readable and disables operations that modify the case', () => {
		const closed = execution()
		runtime.snapshot = snapshot({
			seedReady: true,
			reportSubmitted: true,
			artifactSubmitted: true,
			executions: [closed],
		})
		renderApp('registry')
		expect(
			screen.queryByRole('combobox', { name: 'Sesión de prueba' }),
		).toBeNull()
		cleanup()
		renderApp('loans')
		expect(screen.getByRole('button', { name: 'Buscar' })).toHaveProperty(
			'disabled',
			true,
		)
	})
})
