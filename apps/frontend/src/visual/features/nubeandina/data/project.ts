import type { NdOptionDiff } from '@cybersim/exercises'

export const ND_PROJECT_NAME = 'NUBEANDINA-API'
export const ND_ROOT = 'NUBEANDINA-API'

export const ND_README_PATH = 'README.md'
export const ND_MAIN_PATH = 'app/main.py'
export const ND_EVENTS_PATH = 'app/eventos.py'
export const ND_WORK_VIEW_PATH = 'app/vistas_trabajo.py'
export const ND_MODELS_PATH = 'app/modelos.py'
export const ND_CONFIG_PATH = 'app/configuracion.py'
export const ND_WORKING_PATH = 'docs/funcionamiento.md'

export const ND_PROJECT_FILES = [
	ND_MAIN_PATH,
	ND_EVENTS_PATH,
	ND_WORK_VIEW_PATH,
	ND_MODELS_PATH,
	ND_CONFIG_PATH,
	ND_WORKING_PATH,
	ND_README_PATH,
] as const

export const ND_RESTORE_PATH = ND_WORK_VIEW_PATH
export const ND_RESTORE_TITLE = 'app/vistas_trabajo.py'

export const ND_README = `# NubeAndina API

Servicio que proporciona información de eventos y preferencias de trabajo
al portal de NubeAndina.

## Estructura

- \`app/main.py\`: operaciones que utiliza el portal.
- \`app/eventos.py\`: consulta de eventos y actividades.
- \`app/vistas_trabajo.py\`: recuperación de preferencias de trabajo.
- \`app/modelos.py\`: estructuras utilizadas por el servicio.
- \`app/configuracion.py\`: valores generales de la aplicación.
- \`docs/funcionamiento.md\`: descripción del flujo de trabajo.`

export const ND_WORKING_DOC = `# Funcionamiento del servicio

El portal de NubeAndina permite a las organizaciones consultar sus eventos y
trabajar con las actividades de cada uno.

Al abrir un evento, el servicio consulta su información y recupera las
preferencias de visualización que el organizador utilizó anteriormente.

La vista de trabajo conserva el área seleccionada y la cantidad de
actividades que se muestran por página.

Las operaciones de eventos se encuentran en \`app/eventos.py\`. La
recuperación de preferencias se encuentra en \`app/vistas_trabajo.py\`.`

export const ND_MODELS_CODE = `from dataclasses import dataclass, field


@dataclass
class Usuario:
    id: str
    organizacion_id: str


@dataclass
class Evento:
    id: str
    organizacion_id: str
    nombre: str
    actividades: list[dict]


@dataclass
class VistaTrabajo:
    area: str = "todas"
    resultados_por_pagina: int = 20
    opciones: list[dict] = field(default_factory=list)`

export const ND_CONFIG_CODE = `AREAS_DISPONIBLES = {
    "todas",
    "seguridad",
    "diseno",
    "infraestructura",
}

RESULTADOS_MINIMOS = 1
RESULTADOS_MAXIMOS = 50`

export const ND_EVENTS_CODE = `def obtener_evento(almacen, evento_id, organizacion_id):
    evento = almacen.buscar_evento(evento_id)

    if evento is None:
        raise ValueError("El evento no existe.")

    if evento.organizacion_id != organizacion_id:
        raise PermissionError("No se puede acceder a este evento.")

    return evento


def listar_actividades(evento, area, limite):
    actividades = evento.actividades

    if area != "todas":
        actividades = [
            actividad
            for actividad in actividades
            if actividad["area"] == area
        ]

    return actividades[:limite]`

export const ND_MAIN_CODE = `from app.eventos import listar_actividades, obtener_evento
from app.vistas_trabajo import recuperar_vista


def abrir_evento(solicitud, evento_id, almacen, espacio):
    usuario = solicitud.usuario

    evento = obtener_evento(
        almacen,
        evento_id,
        usuario.organizacion_id,
    )

    recuperar_vista(
        solicitud.vista_guardada,
        usuario,
        evento,
        espacio,
    )

    actividades = listar_actividades(
        evento,
        espacio["area"],
        espacio["resultados_por_pagina"],
    )

    return {
        "evento": evento,
        "actividades": actividades,
        "vista": espacio,
    }`

