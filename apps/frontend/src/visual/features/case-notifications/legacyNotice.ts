import type { Escenario } from '../../../shared/types/EscenarioTypes'
import { BV_NOTICE_BODY, BV_NOTICE_TITLE } from '../bibliotecaviva/data/mailbox'

/**
 * The old initial notice card and its log line are superseded by the case
 * notification panel, only for the two cases that adopted it.
 */
export function isLegacyCaseNotice(
	scenario: Escenario | null | undefined,
	message: string,
): boolean {
	const caseId = scenario?.exercise?.caseId
	if (caseId === 'cwe-89-bibliotecaviva')
		return message === BV_NOTICE_TITLE || message === BV_NOTICE_BODY
	if (caseId === 'cwe-321-andinapay')
		return message.length > 0 && message === scenario?.eventos?.[0]?.descripcion
	return false
}
