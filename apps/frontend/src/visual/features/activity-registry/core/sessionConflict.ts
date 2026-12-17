import { RegistryApiError } from './api'

/**
 * Terminal attempt errors mean this session finished the activity. They must
 * never be presented as another active session taking over the attempt.
 */
export function isTerminalAttemptError(cause: unknown): boolean {
	return (
		cause instanceof RegistryApiError &&
		(cause.code === 'ATTEMPT_CLOSED' || cause.code === 'ATTEMPT_ABANDONED')
	)
}
