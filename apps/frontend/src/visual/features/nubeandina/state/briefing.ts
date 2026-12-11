let acknowledged = false

export function markNubeAndinaBriefingAcknowledged() {
	acknowledged = true
}

export function isNubeAndinaBriefingAcknowledged() {
	return acknowledged
}
