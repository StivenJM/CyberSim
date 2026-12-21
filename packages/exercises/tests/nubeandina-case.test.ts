import { describe, expect, it } from 'vitest'

import {
	base64,
	createNubeAndinaCaseState,
	createNubeAndinaState,
	documentById,
	emptyNubeAndinaWork,
	evaluateNubeAndinaReview,
	isNdProfileDiff,
	isNdReviewCurrent,
	ND_FIXTURES_VERSION,
	ND_FLOW_VERSION,
	ND_INITIAL_REVISION,
	ND_LEGACY_FIXTURES_VERSION,
	ND_LEGACY_FLOW_VERSION,
	ND_LEGACY_REVIEW_VERSION,
	ND_PROFILE_INITIAL_REVISION,
	ND_REVIEW_CONDITIONS,
	ND_REVIEW_INCIDENT_SUMMARY,
	ND_REVIEW_VERSION,
	ND_VERIFIER_VERSION,
	type NdExecution,
	type NdReview,
	type NdRevision,
	ndReviewConfigurationSignature,
	nubeAndinaStudentTests,
	prepareNubeAndinaSnapshot,
	restoreSession,
} from '../src/index.js'

const AT = '2026-10-20T10:05:00Z'

async function execution(
	id: string,
	fixtureId: string,
	revision: NdRevision,
): Promise<NdExecution> {
	const document = documentById(fixtureId)
	if (!document) throw new Error(`missing ${fixtureId}`)
	const outcome = await restoreSession(
		createNubeAndinaState(revision.diff, revision.commit, revision.dependency),
		{ kind: 'blob', payload: base64(document.json), tag: document.tag },
	)
	return {
		id,
		at: AT,
		fixtureId,
		fixtureVersion: 'nubeandina-fixtures-1',
		protocol: 'blob',
		input: base64(document.json),
		tag: document.tag,
		sessionRef: null,
		revisionId: revision.id,
		revisionNumber: revision.number,
		origin: 'student',
		status: outcome.status,
		reason: outcome.reason,
		trace: outcome.trace,
		before: outcome.before,
		after: outcome.after,
		effects: outcome.effects,
		partial: outcome.partial,
		hooksInvoked: outcome.hooksInvoked,
		interpretation: '',
		expected: '',
	}
}

const REVISION: NdRevision = {
	id: 'R1',
	number: 1,
	diff: 'N3',
	commit: 'staged',
	dependency: '1.4.0',
	label: 'Campos definidos',
	savedAt: AT,
	appliedAt: AT,
}

function snapshot(
	extras: {
		readonly noticeRead?: boolean
		readonly sealed?: string | null
		readonly artifact?: boolean
		readonly reopenCount?: number
		readonly executions?: readonly NdExecution[]
		readonly work?: Partial<ReturnType<typeof emptyNubeAndinaWork>>
	} = {},
) {
	const state = {
		...createNubeAndinaCaseState(),
		noticeRead: extras.noticeRead ?? true,
		sealedDiagnosis: extras.sealed ?? null,
		artifactSubmitted: extras.artifact ?? false,
		reopenCount: extras.reopenCount ?? 0,
		executions: extras.executions ?? [],
		appliedRevision: REVISION,
		revisions: [REVISION],
	}
	const work = {
		...emptyNubeAndinaWork(),
		...(extras.work ?? {}),
	}
	return { state, work, revision: 0, storageError: null }
}

const DIAGNOSIS = {
	notes: [],
	additionalText: 'No lo sé',
	omitNotes: true,
} as const

