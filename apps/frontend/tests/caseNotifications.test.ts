import { readFileSync } from 'node:fs'
import {
	type AndinaPayCaseWork,
	type AndinaPayState,
	BV_INITIAL_CONFIG,
	BV_REPORT_TITLE,
	type BvExecution,
	type BvLoanRow,
	type BvRevision,
	createAndinaPayState,
	createBibliotecaVivaCaseState,
	emptyAndinaPayWork,
	emptyBibliotecaVivaWork,
} from '@cybersim/exercises'
import type {
	CaseCheckpoint,
	CaseEvidenceReceipt,
} from '@cybersim/scenario-contract'
import { describe, expect, it } from 'vitest'
import type {
	CasePersistence,
	CaseSnapshot,
} from '../src/visual/features/andinapay/state/caseProgress'
import type {
	BibliotecaVivaSnapshot,
	BvPersistence,
} from '../src/visual/features/bibliotecaviva/state/caseProgress'
import {
	ANDINAPAY_RESOLVED_PREFIXES,
	andinaPayConfigSignature,
	andinaPayNotificationFacts,
} from '../src/visual/features/case-notifications/andinaPayNotifications'
import {
	BIBLIOTECAVIVA_RESOLVED_PREFIXES,
	bibliotecaVivaNotificationFacts,
} from '../src/visual/features/case-notifications/bibliotecaVivaNotifications'
import {
	markNotificationsSeen,
	mergeNotificationFacts,
	readNotificationLedger,
	writeNotificationLedger,
} from '../src/visual/features/case-notifications/ledger'
import { caseNotificationScope } from '../src/visual/features/case-notifications/scope'
import type {
	NotificationFact,
	NotificationLedger,
	NotificationRecord,
} from '../src/visual/features/case-notifications/types'

const AT = '2026-12-01T15:00:00.000Z'

function receipt(
	checkpoint: CaseCheckpoint,
	revision = 1,
	storedAt = AT,
): CaseEvidenceReceipt {
	return {
		operationId: `op-${checkpoint}-${revision}`,
		checkpoint,
		revision,
		contentHash:
			'sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
		requestHash:
			'sha256:bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
		storedAt,
	}
}

function apPersistence(
	overrides: Partial<CasePersistence> = {},
): CasePersistence {
	return {
		activityAttemptId: 'activity-1',
		attemptId: 'ledger-1',
		serverRevision: 0,
		contentHash: null,
		status: 'synchronized',
		message: null,
		receipts: [],
		pendingCheckpoint: null,
		finalReceipt: null,
		...overrides,
	}
}

function apSnapshot({
	state,
	work,
	noticeRead = false,
	persistence,
}: {
	state?: Partial<AndinaPayState>
	work?: Partial<AndinaPayCaseWork>
	noticeRead?: boolean
	persistence?: CasePersistence
} = {}): CaseSnapshot {
	const empty = emptyAndinaPayWork()
	return {
		state: { ...createAndinaPayState(), ...state },
		work: { ...empty, ...work },
		noticeRead,
		revision: 0,
		storageError: null,
		...(persistence ? { persistence } : {}),
	}
}

function bvPersistence(overrides: Partial<BvPersistence> = {}): BvPersistence {
	return {
		activityAttemptId: 'activity-1',
		attemptId: 'ledger-1',
		serverRevision: 0,
		contentHash: null,
		status: 'synchronized',
		message: null,
		receipts: [],
		pendingCheckpoint: null,
		finalReceipt: null,
		...overrides,
	}
}

function loan(loanId: number, student: string): BvLoanRow {
	return {
		loan_id: loanId,
		student_id: student,
		title: `Título ${loanId}`,
		author: 'Autora',
		loan_date: '2026-10-20',
	}
}

function revision(number: number, id: string): BvRevision {
	return {
		id,
		number,
		config: BV_INITIAL_CONFIG,
		code: '# consulta',
		label: `Revisión ${id}`,
		savedAt: AT,
		appliedAt: number === 0 ? null : AT,
	}
}

function execution(overrides: Partial<BvExecution> = {}): BvExecution {
	return {
		id: 'BV-018',
		at: AT,
		session: 'S101',
		title: 'redes',
		revisionId: 'R1',
		revisionNumber: 1,
		origin: 'student',
		sql: 'SELECT 1',
		params: null,
		rows: [loan(1001, 'S101'), loan(1003, 'S101')],
		status: 'ok',
		...overrides,
	}
}

