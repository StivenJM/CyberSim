let acknowledged = false

/**
 * Session-scoped guard for the initial briefing redirect. The persisted work
 * remains the source of truth across reloads; this flag covers the transition
 * from Partida to the office while the registry connection settles.
 */
export function markBibliotecaVivaBriefingAcknowledged() {
	acknowledged = true
}

export function isBibliotecaVivaBriefingAcknowledged() {
	return acknowledged
}
