import { describe, expect, it } from 'vitest'
import {
	type AndinaPayDiagnosisSelection,
	createAndinaPayState,
	diagnosisSelectionReady,
	emptyAndinaPayWork,
	prepareAndinaPaySnapshot,
	selectionNotes,
	selectionText,
} from '../src/index.js'

const note = (id: string, text: string) => ({
	noteId: id,
	revision: 2,
	noteType: 'observation' as const,
	text,
	resourceRefs: [],
})
const prepare = (selection: AndinaPayDiagnosisSelection) =>
	prepareAndinaPaySnapshot({
		snapshot: {
			state: createAndinaPayState(),
			work: {
				...emptyAndinaPayWork(),
				diagnosisDraft: selectionText(selection),
				deliverableDrafts: {
					...emptyAndinaPayWork().deliverableDrafts,
					diagnosis: selection,
				},
			},
			noticeRead: true,
			revision: 0,
			storageError: null,
		},
		checkpoint: 'diagnosis',
		serverRevision: 1,
		storedAt: '2026-12-04T00:00:00Z',
	})

describe('diagnosis with peer notes and optional commentary', () => {
	it('freezes multiple notes and the separate optional comment', async () => {
		const selection = {
			notes: [
				note('one', 'Primera observación.'),
				note('two', 'Segunda observación.'),
			],
			additionalText: 'Mi explicación.',
			omitNotes: false,
		}
		const { snapshot } = await prepare(selection)
		expect(snapshot.state.sealedDiagnosis).toBe(
			'Primera observación.\n\nSegunda observación.\n\nMi explicación.',
		)
		expect(snapshot.work.deliverables.diagnosis).toEqual(selection)
		expect(selectionNotes(snapshot.work.deliverables.diagnosis)).toHaveLength(2)
	})
	it('accepts notes without any additional text', async () => {
		const { snapshot } = await prepare({
			notes: [note('one', 'Observación.')],
			additionalText: '',
			omitNotes: false,
		})
		expect(snapshot.state.sealedDiagnosis).toBe('Observación.')
	})
	it('does not substitute optional text for the required explicit note choice', async () => {
		const selection = {
			notes: [],
			additionalText: 'Un comentario.',
			omitNotes: false,
		}
		expect(diagnosisSelectionReady(selection)).toBe(false)
		await expect(prepare(selection)).rejects.toThrow(
			'selecciona al menos una nota',
		)
	})
	it.each(['', 'Comentario sin adjuntar notas.'])(
		'accepts explicitly omitting notes, with optional text %j',
		async (additionalText) => {
			const selection = { notes: [], additionalText, omitNotes: true }
			const { snapshot } = await prepare(selection)
			expect(snapshot.state.sealedDiagnosis).toBe(additionalText)
			expect(snapshot.work.deliverables.diagnosis).toEqual(selection)
			const next = await prepareAndinaPaySnapshot({
				snapshot,
				previous: snapshot,
				checkpoint: 'draft',
				serverRevision: 2,
				storedAt: '2026-12-04T00:01:00Z',
			})
			expect(next.snapshot.state.sealedDiagnosis).toBe(additionalText)
		},
	)
	it('rejects contradictory omission, duplicated notes and invalid note types', async () => {
		await expect(
			prepare({
				notes: [note('one', 'A')],
				additionalText: '',
				omitNotes: true,
			}),
		).rejects.toThrow('inválida')
		await expect(
			prepare({
				notes: [note('one', 'A'), note('one', 'A')],
				additionalText: '',
				omitNotes: false,
			}),
		).rejects.toThrow('repetidas')
		await expect(
			prepare({
				notes: [{ ...note('one', 'A'), noteType: 'action' }],
				additionalText: '',
				omitNotes: false,
			}),
		).rejects.toThrow('Observaciones')
	})
	it('retains legacy principal and supporting note deliveries', () => {
		const legacy = {
			principal: note('one', 'A'),
			supporting: [note('two', 'B')],
		}
		expect(selectionText(legacy)).toBe('A\n\nB')
		expect(selectionNotes(legacy)).toHaveLength(2)
	})
})
