import { useSyncExternalStore } from 'react'

import { useEscenario } from '../../../common/contexts'
import { scenarioRevisionId } from '../../activity-registry/core/resources'
import { nubeAndinaStore } from '../state/caseProgress'

export function useNubeAndinaCase() {
	const { escenario } = useEscenario()
	const store = nubeAndinaStore(
		escenario ? scenarioRevisionId(escenario) : 'unknown',
	)
	const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot)
	return { ...snapshot, store }
}