function bvSnapshot({
	state,
	work,
	persistence,
}: {
	state?: Partial<ReturnType<typeof createBibliotecaVivaCaseState>>
	work?: Partial<ReturnType<typeof emptyBibliotecaVivaWork>>
	persistence?: BvPersistence
} = {}): BibliotecaVivaSnapshot {
	return {
		state: { ...createBibliotecaVivaCaseState(), ...state },
		work: { ...emptyBibliotecaVivaWork(), ...work },
		revision: 0,
		storageError: null,
		...(persistence ? { persistence } : {}),
	}
}

const ATTEMPT = { attemptId: 'ledger-1' }

function titles(facts: readonly NotificationFact[]): readonly string[] {
	return facts.map((fact) => fact.title)
}

function byTitle(
	facts: readonly NotificationFact[],
	title: string,
): NotificationFact | undefined {
	return facts.find((fact) => fact.title === title)
}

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

describe('AndinaPay notification facts', () => {
	it('walks the nominal flow in order with confirmation before the new pending item', () => {
		const base = apSnapshot({ persistence: apPersistence() })
		expect(titles(andinaPayNotificationFacts(base, ATTEMPT))).toEqual([
			'Aviso por revisar',
		])

		const read = apSnapshot({ persistence: apPersistence(), noticeRead: true })
		expect(titles(andinaPayNotificationFacts(read, ATTEMPT))).toEqual([
			'Aviso por revisar',
			'Causa y alcance por establecer',
		])

		const diagnosisPersistence = apPersistence({
			receipts: [receipt('diagnosis')],
		})
		const diagnosed = apSnapshot({
			persistence: diagnosisPersistence,
			noticeRead: true,
			state: { sealedDiagnosis: 'Hipótesis inicial' },
		})
		const diagnosedFacts = andinaPayNotificationFacts(diagnosed, ATTEMPT)
		expect(titles(diagnosedFacts)).toEqual([
			'Aviso por revisar',
			'Causa y alcance por establecer',
			'Diagnóstico recibido',
			'Respuesta pendiente',
		])
		expect(byTitle(diagnosedFacts, 'Diagnóstico recibido')?.tone).toBe(
			'confirmed',
		)
		expect(byTitle(diagnosedFacts, 'Respuesta pendiente')?.pending).toBe(true)
		expect(byTitle(diagnosedFacts, 'Respuesta pendiente')?.text).toContain(
			'Se necesita una intervención sustentada en tu diagnóstico',
		)

		const intervened = apSnapshot({
			persistence: diagnosisPersistence,
			noticeRead: true,
			state: { sealedDiagnosis: 'Hipótesis inicial' },
			work: {
				decision: 'Intervendré conservando las operaciones legítimas.',
				interventionReady: true,
			},
		})
		const intervenedFacts = andinaPayNotificationFacts(intervened, ATTEMPT)
		expect(titles(intervenedFacts)).toEqual([
			'Aviso por revisar',
			'Causa y alcance por establecer',
			'Diagnóstico recibido',
			'Respuesta pendiente',
			'Intervención registrada',
			'Efectos por comprobar',
		])
		expect(
			titles(intervenedFacts).indexOf('Diagnóstico recibido'),
		).toBeLessThan(titles(intervenedFacts).indexOf('Respuesta pendiente'))

		const technicalPersistence = apPersistence({
			receipts: [receipt('diagnosis'), receipt('technical', 2)],
		})
		const delivered = apSnapshot({
			persistence: technicalPersistence,
			noticeRead: true,
			state: { sealedDiagnosis: 'Hipótesis inicial', artifactSubmitted: true },
			work: {
				decision: 'Intervendré conservando las operaciones legítimas.',
				interventionReady: true,
			},
		})
		const deliveredFacts = andinaPayNotificationFacts(delivered, ATTEMPT)
		expect(byTitle(deliveredFacts, 'Versión técnica recibida')?.tone).toBe(
			'confirmed',
		)
		expect(byTitle(deliveredFacts, 'Informe pendiente')?.pending).toBe(true)

		const finalReceipt = { id: 'delivery-1', contentHash: 'sha256:final' }
		const closed = apSnapshot({
			persistence: apPersistence({
				receipts: [
					receipt('diagnosis'),
					receipt('technical', 2),
					receipt('report', 3),
				],
				finalReceipt,
			}),
			noticeRead: true,
			state: {
				sealedDiagnosis: 'Hipótesis inicial',
				artifactSubmitted: true,
				reportSubmitted: true,
			},
			work: {
				decision: 'Intervendré conservando las operaciones legítimas.',
				interventionReady: true,
				reportDraft: 'Informe final',
			},
		})
		const closedFacts = andinaPayNotificationFacts(closed, ATTEMPT)
		expect(byTitle(closedFacts, 'Entrega completa')?.text).toBe(
			'Tu versión técnica y tu informe quedaron registrados. La valoración de tu trabajo está pendiente de revisión docente.',
		)
		expect(
			byTitle(closedFacts, 'Informe recibido; cierre pendiente')?.pending,
		).toBe(false)
	})

	it('never turns opening files, selecting controls or saving notes into a green fact', () => {
		const facts = andinaPayNotificationFacts(
			apSnapshot({
				persistence: apPersistence(),
				work: {
					diagnosisDraft: 'Una nota guardada',
					interventionReady: false,
				},
				state: { evidence: ['AP-H1', 'logs/application.log'] },
			}),
			ATTEMPT,
		)
		expect(facts).toHaveLength(1)
		expect(facts[0]).toMatchObject({
			title: 'Aviso por revisar',
			pending: true,
			tone: 'pending',
		})
		expect(facts.some((fact) => fact.tone === 'confirmed')).toBe(false)
	})

	it('records an incorrect diagnosis or «No lo sé» as received without grading it', () => {
		const persistence = apPersistence({ receipts: [receipt('diagnosis')] })
		for (const diagnosis of ['Una hipótesis equivocada.', 'No lo sé']) {
			const facts = andinaPayNotificationFacts(
				apSnapshot({
					persistence,
					noticeRead: true,
					state: { sealedDiagnosis: diagnosis },
				}),
				ATTEMPT,
			)
			const received = byTitle(facts, 'Diagnóstico recibido')
			expect(received).toMatchObject({
				tone: 'confirmed',
				text: 'Tu diagnóstico inicial quedó conservado para su evaluación.',
			})
			expect(
				facts.some((fact) => /correcto|acertado|aprobado/i.test(fact.text)),
			).toBe(false)
		}
	})

	it('keeps previous test results scoped to their configuration', () => {
		const checkedConfig = createAndinaPayState()
		const changedConfig = {
			...createAndinaPayState(),
			retiredKeys: ['legacy-demo' as const],
		}
		const check = {
			checkId: 'B1',
			expected: 'Una lectura correcta',
			passed: true,
			revision: 3,
			at: AT,
			state: checkedConfig,
		}
		const unchanged = andinaPayNotificationFacts(
			apSnapshot({ work: { testHistory: [check] }, state: checkedConfig }),
			ATTEMPT,
		)
		expect(titles(unchanged)).not.toContain('Configuración modificada')

		const changed = andinaPayNotificationFacts(
			apSnapshot({ work: { testHistory: [check] }, state: changedConfig }),
			ATTEMPT,
		)
		const changedNotice = byTitle(changed, 'Configuración modificada')
		expect(changedNotice?.pending).toBe(true)
		expect(changedNotice?.revision).toBe(
			`Configuración ${andinaPayConfigSignature(changedConfig)}`,
		)
		expect(changedNotice?.text).toBe(
			'Cambió la configuración después de las comprobaciones anteriores. Esos resultados corresponden al estado previo.',
		)
		const testFact = changed.find((fact) => fact.id.startsWith('ap:test:'))
		expect(testFact?.revision).toBe(
			`Configuración ${andinaPayConfigSignature(checkedConfig)}`,
		)
		expect(testFact?.revision).not.toBe(changedNotice?.revision)

		const rerun = andinaPayNotificationFacts(
			apSnapshot({
				work: {
					testHistory: [
						check,
						{
							checkId: 'B1',
							expected: 'Una lectura correcta',
							passed: true,
							revision: 4,
							at: '2026-12-02T10:00:00.000Z',
							state: changedConfig,
						},
					],
				},
				state: {
					...changedConfig,
					checks: [{ checkId: 'B1', passed: true }],
				},
			}),
			ATTEMPT,
		)
		expect(byTitle(rerun, 'Configuración modificada')?.pending).toBe(false)
	})

	it('waits for the technical receipt and the final closure before confirming them', () => {
		const pending = andinaPayNotificationFacts(
			apSnapshot({
				persistence: apPersistence({
					receipts: [receipt('diagnosis', 1)],
					pendingCheckpoint: 'technical',
				}),
				noticeRead: true,
				state: { sealedDiagnosis: 'Hipótesis', artifactSubmitted: true },
				work: {
					decision: 'Una decisión',
					interventionReady: true,
					submittedAt: AT,
				},
			}),
			ATTEMPT,
		)
		expect(titles(pending)).toContain('Confirmación pendiente')
		expect(titles(pending)).not.toContain('Versión técnica recibida')

		const received = andinaPayNotificationFacts(
			apSnapshot({
				persistence: apPersistence({
					receipts: [receipt('diagnosis'), receipt('technical', 2)],
				}),
				noticeRead: true,
				state: { sealedDiagnosis: 'Hipótesis', artifactSubmitted: true },
				work: {
					decision: 'Una decisión',
					interventionReady: true,
					submittedAt: AT,
				},
			}),
			ATTEMPT,
		)
		expect(byTitle(received, 'Confirmación pendiente')).toBeUndefined()
		expect(byTitle(received, 'Versión técnica recibida')?.tone).toBe(
			'confirmed',
		)

		const reportOnly = andinaPayNotificationFacts(
			apSnapshot({
				persistence: apPersistence({
					receipts: [
						receipt('diagnosis'),
						receipt('technical', 2),
						receipt('report', 3),
					],
				}),
				noticeRead: true,
				state: {
					sealedDiagnosis: 'Hipótesis',
					artifactSubmitted: true,
					reportSubmitted: true,
				},
				work: {
					decision: 'Una decisión',
					interventionReady: true,
					reportDraft: 'Informe',
				},
			}),
			ATTEMPT,
		)
		expect(
			byTitle(reportOnly, 'Informe recibido; cierre pendiente'),
		).toMatchObject({
			pending: true,
			text: 'Tu informe quedó registrado, pero todavía falta confirmar el cierre de la entrega.',
		})
		expect(titles(reportOnly)).not.toContain('Entrega completa')
	})

	it('describes an incomplete delivery as received without claiming resolution', () => {
		const facts = andinaPayNotificationFacts(
			apSnapshot({
				persistence: apPersistence({
					receipts: [receipt('diagnosis'), receipt('technical', 2)],
				}),
				noticeRead: true,
				state: { sealedDiagnosis: 'Hipótesis', artifactSubmitted: true },
				work: {
					decision: 'Una decisión',
					interventionReady: true,
					testHistory: [
						{
							checkId: 'Q1',
							expected: 'Comprobar el acceso',
							passed: false,
							revision: 4,
							at: AT,
							state: createAndinaPayState(),
						},
					],
				},
			}),
			ATTEMPT,
		)
		expect(byTitle(facts, 'Versión técnica recibida')).toMatchObject({
			tone: 'confirmed',
			text: 'Se conservaron la configuración entregada, tus pruebas y su interpretación.',
		})
		expect(
			byTitle(facts, 'Copia actual legible con la clave anterior')?.tone,
		).toBe('pending')
		expect(
			facts.some((fact) => /resuelto|protegido|correcto/i.test(fact.text)),
		).toBe(false)
	})
})

