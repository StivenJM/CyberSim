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
	andinaPayNotificationFacts,
} from '../src/visual/features/case-notifications/andinaPayNotifications'
import {
	BIBLIOTECAVIVA_RESOLVED_PREFIXES,
	bibliotecaVivaNotificationFacts,
} from '../src/visual/features/case-notifications/bibliotecaVivaNotifications'
import { isCaseSnapshotBoundToAttempt } from '../src/visual/features/case-notifications/binding'
import { hasExploredCaseResources } from '../src/visual/features/case-notifications/exploration'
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
import { visibleNotificationRecords } from '../src/visual/features/case-notifications/visibility'

const AT = '2026-12-01T15:00:00.000Z'
const ATTEMPT = { attemptId: 'ledger-1' }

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
	persistence = apPersistence(),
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
		persistence,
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
	persistence = bvPersistence(),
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
		persistence,
	}
}

function mergeAp(
	previous: readonly NotificationRecord[],
	snapshot: CaseSnapshot,
	factsOverride?: readonly NotificationFact[],
) {
	return mergeNotificationFacts(
		previous,
		factsOverride ?? andinaPayNotificationFacts(snapshot, ATTEMPT),
		{
			now: AT,
			seedAllSeen: true,
			resolvePrefixes: ANDINAPAY_RESOLVED_PREFIXES,
			resolveIds: [
				'ap:confirmation-pending',
				'ap:notice',
				'ap:initial-explanation',
			],
		},
	).records
}

function mergeBv(
	previous: readonly NotificationRecord[],
	snapshot: BibliotecaVivaSnapshot,
	factsOverride?: readonly NotificationFact[],
) {
	return mergeNotificationFacts(
		previous,
		factsOverride ?? bibliotecaVivaNotificationFacts(snapshot, ATTEMPT),
		{
			now: AT,
			seedAllSeen: true,
			resolvePrefixes: BIBLIOTECAVIVA_RESOLVED_PREFIXES,
			resolveIds: [
				'bv:confirmation-pending',
				'bv:notice',
				'bv:initial-explanation',
			],
		},
	).records
}

function visible(records: readonly NotificationRecord[]): readonly string[] {
	return visibleNotificationRecords(records).map((record) => record.title)
}

