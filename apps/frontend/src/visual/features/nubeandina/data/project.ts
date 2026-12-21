import type { NdProfileDiff } from '@cybersim/exercises'

export const ND_PROJECT_NAME = 'NUBEANDINA-API'
export const ND_ROOT = 'NUBEANDINA-API'

export const ND_README_PATH = 'README.md'
export const ND_MAIN_PATH = 'app/main.py'
export const ND_WORK_VIEW_PATH = 'app/vistas_trabajo.py'
export const ND_MODELS_PATH = 'app/modelos.py'
export const ND_USERS_PATH = 'app/usuarios.py'

export const ND_PROJECT_FILES = [
	ND_README_PATH,
	ND_MAIN_PATH,
	ND_WORK_VIEW_PATH,
	ND_MODELS_PATH,
	ND_USERS_PATH,
] as const

export const ND_RESTORE_PATH = ND_WORK_VIEW_PATH
export const ND_RESTORE_TITLE = 'app/vistas_trabajo.py'

export const ND_README = `# NubeAndina API

Este servicio proporciona información de eventos al portal de NubeAndina.

El portal guarda las preferencias de visualización de cada organizador para
recuperarlas cuando vuelve a abrir un evento.

La vista de trabajo conserva:

- Área seleccionada.
- Cantidad de actividades por página.
- Plantilla de visualización.
- Tema.

Archivos principales:

- app/main.py recibe las solicitudes para abrir eventos.
- app/vistas_trabajo.py recupera las preferencias guardadas.
- app/modelos.py define la vista de trabajo.
- app/usuarios.py contiene operaciones de consulta y actualización de usuarios.`

export const ND_MODELS_CODE = `from dataclasses import dataclass


@dataclass
class VistaTrabajo:
    area: str
    resultados_por_pagina: int
    plantilla: str
    tema: str`

export const ND_MAIN_CODE = `from app.vistas_trabajo import recuperar_vista


def abrir_evento(solicitud, evento):
    vista_guardada = solicitud.vista_guardada
    vista = recuperar_vista(vista_guardada)

    return {
        "evento": evento.nombre,
        "vista": vista,
    }`

export const ND_USERS_CODE = `def buscar_usuario(base_de_datos, usuario_id):
    return base_de_datos.buscar_usuario(usuario_id)


def cambiar_rol(base_de_datos, usuario_id, nuevo_rol):
    usuario = buscar_usuario(base_de_datos, usuario_id)

    if usuario is None:
        raise ValueError("Usuario no encontrado")

    usuario.rol = nuevo_rol
    base_de_datos.guardar_usuario(usuario)`

export const ND_OPTION_CODE: Readonly<Record<NdProfileDiff, string>> = {
	P1: `import base64
import pickle


def recuperar_vista(vista_guardada):
    datos = base64.b64decode(vista_guardada, validate=True)
    vista = pickle.loads(datos)

    return {
        "area": vista["area"],
        "resultados_por_pagina": vista["resultados_por_pagina"],
        "plantilla": vista["plantilla"],
        "tema": vista["tema"],
    }`,
	P2: `import base64
import pickle


def recuperar_vista(vista_guardada):
    datos = base64.b64decode(vista_guardada, validate=True)
    vista = pickle.loads(datos)

    if not isinstance(vista, dict):
        raise ValueError("La vista no es válida")

    return {
        "area": vista["area"],
        "resultados_por_pagina": vista["resultados_por_pagina"],
        "plantilla": vista["plantilla"],
        "tema": vista["tema"],
    }`,
	P3: `import base64
import json


def recuperar_vista(vista_guardada):
    datos = base64.b64decode(vista_guardada, validate=True)
    vista = json.loads(datos.decode("utf-8"))

    return {
        "area": vista["area"],
        "resultados_por_pagina": vista["resultados_por_pagina"],
        "plantilla": vista["plantilla"],
        "tema": vista["tema"],
    }`,
	P4: `import base64
import json


AREAS_PERMITIDAS = {"security", "design", "infra"}
PLANTILLAS_PERMITIDAS = {"basic", "report"}
TEMAS_PERMITIDOS = {"light", "dark"}


def recuperar_vista(vista_guardada):
    datos = base64.b64decode(vista_guardada, validate=True)
    vista = json.loads(datos.decode("utf-8"))

    if not isinstance(vista, dict):
        raise ValueError("La vista no es válida")

    area = vista.get("area")
    resultados = vista.get("resultados_por_pagina")
    plantilla = vista.get("plantilla")
    tema = vista.get("tema")

    if area not in AREAS_PERMITIDAS:
        raise ValueError("Área no válida")

    if type(resultados) is not int or not 1 <= resultados <= 50:
        raise ValueError("Cantidad de resultados no válida")

    if plantilla not in PLANTILLAS_PERMITIDAS:
        raise ValueError("Plantilla no válida")

    if tema not in TEMAS_PERMITIDOS:
        raise ValueError("Tema no válido")

    return {
        "area": area,
        "resultados_por_pagina": resultados,
        "plantilla": plantilla,
        "tema": tema,
    }`,
}

