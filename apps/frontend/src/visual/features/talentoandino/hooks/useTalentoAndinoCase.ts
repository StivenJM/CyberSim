import { useSyncExternalStore } from 'react'

import { useEscenario } from '../../../common/contexts'
import { scenarioRevisionId } from '../../activity-registry/core/resources'
import { talentoAndinoStore } from '../state/caseProgress'

export function useTalentoAndinoCase() {
	const { escenario } = useEscenario()
	const store = talentoAndinoStore(
		escenario ? scenarioRevisionId(escenario) : 'unknown',
	)
	const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot)
	return { ...snapshot, store }
}
