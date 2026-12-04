import { BV_CODE_REFERENCE, BV_REFERENCE_CONFIG } from '@cybersim/exercises'
import { describe, expect, it } from 'vitest'

import { createBibliotecaVivaStore } from '../src/visual/features/bibliotecaviva/state/caseProgress'
import { lineDiff } from '../src/visual/features/bibliotecaviva/utils/diff'

function memory() {
	const values = new Map<string, string>()
	return {
		values,
		getItem: (key: string) => values.get(key) ?? null,
		setItem: (key: string, value: string) => {
			values.set(key, value)
		},
	}
}

function store() {
	const storage = memory()
	const instance = createBibliotecaVivaStore('test:bibliotecaviva', storage, {
		requireServerConfirmation: false,
	})
	return { instance, storage }
}

describe('BibliotecaViva local case store', () => {
	it('keeps draft, saved and applied revisions distinct', async () => {
		const { instance } = store()
		expect(instance.getSnapshot().state.appliedRevision.id).toBe('R0')

		await instance.run({
			kind: 'select_draft',
			config: BV_REFERENCE_CONFIG,
			code: BV_CODE_REFERENCE,
		})
		expect(instance.getSnapshot().state.draftRevision).not.toBeNull()
		expect(instance.getSnapshot().state.appliedRevision.id).toBe('R0')

		await instance.run({ kind: 'save_revision' })
		expect(instance.getSnapshot().state.savedRevision?.id).toBe('R1')
		expect(instance.getSnapshot().state.appliedRevision.id).toBe('R0')

		await instance.run({ kind: 'apply_revision' })
		expect(instance.getSnapshot().state.appliedRevision.id).toBe('R1')
		expect(
			instance.getSnapshot().state.appliedRevision.config.constructor,
		).toBe('positional')
		expect(instance.getSnapshot().state.savedRevision).toBeNull()
	})

	it('refuses to apply while unsaved changes exist', async () => {
		const { instance } = store()
		await instance.run({
			kind: 'select_draft',
			config: BV_REFERENCE_CONFIG,
			code: BV_CODE_REFERENCE,
		})
		await expect(instance.run({ kind: 'apply_revision' })).rejects.toThrow(
			/Hay cambios sin guardar/,
		)
	})

	it('persists the notice and diagnosis and restores them from storage', async () => {
		const { instance, storage } = store()
		await instance.run({ kind: 'mark_notice_read' })
		await instance.run({
			kind: 'submit_diagnosis',
			text: 'El título se inserta dentro de la consulta.',
		})
		const snapshot = instance.getSnapshot()
		expect(snapshot.state.noticeRead).toBe(true)
		expect(snapshot.state.sealedDiagnosis).toContain('consulta')

		const restored = createBibliotecaVivaStore('test:bibliotecaviva', storage, {
			requireServerConfirmation: false,
		})
		expect(restored.getSnapshot().state.noticeRead).toBe(true)
		expect(restored.getSnapshot().state.sealedDiagnosis).toContain('consulta')
	})

	it('does not seal the same diagnosis twice', async () => {
		const { instance } = store()
		await instance.run({ kind: 'mark_notice_read' })
		await instance.run({
			kind: 'submit_diagnosis',
			text: 'Primera explicación.',
		})
		await expect(
			instance.run({ kind: 'submit_diagnosis', text: 'Otra explicación.' }),
		).rejects.toThrow(/ya está presentado/)
	})
})

describe('BibliotecaViva diff', () => {
	it('marks the changed query line while keeping the rest stable', () => {
		const rows = lineDiff(
			['def f():', "  sql = 'a'", '  return sql'],
			['def f():', '  sql = ?', '  return sql'],
		)
		expect(rows.filter((row) => row.kind === 'removed')).toHaveLength(1)
		expect(rows.filter((row) => row.kind === 'added')).toHaveLength(1)
		expect(rows.filter((row) => row.kind === 'same')).toHaveLength(2)
	})
})
