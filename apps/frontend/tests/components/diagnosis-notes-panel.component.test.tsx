// @vitest-environment happy-dom

import type { CaseNoteSelection } from '@cybersim/exercises'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import type { ActivityNote } from '../../src/visual/features/activity-registry/ActivityRegistryProvider'
import { DeliverableNotesPanel } from '../../src/visual/features/case-partida/components/DeliverableNotesPanel'
import { DiagnosisNotesPanel } from '../../src/visual/features/case-partida/components/DiagnosisNotesPanel'

afterEach(() => cleanup())

const timestamp = '2026-12-14T12:00:00.000Z'

function note(
	id: string,
	title: string,
	text: string,
	noteType: 'observation' | 'action' = 'observation',
): ActivityNote {
	return {
		id,
		attemptId: 'attempt-1',
		scopeKey: `scope:${id}`,
		title,
		state: 'active',
		currentRevision: 1,
		createdAt: timestamp,
		updatedAt: timestamp,
		archivedAt: null,
		revisions: [
			{
				id: `revision-${id}`,
				noteId: id,
				revision: 1,
				text,
				noteType,
				resourceRefs: [],
				authorRole: 'student',
				operationId: `operation-${id}`,
				clientCreatedAt: timestamp,
				createdAtServer: timestamp,
				previousRevision: null,
				context: {},
			},
		],
	}
}

const observationNote = note(
	'note-1',
	'Observación de PC Analista',
	'La clave puede provenir de una revisión anterior.',
)
const secondObservation = note(
	'note-2',
	'Otra observación',
	'Todavía desconozco el origen de la copia.',
)
const actionNote = note(
	'note-3',
	'Rotar token',
	'Cambié SETTLEMENT_ARCHIVE_TOKEN y reinicié el servicio.',
	'action',
)

function DiagnosisHarness() {
	const [selection, setSelection] = useState<CaseNoteSelection | null>(null)
	return (
		<>
			<DiagnosisNotesPanel
				notes={[observationNote, secondObservation, actionNote]}
				selection={selection}
				onChange={setSelection}
				disabled={false}
				maxChars={5000}
				initialText=""
			/>
			<output data-testid="selection">{JSON.stringify(selection)}</output>
		</>
	)
}

describe('DiagnosisNotesPanel', () => {
	it('filtra notas por tipo observation y permite combinar selección con comentario', async () => {
		const user = userEvent.setup()
		render(<DiagnosisHarness />)

		expect(
			screen.getByRole('checkbox', { name: /Observación de PC Analista/ }),
		).toBeTruthy()
		expect(
			screen.getByRole('checkbox', { name: /Otra observación/ }),
		).toBeTruthy()
		expect(screen.queryByRole('checkbox', { name: /Rotar token/ })).toBeNull()
		expect(screen.queryByText(/· v1/)).toBeNull()
		expect(screen.queryByRole('button', { name: 'Crear una nota' })).toBeNull()

		await user.click(
			screen.getByRole('checkbox', { name: /Observación de PC Analista/ }),
		)
		await user.click(screen.getByRole('checkbox', { name: /Otra observación/ }))
		await user.type(
			screen.getByLabelText('Diagnóstico', { selector: 'textarea' }),
			'Esta es mi explicación inicial.',
		)

		expect(
			screen.getAllByText('La clave puede provenir de una revisión anterior.')
				.length,
		).toBeGreaterThan(0)
		expect(
			screen.getAllByText('Esta es mi explicación inicial.').length,
		).toBeGreaterThan(0)
	})

	it('no ofrece una opción separada para omitir notas y permite comentar sin seleccionar ninguna', async () => {
		const user = userEvent.setup()
		render(<DiagnosisHarness />)

		expect(
			screen.queryByRole('checkbox', { name: /No usar ninguna nota/ }),
		).toBeNull()
		expect(
			screen.getByText(
				'Puedes presentar el diagnóstico sin notas o añadir un comentario opcional.',
			),
		).toBeTruthy()

		const initial = JSON.parse(
			screen.getByTestId('selection').textContent ?? '{}',
		) as { notes: unknown[]; omitNotes: boolean }
		expect(initial.notes).toEqual([])
		expect(initial.omitNotes).toBe(true)

		await user.type(
			screen.getByLabelText('Diagnóstico', { selector: 'textarea' }),
			'Comentario sin notas.',
		)
		expect(
			screen.getByText('0 notas seleccionadas · con comentario'),
		).toBeTruthy()
		const withComment = JSON.parse(
			screen.getByTestId('selection').textContent ?? '{}',
		) as { notes: unknown[]; additionalText: string; omitNotes: boolean }
		expect(withComment).toMatchObject({
			notes: [],
			additionalText: 'Comentario sin notas.',
			omitNotes: true,
		})
	})

	it('resume la selección sin duplicar el texto completo de la nota', async () => {
		const user = userEvent.setup()
		render(<DiagnosisHarness />)

		await user.click(
			screen.getByRole('checkbox', { name: /Observación de PC Analista/ }),
		)

		expect(screen.getByText('Tu diagnóstico')).toBeTruthy()
		expect(screen.getByText('1 nota seleccionada')).toBeTruthy()
		expect(screen.getByText(/\/ 5000 caracteres/)).toBeTruthy()
		expect(
			screen.getAllByText('La clave puede provenir de una revisión anterior.')
				.length,
		).toBe(1)
	})

	it('muestra el contenido completo de una nota larga sin recortarlo', () => {
		const longText = `Inicio ${'contenido '.repeat(30)}final`
		const longNote = note('note-long', 'Nota extensa', longText)
		render(
			<DiagnosisNotesPanel
				notes={[longNote]}
				selection={null}
				onChange={() => {}}
				disabled={false}
				maxChars={5000}
				initialText=""
			/>,
		)

		expect(screen.getByText(longText)).toBeTruthy()
	})

	it('deshabilita la selección cuando el panel está bloqueado', () => {
		render(
			<DiagnosisNotesPanel
				notes={[observationNote]}
				selection={null}
				onChange={() => {}}
				disabled
				maxChars={5000}
				initialText=""
			/>,
		)
		const noteInput = screen.getByRole('checkbox', {
			name: /Observación de PC Analista/,
		}) as HTMLInputElement
		expect(noteInput.disabled).toBe(true)
	})

	it('ofrece el editor simple de BibliotecaViva con notas opcionales y quitar nota', async () => {
		const user = userEvent.setup()
		function SimpleHarness() {
			const [selection, setSelection] = useState<CaseNoteSelection | null>(null)
			return (
				<DiagnosisNotesPanel
					notes={[observationNote, actionNote]}
					selection={selection}
					onChange={setSelection}
					disabled={false}
					maxChars={5000}
					initialText=""
					variant="biblioteca"
				/>
			)
		}
		render(<SimpleHarness />)
		expect(
			screen.getByLabelText('Diagnóstico', { selector: 'textarea' }),
		).toBeTruthy()
		expect(screen.getByText('Adjuntar notas')).toBeTruthy()
		expect(screen.queryByText('Notas adjuntas')).toBeNull()
		await user.click(
			screen.getByRole('checkbox', { name: /Observación de PC Analista/ }),
		)
		expect(screen.getByText('Notas adjuntas')).toBeTruthy()
		await user.click(screen.getByRole('button', { name: 'Quitar nota' }))
		expect(screen.queryByText('Notas adjuntas')).toBeNull()
	})

	it('omite el selector de notas cuando no hay notas disponibles', () => {
		render(
			<DiagnosisNotesPanel
				notes={[]}
				selection={null}
				onChange={() => {}}
				disabled={false}
				maxChars={5000}
				initialText="Texto libre."
				variant="biblioteca"
			/>,
		)
		expect(screen.queryByText('Adjuntar notas')).toBeNull()
		expect(
			screen.getByLabelText('Diagnóstico', { selector: 'textarea' }),
		).toHaveProperty('value', 'Texto libre.')
	})
})

