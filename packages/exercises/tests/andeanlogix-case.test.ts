import { describe, expect, it } from 'vitest'

import {
	AL_CASE_VERSIONS,
	AL_INITIAL_REVISION,
	type AlCaseSnapshot,
	type AlExecution,
	type AlReview,
	type AlRevision,
	alClosureMessages,
	alReportDraft,
	alReviewConfigurationSignature,
	andeanLogixStudentTests,
	createAndeanLogixCaseState,
	emptyAndeanLogixWork,
	isAlReviewCurrent,
	parseAndeanLogixSnapshot,
	prepareAndeanLogixSnapshot,
	runAndeanLogixExecution,
} from '../src/andeanlogix/case.js'
import {
	AL_FIXTURES_VERSION,
	AL_FLOW_VERSION,
	AL_REVIEW_INCIDENT_SUMMARY,
	AL_REVIEW_VERSION,
	AL_VERIFIER_VERSION,
	createAndeanLogixState,
	evaluateAndeanLogixReview,
	verifyAndeanLogix,
} from '../src/andeanlogix/model.js'

const REFERENCE = {
	guard: 'server_roles',
	maintenanceBypass: false,
	adminIngress: 'ops_only',
	adminService: true,
	publicTracking: true,
} as const

const REVISION: AlRevision = {
	...AL_INITIAL_REVISION,
	id: 'R1',
	number: 1,
	config: REFERENCE,
	label: 'Sesión y política del servicio',
	savedAt: '2026-03-02T09:05:00Z',
	appliedAt: '2026-03-02T09:06:00Z',
}

function execution(revision: AlRevision = REVISION): AlExecution {
	return runAndeanLogixExecution({
		at: '2026-03-02T09:07:00Z',
		id: 'E1',
		origin: 'student',
		revision,
		request: {
			action: 'cancel',
			method: 'POST',
			network: 'ops',
			actor: 'dispatcher',
			target: 'SH-301',
			payload: { reason: 'Prueba autorizada' },
		},
		maintenance: false,
		precondition: 'clean',
		expectation: 'Espero que la operación autorizada se complete.',
		expectationRecordedAfterRun: false,
	})
}

function confirmedDiagnosis(): AlCaseSnapshot {
	const state = {
		...createAndeanLogixCaseState(),
		noticeRead: true,
		sealedDiagnosis: 'La ruta de cancelación no comprueba sesión.',
	}
	return {
		state,
		work: {
			...emptyAndeanLogixWork(),
			diagnosisDraft: state.sealedDiagnosis,
		},
		revision: 1,
		storageError: null,
	}
}

function technicalCandidate(withExecution = true): AlCaseSnapshot {
	const base = confirmedDiagnosis()
	const run = execution()
	return {
		state: {
			...base.state,
			appliedRevision: REVISION,
			revisions: [REVISION],
			executions: withExecution ? [run] : [],
		},
		work: {
			...base.work,
			decision: 'Aplicar sesión y rol del servidor.',
			decisionRecord: {
				change: 'Aplicar sesión y rol del servidor.',
				discarded: 'Bloquear la red pública.',
				preserve: 'Operaciones debe seguir cancelando.',
				declaredEmpty: false,
			},
			interventionReady: true,
			interpretation: 'El rechazo no muta y la operación autorizada funciona.',
			selectedExecutionIds: withExecution ? [run.id] : [],
			evidencePendingDeclared: !withExecution,
		},
		revision: 2,
		storageError: null,
	}
}

function baseSnapshot(): AlCaseSnapshot {
	return {
		state: {
			...createAndeanLogixCaseState(),
			noticeRead: true,
		},
		work: emptyAndeanLogixWork(),
		revision: 0,
		storageError: null,
	}
}

function reviewFor(
	snapshot: AlCaseSnapshot,
	options: {
		readonly reviewId?: string
		readonly conditions?: AlReview['conditions']
		readonly incidents?: AlReview['incidents']
		readonly savedRevisionId?: string | null
		readonly appliedRevisionId?: string
		readonly appliedRevisionNumber?: number
	} = {},
): AlReview {
	const applied = snapshot.state.appliedRevision
	const savedRevision = snapshot.state.savedRevision
	const savedRevisionId =
		options.savedRevisionId === undefined
			? (savedRevision?.id ?? null)
			: options.savedRevisionId
	const evaluation = evaluateAndeanLogixReview({
		config: applied.config,
		appliedRevisionId: applied.id,
		savedRevisionId,
		savedConfig: savedRevision?.config ?? null,
		source: 'client',
	})
	return {
		reviewId: options.reviewId ?? 'review-1',
		at: '2026-03-02T09:10:00Z',
		verifierVersion: AL_REVIEW_VERSION,
		dataVersion: AL_FIXTURES_VERSION,
		appliedRevisionId: options.appliedRevisionId ?? applied.id,
		appliedRevisionNumber: options.appliedRevisionNumber ?? applied.number,
		savedRevisionId,
		configurationSignature: alReviewConfigurationSignature(
			applied,
			savedRevisionId,
		),
		conditions: options.conditions ?? evaluation.conditions,
		incidents: options.incidents ?? evaluation.incidents,
		revision: snapshot.state.reviews.length + 1,
	}
}

