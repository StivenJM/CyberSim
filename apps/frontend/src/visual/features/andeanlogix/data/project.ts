import type { AlConfig, AlGuard } from '@cybersim/exercises'

export const AL_PROJECT_NAME = 'ANDEANLOGIX'

export const AL_README_PATH = 'README.md'
export const AL_ROUTES_PATH = 'src/routes/admin.ts'
export const AL_AUTH_PATH = 'src/middleware/auth.ts'
export const AL_TRACKING_PATH = 'src/routes/tracking.ts'
export const AL_CONTROLLER_PATH = 'src/controllers/admin-controller.ts'
export const AL_SESSION_STORE_PATH = 'src/session-store.ts'
export const AL_SERVICES_PATH = 'src/services.ts'
export const AL_TRACKING_CONTROLLER_PATH =
	'src/controllers/tracking-controller.ts'
export const AL_STORAGE_PATH = 'src/storage.ts'
export const AL_SESSION_REGISTRY_LOG_PATH = 'logs/sesion-registry.log'
export const AL_POLICY_PATH = 'src/access-policy.ts'
export const AL_LOGIN_PATH = 'web/login.ts'
export const AL_NETWORK_PATH = 'config/network.conf'
export const AL_MAINTENANCE_PATH = 'config/maintenance.conf'
export const AL_INCIDENT_LOG_PATH = 'logs/access.log'

export const AL_PROJECT_FILES = [
	AL_README_PATH,
	AL_ROUTES_PATH,
	AL_POLICY_PATH,
	AL_AUTH_PATH,
	AL_TRACKING_PATH,
	AL_CONTROLLER_PATH,
	AL_SESSION_STORE_PATH,
	AL_SERVICES_PATH,
	AL_TRACKING_CONTROLLER_PATH,
	AL_STORAGE_PATH,
	AL_NETWORK_PATH,
	AL_INCIDENT_LOG_PATH,
] as const

export const AL_README = `Este proyecto es el servicio web de AndeanLogix. El portal permite consultar envíos y el panel interno permite gestionarlos. La carpeta src/routes contiene las rutas del servicio; config contiene la configuración de red y logs los registros del incidente.`

export const AL_SESSION_REGISTRY_LOG_CODE = `2026-03-02T09:00:00Z session=S-OLD subject=d1 role=dispatcher expiresAt=2026-03-02T08:00:00Z
2026-03-02T09:00:00Z session=S-CUSTOMER subject=c1 role=customer expiresAt=2026-03-02T17:00:00Z
2026-03-02T09:00:00Z session=S-DISPATCH subject=d1 role=dispatcher expiresAt=2026-03-02T17:00:00Z
2026-03-02T09:00:00Z session=S-SUPPORT subject=s1 role=support expiresAt=2026-03-02T17:00:00Z`

export const AL_POLICY_CODE = `// src/access-policy.ts

export const REQUIRED_ROLE = {
  cancel: 'dispatcher',
  reassign: 'dispatcher',
  reset: 'support',
} as const

export function allowedRole(action: keyof typeof REQUIRED_ROLE, role: string): boolean {
  return REQUIRED_ROLE[action] === role
}`

export const AL_LOGIN_CODE = `// web/login.ts
// Pantalla de login en el portal web.

export const ACCOUNTS = {
  customer: 'S-CUSTOMER',
  dispatcher: 'S-DISPATCH',
  support: 'S-SUPPORT',
} as const

export function login(account: keyof typeof ACCOUNTS) {
  const sessionId = ACCOUNTS[account]
  return { sessionId, role: account }
}

// La interfaz consulta este estado para decidir qué botones muestra.
// El servidor recibe cada petición por separado y decide la autorización.`

export const AL_NETWORK_CODE = `# config/network.conf

tracking.listen=0.0.0.0:8080
tracking.enabled=true

admin.listen=0.0.0.0:9090
admin.service=true
admin.ingress.public=ALLOW
admin.ingress.ops=ALLOW`

export const AL_MAINTENANCE_CODE = `# config/maintenance.conf

maintenance.active=false
maintenance.allowUnauthenticated=true`

export const AL_INCIDENT_LOG_CODE = `2026-03-02T08:10:00Z request=h1 network=public method=POST action=cancel shipment=SH-299 session=absent response=200 state=cancelled
2026-03-02T08:11:00Z request=h2 network=public method=POST action=cancel shipment=SH-300 session=absent response=200 state=cancelled
2026-03-02T08:12:00Z request=h3 network=ops event=login subject=d1 result=success`