export const ND_OPTION_VIEWS: readonly {
	readonly id: NdProfileDiff
	readonly optionLabel: string
}[] = [
	{ id: 'P1', optionLabel: 'Opción 1' },
	{ id: 'P2', optionLabel: 'Opción 2' },
	{ id: 'P3', optionLabel: 'Opción 3' },
	{ id: 'P4', optionLabel: 'Opción 4' },
]

export const ND_HISTORICAL_WORK_VIEW_CODE = `# Revisión histórica del servicio
# Selecciona una opción para actualizar app/vistas_trabajo.py.`

export const ND_FILE_CONTENTS: Readonly<Record<string, readonly string[]>> = {
	[ND_README_PATH]: ND_README.split('\n'),
	[ND_MAIN_PATH]: ND_MAIN_CODE.split('\n'),
	[ND_WORK_VIEW_PATH]: ND_OPTION_CODE.P1.split('\n'),
	[ND_MODELS_PATH]: ND_MODELS_CODE.split('\n'),
	[ND_USERS_PATH]: ND_USERS_CODE.split('\n'),
}

export const ND_EDIT_SCOPE =
	'Puedes preparar una revisión de la recuperación de la vista del servicio. Los demás archivos son de consulta.'

export const ND_OPTION_DESCRIPTIONS: Readonly<Record<NdProfileDiff, string>> = {
	P1: 'Opción 1',
	P2: 'Opción 2',
	P3: 'Opción 3',
	P4: 'Opción 4',
}

/**
 * Rutas anteriores que se conservan como referencias históricas. Las
 * anotaciones guardadas con esos localizadores no se borran ni se
 * reinterpretan; la resolución actual es explícita y puede ser nula.
 */
export const ND_LEGACY_FILE_PATHS: Readonly<Record<string, string | null>> = {
	'src/restore-session.ts': ND_WORK_VIEW_PATH,
	'src/publish-session.ts': ND_WORK_VIEW_PATH,
	'src/session-policy.ts': ND_USERS_PATH,
	'src/session-types.ts': ND_MODELS_PATH,
	'docs/funcionamiento.md': null,
	'docs/mantenimiento.md': null,
	'dependencies/dependencies.lock': null,
	'dependencies/catalogo-local.md': null,
	'logs/incidente.log': null,
	'app/eventos.py': null,
	'app/configuracion.py': null,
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
	_commit: string,
): NdProfileDiff | null {
	if (diff === 'P1' || diff === 'P2' || diff === 'P3' || diff === 'P4') {
		return diff
	}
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
	diff: NdProfileDiff,
): readonly string[] {
	if (path === ND_WORK_VIEW_PATH) {
		return (ND_OPTION_CODE[diff] ?? ND_OPTION_CODE.P1).split('\n')
	}
	return ND_FILE_CONTENTS[path] ?? []
}