describe('andeanlogix case evidence', () => {
	it('accepts the initial state as a snapshot', () => {
		const snapshot: AlCaseSnapshot = {
			state: createAndeanLogixCaseState(),
			work: emptyAndeanLogixWork(),
			revision: 0,
			storageError: null,
		}
		expect(parseAndeanLogixSnapshot(snapshot).state.appliedRevision.id).toBe(
			'R0',
		)
	})

	it('declares the new flow version in the contract version set without the review version', () => {
		expect(AL_FLOW_VERSION).toBe('andeanlogix-flow-3')
		expect(AL_REVIEW_VERSION).toBe('andeanlogix-review-1')
		expect(AL_CASE_VERSIONS.flow).toBe(AL_FLOW_VERSION)
		expect('review' in AL_CASE_VERSIONS).toBe(false)
	})

	it('reads historical snapshots that lack reviews and closure', () => {
		const historical = {
			state: { ...createAndeanLogixCaseState() } as Record<string, unknown>,
			work: { ...emptyAndeanLogixWork() } as Record<string, unknown>,
			revision: 3,
			storageError: null,
		}
		delete historical.state.reviews
		delete historical.work.closure
		const parsed = parseAndeanLogixSnapshot(historical)
		expect(parsed.state.reviews).toEqual([])
		expect(parsed.work.closure).toBeNull()
	})

	it('migrates legacy DR driver ids when reading saved executions', () => {
		const current = runAndeanLogixExecution({
			at: '2026-03-02T09:07:00Z',
			id: 'E-LEGACY',
			origin: 'student',
			revision: REVISION,
			request: {
				action: 'reset',
				method: 'POST',
				network: 'ops',
				actor: 'support',
				target: 'Mateo Herrera',
				payload: { reason: 'Prueba autorizada' },
			},
			maintenance: false,
			precondition: 'clean',
			expectation: '',
			expectationRecordedAfterRun: false,
		})
		const legacyBusiness = (business: typeof current.outcome.before) => ({
			shipments: business.shipments.map((shipment) => ({
				...shipment,
				driver:
					shipment.driver === 'Mateo Herrera'
						? 'DR-7'
						: shipment.driver === 'Camila Salazar'
							? 'DR-8'
							: shipment.driver,
			})),
			drivers: business.drivers.map((driver) => ({
				...driver,
				id:
					driver.id === 'Mateo Herrera'
						? 'DR-7'
						: driver.id === 'Camila Salazar'
							? 'DR-8'
							: driver.id,
			})),
		})
		const legacyExecution: AlExecution = {
			...current,
			target: 'DR-7',
			outcome: {
				...current.outcome,
				before: legacyBusiness(current.outcome.before),
				after: legacyBusiness(current.outcome.after),
				changedFields: current.outcome.changedFields.map((field) =>
					field
						.split('Mateo Herrera')
						.join('DR-7')
						.split('Camila Salazar')
						.join('DR-8'),
				),
			},
		}
		const initial = baseSnapshot()
		const legacySnapshot: AlCaseSnapshot = {
			...initial,
			state: {
				...initial.state,
				appliedRevision: REVISION,
				revisions: [REVISION],
				executions: [legacyExecution],
			},
		}
		const parsed = parseAndeanLogixSnapshot(legacySnapshot)
		expect(parsed.state.executions[0]?.target).toBe('Mateo Herrera')
		expect(
			parsed.state.executions[0]?.outcome.before.drivers.map(
				(driver) => driver.id,
			),
		).toEqual(['Mateo Herrera', 'Camila Salazar'])
		expect(parsed.state.executions[0]?.outcome.changedFields[0]).toContain(
			'Mateo Herrera.credentialRevision',
		)
		expect(() =>
			prepareAndeanLogixSnapshot({
				snapshot: legacySnapshot,
				checkpoint: 'draft',
				serverRevision: 2,
				storedAt: '2026-03-02T09:08:00Z',
				flow: AL_FLOW_VERSION,
			}),
		).not.toThrow()
	})

	it('seals the initial diagnosis and preserves it in the legacy flow', () => {
		const prepared = prepareAndeanLogixSnapshot({
			snapshot: {
				...confirmedDiagnosis(),
				state: {
					...confirmedDiagnosis().state,
					sealedDiagnosis: null,
				},
			},
			checkpoint: 'diagnosis',
			serverRevision: 2,
			storedAt: '2026-03-02T09:04:00Z',
		})
		expect(prepared.snapshot.state.sealedDiagnosis).toBe(
			'La ruta de cancelación no comprueba sesión.',
		)
	})

	it('rebuilds the report and freezes a valid legacy technical delivery', () => {
		const prepared = prepareAndeanLogixSnapshot({
			snapshot: technicalCandidate(),
			checkpoint: 'technical',
			serverRevision: 3,
			storedAt: '2026-03-02T09:08:00Z',
		})
		expect(prepared.report?.B).toBe(true)
		expect(prepared.report?.Q).toBe(true)
		expect(prepared.report?.C.C306).toBe(true)
		expect(prepared.snapshot.state.artifactSubmitted).toBe(true)
		expect(prepared.snapshot.work.delivery?.appliedRevision.id).toBe('R1')
		expect(prepared.snapshot.work.deliveryHash).toBeTruthy()
	})

	it('rejects a forged legacy execution', () => {
		const candidate = technicalCandidate()
		const [run] = candidate.state.executions
		const forged = {
			...candidate,
			state: {
				...candidate.state,
				executions: [
					{
						...run,
						outcome: { ...run.outcome, status: 403, changedFields: [] },
					},
				],
			},
		}
		expect(() =>
			prepareAndeanLogixSnapshot({
				snapshot: forged,
				checkpoint: 'technical',
				serverRevision: 3,
				storedAt: '2026-03-02T09:08:00Z',
			}),
		).toThrow(/no coincide/i)
	})

	it('allows a legacy technical delivery with declared pending evidence', () => {
		const prepared = prepareAndeanLogixSnapshot({
			snapshot: technicalCandidate(false),
			checkpoint: 'technical',
			serverRevision: 3,
			storedAt: '2026-03-02T09:08:00Z',
		})
		expect(prepared.snapshot.work.delivery?.evidencePendingDeclared).toBe(true)
	})

	it('keeps the legacy technical delivery requirement when the historical flow is explicit', () => {
		expect(() =>
			prepareAndeanLogixSnapshot({
				snapshot: {
					...technicalCandidate(),
					work: { ...technicalCandidate().work, reportDraft: 'Informe' },
				},
				checkpoint: 'report',
				serverRevision: 4,
				storedAt: '2026-03-02T09:10:00Z',
				flow: 'andeanlogix-flow-1',
			}),
		).toThrow(/Primero entrega/i)
	})

	it('reports the three closure outcomes separately', () => {
		const initial = verifyReport({
			...REFERENCE,
			adminIngress: 'public_and_ops',
		})
		expect(alClosureMessages(initial)[0]).toMatch(/exposición residual/i)
		const correct = verifyReport(REFERENCE)
		expect(alClosureMessages(correct)[0]).toMatch(/conservaron el acceso/i)
		const blocked = verifyReport({ ...REFERENCE, adminService: false })
		expect(alClosureMessages(blocked)[0]).toMatch(/no conserva/i)
	})

	it('serializes the six report fields', () => {
		const text = alReportDraft({
			occurred: 'Dos cancelaciones.',
			impact: 'SH-299 y SH-300.',
			cause: 'Falta de autenticación.',
			intervention: 'Sesión y rol del servidor.',
			checks: 'Rechazos sin mutación.',
			pending: 'Segmentación pendiente.',
			pendingDeclared: ['pending'],
		})
		expect(text).toContain('Qué ocurrió según la evidencia')
		expect(text).toContain('Pendiente declarado.')
	})
})

