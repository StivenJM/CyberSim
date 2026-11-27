import { describe, expect, it } from 'vitest'
import {
	createCaseStore,
	phaseIndex,
} from '../src/visual/features/andinapay/state/caseProgress'

function setup() {
	const values = new Map<string, string>()
	const storage = {
		getItem: (key: string) => values.get(key) ?? null,
		setItem: (key: string, value: string) => {
			values.set(key, value)
		},
	}
	const key = 'cybersim:andinapay:1:case'
	const store = createCaseStore(key, storage)
	return { store, storage, key }
}

async function diagnosis(store: ReturnType<typeof createCaseStore>) {
	store.markNotice()
	await store.run({ kind: 'record_evidence', reference: 'logs/monitoring.txt' })
	await store.run({
		kind: 'submit_diagnosis',
		text: 'Los materiales permiten una hipótesis que deberá contrastarse.',
	})
	store.updateWork({
		decision:
			'Compararé alternativas y conservaré las operaciones autorizadas.',
	})
}

describe('AndinaPay: productos, sincronización y entregas', () => {
	it('no confunde adjuntar H1 con terminar el diagnóstico', async () => {
		const { store } = setup()
		await store.run({ kind: 'record_evidence', reference: 'AP-H1' })
		expect(phaseIndex(store.getSnapshot())).toBe(0)
		store.markNotice()
		expect(phaseIndex(store.getSnapshot())).toBe(1)
		expect(store.getSnapshot().state.sealedDiagnosis).toBeNull()
	})
	it('preserva dos evidencias registradas simultáneamente y restaura borradores', async () => {
		const { store, key, storage } = setup()
		await Promise.all([
			store.run({ kind: 'record_evidence', reference: 'AP-H2' }),
			store.run({ kind: 'record_evidence', reference: 'logs/monitoring.txt' }),
		])
		store.updateWork({ diagnosisDraft: 'Mi hipótesis inicial' })
		const restored = createCaseStore(key, storage)
		expect(restored.getSnapshot().state.evidence).toEqual([
			'AP-H2',
			'logs/monitoring.txt',
		])
		expect(restored.getSnapshot().work.diagnosisDraft).toBe(
			'Mi hipótesis inicial',
		)
		expect(
			createCaseStore('cybersim:andinapay:2:case', storage).getSnapshot().state
				.evidence,
		).toEqual([])
	})
	it('exige evidencia antes del diagnóstico y diagnóstico antes de intervenir', async () => {
		const { store } = setup()
		await expect(
			store.run({ kind: 'submit_diagnosis', text: 'Una afirmación' }),
		).rejects.toThrow('Consulta el aviso')
		await expect(
			store.run({ kind: 'stage_key', keyId: 'recovery-v2' }),
		).rejects.toThrow('Sella tu diagnóstico')
	})
	it('conserva el diagnóstico inicial y sus fuentes aunque se añada evidencia después', async () => {
		const { store } = setup()
		await diagnosis(store)
		await store.run({ kind: 'record_evidence', reference: 'AP-H2' })
		expect(store.getSnapshot().work.diagnosisEvidence).toEqual([
			'logs/monitoring.txt',
		])
		await expect(
			store.run({ kind: 'submit_diagnosis', text: 'Otra versión' }),
		).rejects.toThrow('sellado')
	})
	it('invalida comprobaciones y revisión cuando cambia la configuración', async () => {
		const { store } = setup()
		await diagnosis(store)
		store.updateWork({
			expected: { B1: 'La operación autorizada permite leer los registros.' },
			interventionReady: true,
		})
		await store.run({ kind: 'run_check', checkId: 'B1' })
		await store.review()
		expect(store.getSnapshot().work.review).not.toBeNull()
		await store.run({ kind: 'stage_key', keyId: 'recovery-v2' })
		expect(store.getSnapshot().state.checks).toEqual([])
		expect(store.getSnapshot().work.testHistory).toHaveLength(1)
		expect(store.getSnapshot().work.review).toBeNull()
		expect(phaseIndex(store.getSnapshot())).toBe(2)
	})
	it('admite una entrega incompleta, conserva sus fallos y congela los productos', async () => {
		const { store, key, storage } = setup()
		await diagnosis(store)
		await expect(store.run({ kind: 'submit_artifact' })).rejects.toThrow(
			'Revisa la versión',
		)
		store.updateWork({
			expected: { Q1: 'Comprobaré el acceso a los registros operativos.' },
			interventionReady: true,
			interpretation:
				'La propiedad no se cumple; mi intervención requiere más trabajo.',
		})
		await store.run({ kind: 'run_check', checkId: 'Q1' })
		await store.review()
		expect(store.getSnapshot().work.review?.Q).toBe(false)
		await store.run({ kind: 'submit_artifact' })
		expect(phaseIndex(store.getSnapshot())).toBe(4)
		await expect(
			store.run({ kind: 'record_evidence', reference: 'AP-H2' }),
		).rejects.toThrow('congelada')
		store.updateWork({
			interpretation: 'Intento de sobrescribir una prueba congelada.',
		})
		expect(store.getSnapshot().work.interpretation).toContain('no se cumple')
		await store.run({
			kind: 'submit_report',
			text: 'Informe completo con hechos desconocidos y propiedades pendientes.',
		})
		const restored = createCaseStore(key, storage).getSnapshot()
		expect(restored.state.reportSubmitted).toBe(true)
		expect(restored.work.reportDraft).toContain('propiedades pendientes')
		expect(restored.work.submittedAt).toBeTruthy()
		expect(restored.work.delivery?.state.reportSubmitted).toBe(false)
		expect(restored.work.deliveryHash).toMatch(/^sha256:[a-f0-9]{64}$/)
		await expect(
			store.run({ kind: 'submit_report', text: 'Sobrescritura' }),
		).rejects.toThrow('cerrado')
	})
	it('exige una predicción propia antes de ejecutar una prueba', async () => {
		const { store } = setup()
		await diagnosis(store)
		await expect(
			store.run({ kind: 'run_check', checkId: 'B1' }),
		).rejects.toThrow('resultado esperado')
	})
	it('informa un fallo de almacenamiento sin perder el trabajo en memoria', async () => {
		const store = createCaseStore('case', {
			getItem: () => null,
			setItem: () => {
				throw new Error('quota')
			},
		})
		await store.run({ kind: 'record_evidence', reference: 'AP-H2' })
		expect(store.getSnapshot().state.evidence).toContain('AP-H2')
		expect(store.getSnapshot().storageError).toContain('No se pudo guardar')
	})
})
