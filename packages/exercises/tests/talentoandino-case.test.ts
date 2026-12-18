import { describe, expect, it } from 'vitest'

import {
	applyTalentoAndino,
	createTalentoAndinoCaseState,
	emptyTalentoAndinoCaseWork,
	evaluateTalentoAndinoReview,
	isTaReviewCurrent,
	prepareTalentoAndinoSnapshot,
	runTalentoAndinoUpload,
	TA_FIXTURES_VERSION,
	TA_FLOW_VERSION,
	TA_INITIAL_REVISION,
	TA_LEGACY_INITIAL_REVISION,
	TA_POLICY_INITIAL,
	TA_REVIEW_CONDITIONS,
	TA_REVIEW_INCIDENT_SUMMARY,
	TA_REVIEW_VERSION,
	TA_VERIFIER_VERSION,
	TA_VERSIONS,
	type TaExecution,
	type TaInventoryAction,
	type TalentoAndinoCaseSnapshot,
	type TaPolicy,
	type TaReview,
	type TaRevision,
	talentoAndinoStudentTests,
	taReviewConfigurationSignature,
	taRevisionLabel,
} from '../src/index.js'

const REFERENCE: TaPolicy = {
	validation: 'V2',
	size: 'L1',
	name: 'N1',
	storage: 'S1',
	delivery: 'D1',
	publication: 'P1',
}

const REFERENCE_INVENTORY: readonly TaInventoryAction[] = [
	'quarantine:LG02',
	'quarantine:LG03',
	'migrate:LG01',
]

function revision(
	policy: TaPolicy = REFERENCE,
	inventory: readonly TaInventoryAction[] = REFERENCE_INVENTORY,
	id = 'R1',
): TaRevision {
	return {
		id,
		number: Number(id.slice(1)),
		policy,
		inventory,
		label: 'Revisión de prueba',
		savedAt: '2026-12-10T12:00:00.000Z',
		appliedAt: '2026-12-10T12:01:00.000Z',
	}
}

function uploadExecution(
	revisionValue: TaRevision,
	fixtureId = 'T01',
): TaExecution {
	const observed = runTalentoAndinoUpload({
		revision: revisionValue,
		fixtureId,
		origin: 'direct',
	})
	return {
		id: 'TA-TEST-001',
		at: '2026-12-10T12:02:00.000Z',
		origin: 'student',
		operation: 'upload_direct',
		fixtureId,
		field: 'cv',
		actor: 'candidato-1',
		channel: null,
		revisionId: revisionValue.id,
		revisionNumber: revisionValue.number,
		inventoryVersion: revisionValue.inventory.join('|'),
		expected: 'unknown',
		expectedText: '',
		observed,
		interpretation: '',
		cannotInterpret: true,
	}
}

function makeSnapshot(
	overrides: {
		readonly state?: Partial<ReturnType<typeof createTalentoAndinoCaseState>>
		readonly work?: Partial<ReturnType<typeof emptyTalentoAndinoCaseWork>>
	} = {},
): TalentoAndinoCaseSnapshot {
	return {
		state: {
			...createTalentoAndinoCaseState(),
			noticeRead: true,
			...overrides.state,
		},
		work: {
			...emptyTalentoAndinoCaseWork(),
			...overrides.work,
		},
		revision: 0,
		storageError: null,
	}
}

function reviewFor(
	applied: TaRevision,
	savedRevision: TaRevision | null = null,
	overrides: Partial<TaReview> = {},
): TaReview {
	const evaluation = evaluateTalentoAndinoReview(applied, savedRevision, {
		source: 'client',
	})
	return {
		reviewId: 'review-1',
		at: '2026-12-10T12:03:00.000Z',
		verifierVersion: TA_REVIEW_VERSION,
		dataVersion: TA_FIXTURES_VERSION,
		appliedRevisionId: applied.id,
		appliedRevisionNumber: applied.number,
		savedRevisionId: savedRevision?.id ?? null,
		configurationSignature: taReviewConfigurationSignature(
			applied,
			savedRevision?.id ?? null,
		),
		conditions: evaluation.conditions,
		incidents: evaluation.incidents,
		revision: 1,
		...overrides,
	}
}

