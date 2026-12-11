import { describe, expect, it } from 'vitest'

import {
	createTalentoAndinoStore,
	talentoAndinoStorageKey,
} from '../src/visual/features/talentoandino/state/caseProgress'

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
	const instance = createTalentoAndinoStore('test:talentoandino', storage, {
		requireServerConfirmation: false,
	})
	return { instance, storage }
}

async function sealDiagnosis(instance: ReturnType<typeof store>['instance']) {
	instance.markNotice()
	instance.updateWork({
		diagnosisDraft:
			'El portal admite contenido por el filtro del navegador y usa el nombre recibido en una carpeta pública.',
	})
	await instance.run({
		kind: 'submit_diagnosis',
		text: instance.getSnapshot().work.diagnosisDraft,
	})
}

describe('TalentoAndino local case store', () => {
	it('keeps draft, saved and applied revisions distinct and leaves the portal on the applied one', async () => {
		const { instance } = store()
		await sealDiagnosis(instance)
		expect(instance.getSnapshot().state.appliedRevision.id).toBe('R0')

		await instance.run({
			kind: 'select_policy',
			field: 'validation',
			value: 'V2',
		})
		await instance.run({ kind: 'select_policy', field: 'size', value: 'L1' })
		await instance.run({ kind: 'select_policy', field: 'name', value: 'N1' })
		await instance.run({ kind: 'select_policy', field: 'storage', value: 'S1' })
		await instance.run({
			kind: 'select_policy',
			field: 'delivery',
			value: 'D1',
		})
		await instance.run({
			kind: 'select_policy',
			field: 'publication',
			value: 'P1',
		})
		await instance.run({ kind: 'toggle_inventory', action: 'quarantine:LG02' })
		await instance.run({ kind: 'toggle_inventory', action: 'quarantine:LG03' })
		await instance.run({ kind: 'toggle_inventory', action: 'migrate:LG01' })
		expect(instance.getSnapshot().state.appliedRevision.id).toBe('R0')
		expect(instance.getSnapshot().state.draft?.policy.validation).toBe('V2')

		await instance.run({ kind: 'save_revision' })
		expect(instance.getSnapshot().state.savedRevision?.id).toBe('R1')
		expect(instance.getSnapshot().state.appliedRevision.id).toBe('R0')

		await instance.run({ kind: 'apply_revision' })
		const applied = instance.getSnapshot().state.appliedRevision
		expect(applied.id).toBe('R1')
		expect(applied.inventory).toContain('quarantine:LG02')
		expect(applied.inventory).toContain('quarantine:LG03')
		expect(applied.inventory).toContain('migrate:LG01')
		expect(instance.getSnapshot().state.savedRevision).toBeNull()
	})

	it('refuses to apply while a draft is unsaved', async () => {
		const { instance } = store()
		await sealDiagnosis(instance)
		await instance.run({
			kind: 'select_policy',
			field: 'validation',
			value: 'V2',
		})
		await expect(instance.run({ kind: 'apply_revision' })).rejects.toThrow(
			/Hay cambios sin guardar/,
		)
	})

	it('saves a student test with expectation, observed result and interpretation', async () => {
		const { instance } = store()
		await sealDiagnosis(instance)
		await instance.run({
			kind: 'select_policy',
			field: 'delivery',
			value: 'D1',
		})
		await instance.run({ kind: 'select_policy', field: 'storage', value: 'S1' })
		await instance.run({
			kind: 'select_policy',
			field: 'validation',
			value: 'V2',
		})
		await instance.run({ kind: 'save_revision' })
		await instance.run({ kind: 'apply_revision' })

		await instance.run({
			kind: 'test_setup',
			draft: {
				operation: 'retrieve',
				fixtureId: null,
				reference: 'LG01',
				actor: 'candidato-1',
				channel: 'handler',
				expected: 'recover',
				expectedText: 'Espero recuperar LG01 por el canal autorizado.',
				observed: null,
				interpretation: '',
				cannotInterpret: false,
			},
		})
		await instance.run({ kind: 'test_execute' })
		const draft = instance.getSnapshot().state.testDraft
		expect(draft?.observed?.body).toBe('TA:LG01')
		await instance.run({
			kind: 'test_interpret',
			text: 'LG01 sigue disponible por el handler.',
			cannotInterpret: false,
		})
		await instance.run({ kind: 'test_save' })
		const execution = instance.getSnapshot().state.executions.at(-1)
		expect(execution?.revisionId).toBe('R1')
		expect(execution?.expected).toBe('recover')
		expect(execution?.observed.body).toBe('TA:LG01')
		expect(execution?.interpretation).toContain('LG01')
	})

	it('persists a progressive analysis and clears a stale draft when a revision is applied', async () => {
		const { instance, storage } = store()
		await sealDiagnosis(instance)
		await instance.run({
			kind: 'select_policy',
			field: 'validation',
			value: 'V2',
		})
		await instance.run({ kind: 'select_policy', field: 'size', value: 'L1' })
		await instance.run({
			kind: 'select_policy',
			field: 'publication',
			value: 'P1',
		})
		await instance.run({ kind: 'save_revision' })
		await instance.run({ kind: 'apply_revision' })
		await instance.run({
			kind: 'analysis_begin',
			fixtureId: 'T04',
			actor: 'candidato-1',
		})
		expect(instance.getSnapshot().state.analysisDraft?.admission).toBe(
			'pending',
		)
		await instance.run({ kind: 'analysis_retrieve' })
		await instance.run({ kind: 'analysis_resolve' })
		const draft = instance.getSnapshot().state.analysisDraft
		expect(draft?.final).toBe('rejected')
		await instance.run({
			kind: 'analysis_save',
			text: 'Con la publicación P1 no se entregó contenido durante el análisis.',
			cannotInterpret: false,
		})
		const saved = instance.getSnapshot().state.executions.at(-1)
		expect(saved?.operation).toBe('analysis')
		expect(saved?.observed.steps).toHaveLength(3)

		const restored = createTalentoAndinoStore('test:talentoandino', storage, {
			requireServerConfirmation: false,
		})
		expect(restored.getSnapshot().state.sealedDiagnosis).toContain('filtro')
		expect(restored.getSnapshot().state.executions).toHaveLength(1)
	})

	it('requires selecting or omitting evidence before the technical delivery', async () => {
		const { instance } = store()
		await sealDiagnosis(instance)
		await instance.run({
			kind: 'select_policy',
			field: 'publication',
			value: 'P1',
		})
		await instance.run({ kind: 'save_revision' })
		await instance.run({ kind: 'apply_revision' })
		instance.updateWork({
			decision: 'Revisión aplicada.',
			interpretation: 'Las comprobaciones describen el estado actual.',
			interventionReady: true,
		})
		await expect(instance.run({ kind: 'submit_artifact' })).rejects.toThrow(
			/omisiones|comprobaciones/i,
		)
		await instance.run({
			kind: 'declare_omission',
			text: 'No pude comprobar una carga con un archivo real.',
		})
		await instance.run({ kind: 'submit_artifact' })
		expect(instance.getSnapshot().state.artifactSubmitted).toBe(true)
		expect(instance.getSnapshot().state.analysisDraft).toBeNull()
	})

	it('keeps the initial revision as an explicit incomplete continuation', async () => {
		const { instance } = store()
		await sealDiagnosis(instance)
		instance.updateWork({
			decision: 'Continúo con la revisión actual.',
			interpretation:
				'Conservo el estado observado para comprobar sus efectos.',
		})
		await instance.run({ kind: 'confirm_intervention', continueInitial: true })
		await instance.run({
			kind: 'declare_omission',
			text: 'No se aplicó intervención.',
		})
		await instance.run({ kind: 'submit_artifact' })
		expect(instance.getSnapshot().work.continuedWithInitial).toBe(true)
		expect(instance.getSnapshot().state.artifactSubmitted).toBe(true)
		expect(instance.getSnapshot().work.verification?.B).toBe(false)
		expect(instance.getSnapshot().work.verification?.Q).toBe(false)
	})

	it('uses a per-student and per-scenario storage key', () => {
		expect(talentoAndinoStorageKey('rev-a')).toContain('rev-a')
		expect(talentoAndinoStorageKey('rev-a')).not.toBe(
			talentoAndinoStorageKey('rev-b'),
		)
	})
})
