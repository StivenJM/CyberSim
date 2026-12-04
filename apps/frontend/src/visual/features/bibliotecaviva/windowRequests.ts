export type BvWindowId =
	| 'bibliotecavivaCorreo'
	| 'bibliotecavivaPortal'
	| 'bibliotecavivaVsCode'

export type BvPortalView = 'loans' | 'registry'

export interface BvWindowRequest {
	readonly window: BvWindowId
	readonly view?: BvPortalView
}

let pendingWindow: BvWindowRequest | null = null
let pendingLaunch = false
const windowListeners = new Set<() => void>()
const launchListeners = new Set<() => void>()

export function requestBvWindow(request: BvWindowRequest) {
	pendingWindow = request
	for (const listener of windowListeners) listener()
}

export function consumeBvWindowRequest(): BvWindowRequest | null {
	const current = pendingWindow
	pendingWindow = null
	return current
}

export function subscribeBvWindowRequests(listener: () => void) {
	windowListeners.add(listener)
	return () => {
		windowListeners.delete(listener)
	}
}

export function requestBvLaunch() {
	pendingLaunch = true
	for (const listener of launchListeners) listener()
}

export function hasPendingBvLaunch(): boolean {
	return pendingLaunch
}

export function clearBvLaunch() {
	pendingLaunch = false
}

export function subscribeBvLaunch(listener: () => void) {
	launchListeners.add(listener)
	return () => {
		launchListeners.delete(listener)
	}
}
