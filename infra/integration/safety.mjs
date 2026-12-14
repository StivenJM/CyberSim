const TEST_DATABASE = /^cybersim_test_[a-z0-9_]+$/i

/**
 * Only an explicitly supplied, loopback, clearly-named disposable test database
 * is accepted. Production URLs, ambient environment variables and fallbacks are
 * never accepted.
 */
export function assertDisposableTestDatabaseUrl(raw) {
	if (!raw || typeof raw !== 'string')
		throw new Error(
			'Usa CYBERSIM_TEST_DATABASE_URL explícita o pnpm test:integration para crear una base desechable.',
		)
	let url
	try {
		url = new URL(raw)
	} catch {
		throw new Error('CYBERSIM_TEST_DATABASE_URL no es una URL válida.')
	}
	const host = url.hostname.toLowerCase()
	const port = Number(url.port || 5432)
	const database = url.pathname.replace(/^\/+/, '')
	if (
		url.protocol !== 'postgresql:' ||
		!['127.0.0.1', 'localhost'].includes(host) ||
		!Number.isInteger(port) ||
		port < 1024 ||
		!TEST_DATABASE.test(database)
	)
		throw new Error(
			'Base de integración rechazada: debe ser PostgreSQL en loopback con nombre cybersim_test_*.',
		)
	return url
}
