import { describe, expect, it } from 'vitest'

import {
	ND_CONFIG_CODE,
	ND_EVENTS_CODE,
	ND_FILE_CONTENTS,
	ND_LEGACY_FILE_PATHS,
	ND_MAIN_CODE,
	ND_MODELS_CODE,
	ND_OPTION_CODE,
	ND_OPTION_VIEWS,
	ND_PROJECT_FILES,
	ND_PROJECT_NAME,
	ND_README,
	ND_WORK_VIEW_PATH,
	ND_WORKING_DOC,
	ndCompatibleFilePath,
	ndFileLines,
	ndInitialOption,
} from '../src/visual/features/nubeandina/data/project'

const PYTHON_FILES = [
	'app/main.py',
	'app/eventos.py',
	'app/vistas_trabajo.py',
	'app/modelos.py',
	'app/configuracion.py',
] as const

describe('NubeAndina API visible project', () => {
	it('shows exactly the requested Python project structure and root', () => {
		expect(ND_PROJECT_NAME).toBe('NUBEANDINA-API')
		expect([...ND_PROJECT_FILES].sort()).toEqual(
			[
				'README.md',
				'app/main.py',
				'app/eventos.py',
				'app/vistas_trabajo.py',
				'app/modelos.py',
				'app/configuracion.py',
				'docs/funcionamiento.md',
			].sort(),
		)
		const visible = [
			ND_README,
			ND_WORKING_DOC,
			ND_MODELS_CODE,
			ND_CONFIG_CODE,
			ND_EVENTS_CODE,
			ND_MAIN_CODE,
			...Object.values(ND_OPTION_CODE),
		].join('\n')
		for (const forbidden of [
			'nubesession-lab',
			'catalogo-local',
			'dependencies.lock',
			'mantenimiento.md',
			'incidente.log',
			'session-policy.ts',
			'session-types.ts',
			'restore-session.ts',
			'publish-session.ts',
			'laboratorio',
		]) {
			expect(visible.toLowerCase()).not.toContain(forbidden.toLowerCase())
		}
		expect(visible.toLowerCase()).not.toMatch(/\blab\b/)
		expect(
			[...ND_PROJECT_FILES].some((path) => /(^|\/)lab(\/|$)/i.test(path)),
		).toBe(false)
		expect(ND_README).toContain('# NubeAndina API')
		expect(ND_WORKING_DOC).toContain('# Funcionamiento del servicio')
		for (const path of PYTHON_FILES) {
			expect(ND_FILE_CONTENTS[path]).toBeTruthy()
		}
	})

	it('defines the requested Python symbols and real helper functions in every option', () => {
		expect(ND_MODELS_CODE).toContain('class Usuario:')
		expect(ND_MODELS_CODE).toContain('class Evento:')
		expect(ND_MODELS_CODE).toContain('class VistaTrabajo:')
		expect(ND_MODELS_CODE).toContain('opciones: list[dict]')
		expect(ND_MODELS_CODE).not.toMatch(/RestoreHook|role_admin|restart/)
		expect(ND_CONFIG_CODE).toContain('AREAS_DISPONIBLES')
		expect(ND_CONFIG_CODE).toContain('RESULTADOS_MINIMOS = 1')
		expect(ND_CONFIG_CODE).toContain('RESULTADOS_MAXIMOS = 50')
		expect(ND_CONFIG_CODE).not.toMatch(/org-7|2026-|clave|password/i)
		expect(ND_EVENTS_CODE).toContain('def obtener_evento(')
		expect(ND_EVENTS_CODE).toContain('def listar_actividades(')
		expect(ND_MAIN_CODE).toContain('def abrir_evento(')
		expect(ND_MAIN_CODE).toContain('recuperar_vista(')
		expect(ND_MAIN_CODE).toContain('listar_actividades(')
		for (const option of ND_OPTION_VIEWS) {
			const code = ND_OPTION_CODE[option.id]
			for (const helper of [
				'def leer_datos(',
				'def comprobar_contexto(',
				'def validar_vista(',
				'def procesar_opciones(',
				'def crear_vista(',
				'def publicar_vista(',
				'def recuperar_vista(',
			]) {
				expect(code).toContain(helper)
			}
			expect(code).not.toMatch(/\bpass\b/)
			expect(code).not.toContain('...')
			expect(code).not.toMatch(
				/Vulnerable|Segura|Correcta|Incorrecta|Solución|Recomendada/,
			)
		}
		expect(ND_OPTION_CODE.O1).toContain(
			'procesar_opciones(vista.opciones, espacio)',
		)
		expect(ND_OPTION_CODE.O2).toContain(
			'comprobar_contexto(contenido, usuario, evento)',
		)
		expect(ND_OPTION_CODE.O3).not.toContain(
			'procesar_opciones(vista.opciones, espacio)',
		)
		expect(ND_OPTION_CODE.O4).toContain('publicar_vista(espacio, nueva_vista)')
		expect(ND_WORK_VIEW_PATH).toBe('app/vistas_trabajo.py')
	})

	it('maps historical paths explicitly without reassigning non-equivalent options', () => {
		expect(ndCompatibleFilePath('src/restore-session.ts')).toBe(
			ND_WORK_VIEW_PATH,
		)
		expect(ndCompatibleFilePath('src/session-policy.ts')).toBe(
			'app/configuracion.py',
		)
		expect(ndCompatibleFilePath('src/session-types.ts')).toBe('app/modelos.py')
		expect(ndCompatibleFilePath('docs/funcionamiento.md')).toBe(
			'docs/funcionamiento.md',
		)
		expect(ndCompatibleFilePath('logs/incidente.log')).toBeNull()
		expect(ND_LEGACY_FILE_PATHS['dependencies/dependencies.lock']).toBeNull()
		expect(ndInitialOption('N0', 'eager')).toBe('O1')
		expect(ndInitialOption('N3', 'staged')).toBe('O4')
		expect(ndInitialOption('N6', 'staged')).toBe('O4')
		expect(ndInitialOption('N1', 'staged')).toBeNull()
		expect(ndInitialOption('N2', 'eager')).toBeNull()
		expect(ndInitialOption('N4', 'staged')).toBeNull()
		expect(ndInitialOption('N5', 'eager')).toBeNull()
		expect(ndInitialOption('O2', 'eager')).toBe('O2')
		expect(ndFileLines(ND_WORK_VIEW_PATH, 'O4')).toEqual(
			ND_OPTION_CODE.O4.split('\n'),
		)
	})
})
