export type NdWindowId =
	| 'nubeandinaCorreo'
	| 'nubeandinaPortal'
	| 'nubeandinaAdministracion'
	| 'nubeandinaVsCode'
	| 'nubeandinaDespliegue'

export type NdPortalView = 'sessions'
export type NdAdministracionView = 'evidencias' | 'registros'

export type NdLegacyPortalView = 'sessions' | 'samples' | 'records' | 'service'

export interface NdWindowRequest {
	readonly window: NdWindowId
	readonly view?: NdPortalView | NdAdministracionView | NdLegacyPortalView
}

let pendingWindow: NdWindowRequest | null = null
let pendingLaunch = false
const windowListeners = new Set<() => void>()
const launchListeners = new Set<() => void>()

function normalizeRequest(request: NdWindowRequest): NdWindowRequest {
	const view = request.view as
		| NdLegacyPortalView
		| NdAdministracionView
		| undefined
	if (request.window === 'nubeandinaPortal') {
		if (view === 'samples')
			return { window: 'nubeandinaAdministracion', view: 'evidencias' }
		if (view === 'records')
			return { window: 'nubeandinaAdministracion', view: 'registros' }
		if (view === 'service') return { window: 'nubeandinaDespliegue' }
		return { window: 'nubeandinaPortal' }
	}
	if (request.window === 'nubeandinaAdministracion') {
		if (view === 'service') return { window: 'nubeandinaDespliegue' }
		if (view === 'records' || view === 'registros')
			return { window: 'nubeandinaAdministracion', view: 'registros' }
		return { window: 'nubeandinaAdministracion', view: 'evidencias' }
	}
	return request
}

export function requestNdWindow(request: NdWindowRequest) {
	pendingWindow = normalizeRequest(request)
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
