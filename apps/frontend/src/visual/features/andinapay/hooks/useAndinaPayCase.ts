import { useSyncExternalStore } from 'react'
import { andinaPayStore } from '../state/caseProgress'

export function useAndinaPayCase() {
	const store = andinaPayStore()
	const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot)
	return { ...snapshot, store }
}
