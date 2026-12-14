export function testDatabaseUrl(): string {
	const url = process.env.CYBERSIM_TEST_DATABASE_URL
	if (!url)
		throw new Error(
			'CYBERSIM_TEST_DATABASE_URL es obligatoria para las pruebas PostgreSQL; usa pnpm test:integration.',
		)
	return url
}
