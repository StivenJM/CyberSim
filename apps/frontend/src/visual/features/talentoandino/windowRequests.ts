export type TaWindowId =
	| 'talentoandinoCorreo'
	| 'talentoandinoPortal'
	| 'talentoandinoVsCode'

export type TaPortalView =
	| 'applications'
	| 'files'
	| 'records'
	| 'checks'
	| 'service'

export interface TaWindowRequest {
	readonly window: TaWindowId
	readonly view?: TaPortalView
}

let pendingWindow: TaWindowRequest | null = null
let pendingLaunch = false
const windowListeners = new Set<() => void>()
const launchListeners = new Set<() => void>()

export function requestTaWindow(request: TaWindowRequest) {
	pendingWindow = request
	for (const listener of windowListeners) listener()
}

export function consumeTaWindowRequest(): TaWindowRequest | null {
	const current = pendingWindow
	pendingWindow = null
	return current
}

export function subscribeTaWindowRequests(listener: () => void) {
	windowListeners.add(listener)
	return () => {
		windowListeners.delete(listener)
	}
}

export function requestTaLaunch() {
	pendingLaunch = true
	for (const listener of launchListeners) listener()
}

export function hasPendingTaLaunch(): boolean {
	return pendingLaunch
}

export function clearTaLaunch() {
	pendingLaunch = false
}

export function subscribeTaLaunch(listener: () => void) {
	launchListeners.add(listener)
	return () => {
		launchListeners.delete(listener)
	}
}
