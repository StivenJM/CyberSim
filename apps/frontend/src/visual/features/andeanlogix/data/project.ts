import type { AlConfig, AlGuard } from '@cybersim/exercises'

export const AL_PROJECT_NAME = 'ANDEANLOGIX'

export const AL_README_PATH = 'README.md'
export const AL_ROUTES_PATH = 'src/routes.ts'
export const AL_SESSIONS_PATH = 'src/session-registry.ts'
export const AL_POLICY_PATH = 'src/access-policy.ts'
export const AL_LOGIN_PATH = 'web/login.ts'
export const AL_NETWORK_PATH = 'config/network.conf'
export const AL_MAINTENANCE_PATH = 'config/maintenance.conf'
export const AL_INCIDENT_LOG_PATH = 'logs/incident-access.log'
export const AL_INCIDENT_SHIPMENTS_PATH = 'evidence/incident-shipments.json'

export const AL_PROJECT_FILES = [
	AL_README_PATH,
	AL_ROUTES_PATH,
	AL_SESSIONS_PATH,
	AL_POLICY_PATH,
	AL_LOGIN_PATH,
	AL_NETWORK_PATH,
	AL_MAINTENANCE_PATH,
	AL_INCIDENT_LOG_PATH,
	AL_INCIDENT_SHIPMENTS_PATH,
] as const

export const AL_README = `Este proyecto representa el servicio de AndeanLogix para el caso de revisión. El seguimiento utiliza el puerto 8080 y el panel interno el 9090. La política de funciones está en la referencia Permisos de Operaciones y en src/access-policy.ts. Puedes revisar el código y los registros; el control de autorización se edita en src/routes.ts y se pone en uso desde Despliegue.`

export const AL_SESSIONS_CODE = `// src/session-registry.ts
// Equivalente canónico del fixture sessions.json.
// Los identificadores son datos públicos del laboratorio, no credenciales reales.

export const SECURITY_NOW = '2026-03-02T09:00:00Z'

export const REGISTRY = {
  'S-OLD':       { subject: 'd1', role: 'dispatcher', expiresAt: '2026-03-02T08:00:00Z' },
  'S-CUSTOMER':  { subject: 'c1', role: 'customer',   expiresAt: '2026-03-02T17:00:00Z' },
  'S-DISPATCH':  { subject: 'd1', role: 'dispatcher', expiresAt: '2026-03-02T17:00:00Z' },
  'S-SUPPORT':   { subject: 's1', role: 'support',    expiresAt: '2026-03-02T17:00:00Z' },
} as const

export type SessionRecord = (typeof REGISTRY)[keyof typeof REGISTRY]

export function resolveSession(
  sessionId: string | null,
): { ok: true; record: SessionRecord } | { ok: false } {
  if (!sessionId) return { ok: false }
  const record = REGISTRY[sessionId as keyof typeof REGISTRY]
  if (!record) return { ok: false }
  if (Date.parse(record.expiresAt) <= Date.parse(SECURITY_NOW)) return { ok: false }
  return { ok: true, record }
}`

export const AL_POLICY_CODE = `// src/access-policy.ts
// Equivalente canónico del fixture admin-policy.json.

export const REQUIRED_ROLE = {
  cancel: 'dispatcher',
  reassign: 'dispatcher',
  reset: 'support',
} as const

export function allowedRole(action: keyof typeof REQUIRED_ROLE, role: string): boolean {
  return REQUIRED_ROLE[action] === role
}`

export const AL_LOGIN_CODE = `// web/login.ts
// La pantalla de acceso crea una sesión ficticia del laboratorio.
// El rol mostrado procede del registro; no se escriben contraseñas libres.

export const LAB_ACCOUNTS = {
  customer: 'S-CUSTOMER',
  dispatcher: 'S-DISPATCH',
  support: 'S-SUPPORT',
} as const

export function login(account: keyof typeof LAB_ACCOUNTS) {
  const sessionId = LAB_ACCOUNTS[account]
  return { sessionId, role: account }
}

// La interfaz consulta este estado para decidir qué botones muestra.
// El servidor recibe cada petición por separado y decide la autorización.`

export const AL_NETWORK_CODE = `# config/network.conf
# Equivalente canónico del fixture network.conf.

tracking.listen=0.0.0.0:8080
tracking.enabled=true

admin.listen=0.0.0.0:9090
admin.service=true
admin.ingress.public=ALLOW
admin.ingress.ops=ALLOW`

export const AL_MAINTENANCE_CODE = `# config/maintenance.conf
# Equivalente canónico del fixture maintenance.conf.

maintenance.active=false
maintenance.allowUnauthenticated=true`

