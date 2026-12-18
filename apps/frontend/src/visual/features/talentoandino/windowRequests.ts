export type TaWindowId =
	| 'talentoandinoCorreo'
	| 'talentoandinoPortal'
	| 'talentoandinoAdministracion'
	| 'talentoandinoDespliegue'
	| 'talentoandinoVsCode'

export type TaPortalView = 'applications'

export type TaAdministracionView = 'files' | 'records'

export type TaLegacyAdministracionView =
	| TaAdministracionView
	| 'checks'
	| 'service'

export type TaWindowRequest =
	| { readonly window: 'talentoandinoCorreo' }
	| { readonly window: 'talentoandinoPortal'; readonly view?: TaPortalView }
	| {
			readonly window: 'talentoandinoAdministracion'
			readonly view?: TaAdministracionView
	  }
	| { readonly window: 'talentoandinoDespliegue' }
	| { readonly window: 'talentoandinoVsCode' }

/** Old callers that still request a removed internal view. */
export type TaLegacyWindowRequest = {
	readonly window: 'talentoandinoPortal' | 'talentoandinoAdministracion'
	readonly view: TaLegacyAdministracionView | TaPortalView
}

let pendingWindow: TaWindowRequest | null = null
let pendingLaunch = false
const windowListeners = new Set<() => void>()
const launchListeners = new Set<() => void>()

function normalizeRequest(
	request: TaWindowRequest | TaLegacyWindowRequest,
): TaWindowRequest {
	if (
		(request.window === 'talentoandinoPortal' ||
			request.window === 'talentoandinoAdministracion') &&
		request.view !== undefined
	) {
		if (request.view === 'service') {
			return { window: 'talentoandinoDespliegue' }
		}
		if (request.view === 'checks') {
			return { window: 'talentoandinoAdministracion', view: 'records' }
		}
		if (request.view === 'files' || request.view === 'records') {
			return { window: 'talentoandinoAdministracion', view: request.view }
		}
		if (request.view === 'applications') {
			return { window: 'talentoandinoPortal', view: 'applications' }
		}
	}
	return request as TaWindowRequest
}

export function requestTaWindow(
	request: TaWindowRequest | TaLegacyWindowRequest,
) {
	pendingWindow = normalizeRequest(request)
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