describe('andeanlogix single final closure', () => {
	it('accepts a report with the initial revision, no diagnosis, no review and no technical delivery', () => {
		const prepared = prepareAndeanLogixSnapshot({
			snapshot: {
				...baseSnapshot(),
				work: {
					...emptyAndeanLogixWork(),
					reportDraft: 'Informe inicial sin cambios.',
				},
			},
			checkpoint: 'report',
			serverRevision: 1,
			storedAt: '2026-03-02T09:30:00Z',
			flow: AL_FLOW_VERSION,
		})
		expect(prepared.snapshot.state.artifactSubmitted).toBe(true)
		expect(prepared.snapshot.state.reportSubmitted).toBe(true)
		expect(prepared.snapshot.state.sealedDiagnosis).toBeNull()
		expect(prepared.snapshot.work.closure).toMatchObject({
			report: 'Informe inicial sin cambios.',
			diagnosis: '',
			decision: '',
			appliedRevision: AL_INITIAL_REVISION,
		})
		expect(prepared.snapshot.work.closure?.versions).toEqual({
			flow: AL_FLOW_VERSION,
			review: AL_REVIEW_VERSION,
			fixtures: AL_FIXTURES_VERSION,
			verifier: AL_VERIFIER_VERSION,
		})
		expect(prepared.report?.B).toBe(true)
		expect(prepared.report?.Q).toBe(false)
		expect(prepared.report?.C.C306).toBe(true)
	})

	it('generates the teacher report for the applied reference revision even with empty narrative fields', () => {
		const prepared = prepareAndeanLogixSnapshot({
			snapshot: {
				...baseSnapshot(),
				state: {
					...baseSnapshot().state,
					appliedRevision: REVISION,
					revisions: [REVISION],
				},
				work: {
					...emptyAndeanLogixWork(),
					reportDraft: 'Informe con cambio aplicado.',
				},
			},
			checkpoint: 'report',
			serverRevision: 2,
			storedAt: '2026-03-02T09:31:00Z',
			flow: AL_FLOW_VERSION,
		})
		expect(prepared.report?.B).toBe(true)
		expect(prepared.report?.Q).toBe(true)
		expect(prepared.report?.C.C306).toBe(true)
		expect(prepared.snapshot.work.closure?.appliedRevision.id).toBe('R1')
		expect(prepared.snapshot.work.closure?.verification).toMatchObject({
			B: true,
			Q: true,
		})
	})

	it('validates persisted reviews and preserves client incidents with provenance', () => {
		const state = baseSnapshot().state
		const review = reviewFor(baseSnapshot())
		const withReview = {
			...baseSnapshot(),
			state: { ...state, reviews: [review] },
			work: {
				...emptyAndeanLogixWork(),
				reportDraft: 'Informe con revisión.',
			},
		}
		const prepared = prepareAndeanLogixSnapshot({
			snapshot: withReview,
			checkpoint: 'report',
			serverRevision: 3,
			storedAt: '2026-03-02T09:32:00Z',
			flow: AL_FLOW_VERSION,
		})
		expect(prepared.snapshot.state.reviews).toEqual([review])
		expect(prepared.snapshot.work.closure?.reviews).toEqual([review])

		const incidentReview: AlReview = {
			...review,
			conditions: review.conditions.map((condition) =>
				condition.conditionId === 'panel_permissions'
					? {
							...condition,
							status: 'incident' as const,
							summary: AL_REVIEW_INCIDENT_SUMMARY,
						}
					: condition,
			),
			incidents: [
				{
					conditionId: 'panel_permissions',
					source: 'client',
					detail: AL_REVIEW_INCIDENT_SUMMARY,
				},
			],
		}
		const preserved = prepareAndeanLogixSnapshot({
			snapshot: {
				...withReview,
				state: { ...state, reviews: [incidentReview] },
			},
			checkpoint: 'report',
			serverRevision: 3,
			storedAt: '2026-03-02T09:32:00Z',
			flow: AL_FLOW_VERSION,
		})
		expect(
			preserved.snapshot.state.reviews[0]?.conditions.find(
				(condition) => condition.conditionId === 'panel_permissions',
			)?.status,
		).toBe('incident')
		expect(preserved.snapshot.state.reviews[0]?.incidents[0]?.source).toBe(
			'client',
		)
	})

	it('rejects invented conditions, unknown revisions and altered review results', () => {
		const snapshot = baseSnapshot()
		const valid = reviewFor(snapshot)
		const invented = {
			...valid,
			conditions: [
				...valid.conditions.slice(0, 4),
				{
					conditionId: 'invented' as never,
					status: 'met' as const,
					summary: 'Resultado inventado.',
				},
			],
		}
		expect(() =>
			prepareAndeanLogixSnapshot({
				snapshot: {
					...snapshot,
					state: { ...snapshot.state, reviews: [invented] },
					work: { ...emptyAndeanLogixWork(), reportDraft: 'Informe.' },
				},
				checkpoint: 'report',
				serverRevision: 1,
				storedAt: '2026-03-02T09:33:00Z',
				flow: AL_FLOW_VERSION,
			}),
		).toThrow()

		const unknown = reviewFor(snapshot, {
			appliedRevisionId: 'R9',
			appliedRevisionNumber: 9,
		})
		expect(() =>
			prepareAndeanLogixSnapshot({
				snapshot: {
					...snapshot,
					state: { ...snapshot.state, reviews: [unknown] },
					work: { ...emptyAndeanLogixWork(), reportDraft: 'Informe.' },
				},
				checkpoint: 'report',
				serverRevision: 1,
				storedAt: '2026-03-02T09:33:00Z',
				flow: AL_FLOW_VERSION,
			}),
		).toThrow(/revisión conocida/i)

		const tampered = {
			...valid,
			conditions: valid.conditions.map((condition) =>
				condition.conditionId === 'panel_permissions'
					? {
							...condition,
							status: 'met' as const,
							summary: 'Resultado inventado.',
						}
					: condition,
			),
		}
		expect(() =>
			prepareAndeanLogixSnapshot({
				snapshot: {
					...snapshot,
					state: { ...snapshot.state, reviews: [tampered] },
					work: { ...emptyAndeanLogixWork(), reportDraft: 'Informe.' },
				},
				checkpoint: 'report',
				serverRevision: 1,
				storedAt: '2026-03-02T09:33:00Z',
				flow: AL_FLOW_VERSION,
			}),
		).toThrow(/no coinciden/i)
	})

	it('rejects saved executions with altered results or unknown revisions', () => {
		const run = execution(AL_INITIAL_REVISION)
		const altered: AlExecution = {
			...run,
			outcome: {
				...run.outcome,
				status: 403,
				reason: 'forbidden',
				changedFields: [],
				after: run.outcome.before,
			},
		}
		expect(() =>
			prepareAndeanLogixSnapshot({
				snapshot: {
					...baseSnapshot(),
					state: { ...baseSnapshot().state, executions: [altered] },
					work: { ...emptyAndeanLogixWork(), reportDraft: 'Informe.' },
				},
				checkpoint: 'report',
				serverRevision: 1,
				storedAt: '2026-03-02T09:34:00Z',
				flow: AL_FLOW_VERSION,
			}),
		).toThrow(/no coincide/i)

		const unknown: AlExecution = {
			...run,
			revisionId: 'R9',
			revisionNumber: 9,
		}
		expect(() =>
			prepareAndeanLogixSnapshot({
				snapshot: {
					...baseSnapshot(),
					state: { ...baseSnapshot().state, executions: [unknown] },
					work: { ...emptyAndeanLogixWork(), reportDraft: 'Informe.' },
				},
				checkpoint: 'report',
				serverRevision: 1,
				storedAt: '2026-03-02T09:34:00Z',
				flow: AL_FLOW_VERSION,
			}),
		).toThrow(/revisión conocida/i)
	})

	it('transitions an open attempt to the new flow preserving its evidence', () => {
		const run = execution(REVISION)
		const snapshot: AlCaseSnapshot = {
			state: {
				...baseSnapshot().state,
				appliedRevision: REVISION,
				revisions: [REVISION],
				executions: [run],
				reviews: [],
			},
			work: {
				...emptyAndeanLogixWork(),
				diagnosisDraft: 'Diagnóstico editable.',
				decision: 'Aplicar sesión y rol del servidor.',
				reportDraft: 'Informe desde flujo abierto.',
			},
			revision: 2,
			storageError: null,
		}
		const prepared = prepareAndeanLogixSnapshot({
			snapshot,
			checkpoint: 'report',
			serverRevision: 3,
			storedAt: '2026-03-02T09:35:00Z',
		})
		expect(prepared.snapshot.work.closure).toMatchObject({
			diagnosis: 'Diagnóstico editable.',
			decision: 'Aplicar sesión y rol del servidor.',
			report: 'Informe desde flujo abierto.',
			executions: [run],
		})
		expect(prepared.snapshot.work.closure?.versions.flow).toBe(AL_FLOW_VERSION)
	})

	it('freezes a legacy technical delivery and still allows completing the final report', () => {
		const technical = prepareAndeanLogixSnapshot({
			snapshot: technicalCandidate(),
			checkpoint: 'technical',
			serverRevision: 3,
			storedAt: '2026-03-02T09:08:00Z',
		})
		const candidate = {
			...technical.snapshot,
			work: {
				...technical.snapshot.work,
				reportDraft: 'Informe final posterior a la técnica.',
			},
		}
		const prepared = prepareAndeanLogixSnapshot({
			snapshot: candidate,
			previous: technical.snapshot,
			checkpoint: 'report',
			serverRevision: 4,
			storedAt: '2026-03-02T09:20:00Z',
		})
		expect(prepared.snapshot.state.reportSubmitted).toBe(true)
		expect(prepared.snapshot.work.closure).toBeNull()
		expect(prepared.snapshot.work.delivery?.appliedRevision.id).toBe('R1')
		expect(prepared.snapshot.work.reportDraft).toBe(
			'Informe final posterior a la técnica.',
		)
	})

	it('keeps old reviews current only while applied and saved configuration match', () => {
		const snapshot = baseSnapshot()
		const review = reviewFor(snapshot)
		expect(isAlReviewCurrent(review, snapshot.state)).toBe(true)
		const saved = {
			...snapshot.state,
			savedRevision: REVISION,
		}
		expect(isAlReviewCurrent(review, saved)).toBe(false)
		const draftOnly = {
			...snapshot.state,
			draftRevision: { ...REVISION, appliedAt: null },
		}
		expect(isAlReviewCurrent(review, draftOnly)).toBe(true)
		const applied = {
			...snapshot.state,
			appliedRevision: REVISION,
			revisions: [REVISION],
		}
		expect(isAlReviewCurrent(review, applied)).toBe(false)
	})
})

