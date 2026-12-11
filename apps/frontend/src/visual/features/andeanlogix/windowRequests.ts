export type AlWindowId =
	| 'andeanlogixCorreo'
	| 'andeanlogixPortal'
	| 'andeanlogixVsCode'
	| 'andeanlogixInspector'

export type AlPortalView = 'tracking' | 'panel' | 'expediente' | 'config'

export interface AlWindowRequest {
	readonly window: AlWindowId
	readonly view?: AlPortalView
}

let pendingWindow: AlWindowRequest | null = null
let pendingLaunch = false
const windowListeners = new Set<() => void>()
const launchListeners = new Set<() => void>()

export function requestAlWindow(request: AlWindowRequest) {
	pendingWindow = request
	for (const listener of windowListeners) listener()
}

export function consumeAlWindowRequest(): AlWindowRequest | null {
	const current = pendingWindow
	pendingWindow = null
	return current
}

export function subscribeAlWindowRequests(listener: () => void) {
	windowListeners.add(listener)
	return () => {
		windowListeners.delete(listener)
	}
}

export function requestAlLaunch() {
	pendingLaunch = true
	for (const listener of launchListeners) listener()
}

export function hasPendingAlLaunch(): boolean {
	return pendingLaunch
}

export function clearAlLaunch() {
	pendingLaunch = false
}

export function subscribeAlLaunch(listener: () => void) {
	launchListeners.add(listener)
	return () => {
		launchListeners.delete(listener)
	}
}
