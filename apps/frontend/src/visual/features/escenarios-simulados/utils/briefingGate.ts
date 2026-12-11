/**
 * Session-scoped marker for the initial case briefing.
 *
 * The office sends the student to Partida on the first visit so the case
 * statement is read before using the workstation. Moving through the dock is
 * an explicit navigation: it also leaves the briefing, so it must not bounce
 * the student back to Partida.
 *
 * The persisted `briefingAcknowledged` flag remains the durable source of
 * truth; this set only covers transitions where the store update is pending or
 * guarded.
 */
const seenBriefings = new Set<string>()

export function markScenarioBriefingSeen(scenarioKey: string) {
	seenBriefings.add(scenarioKey)
}

export function isScenarioBriefingSeen(scenarioKey: string) {
	return seenBriefings.has(scenarioKey)
}
