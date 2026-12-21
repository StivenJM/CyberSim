import {
	documentById,
	isNdProfileDiff,
	ND_INITIAL_REVISION,
	type NdExecution,
} from '@cybersim/exercises'
import { useEffect } from 'react'

import { executeNdSample } from '../engine'
import { useNubeAndinaCase } from './useNubeAndinaCase'

const ANTECEDENTS = [
	{ id: 'NA-ANT-01', at: '2026-10-20T09:10:00Z', documentId: 'S01' },
	{ id: 'NA-ANT-02', at: '2026-10-20T09:20:00Z', documentId: 'S04' },
	{ id: 'NA-ANT-03', at: '2026-10-20T09:25:00Z', documentId: 'S07' },
] as const

/**
 * The three antecedents are generated once by the same model as the portal.
 * They are immutable afterwards and remain available after any correction.
 */
export function useNubeAndinaSeeds() {
	const { state, store } = useNubeAndinaCase()
	useEffect(() => {
		if (isNdProfileDiff(state.appliedRevision.diff)) return
		if (state.seedReady || state.executions.length > 0) return
		let cancelled = false
		void (async () => {
			const executions: NdExecution[] = []
			for (const seed of ANTECEDENTS) {
				const document = documentById(seed.documentId)
				if (!document) continue
				executions.push(
					await executeNdSample({
						id: seed.id,
						at: seed.at,
						document,
						revision: ND_INITIAL_REVISION,
						origin: 'antecedent',
						savedSessions: state.savedSessions,
					}),
				)
			}
			if (cancelled) return
			await store
				.run({ kind: 'seed_executions', executions })
				.catch(() => undefined)
		})()
		return () => {
			cancelled = true
		}
	}, [state.executions.length, state.savedSessions, state.seedReady, store])
}
