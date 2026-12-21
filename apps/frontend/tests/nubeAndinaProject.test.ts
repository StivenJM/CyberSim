import { describe, expect, it } from 'vitest'

import {
	ND_FILE_CONTENTS,
	ND_LEGACY_FILE_PATHS,
	ND_MAIN_CODE,
	ND_MODELS_CODE,
	ND_OPTION_CODE,
	ND_OPTION_VIEWS,
	ND_PROJECT_FILES,
	ND_PROJECT_NAME,
	ND_README,
	ND_USERS_CODE,
	ND_WORK_VIEW_PATH,
	ndCompatibleFilePath,
	ndFileLines,
	ndInitialOption,
} from '../src/visual/features/nubeandina/data/project'

const PYTHON_FILES = [
	'app/main.py',
	'app/vistas_trabajo.py',
	'app/modelos.py',
	'app/usuarios.py',
] as const

describe('NubeAndina API visible project', () => {
	it('shows exactly the requested Python project structure and root', () => {
		expect(ND_PROJECT_NAME).toBe('NUBEANDINA-API')
		expect([...ND_PROJECT_FILES].sort()).toEqual(
			[
				'README.md',
				'app/main.py',
				'app/modelos.py',
				'app/usuarios.py',
				'app/vistas_trabajo.py',
			].sort(),
		)
		expect(ND_README).toContain('# NubeAndina API')
		expect(ND_README).toContain('app/usuarios.py')
		for (const path of PYTHON_FILES) {
			expect(ND_FILE_CONTENTS[path]).toBeTruthy()
		}
		for (const forbidden of [
			'RestoreHook',
			'role_admin',
			'effects',
			'GUARD',
			'nubesession-lab',
			'laboratorio',
		]) {
			const visible = [
				ND_README,
				ND_MAIN_CODE,
				ND_MODELS_CODE,
				ND_USERS_CODE,
				...Object.values(ND_OPTION_CODE),
			].join('\n')
			expect(visible).not.toContain(forbidden)
		}
	})

	it('contains the exact four mechanisms and local imports only to visible files', () => {
		expect(ND_MODELS_CODE).toBe(`from dataclasses import dataclass


@dataclass
class VistaTrabajo:
    area: str
    resultados_por_pagina: int
    plantilla: str
    tema: str`)
		expect(ND_MAIN_CODE).toContain(
			'from app.vistas_trabajo import recuperar_vista',
		)
		expect(ND_USERS_CODE).toContain('def buscar_usuario(')
		expect(ND_USERS_CODE).toContain('def cambiar_rol(')
		expect(ND_OPTION_VIEWS.map((entry) => entry.optionLabel)).toEqual([
			'Opción 1',
			'Opción 2',
			'Opción 3',
			'Opción 4',
		])
		expect(ND_OPTION_CODE.P1).toContain('import pickle')
		expect(ND_OPTION_CODE.P1).toContain('pickle.loads(datos)')
		expect(ND_OPTION_CODE.P1).not.toContain('import json')
		expect(ND_OPTION_CODE.P2).toContain('isinstance(vista, dict)')
		expect(ND_OPTION_CODE.P2).toContain('pickle.loads(datos)')
		expect(ND_OPTION_CODE.P3).toContain('json.loads(datos.decode("utf-8"))')
		expect(ND_OPTION_CODE.P3).not.toContain('pickle')
		expect(ND_OPTION_CODE.P3).not.toContain('AREAS_PERMITIDAS')
		expect(ND_OPTION_CODE.P4).toContain('AREAS_PERMITIDAS')
		expect(ND_OPTION_CODE.P4).toContain(
			'type(resultados) is not int or not 1 <= resultados <= 50',
		)
		for (const option of ND_OPTION_VIEWS) {
			const code = ND_OPTION_CODE[option.id]
			const defIndex = code
				.split('\n')
				.findIndex((line) => line.startsWith('def recuperar_vista('))
			expect(defIndex).toBeGreaterThanOrEqual(0)
			expect(defIndex).toBeLessThan(20)
			expect(code).not.toMatch(
				/Vulnerable|Segura|Correcta|Incorrecta|Solución|Recomendada/i,
			)
			expect(code).not.toMatch(/\bpass\b/)
			for (const imported of code.matchAll(/from (app\.[a-z_]+) import/g)) {
				const modulePath = `${imported[1]?.replaceAll('.', '/')}.py`
				expect(ND_PROJECT_FILES).toContain(modulePath)
			}
		}
		expect(ND_WORK_VIEW_PATH).toBe('app/vistas_trabajo.py')
	})

	it('maps historical paths and revisions explicitly without selecting new options', () => {
		expect(ndCompatibleFilePath('src/restore-session.ts')).toBe(
			ND_WORK_VIEW_PATH,
		)
		expect(ndCompatibleFilePath('src/session-types.ts')).toBe('app/modelos.py')
		expect(ND_LEGACY_FILE_PATHS['logs/incidente.log']).toBeNull()
		expect(ndCompatibleFilePath('logs/incidente.log')).toBeNull()
		expect(ndInitialOption('P1', 'eager')).toBe('P1')
		expect(ndInitialOption('P4', 'staged')).toBe('P4')
		expect(ndInitialOption('O1', 'eager')).toBeNull()
		expect(ndInitialOption('N0', 'eager')).toBeNull()
		expect(ndInitialOption('N3', 'staged')).toBeNull()
		expect(ndFileLines(ND_WORK_VIEW_PATH, 'P4')).toEqual(
			ND_OPTION_CODE.P4.split('\n'),
		)
	})
})
