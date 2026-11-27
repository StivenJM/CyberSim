import { describe, expect, it } from 'vitest'
import type { Escenario } from '../src/shared/types/EscenarioTypes'
import {
	fileRef,
	generalRef,
	repositoryRef,
	scenarioRevisionId,
	scopeKeyOf,
	testRunRef,
} from '../src/visual/features/activity-registry/core/resources'

const scenario = {
	slug: 'andinapay-clave-expuesta',
	id: 101,
	revision: 3,
	contentHash: `sha256:${'a'.repeat(64)}`,
} as unknown as Escenario

describe('activity resource references', () => {
	it('uses the scenario revision and keeps file versions', () => {
		const file = fileRef(scenario, 'app/config.py', 'AP-H2')
		expect(file.resourceId).toBe('andinapay:file:app/config.py')
		expect(file.artifactVersion).toBe('AP-H2')
		expect(file.parentResourceId).toBe('andinapay:repository:AP-H2')
		expect(file.scenarioRevisionId).toBe(scenarioRevisionId(scenario))
		expect(file.locator?.filePath).toBe('app/config.py')
	})

	it('builds stable scope keys for the same resource and differentiates versions', () => {
		const first = fileRef(scenario, 'app/config.py', 'AP-H2')
		const second = fileRef(scenario, 'app/config.py', 'AP-H2')
		const third = fileRef(scenario, 'app/config.py', 'AP-H3')
		expect(scopeKeyOf([first])).toBe(scopeKeyOf([second]))
		expect(scopeKeyOf([first])).not.toBe(scopeKeyOf([third]))
		expect(scopeKeyOf([])).toBe('general')
	})

	it('creates repository and test-run references that a note can cite', () => {
		expect(repositoryRef(scenario, 'AP-H1').resourceKind).toBe(
			'repository-revision',
		)
		expect(testRunRef(scenario, 'R01/K1/v1', 'K1').resourceKind).toBe(
			'test-run',
		)
		expect(generalRef(scenario).resourceKind).toBe('attempt')
	})

	it('falls back to a stable scenario revision when no content hash exists', () => {
		const withoutHash = { ...scenario, contentHash: '' } as Escenario
		expect(scenarioRevisionId(withoutHash)).toBe('andinapay-clave-expuesta@3')
	})
})
