import assert from 'node:assert/strict'
import { test } from 'node:test'
import { assertDisposableTestDatabaseUrl } from './safety.mjs'

test('rechaza URL de producción, remota o con nombre no desechable', () => {
	for (const raw of [
		'postgresql://user:pass@db.example.com:5432/cybersim_test_ci',
		'postgresql://postgres:postgres@127.0.0.1:5432/cybersim',
		'postgresql://postgres:postgres@localhost:5432/production',
		'mysql://postgres:postgres@127.0.0.1:3306/cybersim_test_ci',
		'postgresql://postgres:postgres@127.0.0.1:80/cybersim_test_ci',
	]) {
		assert.throws(() => assertDisposableTestDatabaseUrl(raw))
	}
})

test('rechaza URL ausente o malformada', () => {
	assert.throws(() => assertDisposableTestDatabaseUrl(''))
	assert.throws(() => assertDisposableTestDatabaseUrl('no-es-url'))
})

test('acepta solo PostgreSQL loopback con prefijo de prueba', () => {
	const url = assertDisposableTestDatabaseUrl(
		'postgresql://postgres:postgres@127.0.0.1:5432/cybersim_test_ci',
	)
	assert.equal(url.hostname, '127.0.0.1')
	assert.equal(url.pathname, '/cybersim_test_ci')
	assert.equal(
		assertDisposableTestDatabaseUrl(
			'postgresql://postgres:postgres@localhost:5433/cybersim_test_local_1',
		).port,
		'5433',
	)
})
