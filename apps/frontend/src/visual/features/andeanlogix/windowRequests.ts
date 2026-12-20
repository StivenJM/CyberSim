export type AlWindowId =
	| 'andeanlogixCorreo'
	| 'andeanlogixPortal'
	| 'andeanlogixAdministracion'
	| 'andeanlogixVsCode'
	| 'andeanlogixDespliegue'

export type AlPortalView = 'tracking'
export type AlAdministracionView = 'envios'
export type AlDespliegueView = 'servicio' | 'registros'

/** Legacy view names kept only to route old requests to the new destinations. */
export type AlLegacyPortalView = 'tracking' | 'panel' | 'expediente' | 'config'

export interface AlWindowRequest {
	readonly window: AlWindowId
	readonly view?:
		| AlPortalView
		| AlAdministracionView
		| AlDespliegueView
		| AlLegacyPortalView
		| 'registros'
}

let pendingWindow: AlWindowRequest | null = null
let pendingLaunch = false
const windowListeners = new Set<() => void>()
const launchListeners = new Set<() => void>()

function normalizeRequest(request: AlWindowRequest): AlWindowRequest {
	if (request.window === 'andeanlogixPortal') {
		const view = request.view as AlLegacyPortalView | 'registros' | undefined
		if (view === 'registros')
			return { window: 'andeanlogixDespliegue', view: 'registros' }
		if (view === 'panel' || view === 'expediente') {
			return { window: 'andeanlogixAdministracion', view: 'envios' }
		}
		if (view === 'config') return { window: 'andeanlogixVsCode' }
		return { window: 'andeanlogixPortal' }
	}
	if (request.window === 'andeanlogixAdministracion') {
		const view = request.view as
			| AlLegacyPortalView
			| AlAdministracionView
			| AlDespliegueView
			| undefined
		if (view === 'registros')
			return { window: 'andeanlogixDespliegue', view: 'registros' }
		if (view === 'config') return { window: 'andeanlogixVsCode' }
		if (view === 'panel' || view === 'expediente')
			return { window: 'andeanlogixAdministracion', view: 'envios' }
		return { window: 'andeanlogixAdministracion', view: 'envios' }
	}
	if (request.window === 'andeanlogixDespliegue') {
		if (request.view === 'registros')
			return { window: 'andeanlogixDespliegue', view: 'registros' }
		if (request.view === 'servicio')
			return { window: 'andeanlogixDespliegue', view: 'servicio' }
	}
	return request
}

export function requestAlWindow(request: AlWindowRequest) {
	pendingWindow = normalizeRequest(request)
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
