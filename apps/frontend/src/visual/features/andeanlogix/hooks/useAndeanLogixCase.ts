import { useSyncExternalStore } from 'react'

import { useEscenario } from '../../../common/contexts'
import { scenarioRevisionId } from '../../activity-registry/core/resources'
import { andeanLogixStore } from '../state/caseProgress'

export function useAndeanLogixCase() {
	const { escenario } = useEscenario()
	const store = andeanLogixStore(
		escenario ? scenarioRevisionId(escenario) : 'unknown',
	)
	const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot)
	return { ...snapshot, store }
}
