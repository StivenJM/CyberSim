import { readFileSync } from 'node:fs'
import {
	type AndinaPayCaseWork,
	type AndinaPayState,
	BV_INITIAL_CONFIG,
	type BvExecution,
	type BvLoanRow,
	type BvReview,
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
	BIBLIOTECAVIVA_MILESTONE_IDS,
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

		const beforeNote = visibleNotificationRecords(records).map(
			(record) => record.title,
		)
		expect(beforeNote).not.toContain('Explicación inicial')

		const briefing = apSnapshot({
			noticeRead: true,
			work: { briefingAcknowledged: true },
		})
		records = mergeAp(records, briefing)
		expect(visible(records)).not.toContain('Explicación inicial')

		records = mergeAp(
			records,
			briefing,
			andinaPayNotificationFacts(briefing, { ...ATTEMPT, hasNotes: true }),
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
			'Comprobaciones',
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
			'Comprobaciones',
		])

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

	it('emits diagnosis, intervention and checks guidance from the saved diagnosis draft in the current flow', () => {
		const facts = andinaPayNotificationFacts(
			apSnapshot({
				noticeRead: true,
				work: {
					briefingAcknowledged: true,
					diagnosisDraft: 'Una hipótesis inicial guardada como borrador.',
				},
			}),
			{ attemptId: ATTEMPT.attemptId, hasNotes: true },
		)
		expect(facts.map((fact) => fact.title)).toEqual(
			expect.arrayContaining([
				'Explicación inicial',
				'Explicación registrada',
				'Intervención',
				'Comprobaciones',
			]),
		)
	})

	it('does not emit decision or service configuration notices when saving intervention notes', () => {
		const persistence = apPersistence({ receipts: [receipt('diagnosis')] })
		const base = apSnapshot({
			noticeRead: true,
			persistence,
			state: { sealedDiagnosis: 'Una hipótesis inicial' },
		})
		const before = andinaPayNotificationFacts(base, ATTEMPT)
		const savedNote = andinaPayNotificationFacts(
			apSnapshot({
				noticeRead: true,
				persistence,
				state: { sealedDiagnosis: 'Una hipótesis inicial' },
				work: {
					decision: 'Conservaré las operaciones legítimas.',
					interventionReady: true,
				},
			}),
			ATTEMPT,
		)
		const titles = savedNote.map((fact) => fact.title)
		expect(titles).not.toContain('Decisión guardada')
		expect(titles).not.toContain('Configuración guardada')
		expect(titles).not.toContain('Configuración aplicada en el servicio')
		expect(titles).not.toContain('Configuración pendiente en el servicio')
		expect(savedNote.map((fact) => fact.id)).toEqual(
			before.map((fact) => fact.id),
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
	it('emits only the initial notice and its read confirmation', () => {
		let records = mergeBv([], bvSnapshot())
		expect(visible(records)).toEqual(['Nuevo mensaje de la biblioteca'])
		expect(byTitle(records, 'Nuevo mensaje de la biblioteca')?.text).toBe(
			'Hay un aviso sobre el historial de préstamos. Puedes leerlo en Correo, en el PC de BibliotecaViva.',
		)

		records = mergeBv(records, bvSnapshot({ state: { noticeRead: true } }))
		expect(visible(records)).toEqual([
			'Nuevo mensaje de la biblioteca',
			'Aviso consultado',
		])
		expect(byTitle(records, 'Aviso consultado')).toMatchObject({
			tone: 'confirmed',
			text: 'Ya consultaste el aviso de la biblioteca.',
		})

		const facts = bibliotecaVivaNotificationFacts(
			bvSnapshot({
				state: {
					noticeRead: true,
					appliedRevision: revision(1, 'R1'),
					executions: [execution({ id: 'BV-018', revisionId: 'R1' })],
					seedReady: true,
					reportSubmitted: true,
				},
				work: {
					decision: 'Una decisión.',
					briefingAcknowledged: true,
					interventionReady: true,
				},
			}),
			{ attemptId: 'attempt-1', explored: true },
		)
		expect(facts.map((fact) => fact.title)).toEqual([
			'Aviso consultado',
			'Cambio aplicado',
		])
		expect(facts.some((fact) => fact.id.startsWith('bv:search:'))).toBe(false)
	})

	it('confirms the four persisted milestones with exact texts and independent evidence', () => {
		const conditions = [
			{
				conditionId: 'saved_version' as const,
				status: 'not_met' as const,
				summary: 'Hay un cambio guardado que el portal todavía no usa.',
			},
		]
		const review: BvReview = {
			reviewId: 'review-1',
			at: AT,
			verifierVersion: 'bibliotecaviva-review-2',
			dataVersion: 'bibliotecaviva-simple-fixtures-1',
			appliedRevisionId: 'R1',
			appliedRevisionNumber: 1,
			savedRevisionId: null,
			configurationSignature: 'signature',
			conditions,
			incidents: [],
			revision: 1,
		}
		const snapshot = bvSnapshot({
			state: {
				noticeRead: false,
				appliedRevision: revision(1, 'R1'),
				reviews: [review],
				reportSubmitted: true,
			},
			work: { diagnosisDraft: 'La consulta concatena el título.' },
			persistence: bvPersistence({
				receipts: [receipt('report', 4)],
				finalReceipt: { id: 'delivery-1', contentHash: 'sha256:x' },
			}),
		})

		const facts = bibliotecaVivaNotificationFacts(snapshot, ATTEMPT)
		expect(facts.map((fact) => fact.id)).toEqual([
			'bv:notice',
			'bv:diagnosis-saved',
			'bv:change-applied',
			'bv:review-registered',
			'bv:delivery-received',
		])
		expect(facts.map((fact) => fact.title)).toEqual([
			'Nuevo mensaje de la biblioteca',
			'Diagnóstico guardado',
			'Cambio aplicado',
			'Comprobación registrada',
			'Entrega recibida',
		])
		expect(
			facts.find((fact) => fact.id === 'bv:diagnosis-saved'),
		).toMatchObject({
			tone: 'confirmed',
			text: 'Tu explicación quedó guardada en Partida. Puedes actualizarla mientras el intento siga abierto.',
		})
		expect(facts.find((fact) => fact.id === 'bv:change-applied')).toMatchObject(
			{
				tone: 'confirmed',
				text: 'El servicio web de BibliotecaViva ya usa el cambio que guardaste en Visual Studio Code.',
			},
		)
		expect(
			facts.find((fact) => fact.id === 'bv:review-registered'),
		).toMatchObject({
			tone: 'confirmed',
			text: 'Veo que acabas de realizar una comprobación. Revisa que todo esté bien.',
		})
		expect(
			facts.find((fact) => fact.id === 'bv:delivery-received'),
		).toMatchObject({
			tone: 'confirmed',
			text: 'Recibimos tu informe y el trabajo que presentaste.',
		})

		const first = mergeBv([], snapshot)
		expect(visible(first)).toEqual([
			'Nuevo mensaje de la biblioteca',
			'Diagnóstico guardado',
			'Cambio aplicado',
			'Comprobación registrada',
			'Entrega recibida',
		])
		expect(mergeBv(first, snapshot)).toEqual(first)
		for (const id of BIBLIOTECAVIVA_MILESTONE_IDS) {
			expect(
				BIBLIOTECAVIVA_RESOLVED_PREFIXES.some((prefix) =>
					id.startsWith(prefix),
				),
			).toBe(false)
		}
	})

	it('omits each confirmation until its own persisted evidence exists', () => {
		const ids = (snapshot: BibliotecaVivaSnapshot) =>
			bibliotecaVivaNotificationFacts(snapshot, ATTEMPT).map((fact) => fact.id)

		expect(ids(bvSnapshot({ state: { noticeRead: true } }))).toEqual([
			'bv:mail-read',
		])
		expect(
			ids(
				bvSnapshot({
					state: { noticeRead: true },
					work: { diagnosisDraft: '   ' },
				}),
			),
		).not.toContain('bv:diagnosis-saved')
		expect(
			ids({
				...bvSnapshot({
					state: { noticeRead: true },
					work: { diagnosisDraft: 'Diagnóstico.' },
				}),
				storageError: 'No se pudo guardar tu trabajo en este equipo.',
			}),
		).not.toContain('bv:diagnosis-saved')
		expect(
			ids(
				bvSnapshot({
					state: { noticeRead: true },
					work: { diagnosisDraft: 'Diagnóstico.' },
					persistence: bvPersistence({ status: 'pending' }),
				}),
			),
		).not.toContain('bv:diagnosis-saved')
		expect(
			ids(
				bvSnapshot({
					state: {
						noticeRead: true,
						appliedRevision: revision(1, 'R1'),
					},
				}),
			),
		).toContain('bv:change-applied')

		const incidentReview: BvReview = {
			reviewId: 'review-1',
			at: AT,
			verifierVersion: 'bibliotecaviva-review-2',
			dataVersion: 'bibliotecaviva-simple-fixtures-1',
			appliedRevisionId: 'R0',
			appliedRevisionNumber: 0,
			savedRevisionId: null,
			configurationSignature: 'signature',
			conditions: [],
			incidents: [
				{
					conditionId: 'privacy',
					source: 'client',
					detail: 'Fallo del simulador.',
				},
			],
			revision: 1,
		}
		expect(
			ids(
				bvSnapshot({
					state: { noticeRead: true, reviews: [incidentReview] },
				}),
			),
		).not.toContain('bv:review-registered')

		const reportReceipt = receipt('report', 4)
		expect(
			ids(
				bvSnapshot({
					state: { noticeRead: true, reportSubmitted: true },
					persistence: bvPersistence({
						receipts: [reportReceipt],
						finalReceipt: null,
					}),
				}),
			),
		).not.toContain('bv:delivery-received')
		expect(
			ids(
				bvSnapshot({
					state: { noticeRead: true, reportSubmitted: true },
					persistence: bvPersistence({
						receipts: [],
						finalReceipt: { id: 'delivery-1', contentHash: 'sha256:x' },
					}),
				}),
			),
		).not.toContain('bv:delivery-received')
		expect(
			ids(
				bvSnapshot({
					state: { noticeRead: true, reportSubmitted: true },
					persistence: bvPersistence({
						receipts: [reportReceipt],
						finalReceipt: { id: 'delivery-1', contentHash: 'sha256:x' },
					}),
				}),
			),
		).toContain('bv:delivery-received')
	})

	it('does not repeat an emitted notice when text or reload changes', () => {
		const first = mergeBv([], bvSnapshot())
		const reloaded = mergeBv(first, bvSnapshot())
		expect(reloaded).toEqual(first)
		const changedText = mergeBv(reloaded, bvSnapshot(), [
			{
				id: 'bv:notice',
				order: 10,
				tone: 'pending',
				title: 'Nuevo mensaje de la biblioteca',
				text: 'Texto nuevo del aviso.',
				occurredAt: null,
				revision: null,
				pending: true,
			},
		])
		expect(changedText.map((record) => record.id)).toEqual(['bv:notice'])
		expect(changedText[0]?.recordedAt).toBe(first[0]?.recordedAt)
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
	it('keeps case exploration detection and asks for the initial explanation only after the first note', () => {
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
		expect(
			hasExploredCaseResources(
				[toolEvent('tool.opened', 'talentoandinoAdministracion')],
				'talentoandino',
			),
		).toBe(true)

		const briefing = apSnapshot({
			noticeRead: true,
			work: { briefingAcknowledged: true },
		})
		const withoutNote = andinaPayNotificationFacts(briefing, {
			...ATTEMPT,
			explored: true,
			hasNotes: false,
		})
		expect(withoutNote.map((fact) => fact.title)).not.toContain(
			'Explicación inicial',
		)
		const withNote = andinaPayNotificationFacts(briefing, {
			...ATTEMPT,
			hasNotes: true,
		})
		expect(withNote.map((fact) => fact.title)).toContain('Explicación inicial')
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
