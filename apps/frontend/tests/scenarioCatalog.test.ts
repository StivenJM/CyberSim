import {
	ANDINAPAY_ARTIFACTS,
	ANDINAPAY_EVIDENCE,
	ANDINAPAY_KEYS,
	andinaPayArtifactByPath,
	decryptEnvelope,
} from '@cybersim/exercises'
import { describe, expect, it } from 'vitest'

import {
	compileGeneratedScenario,
	compileScenario,
	scenarioCatalog,
	validateScenarioDefinition,
} from '../src/scenarios/index.js'
import {
	ANDINAPAY_INCIDENT_MAIL_ID,
	ANDINAPAY_MAIL,
} from '../src/visual/features/andinapay/data/mailbox.js'
import {
	BV_INCIDENT_MAIL_ID,
	BV_MAIL,
	BV_NOTICE_BODY,
	BV_NOTICE_TITLE,
} from '../src/visual/features/bibliotecaviva/data/mailbox.js'
import { isLegacyCaseNotice } from '../src/visual/features/case-notifications/legacyNotice.js'

describe('scenario catalog', () => {
	it('keeps published investigated scenario revisions and hashes explicit', () => {
		const expected = {
			'andeanlogix-funciones-criticas':
				'sha256:4da8049f876333d63bedc2af65866997994fd09440c40d47bccff9011960515a',
			'andinapay-clave-expuesta':
				'sha256:a9e3c0cea63851f5f8df3e0e1545bb0bb85a32ef3038c8201f488006c68ffcdb',
			'bibliotecaviva-consultas-seguras':
				'sha256:f0eb0b95ed1bb079a12744d6fade4d80a3fa2c05ab210b237d8279efdbb858d0',
			'nubeandina-sesiones-no-confiables':
				'sha256:dee7baf9dd62c94c7c78378faf2967247bd01e33ae0a5bd6bc42dc29ca75d69b',
			'talentoandino-cargas-seguras':
				'sha256:9c395f5e7ce86ef87aae6254b53d516aebc58d4ee034b02a9bb7e5af92084c3a',
		}
		// A changed manifest must receive a new revision, not just a new hash.
		for (const [slug, contentHash] of Object.entries(expected)) {
			expect(scenarioCatalog.getBySlug(slug)).toMatchObject({
				revision: 2,
				contentHash,
			})
		}
	})

	it('contains only unique, valid and published manifests', () => {
		const ids = scenarioCatalog.list().map((scenario) => scenario.id)
		const slugs = scenarioCatalog.list().map((scenario) => scenario.slug)

		expect(new Set(ids).size).toBe(ids.length)
		expect(new Set(slugs).size).toBe(slugs.length)
		for (const scenario of scenarioCatalog.list()) {
			expect(scenario.status).toBe('published')
			expect(validateScenarioDefinition(scenario)).toEqual({
				ok: true,
				errors: [],
			})
		}
	})

	it('resolves the same manifest by id and slug', () => {
		for (const scenario of scenarioCatalog.list()) {
			expect(scenarioCatalog.getById(scenario.id)).toBe(scenario)
			expect(scenarioCatalog.getBySlug(scenario.slug)).toBe(scenario)
		}
	})

	it('compiles a valid manifest into the existing ECS input contract', () => {
		const manifest = scenarioCatalog.list()[0]
		const compiled = compileScenario(manifest)

		expect(compiled.slug).toBe(manifest.slug)
		expect(compiled.zonas).toBe(manifest.zonas)
		expect(compiled.fases).toBe(manifest.fases)
	})

	it('uses the canonical compiler for generated scenarios', () => {
		const source = scenarioCatalog.list()[0]
		const generated = compileGeneratedScenario({
			...source,
			id: 777,
			slug: 'ai-generated-scenario',
			titulo: 'Generated security challenge',
			categoria: 'Generated cybersecurity scenario',
		})

		expect(generated.status).toBe('validated')
		expect(generated.slug).toBe('ai-generated-scenario')
		expect(generated.contentHash).toMatch(/^sha256:/)
	})

	it('points the AndinaPay welcome notice to the matching support email without changing the published manifest', () => {
		const manifest = scenarioCatalog.getBySlug('andinapay-clave-expuesta')
		if (!manifest)
			throw new Error('AndinaPay is missing from the published catalog')
		const initialHash = manifest.contentHash
		const initialEvent = manifest.eventos[0]
		const mail = ANDINAPAY_MAIL.find(
			({ id }) => id === ANDINAPAY_INCIDENT_MAIL_ID,
		)
		const runtime = compileScenario(manifest)

		expect(mail).toMatchObject({
			sender: 'Soporte de AndinaPay',
			address: 'soporte@andinapay.example',
			subject: 'Aviso de seguridad para revisar · #1042',
		})
		expect(runtime.eventos[0].descripcion).toBe(
			'Recibiste un correo de Soporte de AndinaPay. En el PC Analista, abre Correo y busca «Aviso de seguridad para revisar · #1042».',
		)
		expect(runtime.eventos[0].tiempoNotificacion).toBe(
			initialEvent.tiempoNotificacion,
		)
		expect(manifest.eventos[0]).toBe(initialEvent)
		expect(runtime.contentHash).toBe(initialHash)
		expect(validateScenarioDefinition(manifest).ok).toBe(true)
		const legacy = scenarioCatalog.list().find((item) => !item.exercise)
		if (!legacy) throw new Error('A legacy scenario is required for comparison')
		expect(compileScenario(legacy).eventos).toBe(legacy.eventos)
	})

	it('points the BibliotecaViva notice to Correo without changing the published manifest', () => {
		const manifest = scenarioCatalog.getBySlug(
			'bibliotecaviva-consultas-seguras',
		)
		if (!manifest)
			throw new Error('BibliotecaViva is missing from the published catalog')
		const initialHash = manifest.contentHash
		const initialEvent = manifest.eventos[0]
		const mail = BV_MAIL.find(({ id }) => id === BV_INCIDENT_MAIL_ID)
		const runtime = compileScenario(manifest)

		expect(mail).toMatchObject({
			sender: 'Lucía Herrera · Biblioteca',
			address: 'lucia.herrera@bibliotecaviva.example',
			subject: 'Préstamos ajenos en el historial',
			date: '2026-10-26T08:55:00-05:00',
		})
		expect(mail?.paragraphs).toEqual([
			'Hola, equipo:',
			'Una estudiante inició sesión y buscó en su historial de préstamos. El resultado incluyó préstamos de otras personas.',
			'Dejé las búsquedas relacionadas con el aviso en el Registro de consultas de BibliotecaViva. El proyecto del buscador está abierto en Visual Studio Code.',
			'Necesitamos saber qué ocurrió y recuperar el funcionamiento del historial.',
			'Lucía',
		])
		expect(runtime.eventos[0].descripcion).toBe(BV_NOTICE_BODY)
		expect(BV_NOTICE_BODY).toBe(
			'Hay un aviso sobre el historial de préstamos. Puedes leerlo en Correo, en el PC de BibliotecaViva.',
		)
		expect(runtime.eventos[0].tiempoNotificacion).toBe(
			initialEvent.tiempoNotificacion,
		)
		expect(manifest.eventos[0]).toBe(initialEvent)
		expect(runtime.contentHash).toBe(initialHash)
		expect(isLegacyCaseNotice(runtime, BV_NOTICE_TITLE)).toBe(true)
		expect(isLegacyCaseNotice(runtime, BV_NOTICE_BODY)).toBe(true)
		expect(isLegacyCaseNotice(runtime, 'Otro aviso')).toBe(false)
	})

	it('matches the email sample to a database export that encrypts only the card number', async () => {
		const mail = ANDINAPAY_MAIL.find(
			({ id }) => id === ANDINAPAY_INCIDENT_MAIL_ID,
		)
		expect(mail?.reportedCardRows).toEqual([
			{
				id: '10481',
				customerName: 'Ana Ejemplo',
				cardNumber: '0000 0000 0000 0001',
				expiry: '08/28',
			},
			{
				id: '10482',
				customerName: 'Diego Ejemplo',
				cardNumber: '0000 0000 0000 0002',
				expiry: '11/29',
			},
			{
				id: '10483',
				customerName: 'Lucía Ejemplo',
				cardNumber: '0000 0000 0000 0003',
				expiry: '03/27',
			},
			{
				id: '10484',
				customerName: 'Mateo Ejemplo',
				cardNumber: '0000 0000 0000 0004',
				expiry: '06/30',
			},
			{
				id: '10485',
				customerName: 'Carla Ejemplo',
				cardNumber: '0000 0000 0000 0005',
				expiry: '12/28',
			},
			{
				id: '10486',
				customerName: 'Bruno Ejemplo',
				cardNumber: '0000 0000 0000 0006',
				expiry: '04/29',
			},
		])
		expect(mail?.paragraphs.join('\n')).not.toContain('SYN-001')
		expect(mail?.attachments?.map(({ reference }) => reference)).toEqual([
			'data/exportacion_bd_tarjetas.json',
		])
		expect(mail?.attachments?.[0]?.name).toBe('exportacion_bd_tarjetas.json')
		const exported = ANDINAPAY_ARTIFACTS.find(
			({ path }) => path === 'data/exportacion_bd_tarjetas.json',
		)
		if (!exported) throw new Error('The card database export is missing')
		const json = exported.lines.join('\n')
		const { tabla_declarada, registros } = JSON.parse(json) as {
			tabla_declarada: string
			registros: {
				id: string
				nombre_cliente: string
				fecha_vencimiento: string
				num_tarjeta: Parameters<typeof decryptEnvelope>[0]
			}[]
		}
		expect(tabla_declarada).toBe('andinapay_tarjetas')
		const sample = mail?.reportedCardRows ?? []
		expect(registros).toHaveLength(sample.length)
		for (const [index, row] of registros.entries()) {
			const expected = sample[index]
			expect(row).toMatchObject({
				id: expected.id,
				nombre_cliente: expected.customerName,
				fecha_vencimiento: expected.expiry,
			})
			expect(json).not.toContain(expected.cardNumber)
			await expect(
				decryptEnvelope(row.num_tarjeta, ANDINAPAY_KEYS['legacy-demo']),
			).resolves.toEqual({ ok: true, plaintext: expected.cardNumber })
			await expect(
				decryptEnvelope(row.num_tarjeta, ANDINAPAY_KEYS['archive-independent']),
			).resolves.toMatchObject({ ok: false, code: 'AUTHENTICATION_FAILED' })
		}
	})

	it('keeps historical evidence available under its original reference', () => {
		const previous = 'data/partial-v1.json'
		expect(ANDINAPAY_EVIDENCE).toContain(previous)
		expect(ANDINAPAY_EVIDENCE).toContain('data/exportacion_bd_tarjetas.json')
		expect(ANDINAPAY_ARTIFACTS.some(({ path }) => path === previous)).toBe(
			false,
		)
		const legacy = andinaPayArtifactByPath(previous)
		if (!legacy) throw new Error('Legacy evidence could not be resolved')
		expect(
			JSON.parse(legacy.lines.join('\n')).records.map(
				(row: { recordId: string }) => row.recordId,
			),
		).toEqual(['R01', 'R02'])
	})

	it('rejects broken device and phase references', () => {
		const scenario = structuredClone(scenarioCatalog.list()[0])
		scenario.eventos[0].fase = 999
		scenario.ataques.push({
			nombreAtaque: 'Broken target',
			tiempoNotificacion: 1,
			tipoAtaque: 'Infección de troyano',
			dispositivoAAtacar: 'missing-device',
			descripcion: 'Invalid reference',
			fase: scenario.fases[0].id,
			condicionMitigacion: {
				accion: 'click',
				objeto: 'configuración de workstation',
				val: [],
			},
		})

		const result = validateScenarioDefinition(scenario)

		expect(result.ok).toBe(false)
		expect(result.errors).toEqual(
			expect.arrayContaining([
				'eventos[0].fase: unknown phase 999',
				'ataques[0].dispositivoAAtacar: unknown device "missing-device"',
			]),
		)
	})

	it('rejects scenarios without phases through the public compiler', () => {
		const scenario = structuredClone(scenarioCatalog.list()[0])
		scenario.fases = []
		scenario.eventos = []
		scenario.ataques = []

		expect(() => compileScenario(scenario)).toThrow(
			'fases: must contain at least one phase',
		)
	})

	it('rejects unsupported event types through the public compiler', () => {
		const scenario = structuredClone(scenarioCatalog.list()[0])
		;(scenario.eventos[0] as { tipoEvento: string }).tipoEvento =
			'UNSUPPORTED_EVENT'

		expect(() => compileScenario(scenario)).toThrow(
			'eventos[0].tipoEvento: unsupported event type "UNSUPPORTED_EVENT"',
		)
	})
})
