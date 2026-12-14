// @vitest-environment happy-dom

import type { CaseNoteSelection } from '@cybersim/exercises'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import type { ActivityNote } from '../../src/visual/features/activity-registry/ActivityRegistryProvider'
import { DeliverableNotesPanel } from '../../src/visual/features/andinapay/components/DeliverableNotesPanel'
import { DiagnosisNotesPanel } from '../../src/visual/features/andinapay/components/DiagnosisNotesPanel'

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
		<DiagnosisNotesPanel
			notes={[observationNote, secondObservation, actionNote]}
			selection={selection}
			onChange={setSelection}
			disabled={false}
			maxChars={5000}
			initialText=""
		/>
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

		await user.click(
			screen.getByRole('checkbox', { name: /Observación de PC Analista/ }),
		)
		await user.click(screen.getByRole('checkbox', { name: /Otra observación/ }))
		await user.type(
			screen.getByLabelText('Comentario adicional (opcional)'),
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

	it('permite omitir notas y conserva el comentario al alternar la omisión', async () => {
		const user = userEvent.setup()
		render(<DiagnosisHarness />)

		const comment = screen.getByLabelText(
			'Comentario adicional (opcional)',
		) as HTMLTextAreaElement
		await user.type(comment, 'Comentario sin notas.')
		const omit = screen.getByRole('checkbox', {
			name: 'No usar ninguna nota en este diagnóstico',
		})
		await user.click(omit)
		expect(screen.getByText('Has elegido no adjuntar notas.')).toBeTruthy()
		await user.click(omit)
		expect(comment.value).toBe('Comentario sin notas.')
		expect(
			screen.getByText(
				'Selecciona al menos una nota o marca que no usarás ninguna. El comentario es opcional.',
			),
		).toBeTruthy()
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
		const omitInput = screen.getByRole('checkbox', {
			name: 'No usar ninguna nota en este diagnóstico',
		}) as HTMLInputElement
		expect(noteInput.disabled).toBe(true)
		expect(omitInput.disabled).toBe(true)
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
		await user.click(screen.getByRole('checkbox', { name: /Rotar token/ }))
		expect(selections.at(-1)).toMatchObject({
			notes: [{ noteId: 'note-3', revision: 1, noteType: 'action' }],
		})
	})
})
