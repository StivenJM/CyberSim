import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const { services } = JSON.parse(
	readFileSync(new URL('../compose.yaml', import.meta.url), 'utf8'),
)

test('backend receives shared source updates and restarts to reload their exports', () => {
	const watch = services.backend.develop.watch
	assert.ok(
		watch.some(
			(rule) =>
				rule.path === './packages' &&
				rule.target === '/workspace/packages' &&
				rule.action === 'sync+restart' &&
				rule.initial_sync,
		),
	)
	for (const pkg of ['scenario-contract', 'attempt-ledger', 'exercises']) {
		assert.ok(
			watch.some(
				(rule) =>
					rule.path === `./packages/${pkg}/package.json` &&
					rule.action === 'rebuild',
			),
		)
	}
})

test('frontend is published only after the backend accepts HTTP requests', () => {
	assert.equal(
		services.frontend.depends_on.backend.condition,
		'service_healthy',
	)
	assert.ok(
		services.backend.healthcheck.test.join(' ').includes('/health/live'),
	)
})

test('a backend watch rebuild applies its own migrations before accepting requests', () => {
	const dockerfile = readFileSync(
		new URL('./node.Dockerfile', import.meta.url),
		'utf8',
	)
	const development = dockerfile
		.split('FROM backend-source AS backend-dev')[1]
		.split('\nFROM ')[0]
	const command = JSON.parse(development.match(/^CMD (\[.*\])$/m)[1])
	assert.deepEqual(command.slice(0, 2), ['sh', '-c'])
	assert.equal(
		command[2],
		'pnpm --filter @cybersim/backend run migrate:deploy && exec pnpm --filter @cybersim/backend run dev',
	)
	assert.ok(!command[2].includes('db:push'))
	assert.ok(!command[2].includes('reset'))
	assert.ok(!command[2].includes('db:seed'))
	// The initial one-shot migration service must still gate the first startup.
	assert.equal(
		services.backend.depends_on.migrate.condition,
		'service_completed_successfully',
	)
})

test('the isolated frontend image builds application sources while CI checks test types', () => {
	const { scripts } = JSON.parse(
		readFileSync(
			new URL('../apps/frontend/package.json', import.meta.url),
			'utf8',
		),
	)
	assert.equal(scripts['typecheck:app'], 'tsc --project tsconfig.json --noEmit')
	assert.equal(
		scripts['typecheck:tests'],
		'tsc --project tsconfig.tests.json --noEmit',
	)
	assert.equal(
		scripts.typecheck,
		'pnpm run typecheck:app && pnpm run typecheck:tests',
	)
	assert.equal(
		scripts.build,
		'pnpm run typecheck:app && vite build && node scripts/write-build-info.mjs',
	)
	const dockerfile = readFileSync(
		new URL('./node.Dockerfile', import.meta.url),
		'utf8',
	)
	const frontendBuild = dockerfile
		.split('FROM frontend-source AS frontend-build')[1]
		.split('\nFROM ')[0]
	assert.match(frontendBuild, /RUN pnpm --filter @cybersim\/frontend run build/)
	const workflow = readFileSync(
		new URL('../.github/workflows/ci.yml', import.meta.url),
		'utf8',
	)
	assert.match(workflow, /run: pnpm typecheck/)
})
