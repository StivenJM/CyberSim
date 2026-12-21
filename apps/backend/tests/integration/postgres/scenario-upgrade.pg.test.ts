import { execFileSync } from 'node:child_process'
import { computeScenarioContentHash } from '@cybersim/scenario-contract'
import { expect, it } from 'vitest'
import { escenarioBibliotecaVivaConsultas } from '../../../../frontend/src/data/escenarios/escenarioEjercicios.js'
import { prisma } from '../../../src/auth/infrastructure/db/prisma.js'
import { testDatabaseUrl } from '../helpers/pg.js'

if (process.env.CYBERSIM_TEST_DATABASE !== '1') {
	throw new Error('Usa pnpm test:integration para comprobar la actualización.')
}

it('publica una revisión nueva y conserva intacta la anterior al sincronizar dos veces', async () => {
	const current = escenarioBibliotecaVivaConsultas
	const previous = {
		...current,
		revision: 1,
		titulo: 'BibliotecaViva anterior',
	}
	previous.contentHash = computeScenarioContentHash(previous)
	const scenario = await prisma.escenario.create({
		data: {
			slug: previous.slug,
			titulo: previous.titulo,
			categoria: previous.categoria,
			descripcion: previous.descripcion,
		},
	})
	const historical = await prisma.revision_escenario.create({
		data: {
			id_escenario: scenario.id_escenario,
			numero: previous.revision,
			schema_version: previous.schemaVersion,
			estado: 'published',
			manifest: JSON.parse(JSON.stringify(previous)),
			content_hash: previous.contentHash,
			engine_version: previous.engineVersion,
			asset_catalog_version: previous.assetCatalogVersion,
			seed: previous.seed,
		},
	})
	const sync = () =>
		execFileSync(
			process.execPath,
			['--import', 'tsx', 'scripts/sync-scenarios.ts'],
			{
				env: { ...process.env, DATABASE_URL: testDatabaseUrl() },
				timeout: 10000,
				encoding: 'utf8',
			},
		)
	try {
		expect(sync()).toContain('published scenario revisions')
		expect(sync()).toContain('published scenario revisions')
		const rows = await prisma.revision_escenario.findMany({
			where: { id_escenario: scenario.id_escenario },
			orderBy: { numero: 'asc' },
		})
		expect(rows).toHaveLength(2)
		expect(rows[0]).toMatchObject({
			id_revision_escenario: historical.id_revision_escenario,
			numero: 1,
			estado: 'archived',
			content_hash: previous.contentHash,
			manifest: JSON.parse(JSON.stringify(previous)),
		})
		expect(rows[1]).toMatchObject({
			numero: current.revision,
			estado: 'published',
			content_hash: current.contentHash,
		})
	} finally {
		await prisma.escenario.delete({
			where: { id_escenario: scenario.id_escenario },
		})
	}
})