describe('TalentoAndino visible review conditions', () => {
	it('evaluates the five conditions with exact statements and summaries', () => {
		expect(
			TA_REVIEW_CONDITIONS.map((condition) => condition.statement),
		).toEqual([
			'El portal usa las reglas y los cambios de archivos guardados',
			'Las postulaciones válidas conservan sus documentos',
			'El servicio rechaza archivos que no cumplen las reglas',
			'Los documentos solo se entregan cuando corresponde',
			'Los archivos anteriores reciben el tratamiento adecuado',
		])
		const delivered = revision()
		const evaluation = evaluateTalentoAndinoReview(delivered, null)
		expect(evaluation.incidents).toEqual([])
		expect(evaluation.conditions).toEqual([
			{
				conditionId: 'saved_version',
				status: 'met',
				summary: 'El portal usa la revisión guardada.',
			},
			{
				conditionId: 'valid_documents',
				status: 'met',
				summary:
					'Los documentos válidos se guardaron y se recuperaron correctamente.',
			},
			{
				conditionId: 'rejects_invalid',
				status: 'met',
				summary: 'El servicio rechazó los archivos fuera de las reglas.',
			},
			{
				conditionId: 'controlled_delivery',
				status: 'met',
				summary:
					'Los documentos quedaron disponibles solo en las condiciones permitidas.',
			},
			{
				conditionId: 'legacy_treatment',
				status: 'met',
				summary:
					'Se conservó el documento legítimo y se aislaron los archivos sospechosos.',
			},
		])
	})

	it('reports every unmet condition for the historical initial state without inventing incidents', () => {
		const initial: TaRevision = {
			...TA_LEGACY_INITIAL_REVISION,
			policy: TA_POLICY_INITIAL,
			inventory: [],
		}
		const evaluation = evaluateTalentoAndinoReview(initial, null)
		expect(evaluation.incidents).toEqual([])
		expect(evaluation.conditions.map((entry) => entry.status)).toEqual([
			'met',
			'not_met',
			'not_met',
			'not_met',
			'not_met',
		])
		expect(evaluation.conditions.map((entry) => entry.summary)).toEqual([
			'El portal usa la revisión guardada.',
			'Algún documento válido se perdió, se reemplazó o no pudo recuperarse.',
			'El servicio admitió un archivo fuera de las reglas o no aplicó el límite correspondiente.',
			'Algún documento pudo obtenerse antes de tiempo o por un acceso no autorizado.',
			'Quedaron archivos anteriores sin tratar o se perdió el acceso a un documento válido.',
		])
	})

	it('accepts both valid storage variants by their effects and rejects blocking all downloads', () => {
		for (const storage of ['S1', 'S2'] as const) {
			const evaluation = evaluateTalentoAndinoReview(
				revision({ ...REFERENCE, storage }),
				null,
			)
			expect(
				evaluation.conditions.every((entry) => entry.status === 'met'),
			).toBe(true)
		}
		const blocked = revision({ ...REFERENCE, storage: 'S1', delivery: 'D0' })
		const evaluation = evaluateTalentoAndinoReview(blocked, null)
		expect(evaluation.conditions[1]?.status).toBe('not_met')
		expect(evaluation.conditions[3]?.status).toBe('not_met')
		expect(evaluation.conditions[4]?.status).toBe('not_met')
		expect(evaluation.conditions.some((entry) => entry.status === 'met')).toBe(
			true,
		)
		expect(evaluation.conditions.every((entry) => entry.status === 'met')).toBe(
			false,
		)
	})

	it('detects a saved configuration pending application and a policy-only change with an old inventory', () => {
		const applied = revision()
		const saved = revision(
			{ ...REFERENCE, validation: 'V1' },
			REFERENCE_INVENTORY,
			'R2',
		)
		const pending = evaluateTalentoAndinoReview(applied, saved)
		expect(pending.conditions[0]).toEqual({
			conditionId: 'saved_version',
			status: 'not_met',
			summary:
				'Hay reglas o cambios de archivos guardados que el portal todavía no usa.',
		})
		expect(
			pending.conditions.slice(1).every((entry) => entry.status === 'met'),
		).toBe(true)

		const policyOnly = evaluateTalentoAndinoReview(
			revision(REFERENCE, []),
			null,
		)
		expect(policyOnly.conditions[0]?.status).toBe('met')
		expect(policyOnly.conditions[1]?.status).toBe('met')
		expect(policyOnly.conditions[2]?.status).toBe('met')
		expect(policyOnly.conditions[3]?.status).toBe('met')
		expect(policyOnly.conditions[4]).toEqual({
			conditionId: 'legacy_treatment',
			status: 'not_met',
			summary:
				'Quedaron archivos anteriores sin tratar o se perdió el acceso a un documento válido.',
		})
	})

	it('turns a simulator failure into neutral incidents with their source', () => {
		const evaluation = evaluateTalentoAndinoReview(revision(), null, {
			source: 'client',
			apply: () => {
				throw new Error('simulador caído')
			},
		})
		expect(evaluation.conditions).toEqual([
			{
				conditionId: 'saved_version',
				status: 'met',
				summary: 'El portal usa la revisión guardada.',
			},
			...[
				'valid_documents',
				'rejects_invalid',
				'controlled_delivery',
				'legacy_treatment',
			].map((conditionId) => ({
				conditionId,
				status: 'incident',
				summary: TA_REVIEW_INCIDENT_SUMMARY,
			})),
		])
		expect(evaluation.incidents).toHaveLength(4)
		expect(
			evaluation.incidents.every(
				(incident) =>
					incident.source === 'client' &&
					incident.detail === TA_REVIEW_INCIDENT_SUMMARY,
			),
		).toBe(true)
	})

	it('does not count an analyzer failure as a policy rejection', () => {
		const evaluation = evaluateTalentoAndinoReview(revision(), null, {
			source: 'server',
			apply: (state, command) => {
				if (command.kind === 'resolve') {
					const pending = state.pending.find(
						(entry) => entry.handle === command.handle,
					)
					if (pending?.fixtureId === 'T03') {
						return {
							ok: false,
							code: 'ANALYZER_FAILURE',
							detail: 'El analizador no respondió.',
						}
					}
				}
				return applyTalentoAndino(state, command)
			},
		})
		expect(evaluation.conditions.map((entry) => entry.status)).toEqual([
			'met',
			'met',
			'incident',
			'met',
			'met',
		])
		expect(evaluation.incidents).toEqual([
			{
				conditionId: 'rejects_invalid',
				source: 'server',
				detail: TA_REVIEW_INCIDENT_SUMMARY,
			},
		])
	})
})