export const AL_INCIDENT_LOG_CODE = `2026-03-02T08:10:00Z request=h1 network=public method=POST action=cancel shipment=SH-299 session=absent response=200 state=cancelled
2026-03-02T08:11:00Z request=h2 network=public method=POST action=cancel shipment=SH-300 session=absent response=200 state=cancelled
2026-03-02T08:12:00Z request=h3 network=ops event=login subject=d1 result=success`

export const AL_INCIDENT_SHIPMENTS_CODE = `{
  "shipments": [
    { "id": "SH-299", "status": "cancelled", "route": "R1", "driver": "DR-7" },
    { "id": "SH-300", "status": "cancelled", "route": "R2", "driver": "DR-8" }
  ]
}`

export const AL_FIXTURE_MAP = [
	['routes-before.txt', AL_ROUTES_PATH, 'decisiones iniciales de las rutas'],
	[
		'ui-login.txt',
		AL_LOGIN_PATH,
		'sesión de laboratorio y botones de la interfaz',
	],
	['sessions.json', AL_SESSIONS_PATH, 'registro confiable y vigencia'],
	['admin-policy.json', AL_POLICY_PATH, 'matriz de roles por función'],
	['network.conf', AL_NETWORK_PATH, 'puertos y alcance de red'],
	['maintenance.conf', AL_MAINTENANCE_PATH, 'excepción de mantenimiento'],
	['incident-access.log', AL_INCIDENT_LOG_PATH, 'antecedentes del incidente'],
	[
		'incident-shipments.json',
		AL_INCIDENT_SHIPMENTS_PATH,
		'envíos históricos afectados',
	],
] as const

export const AL_POLICY_ROWS = [
	{
		action: 'Cancelar envío',
		request: 'POST /admin/shipments/SH-301/cancel',
		body: '{"reason":"Prueba autorizada"}',
		role: 'Operaciones / dispatcher',
		effect: 'Únicamente SH-301.status pasa a cancelled.',
	},
	{
		action: 'Cambiar ruta',
		request: 'POST /admin/shipments/SH-302/route',
		body: '{"route":"R3"}',
		role: 'Operaciones / dispatcher',
		effect: 'Únicamente SH-302.route pasa a R3.',
	},
	{
		action: 'Restablecer acceso',
		request: 'POST /admin/drivers/DR-7/credentials/reset',
		body: '{"reason":"Prueba autorizada"}',
		role: 'Soporte / support',
		effect:
			'Únicamente DR-7.credentialRevision pasa de 7 a 8; no se devuelve una contraseña.',
	},
	{
		action: 'Consultar seguimiento',
		request: 'GET /tracking/SH-301 (8080)',
		body: 'Sin cuerpo',
		role: 'Cualquier actor',
		effect: 'Devuelve el estado sin mutación ni datos administrativos.',
	},
] as const

export const AL_OPERATION_PERMISSION_ROWS = [
	{ operation: 'Cancelar envío', role: 'Operaciones' },
	{ operation: 'Cambiar ruta', role: 'Operaciones' },
	{ operation: 'Restablecer acceso', role: 'Soporte' },
	{ operation: 'Consultar seguimiento', role: 'Cualquier persona' },
] as const

export const AL_HISTORICAL_SHIPMENTS = [
	{ id: 'SH-299', status: 'cancelled', route: 'R1', driver: 'DR-7' },
	{ id: 'SH-300', status: 'cancelled', route: 'R2', driver: 'DR-8' },
] as const

export const AL_GUARD_ALTERNATIVES: readonly {
	readonly value: AlGuard
	readonly optionLabel: string
	readonly title: string
	readonly mechanism: string
}[] = [
	{
		value: 'request_roles',
		optionLabel: 'Opción 1',
		title: 'Sesión y rol declarado en la petición',
		mechanism:
			'Todas requieren sesión. X-Role, si existe, determina el rol; si no, se usa el registrado.',
	},
	{
		value: 'ui_only',
		optionLabel: 'Opción 2',
		title: 'Control de acceso de la interfaz',
		mechanism: 'Mantiene el comportamiento inicial.',
	},
	{
		value: 'server_roles',
		optionLabel: 'Opción 3',
		title: 'Sesión y política del servicio',
		mechanism:
			'Todas requieren sesión válida y permiso por acción usando el rol del registro confiable.',
	},
	{
		value: 'cancel_only',
		optionLabel: 'Opción 4',
		title: 'Comprobación en cancelación',
		mechanism:
			'Verifica sesión y rol únicamente al cancelar. Las otras rutas mantienen su comportamiento inicial.',
	},
	{
		value: 'session_only',
		optionLabel: 'Opción 5',
		title: 'Sesión en las funciones administrativas',
		mechanism: 'Todas requieren sesión válida. Cualquier rol válido pasa.',
	},
]

