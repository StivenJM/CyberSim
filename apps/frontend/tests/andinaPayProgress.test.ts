import { createAndinaPayState, emptyAndinaPayWork } from '@cybersim/exercises'
import { describe, expect, it, vi } from 'vitest'
import {
	type CaseSubmissionClient,
	CaseSubmissionError,
} from '../src/visual/features/andinapay/state/CaseSubmissionClient'
import {
	createCaseStore,
	phaseIndex,
	phaseRequirements,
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
	it('only requires reading the notice in familiarization and presents selected notes without attaching evidence', async () => {
		const { store } = setup()
		expect(phaseIndex(store.getSnapshot())).toBe(0)
		expect(phaseRequirements(store.getSnapshot())[0]).toEqual([
			['Aviso del incidente consultado', false],
		])
		store.markNotice()
		expect(phaseIndex(store.getSnapshot())).toBe(1)
		const note = {
			noteId: 'note-1',
			revision: 1,
			noteType: 'observation' as const,
			text: 'Mi observación sobre el código.',
			resourceRefs: [
				{
					resourceId: 'andinapay:file:app/main.py',
					resourceKind: 'file' as const,
					scenarioRevisionId: 'sha256:test',
					label: 'app/main.py',
				},
			],
		}
		store.updateWork({
			diagnosisDraft: note.text,
			deliverableDrafts: {
				...store.getSnapshot().work.deliverableDrafts,
				diagnosis: { notes: [note], additionalText: '', omitNotes: false },
			},
		})
		await store.run({ kind: 'submit_diagnosis', text: note.text })
		expect(phaseIndex(store.getSnapshot())).toBe(2)
		expect(store.getSnapshot().state.evidence).toEqual([])
		expect(store.getSnapshot().work.deliverables.diagnosis).toMatchObject({
			notes: [note],
		})
	})
	it('resuelve la intervención rotando el token y reiniciando el servicio', async () => {
		const { store } = setup()
		await diagnosis(store)
		await store.run({
			kind: 'save_environment',
			environment: { SETTLEMENT_ARCHIVE_TOKEN: '' },
		})
		await expect(store.run({ kind: 'restart_service' })).rejects.toThrow(
			'SETTLEMENT_ARCHIVE_TOKEN',
		)
		await store.run({
			kind: 'save_environment',
			environment: {
				SETTLEMENT_ARCHIVE_TOKEN: 'andinapay-demo-only-k2-8f21c4a2',
			},
		})
		expect(store.getSnapshot().state.serviceToken).toBe(
			'andinapay-demo-only-k1-7d13b59f',
		)
		await store.run({ kind: 'restart_service' })
		expect(store.getSnapshot().state.serviceToken).toBe(
			'andinapay-demo-only-k2-8f21c4a2',
		)
		const report = await store.review()
		expect(report.B).toBe(true)
		expect(report.Q).toBe(true)
	})

	it('impide cambiar variables antes de sellar el diagnóstico', async () => {
		const { store } = setup()
		store.markNotice()
		await expect(
			store.run({
				kind: 'save_environment',
				environment: {
					SETTLEMENT_ARCHIVE_TOKEN: 'andinapay-demo-only-k2-8f21c4a2',
				},
			}),
		).rejects.toThrow('Sella tu diagnóstico')
	})

	it('advances and restores the phase after explicitly presenting without notes or text', async () => {
		const { store, key, storage } = setup()
		store.markNotice()
		store.updateWork({
			deliverableDrafts: {
				...store.getSnapshot().work.deliverableDrafts,
				diagnosis: { notes: [], additionalText: '', omitNotes: true },
			},
		})
		await store.run({ kind: 'submit_diagnosis', text: '' })
		expect(phaseIndex(store.getSnapshot())).toBe(2)
		expect(phaseIndex(createCaseStore(key, storage).getSnapshot())).toBe(2)
		store.updateWork({ decision: 'Preparar una clave nueva.' })
		await expect(
			store.run({ kind: 'stage_key', keyId: 'recovery-v2' }),
		).resolves.toBeDefined()
		await expect(
			store.run({ kind: 'submit_diagnosis', text: 'Reemplazo.' }),
		).rejects.toThrow('sellado')
	})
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
	it('exige consultar el aviso antes del diagnóstico y diagnóstico antes de intervenir', async () => {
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

	it('libera una presentación rechazada por validación para poder corregirla', async () => {
		const values = new Map<string, string>()
		const storage = {
			getItem: (key: string) => values.get(key) ?? null,
			setItem: (key: string, value: string) => {
				values.set(key, value)
			},
		}
		const key = 'cybersim:andinapay:1:case'
		const client = {
			attemptId: 'ledger-1',
			finalReceipt: null,
			load: async () => null,
			submit: async () => {
				throw new CaseSubmissionError(422, 'INVALID_CASE_EVIDENCE', 'Inválido')
			},
		} as unknown as CaseSubmissionClient
		const store = createCaseStore(key, storage, {
			requireServerConfirmation: true,
		})
		await store.connect(client, 'activity-1')
		store.markNotice()
		store.updateWork({
			diagnosisDraft: 'Una observación.',
			deliverableDrafts: {
				...emptyAndinaPayWork().deliverableDrafts,
				diagnosis: {
					notes: [
						{
							noteId: 'note-1',
							revision: 1,
							noteType: 'observation',
							text: 'Una observación.',
							resourceRefs: [],
						},
					],
					additionalText: '',
					omitNotes: false,
				},
			},
		})
		await expect(
			store.run({ kind: 'submit_diagnosis', text: 'Una observación.' }),
		).rejects.toThrow('Inválido')
		expect(store.getSnapshot().persistence?.pendingCheckpoint).toBeNull()
		expect(store.getSnapshot().persistence?.status).toBe('error')
		store.updateWork({ diagnosisDraft: 'Texto corregido.' })
		expect(store.getSnapshot().work.diagnosisDraft).toBe('Texto corregido.')
	})

	it('ignores stale browser state at startup and clears it when the server has no evidence', async () => {
		const values = new Map<string, string>()
		const storage = {
			getItem: (key: string) => values.get(key) ?? null,
			setItem: (key: string, value: string) => {
				values.set(key, value)
			},
		}
		const key = 'cybersim:andinapay:1:case'
		const noticeKey = 'cybersim:andinapay:1:notice'
		const oldSnapshot = {
			state: {
				...createAndinaPayState(),
				sealedDiagnosis: 'Diagnóstico antiguo en el navegador.',
				evidence: ['AP-H2'],
			},
			work: { ...emptyAndinaPayWork(), diagnosisDraft: 'Borrador antiguo.' },
			noticeRead: true,
			revision: 7,
		}
		values.set(key, JSON.stringify(oldSnapshot))
		values.set(noticeKey, '1')
		values.set(
			`${key}:pending:ledger-1`,
			JSON.stringify({
				operationId: 'old-operation',
				checkpoint: 'draft',
				expectedCaseRevision: 0,
				snapshot: oldSnapshot,
			}),
		)
		const submit = vi.fn()
		const client = {
			attemptId: 'ledger-1',
			finalReceipt: null,
			load: async () => null,
			submit,
		} as unknown as CaseSubmissionClient
		const store = createCaseStore(key, storage, {
			requireServerConfirmation: true,
		})
		expect(store.getSnapshot().noticeRead).toBe(false)
		expect(store.getSnapshot().state.sealedDiagnosis).toBeNull()
		expect(store.getSnapshot().work.diagnosisDraft).toBe('')
		await store.connect(client, 'activity-1')
		expect(store.getSnapshot().noticeRead).toBe(false)
		expect(store.getSnapshot().state.sealedDiagnosis).toBeNull()
		expect(store.getSnapshot().state.evidence).toEqual([])
		expect(store.getSnapshot().work.diagnosisDraft).toBe('')
		expect(store.getSnapshot().persistence?.status).toBe('synchronized')
		expect(submit).not.toHaveBeenCalled()
		expect(values.get(noticeKey)).toBe('0')
		expect(values.get(`${key}:pending:ledger-1`)).toBe('null')
		expect(JSON.parse(values.get(key) ?? '{}')).toMatchObject({
			noticeRead: false,
			state: { sealedDiagnosis: null, evidence: [] },
			work: { diagnosisDraft: '' },
		})
	})

	it('overwrites a different browser copy with the server evidence on connect', async () => {
		const values = new Map<string, string>()
		const storage = {
			getItem: (key: string) => values.get(key) ?? null,
			setItem: (key: string, value: string) => {
				values.set(key, value)
			},
		}
		const key = 'cybersim:andinapay:1:case'
		values.set(
			key,
			JSON.stringify({
				state: {
					...createAndinaPayState(),
					sealedDiagnosis: 'Diagnóstico antiguo en el navegador.',
					evidence: ['AP-H2'],
				},
				work: { ...emptyAndinaPayWork(), diagnosisDraft: 'Borrador antiguo.' },
				noticeRead: true,
				revision: 7,
			}),
		)
		const serverSnapshot = {
			state: {
				...createAndinaPayState(),
				sealedDiagnosis: 'Diagnóstico confirmado en el servidor.',
			},
			work: {
				...emptyAndinaPayWork(),
				diagnosisDraft: 'Borrador del servidor.',
			},
			noticeRead: true,
			revision: 3,
			storageError: null,
		}
		const client = {
			attemptId: 'ledger-1',
			finalReceipt: null,
			load: async () => ({
				revision: 2,
				contentHash: 'sha256:server',
				receipts: [],
				checkpoints: [],
				snapshot: serverSnapshot,
			}),
			submit: vi.fn(),
		} as unknown as CaseSubmissionClient
		const store = createCaseStore(key, storage, {
			requireServerConfirmation: true,
		})
		await store.connect(client, 'activity-1')
		expect(store.getSnapshot().noticeRead).toBe(true)
		expect(store.getSnapshot().state.sealedDiagnosis).toBe(
			'Diagnóstico confirmado en el servidor.',
		)
		expect(store.getSnapshot().state.evidence).toEqual([])
		expect(store.getSnapshot().work.diagnosisDraft).toBe(
			'Borrador del servidor.',
		)
		expect(store.getSnapshot().persistence?.serverRevision).toBe(2)
		expect(store.getSnapshot().persistence?.contentHash).toBe('sha256:server')
		expect(values.get('cybersim:andinapay:1:notice')).toBe('1')
		expect(JSON.parse(values.get(key) ?? '{}')).toMatchObject({
			state: { sealedDiagnosis: 'Diagnóstico confirmado en el servidor.' },
			work: { diagnosisDraft: 'Borrador del servidor.' },
			persistence: { serverRevision: 2, contentHash: 'sha256:server' },
		})
	})
})