describe('andeanlogix student test export', () => {
	it('keeps the legacy delivery executions export without the teacher battery', () => {
		const technical = prepareAndeanLogixSnapshot({
			snapshot: technicalCandidate(),
			checkpoint: 'technical',
			serverRevision: 3,
			storedAt: '2026-03-02T09:08:00Z',
		})
		const tests = andeanLogixStudentTests(technical.snapshot)
		expect(tests).toHaveLength(1)
		expect(tests[0]).toMatchObject({
			testId: 'E1',
			source: 'student',
			outcome: 'pass',
			fixtureId: `${AL_FIXTURES_VERSION}:R1`,
		})
		expect(tests[0]?.instrumentId).toBeUndefined()
	})

	it('exports saved student operations and automatic reviews in the new flow', () => {
		const state = {
			...baseSnapshot().state,
			appliedRevision: REVISION,
			revisions: [REVISION],
		}
		const snapshot = {
			...baseSnapshot(),
			state,
		}
		const run = execution(REVISION)
		const panelRun: AlExecution = {
			...run,
			id: 'E2',
			origin: 'panel',
		}
		const review = reviewFor(snapshot)
		const withEvidence = {
			...snapshot,
			state: {
				...state,
				executions: [run, panelRun],
				reviews: [review],
			},
			work: {
				...emptyAndeanLogixWork(),
				reportDraft: 'Informe final.',
			},
		}
		const prepared = prepareAndeanLogixSnapshot({
			snapshot: withEvidence,
			checkpoint: 'report',
			serverRevision: 4,
			storedAt: '2026-03-02T09:40:00Z',
			flow: AL_FLOW_VERSION,
		})
		const tests = andeanLogixStudentTests(prepared.snapshot)
		expect(tests).toHaveLength(3)
		expect(tests[0]).toMatchObject({
			testId: 'E1',
			source: 'student',
			outcome: 'pass',
			fixtureId: `${AL_FIXTURES_VERSION}:R1:student`,
			instrumentId: 'andeanlogix_cancel',
			observedAt: run.at,
			effectiveVersion: 'R1',
		})
		expect(tests[1]).toMatchObject({
			testId: 'E2',
			fixtureId: `${AL_FIXTURES_VERSION}:R1:panel`,
		})
		expect(tests[2]).toEqual({
			testId: 'review-1:automatic_intervention_review',
			source: 'student',
			outcome: 'pass',
			fixtureId: `${AL_FIXTURES_VERSION}:intervention-review:${review.configurationSignature}`,
			instrumentId: 'automatic_intervention_review',
			input: 'R1',
			observedResult: review.conditions
				.map((condition) => `${condition.conditionId}:${condition.status}`)
				.join(','),
			observedAt: review.at,
			effectiveVersion: review.configurationSignature,
		})
	})
})

function verifyReport(config: typeof REFERENCE) {
	return verifyAndeanLogix(createAndeanLogixState(config))
}
