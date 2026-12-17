import { describe, expect, it } from 'vitest'
import { RegistryApiError } from '../src/visual/features/activity-registry/core/api'
import { isTerminalAttemptError } from '../src/visual/features/activity-registry/core/sessionConflict'

describe('activity registry session errors', () => {
	it('treats closed and abandoned attempts as terminal, not as another active session', () => {
		expect(
			isTerminalAttemptError(new RegistryApiError(409, 'ATTEMPT_CLOSED')),
		).toBe(true)
		expect(
			isTerminalAttemptError(new RegistryApiError(409, 'ATTEMPT_ABANDONED')),
		).toBe(true)
		expect(
			isTerminalAttemptError(new RegistryApiError(409, 'STALE_WRITER_SESSION')),
		).toBe(false)
		expect(
			isTerminalAttemptError(new RegistryApiError(409, 'WRITER_CONFLICT')),
		).toBe(false)
		expect(isTerminalAttemptError(new Error('ATTEMPT_CLOSED'))).toBe(false)
	})
})
