import { useSyncExternalStore } from 'react'

import { useEscenario } from '../../../common/contexts'
import { scenarioRevisionId } from '../../activity-registry/core/resources'
import { bibliotecaVivaStore } from '../state/caseProgress'

export function useBibliotecaVivaCase() {
	const { escenario } = useEscenario()
	const store = bibliotecaVivaStore(
		escenario ? scenarioRevisionId(escenario) : 'unknown',
	)
	const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot)
	return { ...snapshot, store }
}
