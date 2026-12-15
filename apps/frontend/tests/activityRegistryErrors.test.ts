import { describe, expect, it } from 'vitest'
import { RegistryApiError } from '../src/visual/features/activity-registry/core/api'
import { registryErrorMessage } from '../src/visual/features/activity-registry/core/errorMessages'

describe('registryErrorMessage', () => {
	it('translates scenario revision errors into clear Spanish copy', () => {
		const notFound = registryErrorMessage(
			new RegistryApiError(422, 'SCENARIO_REVISION_NOT_FOUND'),
		)
		expect(notFound).toContain('escenario')
		expect(notFound).toContain('servidor')
		expect(notFound).not.toContain('SCENARIO_REVISION_NOT_FOUND')

		const mismatch = registryErrorMessage(
			new RegistryApiError(409, 'SCENARIO_REVISION_MISMATCH'),
		)
		expect(mismatch).toContain('versión del escenario')
		expect(mismatch).not.toContain('SCENARIO_REVISION_MISMATCH')
	})

	it('keeps a user-facing backend message when it is not a raw code or HTTP status', () => {
		const message =
			'La entrega técnica está guardada; presenta el informe final en Partida antes de cerrar el registro.'
		expect(
			registryErrorMessage(
				new RegistryApiError(
					409,
					'CASE_REPORT_NOT_SUBMITTED',
					undefined,
					message,
				),
			),
		).toBe(message)
	})

	it('does not expose unknown backend codes as visible copy', () => {
		const result = registryErrorMessage(
			new RegistryApiError(400, 'SOME_UNKNOWN_CODE'),
		)
		expect(result).not.toContain('SOME_UNKNOWN_CODE')
		expect(result).not.toContain('HTTP')
		expect(result.length).toBeGreaterThan(20)
	})
})
