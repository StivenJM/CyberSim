import type { ActivityEventRecord } from '@cybersim/scenario-contract'

import type { CaseNotificationScope } from './scope'

const CASE_RESOURCE_TOOLS: Record<CaseNotificationScope, readonly string[]> = {
	andinapay: ['andinapayExpediente', 'andinapayRepositorio', 'andinapayBanco'],
	bibliotecaviva: ['bibliotecavivaPortal', 'bibliotecavivaVsCode'],
	talentoandino: ['talentoandinoPortal', 'talentoandinoVsCode'],
}

/**
 * The initial explanation is only requested after the student opened one of the
 * case resources (not just the mailbox). This reuses the existing activity
 * registry; it does not score or approve the exploration.
 */
export function hasExploredCaseResources(
	events: readonly Pick<ActivityEventRecord, 'type' | 'payload'>[],
	scope: CaseNotificationScope,
): boolean {
	const allowed = new Set(CASE_RESOURCE_TOOLS[scope])
	return events.some(
		(event) =>
			(event.type === 'tool.opened' || event.type === 'tool.activated') &&
			typeof event.payload.toolId === 'string' &&
			allowed.has(event.payload.toolId),
	)
}