export const AL_INCIDENT_SHIPMENTS_CODE = `{
  "shipments": [
    { "id": "SH-299", "status": "cancelled", "route": "R1", "driver": "Mateo Herrera" },
    { "id": "SH-300", "status": "cancelled", "route": "R2", "driver": "Camila Salazar" }
  ]
}`

export const AL_FIXTURE_MAP = [
	['routes-before.txt', AL_ROUTES_PATH, 'decisiones iniciales de las rutas'],
	[
		'ui-login.txt',
		AL_LOGIN_PATH,
		'sesión de laboratorio y botones de la interfaz',
	],
	[
		'sessions.json',
		AL_SESSION_REGISTRY_LOG_PATH,
		'registro confiable y vigencia',
	],
	['admin-policy.json', AL_POLICY_PATH, 'matriz de roles por función'],
	['network.conf', AL_NETWORK_PATH, 'puertos y alcance de red'],
	['maintenance.conf', AL_MAINTENANCE_PATH, 'excepción de mantenimiento'],
	['access.log', AL_INCIDENT_LOG_PATH, 'antecedentes del incidente'],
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
		request: 'POST /admin/drivers/Mateo%20Herrera/credentials/reset',
		body: '{"reason":"Prueba autorizada"}',
		role: 'Soporte / support',
		effect:
			'Únicamente credentialRevision de Mateo Herrera pasa de 7 a 8; no se devuelve una contraseña.',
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
	{ id: 'SH-299', status: 'cancelled', route: 'R1', driver: 'Mateo Herrera' },
	{ id: 'SH-300', status: 'cancelled', route: 'R2', driver: 'Camila Salazar' },
] as const

