import { describe, expect, it } from 'vitest'

import {
	base64,
	createNubeAndinaCaseState,
	createNubeAndinaState,
	documentById,
	emptyNubeAndinaWork,
	type NdExecution,
	type NdRevision,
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