describe('BibliotecaViva notification facts', () => {
	it('walks the nominal flow and only confirms behaviour from the applied revision', () => {
		const applied = revision(1, 'R1')
		const routine = execution({ id: 'BV-018', revisionId: 'R1' })
		const reported = execution({
			id: 'BV-019',
			title: BV_REPORT_TITLE,
			revisionId: 'R1',
			rows: [],
		})
		const base = bvSnapshot({ persistence: bvPersistence() })
		expect(titles(bibliotecaVivaNotificationFacts(base, ATTEMPT))).toEqual([
			'Reporte por revisar',
		])

		const open = bvSnapshot({
			persistence: bvPersistence(),
			state: { noticeRead: true },
		})
		expect(titles(bibliotecaVivaNotificationFacts(open, ATTEMPT))).toEqual([
			'Reporte por revisar',
			'Comportamiento por explicar',
		])

		const persistence = bvPersistence({ receipts: [receipt('diagnosis')] })
		const diagnosed = bvSnapshot({
			persistence,
			state: { noticeRead: true, sealedDiagnosis: 'Diagnóstico inicial' },
		})
		expect(titles(bibliotecaVivaNotificationFacts(diagnosed, ATTEMPT))).toEqual(
			[
				'Reporte por revisar',
				'Comportamiento por explicar',
				'Diagnóstico recibido',
				'Respuesta pendiente',
			],
		)

		const intervention = bvSnapshot({
			persistence,
			state: {
				noticeRead: true,
				sealedDiagnosis: 'Diagnóstico inicial',
				appliedRevision: applied,
				executions: [routine, reported],
			},
			work: {
				decision: 'Aplicaré una revisión del bloque.',
				interventionReady: true,
				selectedRoutineExecutionId: routine.id,
				selectedReportExecutionId: reported.id,
			},
		})
		const facts = bibliotecaVivaNotificationFacts(intervention, ATTEMPT)
		expect(titles(facts)).toContain('Intervención registrada')
		expect(titles(facts)).toContain('Resultados por contrastar')
		expect(byTitle(facts, 'Comportamiento comprobado')?.text).toBe(
			'En las búsquedas evaluadas se conservó el funcionamiento esperado y no aparecieron préstamos de otras personas.',
		)
		expect(byTitle(facts, 'Resultados por contrastar')?.pending).toBe(true)

		const technicalPersistence = bvPersistence({
			receipts: [receipt('diagnosis'), receipt('technical', 2)],
		})
		const delivered = bvSnapshot({
			persistence: technicalPersistence,
			state: {
				noticeRead: true,
				sealedDiagnosis: 'Diagnóstico inicial',
				appliedRevision: applied,
				executions: [routine, reported],
				artifactSubmitted: true,
			},
			work: {
				decision: 'Aplicaré una revisión del bloque.',
				interventionReady: true,
				interpretation: 'Los resultados conservan la búsqueda habitual.',
				selectedRoutineExecutionId: routine.id,
				selectedReportExecutionId: reported.id,
			},
		})
		const deliveredFacts = bibliotecaVivaNotificationFacts(delivered, ATTEMPT)
		expect(byTitle(deliveredFacts, 'Versión técnica recibida')?.tone).toBe(
			'confirmed',
		)
		expect(byTitle(deliveredFacts, 'Informe pendiente')?.pending).toBe(true)

		const closed = bvSnapshot({
			persistence: bvPersistence({
				receipts: [
					receipt('diagnosis'),
					receipt('technical', 2),
					receipt('report', 3),
				],
				finalReceipt: { id: 'delivery-1', contentHash: 'sha256:final' },
			}),
			state: {
				noticeRead: true,
				sealedDiagnosis: 'Diagnóstico inicial',
				appliedRevision: applied,
				executions: [routine, reported],
				artifactSubmitted: true,
				reportSubmitted: true,
			},
			work: {
				decision: 'Aplicaré una revisión del bloque.',
				interventionReady: true,
				selectedRoutineExecutionId: routine.id,
				selectedReportExecutionId: reported.id,
			},
		})
		expect(titles(bibliotecaVivaNotificationFacts(closed, ATTEMPT))).toContain(
			'Entrega completa',
		)
	})

	it('does not confirm an intervention when a saved revision was never applied', () => {
		const facts = bibliotecaVivaNotificationFacts(
			bvSnapshot({
				persistence: bvPersistence({ receipts: [receipt('diagnosis')] }),
				state: {
					noticeRead: true,
					sealedDiagnosis: 'Diagnóstico',
					savedRevision: revision(1, 'R1'),
					appliedRevision: revision(0, 'R0'),
				},
				work: {
					decision: 'Una decisión',
					interventionReady: false,
				},
			}),
			ATTEMPT,
		)
		expect(titles(facts)).not.toContain('Intervención registrada')
		expect(titles(facts)).not.toContain('Comportamiento comprobado')
		expect(byTitle(facts, 'Respuesta pendiente')?.pending).toBe(true)
	})

	it('keeps empty or failed searches as factual results without a correction verdict', () => {
		const applied = revision(1, 'R1')
		const empty = execution({ id: 'BV-020', rows: [], revisionId: 'R1' })
		const error = execution({
			id: 'BV-021',
			status: 'query_error',
			rows: [],
			revisionId: 'R1',
		})
		const technical = execution({
			id: 'BV-022',
			status: 'technical_error',
			rows: [],
			revisionId: 'R1',
		})
		const facts = bibliotecaVivaNotificationFacts(
			bvSnapshot({
				state: {
					noticeRead: true,
					appliedRevision: applied,
					executions: [empty, error, technical],
				},
				work: {
					selectedRoutineExecutionId: empty.id,
					selectedReportExecutionId: error.id,
				},
			}),
			ATTEMPT,
		)
		expect(titles(facts)).not.toContain('Comportamiento comprobado')
		expect(byTitle(facts, 'Búsqueda sin resultados')?.text).toContain(
			'no confirma por sí solo',
		)
		expect(byTitle(facts, 'Búsqueda con error')?.text).toBe(
			'La búsqueda no pudo completarse. Este resultado no demuestra que el comportamiento reportado esté corregido.',
		)
		expect(byTitle(facts, 'Incidencia técnica')).toBeDefined()
		expect(
			facts.filter((fact) => fact.id.startsWith('bv:search:')),
		).toHaveLength(3)
	})

	it('never attributes preloaded seed executions to the student', () => {
		const facts = bibliotecaVivaNotificationFacts(
			bvSnapshot({
				state: {
					noticeRead: true,
					seedReady: true,
					executions: [
						execution({
							id: 'BV-015',
							origin: 'seed',
							rows: [loan(1004, 'S102')],
							revisionId: 'R0',
							revisionNumber: 0,
						}),
					],
				},
			}),
			ATTEMPT,
		)
		expect(facts.some((fact) => fact.id.startsWith('bv:search:'))).toBe(false)
		expect(titles(facts)).not.toContain('Préstamos ajenos en el resultado')
	})

	it('keeps old-version results from verifying a newly applied revision', () => {
		const applied = revision(2, 'R2')
		const oldRoutine = execution({ id: 'BV-018', revisionId: 'R1' })
		const oldReport = execution({
			id: 'BV-019',
			title: BV_REPORT_TITLE,
			revisionId: 'R1',
			rows: [],
		})
		const stale = bibliotecaVivaNotificationFacts(
			bvSnapshot({
				state: {
					noticeRead: true,
					appliedRevision: applied,
					executions: [oldRoutine, oldReport],
				},
				work: {
					selectedRoutineExecutionId: oldRoutine.id,
					selectedReportExecutionId: oldReport.id,
				},
			}),
			ATTEMPT,
		)
		expect(titles(stale)).not.toContain('Comportamiento comprobado')
		expect(byTitle(stale, 'Nueva revisión aplicada')).toMatchObject({
			pending: true,
			revision: 'R2',
		})
		const oldFact = stale.find(
			(fact) => fact.id === `bv:search:${oldRoutine.id}`,
		)
		expect(oldFact?.revision).toBe('R1')

		const freshRoutine = execution({ id: 'BV-020', revisionId: 'R2' })
		const freshReport = execution({
			id: 'BV-021',
			title: BV_REPORT_TITLE,
			revisionId: 'R2',
			rows: [],
		})
		const fresh = bibliotecaVivaNotificationFacts(
			bvSnapshot({
				state: {
					noticeRead: true,
					appliedRevision: applied,
					executions: [oldRoutine, oldReport, freshRoutine, freshReport],
				},
				work: {
					selectedRoutineExecutionId: freshRoutine.id,
					selectedReportExecutionId: freshReport.id,
				},
			}),
			ATTEMPT,
		)
		expect(titles(fresh)).toContain('Comportamiento comprobado')
		expect(byTitle(fresh, 'Nueva revisión aplicada')?.pending).toBe(false)
		const oldStillThere = fresh.find(
			(fact) => fact.id === `bv:search:${oldRoutine.id}`,
		)
		expect(oldStillThere?.revision).toBe('R1')
	})

	it('holds technical reception and closure until their confirmations arrive', () => {
		const applied = revision(1, 'R1')
		const pending = bibliotecaVivaNotificationFacts(
			bvSnapshot({
				persistence: bvPersistence({ pendingCheckpoint: 'technical' }),
				state: {
					noticeRead: true,
					appliedRevision: applied,
					artifactSubmitted: true,
				},
				work: {
					decision: 'Una decisión',
					interventionReady: true,
					submittedAt: AT,
				},
			}),
			ATTEMPT,
		)
		expect(titles(pending)).toContain('Confirmación pendiente')
		expect(titles(pending)).not.toContain('Versión técnica recibida')

		const received = bibliotecaVivaNotificationFacts(
			bvSnapshot({
				persistence: bvPersistence({
					receipts: [receipt('diagnosis'), receipt('technical', 2)],
				}),
				state: {
					noticeRead: true,
					appliedRevision: applied,
					artifactSubmitted: true,
				},
				work: { decision: 'Una decisión', interventionReady: true },
			}),
			ATTEMPT,
		)
		expect(byTitle(received, 'Versión técnica recibida')?.tone).toBe(
			'confirmed',
		)

		const report = bibliotecaVivaNotificationFacts(
			bvSnapshot({
				persistence: bvPersistence({
					receipts: [
						receipt('diagnosis'),
						receipt('technical', 2),
						receipt('report', 3),
					],
				}),
				state: {
					noticeRead: true,
					appliedRevision: applied,
					artifactSubmitted: true,
					reportSubmitted: true,
				},
				work: { decision: 'Una decisión', interventionReady: true },
			}),
			ATTEMPT,
		)
		expect(byTitle(report, 'Informe recibido; cierre pendiente')?.pending).toBe(
			true,
		)
		expect(titles(report)).not.toContain('Entrega completa')
	})
})

