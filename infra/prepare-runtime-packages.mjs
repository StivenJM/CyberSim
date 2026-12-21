import { access, readFile, writeFile } from 'node:fs/promises'

// Called only in the Docker build stage, after compiling the workspace packages.
// Development keeps its source exports and does not require a pre-build.
for (const name of ['scenario-contract', 'attempt-ledger', 'exercises']) {
	const directory = new URL(`../packages/${name}/`, import.meta.url)
	const file = new URL('package.json', directory)
	const manifest = JSON.parse(await readFile(file, 'utf8'))
	await access(new URL('dist/index.js', directory))
	manifest.exports = { '.': { import: './dist/index.js' } }
	manifest.files = ['dist']
	await writeFile(file, `${JSON.stringify(manifest, null, '\t')}\n`)
}
