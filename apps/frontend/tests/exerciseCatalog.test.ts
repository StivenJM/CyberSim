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
})
