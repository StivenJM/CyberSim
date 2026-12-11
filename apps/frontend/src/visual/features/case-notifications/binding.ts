/**
 * A case snapshot only supports notifications when it belongs to the same
 * activity attempt that is currently writing. This prevents a fresh attempt
 * from inheriting the presentation of a previous one (and vice versa) while the
 * case store is still initializing or resolving a writer conflict.
 */
export function isCaseSnapshotBoundToAttempt(
	snapshot: {
		readonly persistence?: { readonly activityAttemptId: string | null }
	},
	attemptId: string | null,
): boolean {
	if (!attemptId) return false
	if (!snapshot.persistence) return true
	return snapshot.persistence.activityAttemptId === attemptId
}