describe('notification ledger identity', () => {
	const records: NotificationFact[] = [
		{
			id: 'ap:notice',
			order: 10,
			tone: 'pending',
			title: 'Aviso por revisar',
			text: 'Texto',
			occurredAt: null,
			revision: null,
			pending: true,
		},
		{
			id: 'ap:diagnosis-received',
			order: 30,
			tone: 'confirmed',
			title: 'Diagnóstico recibido',
			text: 'Texto',
			occurredAt: AT,
			revision: null,
			pending: false,
		},
	]

	it('does not duplicate records on reload, retry or remount', () => {
		const storage = memory()
		const first = mergeNotificationFacts([], records, {
			now: '2026-12-02T10:00:00.000Z',
			seedAllSeen: true,
		})
		expect(first.changed).toBe(true)
		writeNotificationLedger(storage, 'cybersim:andinapay:1:case', {
			version: 1,
			attemptId: 'ledger-1',
			records: first.records,
		})
		const stored = readNotificationLedger(
			storage,
			'cybersim:andinapay:1:case',
			'ledger-1',
		)
		expect(stored?.records).toHaveLength(2)
		const second = mergeNotificationFacts(stored?.records ?? [], records, {
			now: '2026-12-02T11:00:00.000Z',
			seedAllSeen: false,
		})
		expect(second.changed).toBe(false)
		expect(second.records).toHaveLength(2)
		expect(second.records.map((record) => record.id)).toEqual([
			'ap:notice',
			'ap:diagnosis-received',
		])
		expect(second.records.map((record) => record.status)).toEqual([
			'pending',
			'attended',
		])
	})

	it('keeps the attended state when the same pending state arrives again', () => {
		const first = mergeNotificationFacts([], [records[0]], {
			now: '2026-12-02T10:00:00.000Z',
			seedAllSeen: false,
		})
		const attended = first.records.map((record) => ({
			...record,
			status: 'attended' as const,
			attendedAt: '2026-12-02T10:30:00.000Z',
		}))
		const second = mergeNotificationFacts(attended, [records[0]], {
			now: '2026-12-02T11:00:00.000Z',
			seedAllSeen: false,
		})
		expect(second.changed).toBe(false)
		expect(second.records[0].status).toBe('attended')
		expect(second.records[0].seenAt).toBeNull()
	})

	it('scopes checkpoints and histories to the attempt and raises unseen only for new arrivals', () => {
		const storage = memory()
		const first = mergeNotificationFacts([], records, {
			now: '2026-12-02T10:00:00.000Z',
			seedAllSeen: true,
		})
		writeNotificationLedger(storage, 'case', {
			version: 1,
			attemptId: 'ledger-1',
			records: first.records,
		})
		expect(readNotificationLedger(storage, 'case', 'ledger-2')).toBeNull()

		const arrived = mergeNotificationFacts(
			first.records,
			[
				...records,
				{
					id: 'ap:response-pending',
					order: 31,
					tone: 'pending',
					title: 'Respuesta pendiente',
					text: 'Texto',
					occurredAt: null,
					revision: null,
					pending: true,
				},
			] as NotificationFact[],
			{
				now: '2026-12-02T11:00:00.000Z',
				seedAllSeen: false,
			},
		)
		expect(arrived.changed).toBe(true)
		const unseen = arrived.records.filter((record) => record.seenAt === null)
		expect(unseen.map((record) => record.id)).toEqual(['ap:response-pending'])

		const seen = markNotificationsSeen(
			arrived.records,
			'2026-12-02T12:00:00.000Z',
		)
		expect(seen.changed).toBe(true)
		expect(seen.records.every((record) => record.seenAt !== null)).toBe(true)
		expect(
			markNotificationsSeen(seen.records, '2026-12-02T13:00:00.000Z').changed,
		).toBe(false)
	})

	it('marks a superseded version family as attended without deleting its history', () => {
		const effect = (signature: string): NotificationFact => ({
			id: `ap:effects:${signature}`,
			order: 41,
			tone: 'pending',
			title: 'Efectos por comprobar',
			text: 'Texto',
			occurredAt: null,
			revision: `Configuración ${signature}`,
			pending: true,
		})
		const first = mergeNotificationFacts([], [effect('aaaaaaaa')], {
			now: AT,
			seedAllSeen: true,
			resolvePrefixes: ANDINAPAY_RESOLVED_PREFIXES,
		})
		expect(first.records[0].status).toBe('pending')
		const second = mergeNotificationFacts(first.records, [effect('bbbbbbbb')], {
			now: '2026-12-03T10:00:00.000Z',
			seedAllSeen: false,
			resolvePrefixes: ANDINAPAY_RESOLVED_PREFIXES,
		})
		expect(second.changed).toBe(true)
		expect(second.records.map((record) => record.status)).toEqual([
			'attended',
			'pending',
		])
		expect(second.records.map((record) => record.id)).toEqual([
			'ap:effects:aaaaaaaa',
			'ap:effects:bbbbbbbb',
		])

		const revisionRecord: NotificationRecord[] = mergeNotificationFacts(
			[],
			[
				{
					id: 'bv:new-revision:R2',
					order: 45,
					tone: 'pending',
					title: 'Nueva revisión aplicada',
					text: 'Texto',
					occurredAt: AT,
					revision: 'R2',
					pending: true,
				},
			],
			{ now: AT, seedAllSeen: true },
		).records
		const newer = mergeNotificationFacts(
			revisionRecord,
			[
				{
					id: 'bv:new-revision:R3',
					order: 45,
					tone: 'pending',
					title: 'Nueva revisión aplicada',
					text: 'Texto',
					occurredAt: AT,
					revision: 'R3',
					pending: true,
				},
			],
			{
				now: '2026-12-03T11:00:00.000Z',
				seedAllSeen: false,
				resolvePrefixes: BIBLIOTECAVIVA_RESOLVED_PREFIXES,
			},
		)
		expect(newer.records.map((record) => record.status)).toEqual([
			'attended',
			'pending',
		])
	})

	it('closes a transient confirmation notice without deleting it', () => {
		const pending: NotificationFact = {
			id: 'ap:confirmation-pending',
			order: 58,
			tone: 'pending',
			title: 'Confirmación pendiente',
			text: 'Texto',
			occurredAt: null,
			revision: null,
			pending: true,
		}
		const first = mergeNotificationFacts([], [pending], {
			now: AT,
			seedAllSeen: true,
			resolveIds: ['ap:confirmation-pending'],
		})
		expect(first.records[0].status).toBe('pending')
		const confirmed = mergeNotificationFacts(first.records, [], {
			now: '2026-12-04T10:00:00.000Z',
			seedAllSeen: false,
			resolveIds: ['ap:confirmation-pending'],
		})
		expect(confirmed.changed).toBe(true)
		expect(confirmed.records).toHaveLength(1)
		expect(confirmed.records[0]).toMatchObject({
			id: 'ap:confirmation-pending',
			status: 'attended',
		})
	})

	it('archives the ledger of a previous attempt instead of mixing histories', () => {
		const storage = memory()
		const ledger: NotificationLedger = {
			version: 1,
			attemptId: 'ledger-1',
			records: mergeNotificationFacts([], records, {
				now: AT,
				seedAllSeen: true,
			}).records as readonly NotificationRecord[],
		}
		writeNotificationLedger(storage, 'case', ledger)
		writeNotificationLedger(storage, 'case', {
			...ledger,
			attemptId: 'ledger-2',
		})
		expect(
			storage.values.get('case:notifications:archive:ledger-1'),
		).toBeTruthy()
		expect(readNotificationLedger(storage, 'case', 'ledger-2')?.attemptId).toBe(
			'ledger-2',
		)
	})
})

