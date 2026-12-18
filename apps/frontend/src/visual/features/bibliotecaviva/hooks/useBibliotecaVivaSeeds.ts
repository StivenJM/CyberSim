import { BV_INITIAL_CONFIG, BV_INITIAL_REVISION } from '@cybersim/exercises'
import { useEffect } from 'react'

import { executeBvSearch } from '../engine'
import { useBibliotecaVivaCase } from './useBibliotecaVivaCase'

const SEEDS = [
	{ id: 'BV-015', at: '2026-10-26T09:08:00-05:00', title: 'redes' },
	{ id: 'BV-016', at: '2026-10-26T09:09:00-05:00', title: 'SQL sin atajos' },
	{
		id: 'BV-017',
		at: '2026-10-26T09:10:00-05:00',
		title: "')) > 0 OR 1=1 --",
	},
] as const

/**
 * The three report entries are generated once by the same SQLite adapter and
 * constructor as the portal. They are immutable afterwards.
 */
export function useBibliotecaVivaSeeds() {
	const { state, store } = useBibliotecaVivaCase()
	useEffect(() => {
		if (state.seedReady || state.executions.length > 0) return
		let cancelled = false
		void (async () => {
			let executions = []
			try {
				for (const seed of SEEDS) {
					executions.push(
						await executeBvSearch({
							id: seed.id,
							at: seed.at,
							config: BV_INITIAL_CONFIG,
							title: seed.title,
							sessionId: 'S101',
							revisionId: BV_INITIAL_REVISION.id,
							revisionNumber: BV_INITIAL_REVISION.number,
							origin: 'seed',
						}),
					)
				}
			} catch {
				executions = []
			}
			if (cancelled) return
			await store
				.run({ kind: 'seed_executions', executions })
				.catch(() => undefined)
		})()
		return () => {
			cancelled = true
		}
	}, [state.executions.length, state.seedReady, store])
}
