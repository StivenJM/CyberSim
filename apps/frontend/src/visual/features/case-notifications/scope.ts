export type CaseNotificationScope =
	| 'andinapay'
	| 'bibliotecaviva'
	| 'nubeandina'

/**
 * Only the investigated cases with the shared notification contract are in
 * scope; every other exercise keeps its current behavior.
 */
export function caseNotificationScope(
	caseId: string | null | undefined,
): CaseNotificationScope | null {
	if (caseId === 'cwe-321-andinapay') return 'andinapay'
	if (caseId === 'cwe-89-bibliotecaviva') return 'bibliotecaviva'
	if (caseId === 'cwe-502-nubeandina') return 'nubeandina'
	return null
}