const WORK_VIEW_HELPERS = `import base64
import json
from datetime import datetime, timezone

from app.configuracion import (
    AREAS_DISPONIBLES,
    RESULTADOS_MAXIMOS,
    RESULTADOS_MINIMOS,
)
from app.modelos import VistaTrabajo


class EspacioTrabajo:
    def __init__(self, datos=None):
        self._datos = dict(datos or {})

    def __getitem__(self, clave):
        return self._datos[clave]

    def __setitem__(self, clave, valor):
        self._datos[clave] = valor

    def get(self, clave, defecto=None):
        return self._datos.get(clave, defecto)

    def publicar(self, nueva_vista):
        self._datos = dict(nueva_vista)


def leer_datos(datos):
    if isinstance(datos, dict):
        return dict(datos)
    if not isinstance(datos, str) or len(datos) > 4096:
        raise ValueError("Los datos de la vista no son válidos.")
    try:
        texto = base64.b64decode(datos, validate=True).decode("utf-8")
        contenido = json.loads(texto)
    except (ValueError, UnicodeDecodeError, json.JSONDecodeError) as error:
        raise ValueError("No se pudieron leer los datos de la vista.") from error
    if not isinstance(contenido, dict):
        raise ValueError("Los datos de la vista no son válidos.")
    return contenido


def comprobar_contexto(contenido, usuario, evento):
    if not isinstance(contenido, dict):
        raise ValueError("La vista no es válida.")
    if evento.organizacion_id != usuario.organizacion_id:
        raise PermissionError("El evento no pertenece a la organización.")
    if contenido.get("owner") != usuario.organizacion_id:
        raise PermissionError("La vista no pertenece a la organización.")
    if contenido.get("type") != "WorkspaceSession":
        raise ValueError("El tipo de vista no es válido.")
    vence = contenido.get("expiresAt")
    if not isinstance(vence, str):
        raise PermissionError("La vista no está vigente.")
    try:
        fecha = datetime.fromisoformat(vence.replace("Z", "+00:00"))
    except ValueError as error:
        raise PermissionError("La vista no está vigente.") from error
    if fecha <= datetime.now(timezone.utc):
        raise PermissionError("La vista no está vigente.")
    return contenido


def _profundidad(valor, actual=1):
    if isinstance(valor, dict):
        if not valor:
            return actual
        return max(
            actual,
            max(_profundidad(hijo, actual + 1) for hijo in valor.values()),
        )
    if isinstance(valor, list):
        if not valor:
            return actual
        return max(
            actual,
            max(_profundidad(hijo, actual + 1) for hijo in valor),
        )
    return actual


def _revisar_claves(valor):
    if isinstance(valor, dict):
        for clave, hijo in valor.items():
            if clave in {"__proto__", "constructor", "prototype"}:
                raise ValueError("La vista contiene una clave no admitida.")
            _revisar_claves(hijo)
    elif isinstance(valor, list):
        for hijo in valor:
            _revisar_claves(hijo)


def validar_vista(contenido):
    if not isinstance(contenido, dict):
        raise ValueError("La vista no es válida.")
    _revisar_claves(contenido)
    campos = {
        "type",
        "owner",
        "expiresAt",
        "filters",
        "template",
        "preferences",
        "extensions",
    }
    if set(contenido) - campos:
        raise ValueError("La vista contiene campos no admitidos.")
    if contenido.get("type") != "WorkspaceSession":
        raise ValueError("El tipo de vista no es válido.")
    if not isinstance(contenido.get("owner"), str):
        raise ValueError("La organización no es válida.")
    if not isinstance(contenido.get("expiresAt"), str):
        raise ValueError("La vigencia no es válida.")
    filtros = contenido.get("filters")
    if not isinstance(filtros, dict) or set(filtros) != {"track", "pageSize"}:
        raise ValueError("Los filtros no son válidos.")
    area = filtros.get("track")
    if area not in AREAS_DISPONIBLES and area not in {
        "security",
        "design",
        "infra",
    }:
        raise ValueError("El área no está permitida.")
    resultados = filtros.get("pageSize")
    if (
        isinstance(resultados, bool)
        or not isinstance(resultados, int)
        or not RESULTADOS_MINIMOS <= resultados <= RESULTADOS_MAXIMOS
    ):
        raise ValueError("La cantidad de resultados no es válida.")
    if contenido.get("template") not in {"basic", "report"}:
        raise ValueError("La plantilla no es válida.")
    preferencias = contenido.get("preferences")
    if not isinstance(preferencias, dict) or set(preferencias) != {"theme"}:
        raise ValueError("Las preferencias no son válidas.")
    if preferencias.get("theme") not in {"light", "dark"}:
        raise ValueError("El tema no es válido.")
    extensiones = contenido.get("extensions")
    if not isinstance(extensiones, list) or len(extensiones) > 2:
        raise ValueError("Las opciones de la vista no son válidas.")
    for opcion in extensiones:
        if not isinstance(opcion, dict) or set(opcion) != {"type", "text"}:
            raise ValueError("La opción de la vista no está permitida.")
        if opcion.get("type") != "PassiveNote":
            raise ValueError("La opción de la vista no está permitida.")
        texto = opcion.get("text")
        if not isinstance(texto, str) or len(texto) > 80:
            raise ValueError("El texto de la opción no es válido.")
    contenido_json = json.dumps(
        contenido,
        ensure_ascii=False,
        separators=(",", ":"),
    ).encode("utf-8")
    if len(contenido_json) > 2048:
        raise ValueError("La vista supera el tamaño admitido.")
    if _profundidad(contenido) > 5:
        raise ValueError("La vista supera la profundidad admitida.")
    return contenido


def _recoger_efectos(valor, encontrados):
    if isinstance(valor, list):
        for hijo in valor:
            _recoger_efectos(hijo, encontrados)
        return
    if not isinstance(valor, dict):
        return
    if valor.get("type") == "RestoreHook":
        efectos = valor.get("effects")
        if isinstance(efectos, list):
            for efecto in efectos:
                texto = str(efecto)
                if texto not in encontrados:
                    encontrados.append(texto)
    for hijo in valor.values():
        _recoger_efectos(hijo, encontrados)


def procesar_opciones(opciones, espacio):
    efectos = []
    _recoger_efectos(opciones, efectos)
    for efecto in efectos:
        if efecto == "restart":
            espacio["reinicios"] = int(espacio.get("reinicios", 0)) + 1
        elif efecto == "role_admin":
            espacio["permisos"] = "admin"
        elif efecto == "config_dirty":
            espacio["configuracion"] = "modificada"
        else:
            espacio[str(efecto)] = True


def crear_vista(contenido):
    if not isinstance(contenido, dict):
        return VistaTrabajo()
    filtros = contenido.get("filters")
    area = "todas"
    resultados = 20
    if isinstance(filtros, dict):
        if isinstance(filtros.get("track"), str):
            area = filtros["track"]
        valor = filtros.get("pageSize")
        if isinstance(valor, int) and not isinstance(valor, bool):
            resultados = valor
    return VistaTrabajo(
        area=area,
        resultados_por_pagina=resultados,
        opciones=[contenido],
    )


def publicar_vista(espacio, nueva_vista):
    publicar = getattr(espacio, "publicar", None)
    if callable(publicar):
        publicar(dict(nueva_vista))
        return espacio
    raise TypeError("El espacio no permite una publicación completa.")`