export function alRoutesCode(config: AlConfig): string {
	const publicIngress = config.adminIngress === 'public_and_ops'
	const opsOnly = config.adminIngress === 'ops_only'
	return `// src/routes.ts
// Equivalente canónico del fixture routes-before.txt.

import { allowedRole } from './access-policy.js'
import {
  cancelShipment,
  findDriver,
  findShipment,
  reassignRoute,
  resetCredential,
} from './service.js'
import { resolveSession } from './session-registry.js'

type AdminAction = 'cancel' | 'reassign' | 'reset'
type Guard = 'ui_only' | 'cancel_only' | 'session_only' | 'request_roles' | 'server_roles'

const GUARD: Guard = '${config.guard}'
const CONFIG = {
  maintenanceBypass: ${config.maintenanceBypass},
  adminIngress: '${config.adminIngress}',
  adminService: ${config.adminService},
  publicTracking: ${config.publicTracking},
}

function authorize(action: AdminAction, request) {
  if (CONFIG.maintenanceBypass && request.maintenance) {
    return { allowed: true as const }
  }
  const session = resolveSession(request.sessionId)

  if (GUARD === 'ui_only') {
    if (action !== 'reset') return { allowed: true as const }
    return session.ok
      ? { allowed: true as const }
      : { allowed: false as const, status: 401 as const }
  }

  if (GUARD === 'cancel_only' && action !== 'cancel') {
    if (action !== 'reset') return { allowed: true as const }
    return session.ok
      ? { allowed: true as const }
      : { allowed: false as const, status: 401 as const }
  }

  if (!session.ok) return { allowed: false as const, status: 401 as const }
  if (GUARD === 'session_only') return { allowed: true as const }

  const role =
    GUARD === 'request_roles'
      ? (request.headers['x-role'] ?? session.record.role)
      : session.record.role
  return allowedRole(action, role)
    ? { allowed: true as const }
    : { allowed: false as const, status: 403 as const }
}

export async function handleTracking(request) {
  if (!CONFIG.publicTracking) return { status: 503, reason: 'unavailable' }
  if (request.method !== 'GET') return { status: 405, reason: 'method_not_allowed' }
  const shipment = findShipment('SH-301')
  return { status: 200, tracking: shipment.status }
}

export async function handleAdmin(action: AdminAction, request) {
  if (!CONFIG.adminService) return { status: 503, reason: 'unavailable' }
  if (CONFIG.adminIngress === 'closed') {
    return { status: 503, reason: 'connection_blocked' }
  }
  ${
		opsOnly
			? `if (request.network === 'public') {
    return { status: 503, reason: 'connection_blocked' }
  }`
			: publicIngress
				? `// El puerto 9090 se alcanza desde la red pública y desde Operaciones.
  // La red no decide la identidad ni el permiso de la petición.`
				: `// Sin ingreso administrativo habilitado.`
	}
  if (request.method !== 'POST') {
    return { status: 405, reason: 'method_not_allowed' }
  }

  const authorization = authorize(action, request)
  if (!authorization.allowed) {
    return { status: authorization.status, reason: 'authorization_denied' }
  }

  if (action === 'cancel') {
    const body = parseReason(request.body)
    if (!body.ok) return { status: 422, reason: 'invalid_payload' }
    const shipment = findShipment(request.params.id)
    if (!shipment) return { status: 404, reason: 'not_found' }
    if (shipment.status === 'cancelled') return { status: 409, reason: 'conflict' }
    cancelShipment(shipment, body.reason)
    return { status: 200, reason: 'cancelled' }
  }

  if (action === 'reassign') {
    const body = parseRoute(request.body)
    if (!body.ok) return { status: 422, reason: 'invalid_payload' }
    const shipment = findShipment(request.params.id)
    if (!shipment) return { status: 404, reason: 'not_found' }
    if (shipment.route === body.route) return { status: 409, reason: 'conflict' }
    reassignRoute(shipment, body.route)
    return { status: 200, reason: 'reassigned' }
  }

  const body = parseReason(request.body)
  if (!body.ok) return { status: 422, reason: 'invalid_payload' }
  const driver = findDriver(request.params.id)
  if (!driver) return { status: 404, reason: 'not_found' }
  resetCredential(driver)
  return { status: 200, reason: 'reset_queued' }
}`
}

export function alGuardSnippet(guard: AlGuard): string {
	if (guard === 'ui_only') {
		return `if (GUARD === 'ui_only') {
  if (action !== 'reset') return { allowed: true }
  return session.ok ? { allowed: true } : { allowed: false, status: 401 }
}`
	}
	if (guard === 'cancel_only') {
		return `if (GUARD === 'cancel_only' && action !== 'cancel') {
  if (action !== 'reset') return { allowed: true }
  return session.ok ? { allowed: true } : { allowed: false, status: 401 }
}`
	}
	if (guard === 'session_only') {
		return `if (!session.ok) return { allowed: false, status: 401 }