describe('TalentoAndino new flow closure and review validation', () => {
	it('closes directly with the report and the initial version without a sealed diagnosis', () => {
		const snapshot = makeSnapshot({
			work: {
				reportDraft: 'Informe breve con lo que pude comprobar.',
			},
		})
		const prepared = prepareTalentoAndinoSnapshot({
			snapshot,
			checkpoint: 'report',
			serverRevision: 1,
			storedAt: '2026-12-10T12:30:00.000Z',
			flow: TA_FLOW_VERSION,
		})
		expect(prepared.snapshot.state.artifactSubmitted).toBe(true)
		expect(prepared.snapshot.state.reportSubmitted).toBe(true)
		expect(prepared.snapshot.state.sealedDiagnosis).toBeNull()
		expect(prepared.snapshot.work.closure).toMatchObject({
			revision: 1,
			report: 'Informe breve con lo que pude comprobar.',
			diagnosis: '',
			decision: '',
			appliedRevision: TA_INITIAL_REVISION,
			executions: [],
			reviews: [],
			presentedAt: '2026-12-10T12:30:00.000Z',
			versions: {
				flow: TA_FLOW_VERSION,
				review: TA_REVIEW_VERSION,
				fixtures: TA_FIXTURES_VERSION,
				verifier: TA_VERIFIER_VERSION,
			},
		})
		expect(prepared.report?.caseId).toBe('cwe-434-talentoandino')
		expect(prepared.report?.B).toBe(false)
		expect(prepared.report?.Q).toBe(false)
	})

	it('rejects an empty report and preserves the final snapshot as read-only', () => {
		expect(() =>
			prepareTalentoAndinoSnapshot({
				snapshot: makeSnapshot(),
				checkpoint: 'report',
				serverRevision: 1,
				storedAt: '2026-12-10T12:30:00.000Z',
				flow: TA_FLOW_VERSION,
			}),
		).toThrow(/Escribe el informe/)

		const closed = prepareTalentoAndinoSnapshot({
			snapshot: makeSnapshot({
				work: { reportDraft: 'Informe final.' },
			}),
			checkpoint: 'report',
			serverRevision: 1,
			storedAt: '2026-12-10T12:30:00.000Z',
			flow: TA_FLOW_VERSION,
		}).snapshot
		expect(() =>
			prepareTalentoAndinoSnapshot({
				snapshot: {
					...closed,
					work: { ...closed.work, reportDraft: 'Otro informe.' },
				},
				previous: closed,
				checkpoint: 'report',
				serverRevision: 2,
				storedAt: '2026-12-10T12:40:00.000Z',
				flow: TA_FLOW_VERSION,
			}),
		).toThrow(/cerrado/)
	})

	it('captures the applied revision, executions and automatic reviews in the closure', () => {
		const applied = revision()
		const execution = uploadExecution(applied)
		const review = reviewFor(applied)
		const snapshot = makeSnapshot({
			state: {
				appliedRevision: applied,
				revisions: [applied],
				executions: [execution],
				reviews: [review],
			},
			work: {
				diagnosisDraft: 'El receptor no valida el contenido.',
				decision: 'Apliqué validación por contenido y entrega por registro.',
				reportDraft: 'El servicio rechazó los archivos fuera de las reglas.',
			},
		})
		const prepared = prepareTalentoAndinoSnapshot({
			snapshot,
			checkpoint: 'report',
			serverRevision: 2,
			storedAt: '2026-12-10T12:30:00.000Z',
			flow: TA_FLOW_VERSION,
		})
		expect(prepared.report?.B).toBe(true)
		expect(prepared.report?.Q).toBe(true)
		expect(prepared.report?.C['TA-C1']).toBe(true)
		expect(prepared.snapshot.work.closure).toMatchObject({
			diagnosis: 'El receptor no valida el contenido.',
			decision: 'Apliqué validación por contenido y entrega por registro.',
			appliedRevision: applied,
			executions: [execution],
			reviews: [review],
			verification: prepared.report,
		})
	})

	it('validates condition results, known revisions and stored executions', () => {
		const applied = revision()
		const review = reviewFor(applied)
		const snapshot = makeSnapshot({
			state: {
				appliedRevision: applied,
				revisions: [applied],
				reviews: [review],
			},
			work: { reportDraft: 'Informe.' },
		})
		const tamperedCondition: TaReview = {
			...review,
			conditions: review.conditions.map((condition, index) =>
				index === 1
					? {
							...condition,
							status: 'not_met' as const,
							summary: 'Resultado inventado.',
						}
					: condition,
			),
		}
		expect(() =>
			prepareTalentoAndinoSnapshot({
				snapshot: {
					...snapshot,
					state: { ...snapshot.state, reviews: [tamperedCondition] },
				},
				checkpoint: 'report',
				serverRevision: 2,
				storedAt: '2026-12-10T12:30:00.000Z',
				flow: TA_FLOW_VERSION,
			}),
		).toThrow(/no coinciden/)

		const unknownRevision: TaReview = {
			...review,
			appliedRevisionId: 'R9',
			appliedRevisionNumber: 9,
		}
		expect(() =>
			prepareTalentoAndinoSnapshot({
				snapshot: {
					...snapshot,
					state: { ...snapshot.state, reviews: [unknownRevision] },
				},
				checkpoint: 'report',
				serverRevision: 2,
				storedAt: '2026-12-10T12:30:00.000Z',
				flow: TA_FLOW_VERSION,
			}),
		).toThrow(/revisión conocida/)

		const execution = uploadExecution(
			revision(REFERENCE, REFERENCE_INVENTORY, 'R0'),
		)
		const altered: TaExecution = {
			...execution,
			observed: { ...execution.observed, body: 'TA:T99' },
		}
		const initialReview = reviewFor({
			...TA_LEGACY_INITIAL_REVISION,
			policy: TA_POLICY_INITIAL,
			inventory: [],
		})
		expect(() =>
			prepareTalentoAndinoSnapshot({
				snapshot: {
					...snapshot,
					state: {
						...snapshot.state,
						appliedRevision: TA_LEGACY_INITIAL_REVISION,
						revisions: [],
						executions: [altered],
						reviews: [initialReview],
					},
				},
				checkpoint: 'report',
				serverRevision: 2,
				storedAt: '2026-12-10T12:30:00.000Z',
				flow: TA_FLOW_VERSION,
			}),
		).toThrow(/no coincide/)
	})

	it('preserves client incidents with provenance and rejects dropping previous reviews', () => {
		const applied = revision()
		const normal = reviewFor(applied)
		const incidentReview: TaReview = {
			...normal,
			conditions: normal.conditions.map((condition, index) =>
				index === 2
					? {
							...condition,
							status: 'incident' as const,
							summary: TA_REVIEW_INCIDENT_SUMMARY,
						}
					: condition,
			),
			incidents: [
				{
					conditionId: 'rejects_invalid',
					source: 'client',
					detail: TA_REVIEW_INCIDENT_SUMMARY,
				},
			],
		}
		const snapshot = makeSnapshot({
			state: {
				appliedRevision: applied,
				revisions: [applied],
				reviews: [incidentReview],
			},
			work: { reportDraft: 'Informe.' },
		})
		const prepared = prepareTalentoAndinoSnapshot({
			snapshot,
			checkpoint: 'report',
			serverRevision: 2,
			storedAt: '2026-12-10T12:30:00.000Z',
			flow: TA_FLOW_VERSION,
		})
		expect(prepared.snapshot.state.reviews[0]?.conditions[2]?.status).toBe(
			'incident',
		)
		expect(prepared.snapshot.state.reviews[0]?.incidents[0]?.source).toBe(
			'client',
		)

		const previous = {
			...snapshot,
			state: { ...snapshot.state, reviews: [normal] },
		}
		expect(() =>
			prepareTalentoAndinoSnapshot({
				snapshot: {
					...snapshot,
					state: { ...snapshot.state, reviews: [] },
				},
				previous,
				checkpoint: 'report',
				serverRevision: 2,
				storedAt: '2026-12-10T12:30:00.000Z',
				flow: TA_FLOW_VERSION,
			}),
		).toThrow(/conservarse/)
	})

	it('invalidates a review when document treatment changes and evaluates it from the snapshot', () => {
		const applied: TaRevision = {
			...TA_INITIAL_REVISION,
			id: 'R1',
			number: 1,
			reception: 'content_validation',
		}
		const baseState = createTalentoAndinoCaseState()
		const review = reviewFor(applied, null, {
			documentState: { isolated: [], deleted: [], migrated: [] },
		})
		expect(
			isTaReviewCurrent(review, { ...baseState, appliedRevision: applied }),
		).toBe(true)
		expect(
			isTaReviewCurrent(review, {
				...baseState,
				appliedRevision: applied,
				documentState: {
					isolated: ['LG02'],
					deleted: [],
					migrated: [],
				},
			}),
		).toBe(false)
		const evaluation = evaluateTalentoAndinoReview(applied, null, {
			documents: {
				isolated: ['LG02', 'LG03'],
				deleted: [],
				migrated: [],
			},
		})
		expect(
			evaluation.conditions.find(
				(condition) => condition.conditionId === 'legacy_treatment',
			)?.status,
		).toBe('met')
	})

	it('keeps review currency stable across draft edits and invalidates on saved or applied changes', () => {
		const state = {
			...createTalentoAndinoCaseState(),
			appliedRevision: TA_LEGACY_INITIAL_REVISION,
		}
		const review = reviewFor({
			...TA_LEGACY_INITIAL_REVISION,
			policy: TA_POLICY_INITIAL,
			inventory: [],
		})
		expect(
			isTaReviewCurrent(review, {
				...state,
				reviews: [review],
			}),
		).toBe(true)
		const saved: TaRevision = {
			id: 'R1',
			number: 1,
			policy: REFERENCE,
			inventory: [],
			label: 'Revisión de prueba',
			savedAt: '2026-12-10T12:00:00.000Z',
			appliedAt: null,
		}
		expect(
			isTaReviewCurrent(review, {
				...state,
				savedRevision: saved,
				reviews: [review],
			}),
		).toBe(false)
		expect(
			isTaReviewCurrent(review, {
				...state,
				appliedRevision: { ...saved, appliedAt: '2026-12-10T12:01:00.000Z' },
				reviews: [review],
			}),
		).toBe(false)
		expect(
			isTaReviewCurrent(review, {
				...state,
				draft: {
					policy: REFERENCE,
					inventory: [],
					updatedAt: '2026-12-10T12:00:00.000Z',
				},
				reviews: [review],
			}),
		).toBe(true)
	})

	it('keeps the legacy diagnosis, technical and report branches frozen', () => {
		const diagnosisCandidate = makeSnapshot({
			state: { appliedRevision: TA_LEGACY_INITIAL_REVISION },
			work: { diagnosisDraft: 'El receptor admite todo.' },
		})
		const diagnosed = prepareTalentoAndinoSnapshot({
			snapshot: diagnosisCandidate,
			checkpoint: 'diagnosis',
			serverRevision: 1,
			storedAt: '2026-12-10T12:00:00.000Z',
		}).snapshot
		expect(diagnosed.state.sealedDiagnosis).toBe('El receptor admite todo.')

		const applied = revision()
		const execution = uploadExecution(applied)
		const technicalCandidate: TalentoAndinoCaseSnapshot = {
			...diagnosed,
			revision: 1,
			state: {
				...diagnosed.state,
				appliedRevision: applied,
				revisions: [applied],
				executions: [execution],
			},
			work: {
				...diagnosed.work,
				decision: 'Apliqué la política completa.',
				interpretation: 'La comprobación muestra el estado.',
				interventionReady: true,
				selectedExecutionIds: [execution.id],
			},
		}
		const technical = prepareTalentoAndinoSnapshot({
			snapshot: technicalCandidate,
			previous: diagnosed,
			checkpoint: 'technical',
			serverRevision: 2,
			storedAt: '2026-12-10T12:10:00.000Z',
		})
		expect(technical.snapshot.state.artifactSubmitted).toBe(true)
		expect(technical.report?.B).toBe(true)
		const frozen = technical.snapshot
		const reported = prepareTalentoAndinoSnapshot({
			snapshot: {
				...frozen,
				work: { ...frozen.work, reportDraft: 'Informe final.' },
			},
			previous: frozen,
			checkpoint: 'report',
			serverRevision: 3,
			storedAt: '2026-12-10T12:20:00.000Z',
		})
		expect(reported.snapshot.state.reportSubmitted).toBe(true)
		expect(reported.snapshot.work.closure).toBeNull()
		expect(reported.snapshot.work.reportAt).toBe('2026-12-10T12:20:00.000Z')
		expect(() =>
			prepareTalentoAndinoSnapshot({
				snapshot: {
					...frozen,
					work: { ...frozen.work, decision: 'Cambio congelado.' },
				},
				previous: frozen,
				checkpoint: 'draft',
				serverRevision: 3,
				storedAt: '2026-12-10T12:20:00.000Z',
			}),
		).toThrow(/congelada/)
	})

	it('exports student operations and automatic reviews separately from the teacher battery', () => {
		const applied = revision()
		const execution = uploadExecution(applied)
		const review = reviewFor(applied)
		const closureSnapshot = makeSnapshot({
			state: {
				appliedRevision: applied,
				revisions: [applied],
				executions: [execution],
				reviews: [review],
			},
			work: {
				reportDraft: 'Informe.',
			},
		})
		const prepared = prepareTalentoAndinoSnapshot({
			snapshot: closureSnapshot,
			checkpoint: 'report',
			serverRevision: 2,
			storedAt: '2026-12-10T12:30:00.000Z',
			flow: TA_FLOW_VERSION,
		})
		const tests = talentoAndinoStudentTests(prepared.snapshot)
		expect(tests).toHaveLength(2)
		expect(tests[0]).toMatchObject({
			testId: 'TA-TEST-001',
			source: 'student',
			instrumentId: 'talentoandino_upload_direct',
			observedAt: execution.at,
			effectiveVersion: 'R1',
		})
		expect(tests[1]).toMatchObject({
			testId: 'review-1:automatic_intervention_review',
			source: 'student',
			outcome: 'pass',
			instrumentId: 'automatic_intervention_review',
			observedAt: review.at,
			effectiveVersion: review.configurationSignature,
		})
		expect(tests[1]?.fixtureId).toContain(review.configurationSignature)
		expect(tests.some((test) => test.testId.startsWith('TA-B'))).toBe(false)

		const verification = prepared.report
		if (!verification) throw new Error('missing teacher report')
		const legacy = makeSnapshot({
			work: {
				delivery: {
					revision: 2,
					appliedRevision: applied,
					decision: 'Decisión.',
					interpretation: 'Interpretación.',
					verification,
					executions: [execution],
					omissions: [],
				},
			},
		})
		expect(talentoAndinoStudentTests(legacy)).toEqual([
			{
				testId: execution.id,
				source: 'student',
				outcome: 'pass',
				fixtureId: 'talentoandino-fixtures-1:T01',
			},
		])
	})

	it('exposes the versions and labels used by the contract and interface', () => {
		expect(TA_VERSIONS.flow).toBe(TA_FLOW_VERSION)
		expect(TA_VERSIONS.fixtures).toBe(TA_FIXTURES_VERSION)
		expect(TA_VERSIONS.verifier).toBe(TA_VERIFIER_VERSION)
		expect(Object.keys(TA_VERSIONS)).not.toContain('review')
		expect(taRevisionLabel({ number: 0 })).toBe('Versión inicial')
		expect(taRevisionLabel({ number: 2 })).toBe('Versión 2')
	})
})
