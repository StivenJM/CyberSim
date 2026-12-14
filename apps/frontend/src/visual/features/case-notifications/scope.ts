export type CaseNotificationScope =
	| 'andinapay'
	| 'bibliotecaviva'
	| 'talentoandino'
	| 'andeanlogix'
	| 'nubeandina'

/**
 * Only the investigated cases that adopted the shared notification contract are
 * in scope; every other exercise keeps its current behavior.
 */
export function caseNotificationScope(
	caseId: string | null | undefined,
): CaseNotificationScope | null {
	if (caseId === 'cwe-321-andinapay') return 'andinapay'
	if (caseId === 'cwe-89-bibliotecaviva') return 'bibliotecaviva'
	if (caseId === 'cwe-434-talentoandino') return 'talentoandino'
	if (caseId === 'cwe-306-andeanlogix') return 'andeanlogix'
	if (caseId === 'cwe-502-nubeandina') return 'nubeandina'
	return null
}
