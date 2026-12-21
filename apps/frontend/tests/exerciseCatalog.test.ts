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
			'Una estudiante encontró préstamos de otras personas en su historial. Investiga qué ocurrió y comprueba los efectos de tu cambio.',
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
			'Reclutamiento encontró archivos que requieren revisión y dejó los nuevos envíos en espera. Investiga qué ocurrió, trata los archivos sospechosos y restablece la recepción de documentos válidos.',
		)
		const card = `${talento?.titulo} ${talento?.descripcion}`.toLowerCase()
		expect(card).not.toContain('implantar admisión')
		expect(card).not.toContain('cuarentena')
		expect(card).not.toContain('entrega mediada')
		expect(talento?.fases.map((phase) => phase.nombre)).toEqual([
			'Encargo',
			'Investigación',
			'Intervención',
			'Comprobación',
			'Entrega',
		])
		const devices = talento?.zonas[0]?.oficinas.flatMap((office) =>
			office.espacios.flatMap((space) => space.dispositivos),
		)
		expect(devices?.map((device) => device.nombre)).toEqual([
			'PC de TalentoAndino',
			'Servidor Talento',
			'Datos Talento',
			'Respaldo Talento',
			'Switch Talento',
			'Router Talento',
			'Soporte Talento',
		])
		expect(devices?.every((device) => device.decorativo !== true)).toBe(true)
		expect(
			devices?.find((device) => device.nombre === 'PC de TalentoAndino')
				?.software,
		).toBe(
			'Correo, Mis archivos, Portal TalentoAndino, Administración TalentoAndino, Visual Studio Code y Despliegue',
		)
		expect(
			devices?.find((device) => device.nombre === 'Router Talento')
				?.conectadoAInternet,
		).toBe(true)
	})

	it('builds AndeanLogix and NubeAndina with a realistic office network', () => {
		const andeanLogix = scenarioCatalog.getById(104)
		expect(andeanLogix?.titulo).toBe(
			'AndeanLogix: cancelaciones sin explicación',
		)
		expect(andeanLogix?.descripcion).toBe(
			'Soporte encontró envíos cancelados que Operaciones no reconoce. Investiga qué ocurrió y comprueba que el personal autorizado pueda seguir trabajando.',
		)
		expect(andeanLogix?.fases.map((phase) => phase.nombre)).toEqual([
			'Encargo',
			'Investigación',
			'Intervención',
			'Comprobación',
			'Entrega',
		])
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
			'Servidor Andean',
			'Datos Andean',
			'Identidad Andean',
			'Switch Andean',
			'Router Andean',
			'Soporte Andean',
		])
		expect(andeanDevices?.every((device) => device.decorativo !== true)).toBe(
			true,
		)
		expect(
			andeanDevices?.find((device) => device.nombre === 'Router Andean')
				?.conectadoAInternet,
		).toBe(true)

		const nubeAndina = scenarioCatalog.getById(105)
		expect(nubeAndina?.titulo).toBe(
			'NubeAndina: cambios al recuperar vistas de trabajo',
		)
		expect(nubeAndina?.descripcion).toBe(
			'Operaciones reportó cambios inesperados al recuperar vistas de trabajo. Investiga qué ocurrió y comprueba que las vistas legítimas se recuperen correctamente.',
		)
		expect(nubeAndina?.fases.map((phase) => phase.nombre)).toEqual([
			'Encargo',
			'Investigación',
			'Intervención',
			'Comprobación',
			'Entrega',
		])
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
			'Servidor Nube',
			'Sesiones Nube',
			'Eventos Nube',
			'Switch Nube',
			'Router Nube',
			'Soporte Nube',
		])
		expect(nubeDevices?.every((device) => device.decorativo !== true)).toBe(
			true,
		)
		expect(
			nubeDevices?.find((device) => device.nombre === 'Router Nube')
				?.conectadoAInternet,
		).toBe(true)
	})
})
