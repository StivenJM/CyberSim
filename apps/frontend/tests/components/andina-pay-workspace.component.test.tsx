// @vitest-environment happy-dom

import {
	type AndinaPayCaseWork,
	type AndinaPayCommand,
	type AndinaPayState,
	applyAndinaPay,
	createAndinaPayState,
	emptyAndinaPayWork,
} from '@cybersim/exercises'
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
	within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

const runtime = vi.hoisted(() => ({
	state: null as AndinaPayState | null,
	work: null as AndinaPayCaseWork | null,
	failNext: false,
	store: {
		run: vi.fn(),
		updateWork: vi.fn(),
	},
}))

vi.mock('../../src/visual/features/andinapay/hooks/useAndinaPayCase', () => ({
	useAndinaPayCase: () => ({
		state: runtime.state ?? createAndinaPayState(),
		work: runtime.work ?? emptyAndinaPayWork(),
		noticeRead: true,
		revision: 1,
		storageError: null,
		store: runtime.store,
	}),
}))

import {
	AndinaPayBancoWindow,
	AndinaPayDespliegueWindow,
} from '../../src/visual/features/andinapay/components/AndinaPayCaseWorkspace'

async function apply(command: AndinaPayCommand): Promise<AndinaPayState> {
	if (runtime.failNext) {
		runtime.failNext = false
		throw new Error('Fallo simulado.')
	}
	const outcome = await applyAndinaPay(
		runtime.state ?? createAndinaPayState(),
		command,
	)
	if (!outcome.ok) throw new Error(outcome.detail)
	runtime.state = outcome.state
	if (command.kind === 'save_environment') {
		runtime.work = {
			...(runtime.work ?? emptyAndinaPayWork()),
			environment: outcome.state.environment,
		}
	}
	return outcome.state
}

runtime.store.run.mockImplementation((command: AndinaPayCommand) =>
	apply(command),
)

async function stateWithSavedChange(): Promise<AndinaPayState> {
	const saved = await applyAndinaPay(createAndinaPayState(), {
		kind: 'save_environment',
		environment: { APP_NAME: 'andinapay2' },
	})
	if (!saved.ok) throw new Error(saved.detail)
	return saved.state
}

async function stoppedState(): Promise<AndinaPayState> {
	const stopped = await applyAndinaPay(createAndinaPayState(), {
		kind: 'stop_service',
	})
	if (!stopped.ok) throw new Error(stopped.detail)
	return stopped.state
}

afterEach(() => {
	cleanup()
	vi.useRealTimers()
	runtime.state = null
	runtime.work = null
	runtime.failNext = false
	runtime.store.run.mockClear()
	runtime.store.updateWork.mockClear()
})

describe('AndinaPay environment variables workspace', () => {
	it('confirms a new saved value next to its variable without repeating the value', async () => {
		const user = userEvent.setup()
		render(<AndinaPayBancoWindow />)
		const input = screen.getByLabelText('APP_NAME')
		const row = input.closest('dd') as HTMLElement
		await user.click(within(row).getByRole('button', { name: 'Editar' }))
		await user.clear(input)
		await user.type(input, 'andinapay2')
		await user.click(within(row).getByRole('button', { name: 'Guardar' }))
		const confirmation = await within(row).findByRole('status')
		expect(confirmation.textContent).toBe(
			'Guardaste el nuevo valor de APP_NAME.',
		)
		expect(confirmation.textContent).not.toContain('andinapay2')
	})

	it('does not claim a new value when the saved value is unchanged', async () => {
		const user = userEvent.setup()
		render(<AndinaPayBancoWindow />)
		const input = screen.getByLabelText('APP_ENV')
		const row = input.closest('dd') as HTMLElement
		await user.click(within(row).getByRole('button', { name: 'Editar' }))
		await user.click(within(row).getByRole('button', { name: 'Guardar' }))
		await waitFor(() =>
			expect(within(row).getByRole('button', { name: 'Editar' })).toBeTruthy(),
		)
		expect(
			within(row).queryByText('Guardaste el nuevo valor de APP_ENV.'),
		).toBeNull()
		expect(runtime.store.run).toHaveBeenCalledWith({
			kind: 'save_environment',
			environment: expect.objectContaining({ APP_ENV: 'training' }),
		})
	})

	it('shows the exact failure message next to the variable and no success', async () => {
		const user = userEvent.setup()
		render(<AndinaPayBancoWindow />)
		const input = screen.getByLabelText('APP_NAME')
		const row = input.closest('dd') as HTMLElement
		await user.click(within(row).getByRole('button', { name: 'Editar' }))
		await user.clear(input)
		await user.type(input, 'andinapay2')
		runtime.failNext = true
		await user.click(within(row).getByRole('button', { name: 'Guardar' }))
		const error = await within(row).findByRole('alert')
		expect(error.textContent).toBe(
			'No se pudo guardar APP_NAME. Inténtalo de nuevo.',
		)
		expect(
			within(row).queryByText('Guardaste el nuevo valor de APP_NAME.'),
		).toBeNull()
	})
})

