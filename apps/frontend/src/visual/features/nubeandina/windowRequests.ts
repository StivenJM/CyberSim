export type NdWindowId =
	| 'nubeandinaCorreo'
	| 'nubeandinaPortal'
	| 'nubeandinaVsCode'
	| 'nubeandinaDespliegue'

export type NdLegacyWindowId = NdWindowId | 'nubeandinaAdministracion'
export type NdPortalView = 'sessions'
export type NdDespliegueView = 'servicio' | 'registros'
export type NdLegacyPortalView = 'sessions' | 'samples' | 'records' | 'service'
export type NdLegacyAdministrationView = 'evidencias' | 'registros'

export interface NdWindowRequest {
	readonly window: NdLegacyWindowId
	readonly view?:
		| NdPortalView
		| NdDespliegueView
		| NdLegacyPortalView
		| NdLegacyAdministrationView
}

export interface NdResolvedWindowRequest {
	readonly window: NdWindowId
	readonly view?: NdPortalView | NdDespliegueView
	readonly notice?: string
}

export const ND_LEGACY_EVIDENCE_NOTICE =
	'Las evidencias preparadas ya no están disponibles como aplicación separada. Se muestran los registros del servicio.'

let pendingWindow: NdResolvedWindowRequest | null = null
let pendingLaunch = false
const windowListeners = new Set<() => void>()
const launchListeners = new Set<() => void>()

function normalizeRequest(request: NdWindowRequest): NdResolvedWindowRequest {
	const view = request.view
	if (request.window === 'nubeandinaPortal') {
		if (view === 'samples')
			return {
				window: 'nubeandinaDespliegue',
				view: 'registros',
				notice: ND_LEGACY_EVIDENCE_NOTICE,
			}
		if (view === 'records' || view === 'registros')
			return { window: 'nubeandinaDespliegue', view: 'registros' }
		if (view === 'service' || view === 'servicio')
			return { window: 'nubeandinaDespliegue', view: 'servicio' }
		return { window: 'nubeandinaPortal' }
	}
	if (request.window === 'nubeandinaAdministracion') {
		if (view === 'service' || view === 'servicio')
			return { window: 'nubeandinaDespliegue', view: 'servicio' }
		if (view === 'records' || view === 'registros')
			return { window: 'nubeandinaDespliegue', view: 'registros' }
		return {
			window: 'nubeandinaDespliegue',
			view: 'registros',
			notice: ND_LEGACY_EVIDENCE_NOTICE,
		}
	}
	if (request.window === 'nubeandinaDespliegue') {
		if (view === 'samples' || view === 'evidencias')
			return {
				window: 'nubeandinaDespliegue',
				view: 'registros',
				notice: ND_LEGACY_EVIDENCE_NOTICE,
			}
		if (view === 'records' || view === 'registros')
			return { window: 'nubeandinaDespliegue', view: 'registros' }
		if (view === 'service' || view === 'servicio')
			return { window: 'nubeandinaDespliegue', view: 'servicio' }
		return { window: 'nubeandinaDespliegue' }
	}
	return { window: request.window }
}

export function requestNdWindow(request: NdWindowRequest) {
	pendingWindow = normalizeRequest(request)
	for (const listener of windowListeners) listener()
}

export function consumeNdWindowRequest(): NdResolvedWindowRequest | null {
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