const OPTION_ONE = `${WORK_VIEW_HELPERS}


def recuperar_vista(datos, usuario, evento, espacio):
    contenido = leer_datos(datos)
    vista = crear_vista(contenido)

    procesar_opciones(vista.opciones, espacio)

    espacio["area"] = vista.area
    espacio["resultados_por_pagina"] = vista.resultados_por_pagina

    comprobar_contexto(contenido, usuario, evento)
    validar_vista(contenido)

    return espacio`

const OPTION_TWO = `${WORK_VIEW_HELPERS}


def recuperar_vista(datos, usuario, evento, espacio):
    contenido = leer_datos(datos)

    comprobar_contexto(contenido, usuario, evento)

    vista = crear_vista(contenido)
    procesar_opciones(vista.opciones, espacio)

    validar_vista(contenido)

    espacio["area"] = vista.area
    espacio["resultados_por_pagina"] = vista.resultados_por_pagina

    return espacio`

const OPTION_THREE = `${WORK_VIEW_HELPERS}


def recuperar_vista(datos, usuario, evento, espacio):
    contenido = leer_datos(datos)

    comprobar_contexto(contenido, usuario, evento)
    validar_vista(contenido)

    vista = crear_vista(contenido)

    espacio["area"] = vista.area
    espacio["resultados_por_pagina"] = vista.resultados_por_pagina

    return espacio`

