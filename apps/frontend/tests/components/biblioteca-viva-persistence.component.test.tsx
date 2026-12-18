// @vitest-environment happy-dom

import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

const runtime = vi.hoisted(() => ({
	scenario: {
		id: 102,
		slug: 'bibliotecaviva-consultas-seguras',
		revision: 1,
		contentHash: 'hash-bv-new-attempt-edit',
		exercise: { caseId: 'cwe-89-bibliotecaviva' },
	},
	canWrite: true,
	record: vi.fn(async () => undefined),
}))

vi.mock('../../src/visual/common/contexts', () => ({
	useEscenario: () => ({ escenario: runtime.scenario }),
}))

vi.mock('../../src/visual/common/contexts/EscenarioContext', () => ({
	useEscenario: () => ({ escenario: runtime.scenario }),
}))

vi.mock(
	'../../src/visual/features/activity-registry/ActivityRegistryProvider',
	() => ({
		useOptionalActivityRegistry: () => ({
			canWrite: runtime.canWrite,
			record: runtime.record,
		}),
	}),
)

vi.mock('../../src/visual/features/activity-registry/annotationTarget', () => ({
	useAnnotationTarget: () => ({}),
}))

import { BibliotecaVivaDespliegueWindow } from '../../src/visual/features/bibliotecaviva/components/BibliotecaVivaDespliegueWindow'
import { BibliotecaVivaPersistence } from '../../src/visual/features/bibliotecaviva/components/BibliotecaVivaPersistence'
import { BibliotecaVivaVsCodeWindow } from '../../src/visual/features/bibliotecaviva/components/BibliotecaVivaVsCodeWindow'

function storedCase(contentHash: string) {
	const raw = localStorage.getItem(
		`cybersim:bibliotecaviva:anon:${contentHash}:case`,
	)
	return raw ? JSON.parse(raw) : null
}

function renderWorkspace() {
	return render(
		<MemoryRouter>
			<BibliotecaVivaPersistence />
			<BibliotecaVivaVsCodeWindow />
			<BibliotecaVivaDespliegueWindow />
		</MemoryRouter>,
	)
}

afterEach(() => {
	cleanup()
	localStorage.clear()
	runtime.canWrite = true
	vi.clearAllMocks()
})

describe('BibliotecaViva new attempt editing', () => {
	it('edits, saves and discards historial.py with an empty diagnosis before deployment loads the saved change', async () => {
		runtime.scenario.contentHash = 'hash-bv-new-attempt-edit'
		runtime.canWrite = true
		const user = userEvent.setup()
		renderWorkspace()

		await user.click(screen.getByRole('button', { name: /historial\.py/ }))
		expect(
			screen.getByRole('button', { name: 'Editar archivo' }),
		).toHaveProperty('disabled', false)
		expect(
			screen.getByRole('button', { name: 'Guardar cambios' }),
		).toHaveProperty('disabled', true)
		expect(
			screen.getByRole('button', { name: 'Descartar borrador' }),
		).toHaveProperty('disabled', true)

		await user.click(screen.getByRole('button', { name: 'Editar archivo' }))
		await user.click(screen.getByRole('radio', { name: 'Opción 2' }))
		await waitFor(() => {
			expect(
				screen.getByRole('button', { name: 'Guardar cambios' }),
			).toHaveProperty('disabled', false)
		})
		await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))
		await waitFor(() => {
			expect(screen.getByText('Cambios guardados')).toBeTruthy()
		})
		expect(
			screen.getByText('Hay cambios guardados pendientes de cargar'),
		).toBeTruthy()
		const saved = storedCase(runtime.scenario.contentHash)
		expect(saved.state.appliedRevision.id).toBe('R0')
		expect(saved.state.savedRevision.id).toBe('R1')
		expect(saved.work.diagnosisDraft).toBe('')
		expect(saved.state.noticeRead).toBe(false)

		await user.click(screen.getByRole('radio', { name: 'Opción 3' }))
		await waitFor(() => {
			expect(screen.getByText('Hay cambios sin guardar')).toBeTruthy()
		})
		await user.click(screen.getByRole('button', { name: 'Descartar borrador' }))
		await waitFor(() => {
			expect(screen.queryByText('Hay cambios sin guardar')).toBeNull()
		})
		const discarded = storedCase(runtime.scenario.contentHash)
		expect(discarded.state.draftRevision).toBeNull()
		expect(discarded.state.savedRevision.id).toBe('R1')

		await user.click(screen.getByRole('button', { name: 'Reiniciar' }))
		await waitFor(() => {
			expect(
				screen.getByText('El servicio ya usa los cambios guardados'),
			).toBeTruthy()
		})
		const applied = storedCase(runtime.scenario.contentHash)
		expect(applied.state.appliedRevision.id).toBe('R1')
		expect(applied.state.savedRevision).toBeNull()
	})

	it('keeps historial.py read-only when the session has no write permission', async () => {
		runtime.scenario.contentHash = 'hash-bv-new-attempt-readonly'
		runtime.canWrite = false
		const user = userEvent.setup()
		renderWorkspace()

		await user.click(screen.getByRole('button', { name: /historial\.py/ }))
		expect(screen.getByText('Este intento está en solo lectura.')).toBeTruthy()
		expect(screen.queryByRole('button', { name: 'Editar archivo' })).toBeNull()
		expect(screen.queryByRole('button', { name: 'Guardar cambios' })).toBeNull()
		expect(
			screen.queryByRole('button', { name: 'Descartar borrador' }),
		).toBeNull()
	})
})