export const AL_GUARD_ALTERNATIVES: readonly {
	readonly value: AlGuard
	readonly optionLabel: string
	readonly title: string
	readonly mechanism: string
}[] = [
	{
		value: 'session_only',
		optionLabel: 'Opción 1',
		title: 'Sesión en las rutas administrativas',
		mechanism: 'Las rutas requieren una sesión.',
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
]

export function alRoutesCode(config: AlConfig): string {
	const session = config.guard !== 'ui_only'
	const role =
		config.guard === 'server_roles' || config.guard === 'request_roles'
	const cancelRole = role || config.guard === 'cancel_only'
	const roleCheck =
		config.guard === 'request_roles'
			? 'exigirPermisoDeclarado'
			: 'exigirPermiso'
	const imports = ['exigirSesion', ...(cancelRole ? [roleCheck] : [])]
	const middleware = (
		action: string,
		needsSession: boolean,
		needsRole: boolean,
	) =>
		[
			...(needsSession ? ['  exigirSesion,'] : []),
			...(needsRole ? [`  ${roleCheck}('${action}'),`] : []),
		].join('\n')
	return `// src/routes/admin.ts
import { Router } from 'express'
import { ${imports.join(', ')} } from '../middleware/auth.js'
import { cancelarEnvio, cambiarRuta, restablecerAcceso } from '../controllers/admin-controller.js'

const router = Router()

router.post('/envios/:id/cancelar',
${middleware('cancel', session, cancelRole)}
  cancelarEnvio,
)

router.post('/envios/:id/ruta',
${middleware('reassign', session && config.guard !== 'cancel_only', role)}
  cambiarRuta,
)

router.post('/repartidores/:id/restablecer-acceso',
${middleware('reset', true, role)}
  restablecerAcceso,
)

export default router`
}

export function alGuardSnippet(guard: AlGuard): string {
	return alRoutesCode({
		guard,
		maintenanceBypass: false,
		adminIngress: 'ops_only',
		adminService: true,
		publicTracking: true,
	})
}

const AL_AUTH_CODE = `// src/middleware/auth.ts
import { buscarSesion } from '../session-store.js'
import { allowedRole } from '../access-policy.js'

export function exigirSesion(req, res, next) {
  const sesion = buscarSesion(req.cookies.sessionId)
  if (!sesion || sesion.expirada) return res.sendStatus(401)
  req.usuario = sesion.usuario
  next()
}

export function exigirPermiso(accion) {
  return (req, res, next) => allowedRole(accion, req.usuario.rol)
    ? next() : res.sendStatus(403)
}

export function exigirPermisoDeclarado(accion) {
  return (req, res, next) => allowedRole(accion, req.headers['x-role'] ?? req.usuario.rol)
    ? next() : res.sendStatus(403)
}`

const AL_TRACKING_CODE = `// src/routes/tracking.ts
import { Router } from 'express'
import { consultarEnvio } from '../controllers/tracking-controller.js'
const router = Router()
router.get('/envios/:id/seguimiento', consultarEnvio)
export default router`

const AL_CONTROLLER_CODE = `// src/controllers/admin-controller.ts
import { envios, repartidores } from '../services.js'

export function cancelarEnvio(req, res) {
  const motivo = req.body?.reason
  if (typeof motivo !== 'string' || !motivo.trim()) return res.sendStatus(422)
  const envio = envios.buscar(req.params.id)
  if (!envio) return res.sendStatus(404)
  if (envio.estado === 'cancelled') return res.sendStatus(409)
  envios.cancelar(envio.id, motivo)
  return res.json({ resultado: 'cancelled' })
}
export function cambiarRuta(req, res) {
  const ruta = req.body?.route
  if (!['R1', 'R2', 'R3'].includes(ruta)) return res.sendStatus(422)
  const envio = envios.buscar(req.params.id)
  if (!envio) return res.sendStatus(404)
  if (envio.ruta === ruta) return res.sendStatus(409)
  envios.cambiarRuta(envio.id, ruta)
  return res.json({ resultado: 'reassigned' })
}
export function restablecerAcceso(req, res) {
  const motivo = req.body?.reason
  if (typeof motivo !== 'string' || !motivo.trim()) return res.sendStatus(422)
  const repartidor = repartidores.buscar(req.params.id)
  if (!repartidor) return res.sendStatus(404)
  repartidores.restablecerAcceso(repartidor.id)
  return res.json({ resultado: 'reset_queued' })
}`

const AL_SESSION_STORE_CODE = `// src/session-store.ts
import { sesiones } from './storage.js'

export function buscarSesion(id) {
  const sesion = sesiones.buscar(id)
  if (!sesion) return null
  return { usuario: sesion.usuario, expirada: sesion.expiraEn <= Date.now() }
}`

const AL_SERVICES_CODE = `// src/services.ts
import { baseDeDatos } from './storage.js'

export const envios = {
  cancelar: (id, motivo) => baseDeDatos.envios.cancelar(id, motivo),
  cambiarRuta: (id, ruta) => baseDeDatos.envios.cambiarRuta(id, ruta),
  buscar: (id) => baseDeDatos.envios.buscar(id),
}
export const repartidores = {
  buscar: (id) => baseDeDatos.repartidores.buscar(id),
  restablecerAcceso: (id) => baseDeDatos.repartidores.restablecerAcceso(id),
}`

const AL_TRACKING_CONTROLLER_CODE = `// src/controllers/tracking-controller.ts
import { envios } from '../services.js'
export function consultarEnvio(req, res) {
  const envio = envios.buscar(req.params.id)
  if (!envio) return res.sendStatus(404)
  return res.json({ estado: envio.estado })
}`

const AL_STORAGE_CODE = `// src/storage.ts
// El acceso a datos se realiza mediante los repositorios del servicio.
import { conexion } from '@andeanlogix/database'

export const sesiones = conexion.sesiones
export const baseDeDatos = conexion
`

export function alFileCode(path: string, config: AlConfig): string {
	if (path === AL_ROUTES_PATH) return alRoutesCode(config)
	if (path === AL_AUTH_PATH) return AL_AUTH_CODE
	if (path === AL_TRACKING_PATH) return AL_TRACKING_CODE
	if (path === AL_CONTROLLER_PATH) return AL_CONTROLLER_CODE
	if (path === AL_SESSION_STORE_PATH) return AL_SESSION_STORE_CODE
	if (path === AL_SERVICES_PATH) return AL_SERVICES_CODE
	if (path === AL_TRACKING_CONTROLLER_PATH) return AL_TRACKING_CONTROLLER_CODE
	if (path === AL_STORAGE_PATH) return AL_STORAGE_CODE
	if (path === AL_SESSION_REGISTRY_LOG_PATH) return AL_SESSION_REGISTRY_LOG_CODE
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
				'tracking.enabled=true',
				`tracking.enabled=${String(config.publicTracking)}`,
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
	return AL_README
}

export function alFileLines(path: string, config: AlConfig): readonly string[] {
	return alFileCode(path, config).split('\n')
}

export const AL_ATTACHMENT_LINES: Readonly<Record<string, readonly string[]>> =
	{
		'access.log': AL_INCIDENT_LOG_CODE.split('\n'),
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