const OPTION_FOUR = `${WORK_VIEW_HELPERS}


def recuperar_vista(datos, usuario, evento, espacio):
    contenido = leer_datos(datos)

    comprobar_contexto(contenido, usuario, evento)
    validar_vista(contenido)

    vista = crear_vista(contenido)

    nueva_vista = {
        "area": vista.area,
        "resultados_por_pagina": vista.resultados_por_pagina,
    }

    publicar_vista(espacio, nueva_vista)

    return espacio`

export const ND_OPTION_CODE: Readonly<Record<NdOptionDiff, string>> = {
	O1: OPTION_ONE,
	O2: OPTION_TWO,
	O3: OPTION_THREE,
	O4: OPTION_FOUR,
}

export const ND_OPTION_VIEWS: readonly {
	readonly id: NdOptionDiff
	readonly optionLabel: string
}[] = [
	{ id: 'O1', optionLabel: 'Opción 1' },
	{ id: 'O2', optionLabel: 'Opción 2' },
	{ id: 'O3', optionLabel: 'Opción 3' },
	{ id: 'O4', optionLabel: 'Opción 4' },
]

export const ND_HISTORICAL_WORK_VIEW_CODE = `# Revisión anterior del servicio
# Selecciona una opción en el panel para actualizar app/vistas_trabajo.py.`

export const ND_FILE_CONTENTS: Readonly<Record<string, readonly string[]>> = {
	[ND_README_PATH]: ND_README.split('\n'),
	[ND_WORKING_PATH]: ND_WORKING_DOC.split('\n'),
	[ND_MODELS_PATH]: ND_MODELS_CODE.split('\n'),
	[ND_CONFIG_PATH]: ND_CONFIG_CODE.split('\n'),
	[ND_EVENTS_PATH]: ND_EVENTS_CODE.split('\n'),
	[ND_MAIN_PATH]: ND_MAIN_CODE.split('\n'),
	[ND_WORK_VIEW_PATH]: OPTION_ONE.split('\n'),
}

export const ND_EDIT_SCOPE =
	'Puedes preparar una revisión de la vista de trabajo del servicio. Los demás archivos son de consulta.'

export const ND_OPTION_DESCRIPTIONS: Readonly<Record<NdOptionDiff, string>> = {
	O1: 'Opción 1',
	O2: 'Opción 2',
	O3: 'Opción 3',
	O4: 'Opción 4',
}

/**
 * Rutas del proyecto anterior que se conservan como referencias históricas.
 * Las anotaciones guardadas con esos localizadores no se borran ni se
 * reinterpretan; si se necesita una lectura actual se resuelve al archivo
 * contemporáneo relacionado de forma explícita.
 */
export const ND_LEGACY_FILE_PATHS: Readonly<Record<string, string | null>> = {
	'src/restore-session.ts': ND_WORK_VIEW_PATH,
	'src/publish-session.ts': ND_WORK_VIEW_PATH,
	'src/session-policy.ts': ND_CONFIG_PATH,
	'src/session-types.ts': ND_MODELS_PATH,
	'docs/funcionamiento.md': ND_WORKING_PATH,
	'docs/mantenimiento.md': null,
	'dependencies/dependencies.lock': null,
	'dependencies/catalogo-local.md': null,
	'logs/incidente.log': null,
}

export function ndCompatibleFilePath(path: string): string | null {
	if (Object.hasOwn(ND_FILE_CONTENTS, path)) return path
	if (Object.hasOwn(ND_LEGACY_FILE_PATHS, path)) {
		return ND_LEGACY_FILE_PATHS[path] ?? null
	}
	return null
}

export function ndInitialOption(
	diff: string,
	commit: string,
): NdOptionDiff | null {
	if (diff === 'O1' || diff === 'O2' || diff === 'O3' || diff === 'O4') {
		return diff
	}
	if (diff === 'N0' && commit === 'eager') return 'O1'
	if ((diff === 'N3' || diff === 'N6') && commit === 'staged') return 'O4'
	return null
}

export function ndLegacyPathFor(path: string): string | null {
	for (const [legacy, current] of Object.entries(ND_LEGACY_FILE_PATHS)) {
		if (current === path) return legacy
	}
	return null
}

export function ndFileLines(
	path: string,
	diff: NdOptionDiff,
): readonly string[] {
	if (path === ND_WORK_VIEW_PATH) {
		return (ND_OPTION_CODE[diff] ?? ND_OPTION_CODE.O1).split('\n')
	}
	return ND_FILE_CONTENTS[path] ?? []
}
