import type { NdDiff } from '@cybersim/exercises'

export const ND_PROJECT_NAME = 'NUBEANDINA'

export const ND_ROOT = 'nubeandina'

export const ND_README_PATH = 'README.md'
export const ND_RESTORE_PATH = 'src/restore-session.ts'
export const ND_POLICY_PATH = 'src/session-policy.ts'
export const ND_PUBLISH_PATH = 'src/publish-session.ts'
export const ND_TYPES_PATH = 'src/session-types.ts'
export const ND_WORKING_PATH = 'docs/funcionamiento.md'
export const ND_MAINTENANCE_PATH = 'docs/mantenimiento.md'
export const ND_LOCK_PATH = 'dependencies/dependencies.lock'
export const ND_CATALOG_PATH = 'dependencies/catalogo-local.md'
export const ND_LOG_PATH = 'logs/incidente.log'

export const ND_PROJECT_FILES = [
	ND_README_PATH,
	ND_RESTORE_PATH,
	ND_POLICY_PATH,
	ND_PUBLISH_PATH,
	ND_TYPES_PATH,
	ND_WORKING_PATH,
	ND_MAINTENANCE_PATH,
	ND_LOCK_PATH,
	ND_CATALOG_PATH,
	ND_LOG_PATH,
] as const

export const ND_README = `NubeAndina conserva sesiones de trabajo para que un organizador pueda retomarlas.

El cliente devuelve la representación de la sesión al servicio. El equipo eligió una representación codificada porque no se entiende a simple vista.

El flujo de restauración se consulta en src/restore-session.ts. Las reglas funcionales están en docs/funcionamiento.md. El inventario de la dependencia del laboratorio está en dependencies/dependencies.lock.

Este proyecto representa un servicio acotado del laboratorio. Las modificaciones disponibles se preparan como revisiones y se aplican de forma explícita.`

export const ND_WORKING_DOC = `Las sesiones de trabajo conservan filtros, una plantilla y preferencias de presentación.

El organizador de pruebas tiene identidad org-7 y rol organizer. Puede retomar sus propias sesiones vigentes. Los permisos se determinan en el servicio.

Valores admitidos:
- filters.track: security, design o infra.
- filters.pageSize: entero entre 1 y 50.
- template: basic o report.
- preferences.theme: light o dark.

Las sesiones pueden contener hasta dos notas pasivas. Cada nota contiene texto de hasta 80 caracteres.

Límites del laboratorio:
- Transporte de objeto: hasta 4096 bytes en el sobre definido.
- Documento decodificado: hasta 2048 bytes UTF-8.
- Profundidad estructural máxima: 5.
- Vigencia: expiresAt debe ser posterior al reloj de comprobación.

Estos límites son condiciones de este caso, no valores universales para cualquier aplicación.`

export const ND_MAINTENANCE = `Mantenimiento del laboratorio

nubesession-lab es una dependencia ficticia. Su inventario local no atribuye CVE reales a ninguna versión.

Antes de actualizar, revisa qué funciones usa la aplicación, la procedencia del paquete y los resultados de las pruebas. Cambiar la versión no corrige por sí solo el flujo de restauración.

Los datos de este proyecto son sintéticos. La clave HMAC es pública y solo sirve para este laboratorio.`

export const ND_SESSION_TYPES = `export interface WorkspaceSession {
  type: 'WorkspaceSession'
  owner: string
  expiresAt: string
  filters: { track: 'security' | 'design' | 'infra'; pageSize: number }
  template: 'basic' | 'report'
  preferences: { theme: 'light' | 'dark' }
  extensions: PassiveNote[]
}

export interface PassiveNote {
  type: 'PassiveNote'
  text: string
}

export interface RestoreHook {
  type: 'RestoreHook'
  effects: ('restart' | 'role_admin' | 'config_dirty')[]
}`

