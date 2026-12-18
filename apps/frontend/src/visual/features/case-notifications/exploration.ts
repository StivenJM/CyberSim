import type { ActivityEventRecord } from '@cybersim/scenario-contract'

import type { CaseNotificationScope } from './scope'

const CASE_RESOURCE_TOOLS: Record<CaseNotificationScope, readonly string[]> = {
	andinapay: ['andinapayExpediente', 'andinapayRepositorio', 'andinapayBanco'],
	bibliotecaviva: ['bibliotecavivaPortal', 'bibliotecavivaVsCode'],
	talentoandino: [
		'talentoandinoPortal',
		'talentoandinoAdministracion',
		'talentoandinoDespliegue',
		'talentoandinoVsCode',
	],
	andeanlogix: [
		'andeanlogixPortal',
		'andeanlogixAdministracion',
		'andeanlogixDespliegue',
		'andeanlogixVsCode',
		'andeanlogixInspector',
	],
	nubeandina: [
		'nubeandinaPortal',
		'nubeandinaAdministracion',
		'nubeandinaDespliegue',
		'nubeandinaVsCode',
	],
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
	if (scope === 'andeanlogix') {
		// Opening the application shell or the mailbox is not enough: the
		// acknowledgment only follows a real material shown by access.
		return events.some((event) => {
			if (
				event.type !== 'material.shown' &&
				event.type !== 'material.open.requested'
			)
				return false
			const materialId = event.payload.materialId
			if (typeof materialId !== 'string') return false
			if (
				materialId === 'al-mail-incident-v1' ||
				materialId === 'al-mail-office-v1'
			)
				return false
			return true
		})
	}
	const allowed = new Set(CASE_RESOURCE_TOOLS[scope])
	return events.some(
		(event) =>
			(event.type === 'tool.opened' || event.type === 'tool.activated') &&
			typeof event.payload.toolId === 'string' &&
			allowed.has(event.payload.toolId),
	)
}
