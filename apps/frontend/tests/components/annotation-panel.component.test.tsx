// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
	annotation: null as null | {
		refs: {
			resourceId: string
			resourceKind: string
			label: string
		}[]
		scopeKey: string
		noteId: string | null
		expectedRevision: number | null
		title: string
		text: string
		noteType: 'observation' | 'action'
		editorState: 'clean' | 'draft' | 'saving' | 'saved' | 'error'
		message: string | null
	},
	annotationMode: false,
	canWrite: true,
	notes: [] as unknown[],
	closeAnnotation: vi.fn(),
	saveAnnotation: vi.fn(async () => {}),
	setAnnotationMode: vi.fn(),
	toggleAnnotationMode: vi.fn(),
	updateAnnotationText: vi.fn(),
	updateAnnotationType: vi.fn(),
}))

vi.mock(
	'../../src/visual/features/activity-registry/ActivityRegistryProvider',
	() => ({
		useActivityRegistry: () => state,
	}),
)

import { AnnotationModeControl } from '../../src/visual/features/activity-registry/components/AnnotationModeControl'
import { AnnotationPanel } from '../../src/visual/features/activity-registry/components/AnnotationPanel'

afterEach(() => cleanup())

beforeEach(() => {
	state.annotation = {
		refs: [
			{
				resourceId: 'scene:device:1',
				resourceKind: 'device',
				label: 'PC Analista',
			},
		],
		scopeKey: 'resource:scene:device:1',
		noteId: null,
		expectedRevision: null,
		title: 'Anotación · PC Analista',
		text: 'Observación guardada en borrador.',
		noteType: 'observation',
		editorState: 'draft',
		message: null,
	}
	state.annotationMode = false
	state.canWrite = true
	state.notes = []
	state.closeAnnotation.mockClear()
	state.saveAnnotation.mockClear()
	state.setAnnotationMode.mockClear()
	state.toggleAnnotationMode.mockClear()
	state.updateAnnotationText.mockClear()
	state.updateAnnotationType.mockClear()
})

describe('AnnotationModeControl', () => {
	it('activa y muestra el modo anotación en rutas permitidas', async () => {
		const user = userEvent.setup()
		const { rerender } = render(
			<MemoryRouter initialEntries={['/redes']}>
				<AnnotationModeControl />
			</MemoryRouter>,
		)
		const enable = screen.getByRole('button', {
			name: 'Activar modo anotación',
		})
		expect(enable.getAttribute('aria-pressed')).toBe('false')
		await user.click(enable)
		expect(state.toggleAnnotationMode).toHaveBeenCalledTimes(1)

		state.annotationMode = true
		rerender(
			<MemoryRouter initialEntries={['/redes']}>
				<AnnotationModeControl />
			</MemoryRouter>,
		)
		expect(screen.getByText('Modo anotación')).toBeTruthy()
		const exit = screen.getByRole('button', {
			name: 'Salir del modo anotación',
		})
		expect(exit.getAttribute('aria-pressed')).toBe('true')
	})

	it('se oculta fuera de las rutas permitidas', () => {
		render(
			<MemoryRouter initialEntries={['/login']}>
				<AnnotationModeControl />
			</MemoryRouter>,
		)
		expect(screen.queryByRole('button', { name: /modo anotación/i })).toBeNull()
	})
})

describe('AnnotationPanel', () => {
	it('edita tipo/texto, guarda y cierra con Escape', async () => {
		const user = userEvent.setup()
		render(<AnnotationPanel />)
		expect(screen.getByRole('dialog', { name: 'Anotación' })).toBeTruthy()
		expect(screen.getByText('PC Analista')).toBeTruthy()
		const textarea = screen.getByLabelText(
			/Describe qué observas/,
		) as HTMLTextAreaElement
		expect(textarea.value).toBe('Observación guardada en borrador.')

		await user.click(screen.getByRole('radio', { name: 'Acciones' }))
		expect(state.updateAnnotationType).toHaveBeenCalledWith('action')

		fireEvent.change(textarea, {
			target: { value: 'Observación guardada en borrador. más' },
		})
		expect(state.updateAnnotationText).toHaveBeenLastCalledWith(
			'Observación guardada en borrador. más',
		)

		await user.click(screen.getByRole('button', { name: 'Guardar nota' }))
		expect(state.saveAnnotation).toHaveBeenCalledTimes(1)

		await user.keyboard('{Escape}')
		expect(state.closeAnnotation).toHaveBeenCalledTimes(1)
	})

	it('deshabilita guardar si el texto está vacío', () => {
		state.annotation = {
			...state.annotation!,
			text: '',
		}
		render(<AnnotationPanel />)
		const save = screen.getByRole('button', {
			name: 'Guardar nota',
		}) as HTMLButtonElement
		expect(save.disabled).toBe(true)
	})
})