describe('AndinaPay deployment workspace', () => {
	it('shows pending changes and confirms once that a restart loaded them', async () => {
		runtime.state = await stateWithSavedChange()
		runtime.work = {
			...emptyAndinaPayWork(),
			environment: runtime.state.environment,
		}
		const view = render(<AndinaPayDespliegueWindow />)
		expect(screen.getByText('Variables que usa el servicio')).toBeTruthy()
		expect(
			screen.getByText(
				'El servicio todavía no usa todos los valores que guardaste.',
			),
		).toBeTruthy()
		vi.useFakeTimers()
		fireEvent.click(screen.getByRole('button', { name: 'Reiniciar' }))
		await act(async () => {
			await vi.advanceTimersByTimeAsync(1200)
		})
		vi.useRealTimers()
		expect(
			screen.getAllByText('El servicio ya usa los valores que guardaste.'),
		).toHaveLength(1)
		expect(
			screen.queryByText(
				'El servicio todavía no usa todos los valores que guardaste.',
			),
		).toBeNull()
		runtime.work = {
			...runtime.work,
			decision: 'Nota guardada sin volver a cargar el servicio.',
		}
		view.rerender(<AndinaPayDespliegueWindow />)
		expect(
			screen.getAllByText('El servicio ya usa los valores que guardaste.'),
		).toHaveLength(1)
		view.unmount()
		render(<AndinaPayDespliegueWindow />)
		expect(
			screen.queryByText('El servicio ya usa los valores que guardaste.'),
		).toBeNull()
	})

	it('confirms restart and start without pending changes and labels the stopped copy', async () => {
		runtime.state = createAndinaPayState()
		vi.useFakeTimers()
		render(<AndinaPayDespliegueWindow />)
		fireEvent.click(screen.getByRole('button', { name: 'Reiniciar' }))
		await act(async () => {
			await vi.advanceTimersByTimeAsync(1200)
		})
		expect(
			screen.getByText('El servicio volvió a estar en ejecución.'),
		).toBeTruthy()
		cleanup()
		vi.useRealTimers()

		runtime.state = await stoppedState()
		render(<AndinaPayDespliegueWindow />)
		expect(screen.getByText('Últimos valores que usó el servicio')).toBeTruthy()
		fireEvent.click(screen.getByRole('button', { name: 'Iniciar' }))
		expect(
			await screen.findByText('El servicio está en ejecución.'),
		).toBeTruthy()
	})

	it('keeps the unchecked state when a historical attempt lacks loaded values', () => {
		const historical = { ...createAndinaPayState() }
		delete historical.serviceEnvironment
		runtime.state = historical
		render(<AndinaPayDespliegueWindow />)
		expect(
			screen.getByText(
				'Todavía no se sabe qué valores está usando el servicio.',
			),
		).toBeTruthy()
		expect(screen.queryByText('Variables que usa el servicio')).toBeNull()
	})

	it('reports the exact restart and start failures without a success message', async () => {
		runtime.state = createAndinaPayState()
		vi.useFakeTimers()
		render(<AndinaPayDespliegueWindow />)
		runtime.failNext = true
		fireEvent.click(screen.getByRole('button', { name: 'Reiniciar' }))
		await act(async () => {
			await vi.advanceTimersByTimeAsync(1200)
		})
		expect(screen.getByRole('alert').textContent).toBe(
			'No se pudo reiniciar el servicio.',
		)
		expect(
			screen.queryByText('El servicio volvió a estar en ejecución.'),
		).toBeNull()
		expect(
			screen.queryByText('El servicio ya usa los valores que guardaste.'),
		).toBeNull()
		cleanup()
		vi.useRealTimers()

		runtime.state = await stoppedState()
		render(<AndinaPayDespliegueWindow />)
		runtime.failNext = true
		fireEvent.click(screen.getByRole('button', { name: 'Iniciar' }))
		const error = await screen.findByRole('alert')
		expect(error.textContent).toBe('No se pudo iniciar el servicio.')
		expect(screen.queryByText('El servicio está en ejecución.')).toBeNull()
	})
})