function byTitle(
	records: readonly NotificationRecord[],
	title: string,
): NotificationRecord | undefined {
	return records.find((record) => record.title === title)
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

describe('AndinaPay natural messages', () => {
	it('starts with the notice, acknowledges the mail, then orients to the materials before asking for an explanation', () => {
		let records = mergeAp([], apSnapshot())
		expect(
			visibleNotificationRecords(records).map((record) => record.text),
		).toEqual([
			'Soporte nos reenvió un aviso sobre una posible exposición de datos de clientes. Revisa el mensaje que dejaron en Correo, en el PC Analista.',
		])

		records = mergeAp(records, apSnapshot({ noticeRead: true }))
		expect(visible(records)).toEqual([
			'Aviso de Soporte',
			'Aviso consultado',
			'Materiales del caso',
		])
		expect(byTitle(records, 'Aviso consultado')).toMatchObject({
			tone: 'confirmed',
			text: 'Veo que ya consultaste el aviso de Soporte. Tenemos un reporte que investigar, pero todavía necesitamos comprobar qué ocurrió.',
		})
		expect(byTitle(records, 'Materiales del caso')?.text).toContain(
			'Variables de entorno de los servicios y en Despliegue acceso a los servicios en línea',
		)
		expect(byTitle(records, 'Materiales del caso')?.text).not.toContain(
			'Banco criptográfico',
		)

		const beforeExploration = visibleNotificationRecords(records).map(
			(record) => record.title,
		)
		expect(beforeExploration).not.toContain('Explicación inicial')

		records = mergeAp(
			records,
			apSnapshot({ noticeRead: true, work: { briefingAcknowledged: true } }),
		)
		expect(visible(records)).toContain('Explicación inicial')
		expect(byTitle(records, 'Explicación inicial')?.text).toContain(
			'déjala registrada',
		)
		expect(byTitle(records, 'Explicación inicial')?.text).not.toMatch(
			/Partida|fase|expediente/i,
		)
	})

	it('walks the nominal flow in order with the confirmation before the next request', () => {
		let records = mergeAp([], apSnapshot({ noticeRead: true }))
		const persistence = apPersistence({
			receipts: [receipt('diagnosis')],
		})
		records = mergeAp(
			records,
			apSnapshot({
				noticeRead: true,
				persistence,
				state: { sealedDiagnosis: 'Una hipótesis inicial' },
			}),
		)
		expect(visible(records)).toEqual([
			'Aviso consultado',
			'Materiales del caso',
			'Explicación registrada',
			'Intervención',
		])

		records = mergeAp(
			records,
			apSnapshot({
				noticeRead: true,
				persistence,
				state: { sealedDiagnosis: 'Una hipótesis inicial' },
				work: {
					decision: 'Conservaré las operaciones legítimas.',
					interventionReady: true,
				},
			}),
		)
		expect(visible(records)).toEqual([
			'Aviso consultado',
			'Materiales del caso',
			'Explicación registrada',
			'Intervención',
			'Decisión guardada',
			'Configuración guardada',
			'Comprobaciones',
		])
		expect(byTitle(records, 'Decisión guardada')?.text).toContain(
			'La configuración guardada y la aplicación efectiva en el servicio se informan por separado',
		)

		const technicalPersistence = apPersistence({
			receipts: [receipt('diagnosis'), receipt('technical', 2)],
		})
		records = mergeAp(
			records,
			apSnapshot({
				noticeRead: true,
				persistence: technicalPersistence,
				state: {
					sealedDiagnosis: 'Una hipótesis inicial',
					artifactSubmitted: true,
				},
				work: {
					decision: 'Conservaré las operaciones legítimas.',
					interventionReady: true,
				},
			}),
		)
		expect(visible(records)).toEqual([
			'Aviso consultado',
			'Materiales del caso',
			'Explicación registrada',
			'Intervención',
			'Decisión guardada',
			'Configuración guardada',
			'Comprobaciones',
			'Versión técnica recibida',
			'Informe final',
		])

		const finalReceipt = { id: 'delivery-1', contentHash: 'sha256:final' }
		records = mergeAp(
			records,
			apSnapshot({
				noticeRead: true,
				persistence: apPersistence({
					receipts: [
						receipt('diagnosis'),
						receipt('technical', 2),
						receipt('report', 3),
					],
					finalReceipt,
				}),
				state: {
					sealedDiagnosis: 'Una hipótesis inicial',
					artifactSubmitted: true,
					reportSubmitted: true,
				},
				work: {
					decision: 'Conservaré las operaciones legítimas.',
					interventionReady: true,
					reportDraft: 'Informe final',
				},
			}),
		)
		expect(visible(records)).toEqual([
			'Aviso consultado',
			'Materiales del caso',
			'Explicación registrada',
			'Intervención',
			'Decisión guardada',
			'Configuración guardada',
			'Comprobaciones',
			'Versión técnica recibida',
			'Informe final',
			'Cierre pendiente',
			'Entrega confirmada',
		])
		expect(byTitle(records, 'Entrega confirmada')?.text).toBe(
			'Tu trabajo quedó registrado con su explicación, configuración, resultados y ayudas. La valoración académica queda pendiente de revisión docente.',
		)
	})

	it('never turns opening files, selecting controls or saving notes into an observed fact', () => {
		const facts = andinaPayNotificationFacts(
			apSnapshot({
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
			title: 'Aviso de Soporte',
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
					noticeRead: true,
					persistence,
					state: { sealedDiagnosis: diagnosis },
				}),
				ATTEMPT,
			)
			const received = facts.find(
				(fact) => fact.title === 'Explicación registrada',
			)
			expect(received).toMatchObject({
				tone: 'confirmed',
				text: 'Tu explicación inicial quedó registrada. La revisaremos junto con las pruebas que hagas.',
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
			apSnapshot({
				noticeRead: true,
				work: { testHistory: [check] },
				state: checkedConfig,
			}),
			ATTEMPT,
		)
		expect(unchanged.map((fact) => fact.title)).not.toContain(
			'Configuración modificada',
		)

		const changed = andinaPayNotificationFacts(
			apSnapshot({
				noticeRead: true,
				work: { testHistory: [check] },
				state: changedConfig,
			}),
			ATTEMPT,
		)
		const changedNotice = changed.find(
			(fact) => fact.title === 'Configuración modificada',
		)
		expect(changedNotice?.pending).toBe(true)
		expect(changedNotice?.text).toBe(
			'Cambiaste la configuración después de las comprobaciones anteriores. Aquellos resultados corresponden a la versión previa.',
		)
		const testFact = changed.find((fact) => fact.id.startsWith('ap:test:'))
		expect(testFact?.text).toContain('En la configuración anterior')

		const rerun = andinaPayNotificationFacts(
			apSnapshot({
				noticeRead: true,
				work: {
					testHistory: [
						check,
						{
							checkId: 'B1',
							expected: 'Una lectura correcta',
							passed: true,
							revision: 4,
							at: AT,
							state: changedConfig,
						},
					],
				},
				state: { ...changedConfig, checks: [{ checkId: 'B1', passed: true }] },
			}),
			ATTEMPT,
		)
		expect(
			rerun.find((fact) => fact.title === 'Configuración modificada')?.pending,
		).toBe(false)
	})

	it('waits for the technical receipt and the final closure before confirming them', () => {
		const pending = andinaPayNotificationFacts(
			apSnapshot({
				noticeRead: true,
				persistence: apPersistence({ pendingCheckpoint: 'technical' }),
				state: { sealedDiagnosis: 'Hipótesis', artifactSubmitted: true },
				work: {
					decision: 'Una decisión',
					interventionReady: true,
					submittedAt: AT,
				},
			}),
			ATTEMPT,
		)
		expect(pending.map((fact) => fact.title)).toContain(
			'Confirmación pendiente',
		)
		expect(pending.map((fact) => fact.title)).not.toContain(
			'Versión técnica recibida',
		)

		const received = andinaPayNotificationFacts(
			apSnapshot({
				noticeRead: true,
				persistence: apPersistence({
					receipts: [receipt('diagnosis'), receipt('technical', 2)],
				}),
				state: { sealedDiagnosis: 'Hipótesis', artifactSubmitted: true },
				work: {
					decision: 'Una decisión',
					interventionReady: true,
					submittedAt: AT,
				},
			}),
			ATTEMPT,
		)
		expect(
			received.find((fact) => fact.title === 'Versión técnica recibida')?.tone,
		).toBe('confirmed')

		const reportOnly = andinaPayNotificationFacts(
			apSnapshot({
				noticeRead: true,
				persistence: apPersistence({
					receipts: [
						receipt('diagnosis'),
						receipt('technical', 2),
						receipt('report', 3),
					],
				}),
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
			reportOnly.find((fact) => fact.title === 'Cierre pendiente'),
		).toMatchObject({
			pending: true,
			text: 'Tu entrega quedó registrada. Todavía falta confirmar el cierre global de la actividad.',
		})
		expect(reportOnly.map((fact) => fact.title)).not.toContain(
			'Entrega completa',
		)
	})

	it('describes an incomplete delivery as received without claiming resolution', () => {
		const facts = andinaPayNotificationFacts(
			apSnapshot({
				noticeRead: true,
				persistence: apPersistence({
					receipts: [receipt('diagnosis'), receipt('technical', 2)],
				}),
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
		expect(
			facts.find((fact) => fact.title === 'Versión técnica recibida'),
		).toMatchObject({
			tone: 'confirmed',
			text: 'Recibimos tu versión técnica con la configuración, las pruebas y tu interpretación.',
		})
		expect(
			facts.find(
				(fact) => fact.title === 'Copia actual legible con la clave anterior',
			)?.tone,
		).toBe('pending')
		expect(
			facts.some((fact) => /resuelto|protegido|correcto/i.test(fact.text)),
		).toBe(false)
	})
})

describe('BibliotecaViva natural messages', () => {
	it('starts with the report, acknowledges the mail, then orients to the materials before asking for an explanation', () => {
		let records = mergeBv([], bvSnapshot())
		expect(visible(records)).toEqual(['Reporte de la biblioteca'])
		expect(byTitle(records, 'Reporte de la biblioteca')?.text).toBe(
			'La bibliotecaria nos dejó un reporte sobre resultados inesperados en el historial de préstamos. Revisa el mensaje en Correo, en el PC de BibliotecaViva.',
		)

		records = mergeBv(records, bvSnapshot({ state: { noticeRead: true } }))
		expect(visible(records)).toEqual([
			'Reporte de la biblioteca',
			'Reporte consultado',
			'Materiales del caso',
		])
		expect(byTitle(records, 'Reporte consultado')?.text).toContain(
			'Veo que ya revisaste el reporte de la biblioteca',
		)
		expect(visible(records)).not.toContain('Explicación inicial')

		records = mergeBv(
			records,
			bvSnapshot({
				state: { noticeRead: true },
				work: { briefingAcknowledged: true },
			}),
		)
		expect(visible(records)).toContain('Explicación inicial')
		expect(byTitle(records, 'Explicación inicial')?.text).not.toMatch(
			/Partida|fase|expediente|inyección|concatenación|parametrizada/i,
		)
	})

	it('walks the nominal flow and only confirms behaviour from the applied revision', () => {
		const applied = revision(1, 'R1')
		const routine = execution({ id: 'BV-018', revisionId: 'R1' })
		const reported = execution({
			id: 'BV-019',
			title: BV_REPORT_TITLE,
			revisionId: 'R1',
			rows: [],
		})
		let records = mergeBv([], bvSnapshot({ state: { noticeRead: true } }))

		const persistence = bvPersistence({ receipts: [receipt('diagnosis')] })
		records = mergeBv(
			records,
			bvSnapshot({
				persistence,
				state: { noticeRead: true, sealedDiagnosis: 'Diagnóstico inicial' },
			}),
		)
		expect(visible(records)).toEqual([
			'Reporte consultado',
			'Materiales del caso',
			'Explicación registrada',
			'Intervención',
		])

		records = mergeBv(
			records,
			bvSnapshot({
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
			}),
		)
		expect(visible(records)).toEqual([
			'Reporte consultado',
			'Materiales del caso',
			'Explicación registrada',
			'Intervención',
			'Intervención preparada',
			'Comprobaciones',
			'Búsqueda sin préstamos ajenos',
			'Búsqueda sin resultados',
			'Comportamiento comprobado',
		])

		const technicalPersistence = bvPersistence({
			receipts: [receipt('diagnosis'), receipt('technical', 2)],
		})
		records = mergeBv(
			records,
			bvSnapshot({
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
			}),
		)
		expect(visible(records)).toContain('Versión técnica recibida')
		expect(visible(records)).toContain('Informe final')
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
				work: { decision: 'Una decisión', interventionReady: false },
			}),
			ATTEMPT,
		)
		expect(facts.map((fact) => fact.title)).not.toContain(
			'Intervención preparada',
		)
		expect(facts.map((fact) => fact.title)).not.toContain(
			'Comportamiento comprobado',
		)
		expect(facts.find((fact) => fact.title === 'Intervención')?.pending).toBe(
			true,
		)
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
		expect(facts.map((fact) => fact.title)).not.toContain(
			'Comportamiento comprobado',
		)
		expect(
			facts.find((fact) => fact.title === 'Búsqueda sin resultados')?.text,
		).toContain('no confirma por sí solo')
		expect(
			facts.find((fact) => fact.title === 'Búsqueda con error')?.text,
		).toBe(
			'La búsqueda no pudo completarse. Este resultado no demuestra que el comportamiento reportado esté corregido.',
		)
		expect(
			facts.find((fact) => fact.title === 'Incidencia técnica'),
		).toBeDefined()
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
		expect(facts.map((fact) => fact.title)).not.toContain(
			'Préstamos ajenos en el resultado',
		)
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
		expect(stale.map((fact) => fact.title)).not.toContain(
			'Comportamiento comprobado',
		)
		expect(
			stale.find((fact) => fact.title === 'Revisión nueva aplicada'),
		).toMatchObject({
			pending: true,
			revision: 'R2',
		})
		expect(
			stale.find((fact) => fact.id === `bv:search:${oldRoutine.id}`)?.text,
		).toContain('En la revisión anterior')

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
		expect(fresh.map((fact) => fact.title)).toContain(
			'Comportamiento comprobado',
		)
		expect(
			fresh.find((fact) => fact.title === 'Revisión nueva aplicada')?.pending,
		).toBe(false)
		expect(
			fresh.find((fact) => fact.id === `bv:search:${oldRoutine.id}`)?.text,
		).toContain('En la revisión anterior')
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
		expect(pending.map((fact) => fact.title)).toContain(
			'Confirmación pendiente',
		)
		expect(pending.map((fact) => fact.title)).not.toContain(
			'Versión técnica recibida',
		)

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
		expect(
			received.find((fact) => fact.title === 'Versión técnica recibida')?.tone,
		).toBe('confirmed')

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
		expect(
			report.find((fact) => fact.title === 'Cierre pendiente')?.pending,
		).toBe(true)
		expect(report.map((fact) => fact.title)).not.toContain('Entrega completa')
	})
})

describe('feed presentation', () => {
	it('keeps observed facts and the current responsibility without administrative labels', () => {
		const records = mergeAp([], apSnapshot({ noticeRead: true }))
		const shown = visibleNotificationRecords(records)
		expect(shown.map((record) => record.title)).toEqual([
			'Aviso consultado',
			'Materiales del caso',
		])
		expect(
			shown.every((record) => record.status !== 'pending' || record.pending),
		).toBe(true)
		expect(
			shown.some((record) =>
				/atendido|pendiente|confirmado/i.test(record.title),
			),
		).toBe(false)
	})
})

describe('exploration gate and attempt binding', () => {
	it('asks for the initial explanation only after a case resource was opened', () => {
		const toolEvent = (type: string, toolId: string) => ({
			type,
			payload: { toolId },
		})
		expect(
			hasExploredCaseResources(
				[toolEvent('tool.opened', 'andinapayExpediente')],
				'andinapay',
			),
		).toBe(true)
		expect(
			hasExploredCaseResources(
				[toolEvent('tool.activated', 'andinapayRepositorio')],
				'andinapay',
			),
		).toBe(true)
		expect(
			hasExploredCaseResources(
				[toolEvent('tool.opened', 'andinapayCorreo')],
				'andinapay',
			),
		).toBe(false)
		expect(
			hasExploredCaseResources(
				[toolEvent('tool.opened', 'bibliotecavivaPortal')],
				'bibliotecaviva',
			),
		).toBe(true)
		expect(
			hasExploredCaseResources(
				[toolEvent('tool.opened', 'andinapayBanco')],
				'bibliotecaviva',
			),
		).toBe(false)

		const briefing = apSnapshot({
			noticeRead: true,
			work: { briefingAcknowledged: true },
		})
		const withoutExploration = andinaPayNotificationFacts(briefing, {
			...ATTEMPT,
			explored: false,
		})
		expect(withoutExploration.map((fact) => fact.title)).not.toContain(
			'Explicación inicial',
		)
		const withExploration = andinaPayNotificationFacts(briefing, {
			...ATTEMPT,
			explored: true,
		})
		expect(withExploration.map((fact) => fact.title)).toContain(
			'Explicación inicial',
		)
	})

	it('only derives messages when the case snapshot belongs to the current attempt', () => {
		const snapshot = apSnapshot({
			persistence: apPersistence({ activityAttemptId: 'activity-1' }),
		})
		expect(isCaseSnapshotBoundToAttempt(snapshot, 'activity-1')).toBe(true)
		expect(isCaseSnapshotBoundToAttempt(snapshot, 'activity-2')).toBe(false)
		expect(isCaseSnapshotBoundToAttempt(snapshot, null)).toBe(false)
		expect(
			isCaseSnapshotBoundToAttempt(
				{ ...snapshot, persistence: undefined },
				'activity-1',
			),
		).toBe(true)
	})

	it('rebuilds a version 1 ledger instead of showing the old administrative feed', () => {
		const storage = memory()
		storage.setItem(
			'case:notifications',
			JSON.stringify({
				version: 1,
				attemptId: 'ledger-1',
				records: [
					{
						id: 'ap:notice',
						order: 10,
						tone: 'pending',
						title: 'Aviso por revisar',
						text: 'Texto antiguo',
						occurredAt: null,
						revision: null,
						pending: true,
						status: 'attended',
						recordedAt: AT,
						seenAt: AT,
						attendedAt: AT,
					},
				],
			}),
		)
		expect(readNotificationLedger(storage, 'case', 'ledger-1')).toBeNull()
	})

	it('does not duplicate records on reload, retry or remount', () => {
		const storage = memory()
		const records = mergeAp([], apSnapshot({ noticeRead: true }))
		writeNotificationLedger(storage, 'case', {
			version: 2,
			attemptId: 'ledger-1',
			records,
		})
		const stored = readNotificationLedger(storage, 'case', 'ledger-1')
		expect(stored?.records).toHaveLength(records.length)
		const merged = mergeNotificationFacts(
			stored?.records ?? [],
			andinaPayNotificationFacts(apSnapshot({ noticeRead: true }), ATTEMPT),
			{
				now: '2026-12-02T10:00:00.000Z',
				seedAllSeen: false,
				resolvePrefixes: ANDINAPAY_RESOLVED_PREFIXES,
			},
		)
		expect(merged.changed).toBe(false)
		expect(merged.records).toHaveLength(records.length)
	})

	it('keeps the attended state when the same pending state arrives again', () => {
		const fact: NotificationFact = {
			id: 'ap:notice',
			order: 10,
			tone: 'pending',
			title: 'Aviso de Soporte',
			text: 'Texto',
			occurredAt: null,
			revision: null,
			pending: true,
		}
		const first = mergeNotificationFacts([], [fact], {
			now: AT,
			seedAllSeen: false,
		})
		const attended = first.records.map((record) => ({
			...record,
			status: 'attended' as const,
			attendedAt: AT,
		}))
		const second = mergeNotificationFacts(attended, [fact], {
			now: '2026-12-02T11:00:00.000Z',
			seedAllSeen: false,
		})
		expect(second.changed).toBe(false)
		expect(second.records[0].status).toBe('attended')
	})

	it('scopes checkpoints and histories to the attempt and raises unseen only for new arrivals', () => {
		const storage = memory()
		const records = mergeAp([], apSnapshot({ noticeRead: true }))
		writeNotificationLedger(storage, 'case', {
			version: 2,
			attemptId: 'ledger-1',
			records,
		})
		expect(readNotificationLedger(storage, 'case', 'ledger-2')).toBeNull()

		const arrived = mergeNotificationFacts(
			records,
			[
				...andinaPayNotificationFacts(
					apSnapshot({ noticeRead: true }),
					ATTEMPT,
				),
				{
					id: 'ap:initial-explanation',
					order: 35,
					tone: 'pending',
					title: 'Explicación inicial',
					text: 'Texto',
					occurredAt: null,
					revision: null,
					pending: true,
				},
			],
			{ now: '2026-12-02T11:00:00.000Z', seedAllSeen: false },
		)
		expect(arrived.changed).toBe(true)
		const unseen = arrived.records.filter((record) => record.seenAt === null)
		expect(unseen.map((record) => record.id)).toEqual([
			'ap:initial-explanation',
		])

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

	it('archives the ledger of a previous attempt instead of mixing histories', () => {
		const storage = memory()
		const ledger: NotificationLedger = {
			version: 2,
			attemptId: 'ledger-1',
			records: mergeAp([], apSnapshot({ noticeRead: true })),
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
	it('limits the notification system to the investigated cases that adopted it', () => {
		expect(caseNotificationScope('cwe-321-andinapay')).toBe('andinapay')
		expect(caseNotificationScope('cwe-89-bibliotecaviva')).toBe(
			'bibliotecaviva',
		)
		expect(caseNotificationScope('cwe-434-talentoandino')).toBe('talentoandino')
		expect(caseNotificationScope('cwe-306-andeanlogix')).toBe('andeanlogix')
		expect(caseNotificationScope('cwe-502-nubeandina')).toBe('nubeandina')
		for (const other of [null, undefined])
			expect(caseNotificationScope(other)).toBeNull()
	})

	it('derives facts without reading the ECS notification flow', () => {
		const moduleFiles = [
			'andinaPayNotifications.ts',
			'bibliotecaVivaNotifications.ts',
			'talentoAndinoNotifications.ts',
			'andeanLogixNotifications.ts',
			'nubeAndinaNotifications.ts',
			'ledger.ts',
			'visibility.ts',
			'binding.ts',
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
			apSnapshot({ noticeRead: true }),
			ATTEMPT,
		)
		expect(facts.length).toBeGreaterThan(1)
	})
})
