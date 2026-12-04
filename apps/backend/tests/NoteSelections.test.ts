import { beforeEach, describe, expect, it, vi } from 'vitest'

const prisma = vi.hoisted(() => ({
	registro_intento: { findFirst: vi.fn() },
	registro_nota_revision: { findMany: vi.fn() },
}))

vi.mock('../src/auth/infrastructure/db/prisma.js', () => ({ prisma }))

import type { AndinaPayDeliverables } from '@cybersim/exercises'
import { validateDeliverableNoteSelections } from '../src/attempt/infrastructure/noteSelections.js'

const refs = [
	{
		resourceId: 'scene:device:1',
		resourceKind: 'device' as const,
		scenarioRevisionId: `sha256:${'a'.repeat(64)}`,
		label: 'PC Analista',
	},
]
const copy = {
	noteId: '11111111-1111-4111-8111-111111111111',
	revision: 2,
	noteType: 'observation' as const,
	text: 'La clave proviene de una revisión anterior.',
	resourceRefs: refs,
}
const deliverables: AndinaPayDeliverables = {
	diagnosis: { principal: copy, supporting: [] },
	decision: null,
	interpretation: null,
	report: null,
}

describe('server validation of selected note revisions', () => {
	beforeEach(() => {
		vi.clearAllMocks()
		prisma.registro_intento.findFirst.mockResolvedValue({ id: 'registry-1' })
		prisma.registro_nota_revision.findMany.mockResolvedValue([
			{
				id: 'revision-1',
				note_id: copy.noteId,
				revision: 2,
				text: copy.text,
				note_type: 'observation',
				resource_refs: refs,
			},
		])
	})

	it('accepts a copy that matches the stored revision', async () => {
		await expect(
			validateDeliverableNoteSelections('ledger-1', deliverables),
		).resolves.toBeUndefined()
	})
	it('validates checkbox-selected copies independently of the additional comment', async () => {
		await expect(
			validateDeliverableNoteSelections('ledger-1', {
				...deliverables,
				diagnosis: {
					notes: [copy],
					additionalText: 'Comentario propio.',
					omitNotes: false,
				},
			}),
		).resolves.toBeUndefined()
		await expect(
			validateDeliverableNoteSelections('ledger-1', {
				...deliverables,
				diagnosis: {
					notes: [{ ...copy, text: 'Texto alterado.' }],
					additionalText: '',
					omitNotes: false,
				},
			}),
		).rejects.toMatchObject({ code: 'DELIVERABLE_NOTE_REVISION_MISMATCH' })
	})

	it('rejects tampered text and wrong deliverable types', async () => {
		await expect(
			validateDeliverableNoteSelections('ledger-1', {
				...deliverables,
				diagnosis: {
					principal: { ...copy, text: 'Texto inventado.' },
					supporting: [],
				},
			}),
		).rejects.toMatchObject({ code: 'DELIVERABLE_NOTE_REVISION_MISMATCH' })
		await expect(
			validateDeliverableNoteSelections('ledger-1', {
				...deliverables,
				decision: { principal: copy, supporting: [] },
			}),
		).rejects.toMatchObject({ code: 'DELIVERABLE_NOTE_TYPE_MISMATCH' })
	})

	it('rejects notes whose registry attempt is not linked', async () => {
		prisma.registro_intento.findFirst.mockResolvedValue(null)
		await expect(
			validateDeliverableNoteSelections('ledger-1', deliverables),
		).rejects.toMatchObject({ code: 'DELIVERABLE_NOTES_NOT_LINKED' })
	})

	it('rejects a revision that no longer exists', async () => {
		prisma.registro_nota_revision.findMany.mockResolvedValue([])
		await expect(
			validateDeliverableNoteSelections('ledger-1', deliverables),
		).rejects.toMatchObject({ code: 'DELIVERABLE_NOTE_REVISION_NOT_FOUND' })
	})
})