describe('DeliverableNotesPanel', () => {
	it('usa notas de Acciones para la intervención justificada', async () => {
		const user = userEvent.setup()
		const selections: (CaseNoteSelection | null)[] = []
		render(
			<DeliverableNotesPanel
				kind="decision"
				allowedTypes={['action']}
				notes={[observationNote, actionNote]}
				selection={null}
				onChange={(value) => selections.push(value)}
				disabled={false}
				maxChars={5000}
				initialText=""
			/>,
		)
		expect(screen.getByRole('checkbox', { name: /Rotar token/ })).toBeTruthy()
		expect(
			screen.queryByRole('checkbox', { name: /Observación de PC Analista/ }),
		).toBeNull()
		expect(screen.queryByText(/· v1/)).toBeNull()
		expect(screen.queryByRole('button', { name: 'Crear una nota' })).toBeNull()
		await user.click(screen.getByRole('checkbox', { name: /Rotar token/ }))
		expect(selections.at(-1)).toMatchObject({
			notes: [{ noteId: 'note-3', revision: 1, noteType: 'action' }],
		})
	})

	it('lists report notes without revision suffixes or note creation', () => {
		render(
			<DeliverableNotesPanel
				kind="report"
				allowedTypes={['observation']}
				notes={[observationNote]}
				selection={null}
				onChange={() => {}}
				disabled={false}
				maxChars={5000}
				initialText=""
			/>,
		)
		expect(screen.getByText('Observación de PC Analista')).toBeTruthy()
		expect(screen.queryByText(/· v1/)).toBeNull()
		expect(screen.queryByRole('button', { name: 'Crear una nota' })).toBeNull()
	})

	it('muestra el contenido completo de una nota larga en el panel de reporte', () => {
		const longText = `Inicio ${'contenido '.repeat(30)}final`
		const longNote = note('note-long-report', 'Nota extensa', longText)
		render(
			<DeliverableNotesPanel
				kind="report"
				allowedTypes={['observation']}
				notes={[longNote]}
				selection={null}
				onChange={() => {}}
				disabled={false}
				maxChars={5000}
				initialText=""
			/>,
		)

		expect(screen.getByText(longText)).toBeTruthy()
	})

	it('usa el editor simple de informe final para BibliotecaViva con notas de ambos tipos', async () => {
		const user = userEvent.setup()
		function ReportHarness() {
			const [selection, setSelection] = useState<CaseNoteSelection | null>(null)
			return (
				<DeliverableNotesPanel
					kind="report"
					variant="biblioteca"
					allowedTypes={['observation', 'action']}
					notes={[observationNote, actionNote]}
					selection={selection}
					onChange={setSelection}
					disabled={false}
					maxChars={5000}
					initialText=""
				/>
			)
		}
		render(<ReportHarness />)
		expect(
			screen.getByLabelText('Informe final', { selector: 'textarea' }),
		).toBeTruthy()
		expect(screen.getByText('Adjuntar notas')).toBeTruthy()
		expect(
			screen.getByRole('checkbox', { name: /Observación de PC Analista/ }),
		).toBeTruthy()
		expect(screen.getByRole('checkbox', { name: /Rotar token/ })).toBeTruthy()
		await user.click(screen.getByRole('checkbox', { name: /Rotar token/ }))
		expect(screen.getByText('Notas adjuntas')).toBeTruthy()
		expect(screen.getByRole('checkbox', { name: /Rotar token/ })).toBeTruthy()
	})
})
