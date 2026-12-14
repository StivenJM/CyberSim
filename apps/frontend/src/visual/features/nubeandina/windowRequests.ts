export type NdWindowId =
	| 'nubeandinaCorreo'
	| 'nubeandinaPortal'
	| 'nubeandinaVsCode'

export type NdPortalView = 'sessions' | 'samples' | 'records' | 'service'

export interface NdWindowRequest {
	readonly window: NdWindowId
	readonly view?: NdPortalView
}

let pendingWindow: NdWindowRequest | null = null
let pendingLaunch = false
const windowListeners = new Set<() => void>()
const launchListeners = new Set<() => void>()

export function requestNdWindow(request: NdWindowRequest) {
	pendingWindow = request
	for (const listener of windowListeners) listener()
}

export function consumeNdWindowRequest(): NdWindowRequest | null {
	const current = pendingWindow
	pendingWindow = null
	return current
}

export function subscribeNdWindowRequests(listener: () => void) {
	windowListeners.add(listener)
	return () => {
		windowListeners.delete(listener)
	}
}

export function requestNdLaunch() {
	pendingLaunch = true
	for (const listener of launchListeners) listener()
}

export function hasPendingNdLaunch(): boolean {
	return pendingLaunch
}

export function clearNdLaunch() {
	pendingLaunch = false
}

export function subscribeNdLaunch(listener: () => void) {
	launchListeners.add(listener)
	return () => {
		launchListeners.delete(listener)
	}
}
