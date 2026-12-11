import {
	INVESTIGATED_CASE_IDS,
	INVESTIGATED_CASES,
} from '@cybersim/scenario-contract'
import { describe, expect, it } from 'vitest'

import {
	scenarioCatalog,
	validateScenarioDefinition,
} from '../src/scenarios/index.js'

describe('investigated exercise catalog', () => {
	it('publishes one manifest per canonical case', () => {
		const published = scenarioCatalog.list()
		for (const caseId of INVESTIGATED_CASE_IDS) {
			const definition = INVESTIGATED_CASES[caseId]
			const manifest = scenarioCatalog.getBySlug(definition.slug)
			expect(manifest, `missing ${definition.slug}`).toBeDefined()
			expect(manifest?.exercise?.caseId).toBe(caseId)
			expect(manifest?.exercise?.form).toBe('A')
			expect(manifest?.status).toBe('published')
			expect(manifest?.capabilities).toContain(definition.capability)
			expect(validateScenarioDefinition(manifest as never)).toEqual({
				ok: true,
				errors: [],
			})
		}
		expect(
			published.filter((manifest) => manifest.exercise !== undefined),
		).toHaveLength(INVESTIGATED_CASE_IDS.length)
	})

	it('keeps unique identities across the whole catalogue', () => {
		const all = scenarioCatalog.listAll()
		const ids = all.map((manifest) => manifest.id)
		const slugs = all.map((manifest) => manifest.slug)
		expect(new Set(ids).size).toBe(ids.length)
		expect(new Set(slugs).size).toBe(slugs.length)
	})

	it('places BibliotecaViva after AndinaPay without revealing the fix', () => {
		const published = scenarioCatalog.list()
		const andinaIndex = published.findIndex((entry) => entry.id === 101)
		const bibliotecaIndex = published.findIndex((entry) => entry.id === 102)
		expect(andinaIndex).toBeGreaterThanOrEqual(0)
		expect(bibliotecaIndex).toBe(andinaIndex + 1)
		const biblioteca = scenarioCatalog.getById(102)
		expect(biblioteca?.titulo).toBe('BibliotecaViva: un historial inesperado')
		expect(biblioteca?.descripcion).toBe(
			'La biblioteca recibió un reporte sobre resultados inesperados en el historial de préstamos. Investiga lo ocurrido, realiza una intervención y comprueba sus efectos.',
		)
		const card =
			`${biblioteca?.titulo} ${biblioteca?.descripcion}`.toLowerCase()
		expect(card).not.toContain('sql injection')
		expect(card).not.toContain('consulta vulnerable')
		expect(card).not.toContain('concatenación insegura')
		expect(card).not.toContain('parametrizar')
	})

	it('builds the BibliotecaViva office with four devices on its own network', () => {
		const biblioteca = scenarioCatalog.getById(102)
		const zone = biblioteca?.zonas[0]
		expect(zone?.redes.map((network) => network.nombre)).toEqual([
			'BibliotecaViva',
		])
		const devices = zone?.oficinas.flatMap((office) =>
			office.espacios.flatMap((space) => space.dispositivos),
		)
		expect(devices?.map((device) => device.nombre)).toEqual([
			'PC de BibliotecaViva',
			'Servidor de BibliotecaViva',
			'Servidor de datos',
			'Router de la oficina',
		])
		expect(
			devices?.every((device) => device.redes.includes('BibliotecaViva')),
		).toBe(true)
		expect(
			devices?.find((device) => device.nombre === 'Router de la oficina')
				?.conectadoAInternet,
		).toBeFalsy()
	})

	it('places TalentoAndino third with its identity and without revealing the intervention', () => {
		const published = scenarioCatalog.list()
		const ids = [101, 102, 103, 104, 105].map((id) =>
			published.findIndex((entry) => entry.id === id),
		)
		expect(ids[0]).toBeGreaterThanOrEqual(0)
		for (let index = 1; index < ids.length; index += 1) {
			expect(ids[index]).toBe(ids[index - 1] + 1)
		}
		const talento = scenarioCatalog.getById(103)
		expect(talento?.titulo).toBe('TalentoAndino: archivos inesperados')
		expect(talento?.descripcion).toBe(
			'Reclutamiento reportó páginas inesperadas y archivos que no reconoce. Investiga la carga de documentos, realiza una intervención y comprueba que las postulaciones legítimas sigan funcionando.',
		)
		const card = `${talento?.titulo} ${talento?.descripcion}`.toLowerCase()
		expect(card).not.toContain('implantar admisión')
		expect(card).not.toContain('cuarentena')
		expect(card).not.toContain('entrega mediada')
		expect(talento?.fases.map((phase) => phase.nombre)).toEqual([
			'Conocer el caso',
			'Diagnóstico inicial',
			'Intervención',
			'Verificación y entrega técnica',
			'Informe y cierre',
		])
		const devices = talento?.zonas[0]?.oficinas.flatMap((office) =>
			office.espacios.flatMap((space) => space.dispositivos),
		)
		expect(devices?.map((device) => device.nombre)).toEqual([
			'PC de TalentoAndino',
			'Servidor de TalentoAndino',
			'Servidor de datos de TalentoAndino',
			'Servidor de respaldo de TalentoAndino',
			'Switch de TalentoAndino',
			'Router de TalentoAndino',
			'PC de soporte de TalentoAndino',
		])
		expect(devices?.every((device) => device.decorativo !== true)).toBe(true)
		expect(
			devices?.find((device) => device.nombre === 'Router de TalentoAndino')
				?.conectadoAInternet,
		).toBe(true)
	})

	it('builds AndeanLogix and NubeAndina with a realistic office network', () => {
		const andeanLogix = scenarioCatalog.getById(104)
		const andeanZone = andeanLogix?.zonas[0]
		expect(andeanZone?.redes.map((network) => network.nombre)).toEqual([
			'LAB',
			'Internet',
		])
		const andeanDevices = andeanZone?.oficinas.flatMap((office) =>
			office.espacios.flatMap((space) => space.dispositivos),
		)
		expect(andeanDevices?.map((device) => device.nombre)).toEqual([
			'PC de AndeanLogix',
			'Servidor AndeanLogix',
			'Servidor de datos de AndeanLogix',
			'Servidor de identidad de AndeanLogix',
			'Switch de AndeanLogix',
			'Router de AndeanLogix',
			'PC de soporte de AndeanLogix',
		])
		expect(andeanDevices?.every((device) => device.decorativo !== true)).toBe(
			true,
		)
		expect(
			andeanDevices?.find((device) => device.nombre === 'Router de AndeanLogix')
				?.conectadoAInternet,
		).toBe(true)

		const nubeAndina = scenarioCatalog.getById(105)
		const nubeZone = nubeAndina?.zonas[0]
		expect(nubeZone?.redes.map((network) => network.nombre)).toEqual([
			'NubeAndina',
			'Internet',
		])
		const nubeDevices = nubeZone?.oficinas.flatMap((office) =>
			office.espacios.flatMap((space) => space.dispositivos),
		)
		expect(nubeDevices?.map((device) => device.nombre)).toEqual([
			'PC de NubeAndina',
			'Servidor de NubeAndina',
			'Servidor de sesiones de NubeAndina',
			'Servidor de eventos de NubeAndina',
			'Switch de NubeAndina',
			'Router de NubeAndina',
			'PC de soporte de NubeAndina',
		])
		expect(nubeDevices?.every((device) => device.decorativo !== true)).toBe(
			true,
		)
		expect(
			nubeDevices?.find((device) => device.nombre === 'Router de NubeAndina')
				?.conectadoAInternet,
		).toBe(true)
	})
})
