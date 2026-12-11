import type { NotificationRecord } from './types'

/**
 * The feed is the conversation history: every guidance message and every
 * observed fact remains visible. The latest guidance is simply the last orange
 * message; no administrative status is rendered.
 */
export function visibleNotificationRecords(
	records: readonly NotificationRecord[],
): readonly NotificationRecord[] {
	return [...records]
}
