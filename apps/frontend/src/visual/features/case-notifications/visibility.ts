import type { NotificationRecord } from './types'

/**
 * The natural feed keeps every observed (green) fact and only the guidance
 * (orange) that is still current. Resolved guidance stays in the ledger but is
 * not presented as a current responsibility. Result facts are always shown,
 * including failures, which are observations rather than pending guidance.
 */
export function visibleNotificationRecords(
	records: readonly NotificationRecord[],
): readonly NotificationRecord[] {
	return records.filter(
		(record) =>
			record.tone === 'confirmed' ||
			record.pending ||
			record.id.startsWith('ap:test:') ||
			record.id.startsWith('bv:search:'),
	)
}