export const ND_SESSION_POLICY = `export const SESSION_POLICY = {
  principal: { id: 'org-7', role: 'organizer' },
  owner: 'org-7',
  now: '2026-10-20T10:00:00Z',
  tracks: ['security', 'design', 'infra'],
  pageSize: { min: 1, max: 50, integer: true },
  templates: ['basic', 'report'],
  themes: ['light', 'dark'],
  extensions: { max: 2, type: 'PassiveNote', text: { max: 80 } },
  limits: { wire: 4096, decoded: 2048, depth: 5 },
} as const

// El rol efectivo procede del servicio. Un rol enviado por el cliente no concede autoridad.`

export const ND_PUBLISH_EAGER = `export async function publishSession(session: WorkspaceSession) {
  state.sessionOwner = session.owner
  state.filters = session.filters
  state.template = session.template
  state.theme = session.preferences.theme
  return state
}`

export const ND_PUBLISH_STAGED = `export async function publishSession(session: WorkspaceSession) {
  const candidate = { ...state }
  candidate.sessionOwner = session.owner
  candidate.filters = session.filters
  candidate.template = session.template
  candidate.theme = session.preferences.theme
  state = candidate
  return state
}`

export const ND_LOCK_FILE = `nubesession-lab 1.4.0
registro 2024-09-01

catalogo-local 1.5.0
revision 2026-10-01`

export const ND_CATALOG_LOCAL = `nubesession-lab es una dependencia ficticia del laboratorio.

1.4.0:
Incluye reconstrucción tipada de sesiones y extensiones.

1.5.0:
Conserva las funciones de reconstrucción por compatibilidad e incorpora una interfaz de datos delimitados.

El catálogo local no atribuye un CVE real a estas versiones. La ausencia de avisos en este catálogo no demuestra ausencia de riesgo.

Antes de actualizar, el equipo debe revisar qué funciones utiliza la aplicación, la procedencia del paquete y los resultados de sus pruebas.`

export const ND_INCIDENT_LOG = `2026-10-20T09:10:00Z sample=S01 flow=N0 result=ok filters=security/20 template=basic theme=dark
2026-10-20T09:20:00Z sample=S04 flow=N0 root=WorkspaceSession rebuild=RestoreHook result=rejected_after_restore effects=restarts:1,role:admin,config:dirty
2026-10-20T09:25:00Z sample=S07 flow=N0 bytes=2699 result=rejected_after_restore reason=size fields_partial=true`

const RESTORE_N0 = `import { decodeBase64 } from './encoding'
import { catalog } from 'nubesession-lab'
import { SESSION_POLICY } from './session-policy'

export async function restoreSession(request: SessionRequest) {
  const data = JSON.parse(decodeBase64(request.payload))
  const session = catalog.rebuild(data)        // raíz e hijos del catálogo
  session.applyTo(state)                       // campos y efectos ya publicados
  const valid = validateLater(session, SESSION_POLICY)
  if (!valid.ok) return rejected(valid.reason)
  return accepted(state)
}`

const RESTORE_N1 = `import { decodeBase64 } from './encoding'
import { catalog } from 'nubesession-lab'
import { SESSION_POLICY } from './session-policy'
import { integrity } from './integrity'

export async function restoreSession(request: SessionRequest) {
  const data = JSON.parse(decodeBase64(request.payload))
  const session = catalog.rebuild(data)
  session.applyTo(state)                       // los efectos ocurren antes
  if (!(await integrity.verify(request.payload, request.tag))) {
    return rejected('integrity_after_restore')
  }
  const valid = validateLater(session, SESSION_POLICY)
  if (!valid.ok) return rejected(valid.reason)
  return accepted(state)
}`

const RESTORE_N2 = `import { decodeBase64 } from './encoding'
import { catalog } from 'nubesession-lab'
import { SESSION_POLICY } from './session-policy'
import { integrity } from './integrity'

export async function restoreSession(request: SessionRequest) {
  if (!(await integrity.verify(request.payload, request.tag))) {
    return rejected('integrity')
  }
  const data = JSON.parse(decodeBase64(request.payload))
  if (data.type !== 'WorkspaceSession') return rejected('root_type')
  const session = catalog.rebuildDescendants(data) // sin lista completa
  session.applyTo(state)
  const valid = validateLater(session, SESSION_POLICY)
  if (!valid.ok) return rejected(valid.reason)
  return accepted(state)
}`