describe('scope and independence from «Siguiente»', () => {
	it('limits the notification system to the two investigated cases', () => {
		expect(caseNotificationScope('cwe-321-andinapay')).toBe('andinapay')
		expect(caseNotificationScope('cwe-89-bibliotecaviva')).toBe(
			'bibliotecaviva',
		)
		for (const other of [
			'cwe-434-talentoandino',
			'cwe-306-andeanlogix',
			'cwe-502-nubeandina',
			null,
			undefined,
		])
			expect(caseNotificationScope(other)).toBeNull()
	})

	it('derives facts without reading the ECS notification flow', () => {
		const moduleFiles = [
			'andinaPayNotifications.ts',
			'bibliotecaVivaNotifications.ts',
			'ledger.ts',
			'useCaseNotifications.ts',
			'scope.ts',
		]
		const root = new URL(
			'../src/visual/features/case-notifications/',
			import.meta.url,
		)
		for (const file of moduleFiles) {
			const source = readFileSync(new URL(file, root), 'utf8')
			expect(source).not.toMatch(/useECSScene|avanzarEscenario|Siguiente/)
		}
		const facts = andinaPayNotificationFacts(
			apSnapshot({ persistence: apPersistence(), noticeRead: true }),
			ATTEMPT,
		)
		expect(facts.length).toBeGreaterThan(1)
	})
})
