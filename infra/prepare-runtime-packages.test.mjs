import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

test('el empaquetado de runtime exporta JS compilado y no el TypeScript', async () => {
	const root = await mkdtemp(join(tmpdir(), 'cybersim-runtime-'))
	try {
		await mkdir(join(root, 'infra'))
		const script = join(root, 'infra', 'prepare-runtime-packages.mjs')
		await cp(new URL('./prepare-runtime-packages.mjs', import.meta.url), script)
		for (const name of ['scenario-contract', 'attempt-ledger', 'exercises']) {
			const directory = join(root, 'packages', name)
			await mkdir(join(directory, 'dist'), { recursive: true })
			await writeFile(
				join(directory, 'dist', 'index.js'),
				'export const ready = true\n',
			)
			await writeFile(
				join(directory, 'package.json'),
				JSON.stringify({
					name: `@cybersim/${name}`,
					type: 'module',
					exports: { '.': { import: './src/index.ts' } },
				}),
			)
		}
		execFileSync(process.execPath, [script])
		for (const name of ['scenario-contract', 'attempt-ledger', 'exercises']) {
			const manifest = JSON.parse(
				await readFile(join(root, 'packages', name, 'package.json'), 'utf8'),
			)
			assert.deepEqual(manifest.exports, { '.': { import: './dist/index.js' } })
			assert.deepEqual(manifest.files, ['dist'])
			assert.equal(manifest.name, `@cybersim/${name}`)
		}
	} finally {
		await rm(root, { recursive: true, force: true })
	}
})