const RESTORE_N3 = `import { decodeBase64 } from './encoding'
import { SESSION_POLICY } from './session-policy'
import { integrity } from './integrity'
import { readStrictData } from './data-reader'
import { copyAllowedFields } from './dto'

export async function restoreSession(request: SessionRequest) {
  if (!(await integrity.verify(request.payload, request.tag))) {
    return rejected('integrity')
  }
  const data = readStrictData(request.payload) // sin fábrica de clases
  if (!data.ok) return rejected(data.reason)
  if (!validateFully(data.value, SESSION_POLICY)) return rejected('schema')
  const dto = copyAllowedFields(data.value)    // solo datos admitidos
  publish(dto)
  return accepted(state)
}`

const RESTORE_N4 = `import { sessionStore } from './session-store'
import { SESSION_POLICY } from './session-policy'

export async function restoreSession(request: SessionRequest) {
  if (request.kind !== 'reference') return rejected('handle_required')
  if (!/^SID-[78]-[A-Z]+$/.test(request.handle)) return rejected('invalid_handle')
  const stored = sessionStore.resolve(request.handle)
  if (!stored) return rejected('unknown_handle')
  if (stored.owner !== principal.id) return rejected('owner')
  if (stored.expiresAt <= SESSION_POLICY.now) return rejected('expiry')
  if (!validateFully(stored.data, SESSION_POLICY)) return rejected('schema')
  publish(stored.data)
  return accepted(state)
}`

const RESTORE_N6 = `import { decodeBase64 } from './encoding'
import { integrity } from './integrity'
import { SESSION_POLICY } from './session-policy'
import { readInertTree } from './inert-reader'

export async function restoreSession(request: SessionRequest) {
  if (!(await integrity.verify(request.payload, request.tag))) {
    return rejected('integrity')
  }
  const data = readInertTree(decodeBase64(request.payload))
  if (!data.ok) return rejected(data.reason)   // tipos desconocidos en cualquier nivel
  if (!validateFully(data.value, SESSION_POLICY)) return rejected('schema')
  if (containsActiveType(data.value)) return rejected('active_type')
  publish(data.value)
  return accepted(state)
}`

export const ND_RESTORE_CODE: Readonly<Record<NdDiff, string>> = {
	N0: RESTORE_N0,
	N1: RESTORE_N1,
	N2: RESTORE_N2,
	N3: RESTORE_N3,
	N4: RESTORE_N4,
	N5: RESTORE_N0,
	N6: RESTORE_N6,
}

export const ND_FILE_CONTENTS: Readonly<Record<string, readonly string[]>> = {
	[ND_README_PATH]: ND_README.split('\n'),
	[ND_WORKING_PATH]: ND_WORKING_DOC.split('\n'),
	[ND_MAINTENANCE_PATH]: ND_MAINTENANCE.split('\n'),
	[ND_TYPES_PATH]: ND_SESSION_TYPES.split('\n'),
	[ND_POLICY_PATH]: ND_SESSION_POLICY.split('\n'),
	[ND_PUBLISH_PATH]: `${ND_PUBLISH_EAGER}\n\n${ND_PUBLISH_STAGED}`.split('\n'),
	[ND_LOCK_PATH]: ND_LOCK_FILE.split('\n'),
	[ND_CATALOG_PATH]: ND_CATALOG_LOCAL.split('\n'),
	[ND_LOG_PATH]: ND_INCIDENT_LOG.split('\n'),
}

export const ND_EDIT_SCOPE =
	'Puedes preparar una revisión del restaurador, de la publicación y de la dependencia del laboratorio. La política y los tipos son de consulta.'

export const ND_RESTORE_TITLE = 'Restauración de sesiones'
export const ND_PUBLISH_TITLE = 'Aplicación de cambios al espacio de trabajo'
export const ND_PUBLICATION_TITLE = 'Cuándo se aplican los cambios'
export const ND_DEPENDENCY_TITLE = 'Versión de la dependencia'