describe('NubeAndina case preparation', () => {
	it('seals the diagnosis, verifies the technical delivery and closes the report', async () => {
		const diagnosed = await prepareNubeAndinaSnapshot({
			snapshot: snapshot({
				work: {
					diagnosisDraft: 'No lo sé',
					deliverableDrafts: {
						...emptyNubeAndinaWork().deliverableDrafts,
						diagnosis: DIAGNOSIS,
					},
				},
			}),
			checkpoint: 'diagnosis',
			serverRevision: 1,
			storedAt: AT,
		})
		expect(diagnosed.snapshot.state.sealedDiagnosis).toBe('No lo sé')

		const legit = await execution('NA-EX-001', 'S01', REVISION)
		const contrast = await execution('NA-EX-002', 'S04', REVISION)
		const delivered = await prepareNubeAndinaSnapshot({
			snapshot: {
				...diagnosed.snapshot,
				state: {
					...diagnosed.snapshot.state,
					executions: [legit, contrast],
				},
				work: {
					...diagnosed.snapshot.work,
					decision: 'Restaurar solo campos definidos.',
					interpretation: 'La muestra de contraste no produjo efectos.',
					interventionReady: true,
					selectedRoutineExecutionId: legit.id,
					selectedContrastExecutionId: contrast.id,
				},
			},
			previous: diagnosed.snapshot,
			checkpoint: 'technical',
			serverRevision: 2,
			storedAt: AT,
		})
		expect(delivered.snapshot.state.artifactSubmitted).toBe(true)
		expect(delivered.report?.B).toBe(true)
		expect(delivered.report?.Q).toBe(true)
		expect(delivered.report?.C['NA-C1']).toBe(true)
		expect(delivered.snapshot.work.delivery?.selectedExecutionIds).toEqual([
			legit.id,
			contrast.id,
		])

		const closed = await prepareNubeAndinaSnapshot({
			snapshot: {
				...delivered.snapshot,
				work: {
					...delivered.snapshot.work,
					reportDraft: 'Informe final del incidente.',
				},
			},
			previous: delivered.snapshot,
			checkpoint: 'report',
			serverRevision: 3,
			storedAt: AT,
		})
		expect(closed.snapshot.state.reportSubmitted).toBe(true)
		expect(closed.snapshot.work.reportDraft).toBe(
			'Informe final del incidente.',
		)
		expect(closed.snapshot.work.closure).toBeNull()
	})

	it('rejects a selected check from another revision', async () => {
		const diagnosed = await prepareNubeAndinaSnapshot({
			snapshot: snapshot({
				work: {
					diagnosisDraft: 'No lo sé',
					deliverableDrafts: {
						...emptyNubeAndinaWork().deliverableDrafts,
						diagnosis: DIAGNOSIS,
					},
				},
			}),
			checkpoint: 'diagnosis',
			serverRevision: 1,
			storedAt: AT,
		})
		const other = {
			...REVISION,
			id: 'R0',
			number: 0,
		}
		const stale = await execution('NA-EX-001', 'S01', other)
		const contrast = await execution('NA-EX-002', 'S04', REVISION)
		await expect(
			prepareNubeAndinaSnapshot({
				snapshot: {
					...diagnosed.snapshot,
					state: {
						...diagnosed.snapshot.state,
						executions: [stale, contrast],
					},
					work: {
						...diagnosed.snapshot.work,
						decision: 'Revisión',
						interpretation: 'Interpretación',
						interventionReady: true,
						selectedRoutineExecutionId: stale.id,
						selectedContrastExecutionId: contrast.id,
					},
				},
				previous: diagnosed.snapshot,
				checkpoint: 'technical',
				serverRevision: 2,
				storedAt: AT,
			}),
		).rejects.toThrow(/otra revisión|corresponder/i)
	})

	it('allows a technical delivery that declares pending checks', async () => {
		const diagnosed = await prepareNubeAndinaSnapshot({
			snapshot: snapshot({
				work: {
					diagnosisDraft: 'No lo sé',
					deliverableDrafts: {
						...emptyNubeAndinaWork().deliverableDrafts,
						diagnosis: DIAGNOSIS,
					},
				},
			}),
			checkpoint: 'diagnosis',
			serverRevision: 1,
			storedAt: AT,
		})
		const delivered = await prepareNubeAndinaSnapshot({
			snapshot: {
				...diagnosed.snapshot,
				work: {
					...diagnosed.snapshot.work,
					decision: 'Revisión pendiente',
					interpretation: 'Sin comprobaciones actuales.',
					interventionReady: true,
					pendingChecks: 'Faltan pruebas actuales de la revisión aplicada.',
				},
			},
			previous: diagnosed.snapshot,
			checkpoint: 'technical',
			serverRevision: 2,
			storedAt: AT,
		})
		expect(delivered.snapshot.state.artifactSubmitted).toBe(true)
		expect(delivered.snapshot.work.delivery?.pendingChecks).toMatch(/Faltan/)
	})

	it('keeps the previous delivery as a superseded antecedent when reopening', async () => {
		const diagnosed = await prepareNubeAndinaSnapshot({
			snapshot: snapshot({
				work: {
					diagnosisDraft: 'No lo sé',
					deliverableDrafts: {
						...emptyNubeAndinaWork().deliverableDrafts,
						diagnosis: DIAGNOSIS,
					},
				},
			}),
			checkpoint: 'diagnosis',
			serverRevision: 1,
			storedAt: AT,
		})
		const legit = await execution('NA-EX-001', 'S01', REVISION)
		const contrast = await execution('NA-EX-002', 'S04', REVISION)
		const delivered = await prepareNubeAndinaSnapshot({
			snapshot: {
				...diagnosed.snapshot,
				state: { ...diagnosed.snapshot.state, executions: [legit, contrast] },
				work: {
					...diagnosed.snapshot.work,
					decision: 'Campos definidos',
					interpretation: 'Sin efectos en la muestra.',
					interventionReady: true,
					selectedRoutineExecutionId: legit.id,
					selectedContrastExecutionId: contrast.id,
				},
			},
			previous: diagnosed.snapshot,
			checkpoint: 'technical',
			serverRevision: 2,
			storedAt: AT,
		})
		const reopenDraft = await prepareNubeAndinaSnapshot({
			snapshot: {
				...delivered.snapshot,
				state: {
					...delivered.snapshot.state,
					artifactSubmitted: false,
					reopenCount: 1,
				},
			},
			previous: delivered.snapshot,
			checkpoint: 'draft',
			serverRevision: 3,
			storedAt: AT,
		})
		expect(reopenDraft.snapshot.state.artifactSubmitted).toBe(false)
		expect(reopenDraft.snapshot.state.reopenCount).toBe(1)

		const reopened = await prepareNubeAndinaSnapshot({
			snapshot: {
				...reopenDraft.snapshot,
				work: {
					...reopenDraft.snapshot.work,
					decision: 'Campos definidos y dependencia revisada',
				},
			},
			previous: reopenDraft.snapshot,
			checkpoint: 'technical',
			serverRevision: 4,
			storedAt: AT,
		})
		expect(reopened.snapshot.work.supersededDeliveries).toHaveLength(1)
		expect(reopened.snapshot.work.delivery?.decision).toMatch(/dependencia/)
	})
})

