import { configDefaults, defineConfig } from 'vitest/config'

export default defineConfig({
	test: {
		include: ['tests/integration/**/*.test.ts'],
		exclude: [...configDefaults.exclude],
		fileParallelism: false,
		testTimeout: 30_000,
		hookTimeout: 60_000,
		coverage: {
			provider: 'v8',
			include: ['src/**/*.ts'],
			exclude: ['src/generated/**', 'src/**/*.d.ts'],
		},
	},
})