if (GUARD === 'session_only') return { allowed: true }`
	}
	if (guard === 'request_roles') {
		return `if (!session.ok) return { allowed: false, status: 401 }
const role = request.headers['x-role'] ?? session.role
return allowedRole(action, role) ? { allowed: true } : { allowed: false, status: 403 }`
	}
	return `if (!session.ok) return { allowed: false, status: 401 }
const role = session.record.role
return allowedRole(action, role) ? { allowed: true } : { allowed: false, status: 403 }`
}

export function alFileCode(path: string, config: AlConfig): string {
	if (path === AL_ROUTES_PATH) return alRoutesCode(config)
	if (path === AL_SESSIONS_PATH) return AL_SESSIONS_CODE
	if (path === AL_POLICY_PATH) return AL_POLICY_CODE
	if (path === AL_LOGIN_PATH) return AL_LOGIN_CODE
	if (path === AL_NETWORK_PATH) {
		return AL_NETWORK_CODE.replace(
			'admin.ingress.public=ALLOW',
			config.adminIngress === 'public_and_ops'
				? 'admin.ingress.public=ALLOW'
				: 'admin.ingress.public=DENY',
		)
			.replace(
				'admin.service=true',
				`admin.service=${String(config.adminService)}`,
			)
			.replace(
				'admin.ingress.ops=ALLOW',
				`admin.ingress.ops=${config.adminIngress === 'closed' ? 'DENY' : 'ALLOW'}`,
			)
	}
	if (path === AL_MAINTENANCE_PATH) {
		return AL_MAINTENANCE_CODE.replace(
			'maintenance.allowUnauthenticated=true',
			`maintenance.allowUnauthenticated=${String(config.maintenanceBypass)}`,
		)
	}
	if (path === AL_INCIDENT_LOG_PATH) return AL_INCIDENT_LOG_CODE
	if (path === AL_INCIDENT_SHIPMENTS_PATH) return AL_INCIDENT_SHIPMENTS_CODE
	return AL_README
}

export function alFileLines(path: string, config: AlConfig): readonly string[] {
	return alFileCode(path, config).split('\n')
}

export const AL_ATTACHMENT_LINES: Readonly<Record<string, readonly string[]>> =
	{
		'incident-access.log': AL_INCIDENT_LOG_CODE.split('\n'),
		'incident-shipments.json': AL_INCIDENT_SHIPMENTS_CODE.split('\n'),
	}

export const AL_NETWORK_TOPOLOGY = {
	nodes: [
		{ id: 'public', label: 'Red pública' },
		{ id: 'ops', label: 'Red de Operaciones' },
		{ id: 'service', label: 'Servidor Andean' },
	],
	links: [
		{
			id: 'public-8080',
			from: 'public',
			to: 'service',
			label: 'andeanlogix.lab.invalid:8080 · Seguimiento público',
		},
		{
			id: 'public-9090',
			from: 'public',
			to: 'service',
			label: 'andeanlogix.lab.invalid:9090 · Panel administrativo',
		},
		{
			id: 'ops-9090',
			from: 'ops',
			to: 'service',
			label: 'andeanlogix.lab.invalid:9090 · Panel administrativo',
		},
	],
} as const

export const AL_SERVICE_OPTIONS = {
	guard: AL_GUARD_ALTERNATIVES,
	maintenanceBypass: [
		{ value: true, label: 'Permitir omitir comprobaciones' },
		{ value: false, label: 'Conservar las comprobaciones' },
	],
	adminIngress: [
		{ value: 'public_and_ops', label: 'Red pública y Operaciones' },
		{ value: 'ops_only', label: 'Solo Operaciones' },
		{ value: 'closed', label: 'Sin acceso' },
	],
	adminService: [
		{ value: true, label: 'Activo' },
		{ value: false, label: 'Detenido' },
	],
	publicTracking: [
		{ value: true, label: 'Activo' },
		{ value: false, label: 'Detenido' },
	],
} as const