async function reviewFor(
	state: ReturnType<typeof createNubeAndinaCaseState>,
	overrides: Partial<NdReview> = {},
): Promise<NdReview> {
	const applied = state.appliedRevision
	const savedRevisionId =
		overrides.savedRevisionId === undefined
			? (state.savedRevision?.id ?? null)
			: overrides.savedRevisionId
	const evaluation = await evaluateNubeAndinaReview(
		applied,
		applied.id,
		savedRevisionId,
		'client',
	)
	const profile3 = isNdProfileDiff(applied.diff)
	return {
		reviewId: 'review-1',
		at: AT,
		verifierVersion: profile3 ? ND_REVIEW_VERSION : ND_LEGACY_REVIEW_VERSION,
		dataVersion: profile3 ? ND_FIXTURES_VERSION : ND_LEGACY_FIXTURES_VERSION,
		appliedRevisionId: applied.id,
		appliedRevisionNumber: applied.number,
		savedRevisionId,
		configurationSignature: ndReviewConfigurationSignature(
			applied,
			savedRevisionId,
		),
		conditions: evaluation.conditions,
		incidents: evaluation.incidents,
		revision: (state.reviews?.length ?? 0) + 1,
		...overrides,
	}
}

describe('NubeAndina single closure and automatic review', () => {
	it('closes once with a report on the initial version without sealed diagnosis', async () => {
		const state = {
			...createNubeAndinaCaseState(),
			noticeRead: true,
		}
		const snapshot = {
			state,
			work: {
				...emptyNubeAndinaWork(),
				reportDraft: 'Informe breve con la versión inicial.',
			},
			revision: 0,
			storageError: null,
		}
		const prepared = await prepareNubeAndinaSnapshot({
			snapshot,
			checkpoint: 'report',
			serverRevision: 1,
			storedAt: AT,
			flow: ND_FLOW_VERSION,
		})
		expect(prepared.snapshot.state.artifactSubmitted).toBe(true)
		expect(prepared.snapshot.state.reportSubmitted).toBe(true)
		expect(prepared.snapshot.state.sealedDiagnosis).toBeNull()
		expect(prepared.snapshot.work.closure).toMatchObject({
			report: 'Informe breve con la versión inicial.',
			diagnosis: '',
			decision: '',
			appliedRevision: ND_PROFILE_INITIAL_REVISION,
		})
		expect(prepared.snapshot.work.closure?.versions).toEqual({
			flow: ND_FLOW_VERSION,
			review: ND_REVIEW_VERSION,
			fixtures: ND_FIXTURES_VERSION,
			verifier: ND_VERIFIER_VERSION,
		})
		expect(prepared.report?.Q).toBe(false)

		const withoutFlow = await prepareNubeAndinaSnapshot({
			snapshot,
			checkpoint: 'report',
			serverRevision: 1,
			storedAt: AT,
		})
		expect(withoutFlow.snapshot.work.closure?.versions.flow).toBe(
			ND_FLOW_VERSION,
		)
	})

	it('validates persisted review results and preserves client incidents with provenance', async () => {
		const baseState = {
			...createNubeAndinaCaseState(),
			noticeRead: true,
			appliedRevision: REVISION,
			revisions: [REVISION],
		}
		const review = await reviewFor(baseState)
		const withReview = {
			state: { ...baseState, reviews: [review] },
			work: {
				...emptyNubeAndinaWork(),
				reportDraft: 'Informe final.',
			},
			revision: 1,
			storageError: null,
		}
		const prepared = await prepareNubeAndinaSnapshot({
			snapshot: withReview,
			checkpoint: 'report',
			serverRevision: 2,
			storedAt: AT,
			flow: ND_LEGACY_FLOW_VERSION,
		})
		expect(prepared.snapshot.state.reviews).toEqual([review])
		expect(prepared.snapshot.work.closure?.reviews).toEqual([review])
		expect(prepared.report?.Q).toBe(true)
		expect(prepared.report?.C['NA-C1']).toBe(true)

		const incidentReview: NdReview = {
			...review,
			conditions: review.conditions.map((condition, index) =>
				index === 1
					? {
							conditionId: 'valid_sessions' as const,
							status: 'incident' as const,
							summary: ND_REVIEW_INCIDENT_SUMMARY,
						}
					: condition,
			),
			incidents: [
				{
					conditionId: 'valid_sessions',
					source: 'client',
					detail: ND_REVIEW_INCIDENT_SUMMARY,
				},
			],
		}
		const preserved = await prepareNubeAndinaSnapshot({
			snapshot: {
				...withReview,
				state: { ...baseState, reviews: [incidentReview] },
			},
			checkpoint: 'report',
			serverRevision: 2,
			storedAt: AT,
			flow: ND_LEGACY_FLOW_VERSION,
		})
		expect(preserved.snapshot.state.reviews[0]?.conditions[1]?.status).toBe(
			'incident',
		)
		expect(preserved.snapshot.state.reviews[0]?.incidents[0]?.source).toBe(
			'client',
		)

		const tamperedReview: NdReview = {
			...review,
			conditions: review.conditions.map((condition, index) =>
				index === 1
					? {
							conditionId: 'valid_sessions' as const,
							status: 'not_met' as const,
							summary: 'Resultado inventado.',
						}
					: condition,
			),
		}
		await expect(
			prepareNubeAndinaSnapshot({
				snapshot: {
					...withReview,
					state: { ...baseState, reviews: [tamperedReview] },
				},
				checkpoint: 'report',
				serverRevision: 2,
				storedAt: AT,
				flow: ND_LEGACY_FLOW_VERSION,
			}),
		).rejects.toThrow(/no coinciden/)

		await expect(
			prepareNubeAndinaSnapshot({
				snapshot: {
					...withReview,
					state: {
						...baseState,
						reviews: [{ ...review, appliedRevisionId: 'R9' }],
					},
				},
				checkpoint: 'report',
				serverRevision: 2,
				storedAt: AT,
				flow: ND_LEGACY_FLOW_VERSION,
			}),
		).rejects.toThrow(/revisión conocida/)

		await expect(
			prepareNubeAndinaSnapshot({
				snapshot: {
					...withReview,
					state: {
						...baseState,
						reviews: [{ ...review, configurationSignature: 'inventada' }],
					},
				},
				checkpoint: 'report',
				serverRevision: 2,
				storedAt: AT,
				flow: ND_LEGACY_FLOW_VERSION,
			}),
		).rejects.toThrow(/identidad/)
	})

	it('rejects saved executions whose result does not match the known revision', async () => {
		const legit = await execution('NA-EX-001', 'S01', REVISION)
		const saved = {
			...legit,
			id: 'NA-EX-002',
			fixtureId: 'SAVED-1',
		}
		const review = await reviewFor({
			...createNubeAndinaCaseState(),
			appliedRevision: REVISION,
			revisions: [REVISION],
		})
		const state = {
			...createNubeAndinaCaseState(),
			noticeRead: true,
			appliedRevision: REVISION,
			revisions: [REVISION],
			reviews: [review],
			executions: [legit, saved],
		}
		const snapshot = {
			state,
			work: {
				...emptyNubeAndinaWork(),
				reportDraft: 'Informe con ejecuciones propias.',
			},
			revision: 2,
			storageError: null,
		}
		const prepared = await prepareNubeAndinaSnapshot({
			snapshot,
			checkpoint: 'report',
			serverRevision: 3,
			storedAt: AT,
			flow: ND_LEGACY_FLOW_VERSION,
		})
		const tests = nubeAndinaStudentTests(prepared.snapshot)
		expect(tests.map((test) => test.testId)).toEqual([
			'NA-EX-001:S01',
			'NA-EX-002:SAVED-1',
			'review-1:automatic_intervention_review',
		])
		expect(tests[0]).toMatchObject({
			fixtureId: `${ND_LEGACY_FIXTURES_VERSION}:S01`,
			instrumentId: 'nubeandina_restore_session',
			outcome: 'pass',
			input: 'S01',
			observedAt: AT,
		})
		expect(tests[0]?.observedResult).toMatch(/origen=student/)
		expect(tests[0]?.effectiveVersion).toContain('N3/staged/1.4.0')
		expect(tests[1]).toMatchObject({
			fixtureId: `${ND_LEGACY_FIXTURES_VERSION}:SAVED-1`,
			outcome: 'pass',
		})
		expect(tests[2]).toMatchObject({
			fixtureId: `${review.dataVersion}:intervention-review:${review.configurationSignature}`,
			instrumentId: 'automatic_intervention_review',
			outcome: 'pass',
			input: review.appliedRevisionId,
			observedAt: review.at,
			effectiveVersion: review.configurationSignature,
		})
		expect(
			tests[2]?.observedResult?.split(',').map((entry) => entry.split(':')[1]),
		).toEqual(ND_REVIEW_CONDITIONS.map(() => 'met'))
		expect(tests.every((test) => !/^NA-(B|Q|C)\d/.test(test.testId))).toBe(true)

		const altered = {
			...legit,
			status: 'rejected' as const,
			reason: 'integrity',
		}
		await expect(
			prepareNubeAndinaSnapshot({
				snapshot: { ...snapshot, state: { ...state, executions: [altered] } },
				checkpoint: 'report',
				serverRevision: 3,
				storedAt: AT,
				flow: ND_LEGACY_FLOW_VERSION,
			}),
		).rejects.toThrow(/no coincide/)

		await expect(
			prepareNubeAndinaSnapshot({
				snapshot: {
					...snapshot,
					state: {
						...state,
						executions: [legit, { ...saved, revisionId: 'R9' }],
					},
				},
				checkpoint: 'report',
				serverRevision: 3,
				storedAt: AT,
				flow: ND_LEGACY_FLOW_VERSION,
			}),
		).rejects.toThrow(/revisión conocida/)
	})

	it('keeps a review current on drafts but stale on saved or applied changes', async () => {
		const state = createNubeAndinaCaseState()
		const review = await reviewFor(state)
		expect(isNdReviewCurrent(review, state)).toBe(true)
		const draft = {
			...state,
			draftRevision: {
				...ND_INITIAL_REVISION,
				id: 'R1',
				number: 1,
				diff: 'N3' as const,
				savedAt: AT,
				appliedAt: null,
			},
		}
		expect(isNdReviewCurrent(review, draft)).toBe(true)
		const saved = {
			...state,
			appliedRevision: { ...ND_INITIAL_REVISION },
			savedRevision: {
				...ND_INITIAL_REVISION,
				id: 'R1',
				number: 1,
				savedAt: AT,
				appliedAt: null,
			},
		}
		expect(isNdReviewCurrent(review, saved)).toBe(false)
		const applied = {
			...state,
			appliedRevision: REVISION,
			revisions: [REVISION],
		}
		expect(isNdReviewCurrent(review, applied)).toBe(false)
		expect(
			ndReviewConfigurationSignature(
				{ ...ND_INITIAL_REVISION, diff: 'N3' },
				null,
			),
		).not.toBe(ndReviewConfigurationSignature(ND_INITIAL_REVISION, null))
	})

	it('accepts legacy snapshots without service operations and validates the additive log', async () => {
		const legacyState: Partial<ReturnType<typeof createNubeAndinaCaseState>> = {
			...createNubeAndinaCaseState(),
		}
		delete legacyState.serviceOperations
		const base = {
			state: {
				...legacyState,
				noticeRead: true,
			},
			work: {
				...emptyNubeAndinaWork(),
				reportDraft: 'Informe en preparación.',
			},
			revision: 1,
			storageError: null,
		}
		const prepared = await prepareNubeAndinaSnapshot({
			snapshot: base,
			checkpoint: 'draft',
			serverRevision: 2,
			storedAt: AT,
			flow: ND_FLOW_VERSION,
		})
		expect(prepared.snapshot.state.serviceOperations).toEqual([])
		const withOperations = {
			...base,
			state: {
				...createNubeAndinaCaseState(),
				noticeRead: true,
				serviceOperations: [
					{
						id: 'SVC-1',
						at: AT,
						action: 'restart',
						outcome: 'success',
					},
				],
			},
		}
		const accepted = await prepareNubeAndinaSnapshot({
			snapshot: withOperations,
			checkpoint: 'draft',
			serverRevision: 2,
			storedAt: AT,
			flow: ND_FLOW_VERSION,
		})
		expect(accepted.snapshot.state.serviceOperations).toEqual([
			{
				id: 'SVC-1',
				at: AT,
				action: 'restart',
				outcome: 'success',
			},
		])
		await expect(
			prepareNubeAndinaSnapshot({
				snapshot: {
					...withOperations,
					state: {
						...withOperations.state,
						serviceOperations: [
							{
								id: 'SVC-1',
								at: AT,
								action: 'unknown',
								outcome: 'success',
							},
						] as never,
					},
				},
				checkpoint: 'draft',
				serverRevision: 2,
				storedAt: AT,
				flow: ND_FLOW_VERSION,
			}),
		).rejects.toThrow(/Operaciones del servicio inválidas/)
	})

	it('accepts legacy saved sessions and event views without rewriting history', async () => {
		const legacySession = {
			id: 'SAVED-1',
			label: 'Programa del encuentro · guardada 1',
			sessionName: 'Programa del encuentro',
			protocol: 'blob',
			payload: 'legacy-payload',
			tag: 'tag',
			handle: 'SID-7-C',
			savedAt: AT,
			session: {
				owner: 'org-7',
				expiresAt: '2026-10-20T11:00:00Z',
				data: { type: 'WorkspaceSession' },
			},
		} as const
		const eventSession = {
			...legacySession,
			id: 'SAVED-2',
			label: 'Congreso de tecnología · guardada 2',
			sessionName: 'Congreso de tecnología',
			eventId: 'congreso-tecnologia',
			handle: 'SID-7-D',
		} as const
		const base = {
			state: {
				...createNubeAndinaCaseState(),
				noticeRead: true,
				savedSessions: [legacySession, eventSession],
			},
			work: {
				...emptyNubeAndinaWork(),
				reportDraft: 'Informe en preparación.',
			},
			revision: 1,
			storageError: null,
		}
		const prepared = await prepareNubeAndinaSnapshot({
			snapshot: base,
			checkpoint: 'draft',
			serverRevision: 2,
			storedAt: AT,
			flow: ND_FLOW_VERSION,
		})
		expect(prepared.snapshot.state.savedSessions).toEqual([
			legacySession,
			eventSession,
		])
		expect(prepared.snapshot.state.savedSessions[0]?.eventId).toBeUndefined()
		expect(prepared.snapshot.state.savedSessions[1]?.eventId).toBe(
			'congreso-tecnologia',
		)
		await expect(
			prepareNubeAndinaSnapshot({
				snapshot: {
					...base,
					state: {
						...base.state,
						savedSessions: [{ ...legacySession, eventId: '   ' }] as never,
					},
				},
				checkpoint: 'draft',
				serverRevision: 2,
				storedAt: AT,
				flow: ND_FLOW_VERSION,
			}),
		).rejects.toThrow(/Sesiones guardadas inválidas/)
	})

	it('accepts stored executions whose object keys were reordered by JSON storage', async () => {
		const reverseKeys = <T>(value: T): T => {
			if (Array.isArray(value)) {
				return value.map((entry) => reverseKeys(entry)) as T
			}
			if (value && typeof value === 'object') {
				return Object.fromEntries(
					Object.entries(value as Record<string, unknown>)
						.reverse()
						.map(([key, entry]) => [key, reverseKeys(entry)]),
				) as T
			}
			return value
		}
		const stored = await execution('NA-EX-001', 'S01', REVISION)
		const reordered: NdExecution = {
			...stored,
			before: reverseKeys(stored.before),
			after: reverseKeys(stored.after),
		}
		const draftRevision: NdRevision = {
			...REVISION,
			id: 'R2',
			number: 2,
			diff: 'O4',
			commit: 'staged',
			label: 'Opción 4',
			appliedAt: null,
		}
		const base = snapshot({ executions: [reordered] })
		const prepared = await prepareNubeAndinaSnapshot({
			snapshot: {
				...base,
				state: { ...base.state, draftRevision },
			},
			checkpoint: 'draft',
			serverRevision: 2,
			storedAt: AT,
			flow: ND_FLOW_VERSION,
		})
		expect(prepared.snapshot.state.executions[0]?.id).toBe('NA-EX-001')
		expect(prepared.snapshot.state.draftRevision).toEqual(draftRevision)
	})
})
