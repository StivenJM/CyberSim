import type { NubeAndinaSnapshot } from '../nubeandina/state/caseProgress'
import type { NotificationFact } from './types'

/**
 * Historical version-scoped families retained so previously stored pending
 * notices are resolved when the reduced feed observes the current attempt.
 */
export const NUBEANDINA_RESOLVED_PREFIXES = [
	'nd:stale-selection:',
	'nd:guidance:',
	'nd:revision-pending:',
	'nd:revision-saved:',
	'nd:revision-kept:',
	'nd:applied:',
	'nd:verification-requested:',
	'nd:pending-intervention:',
	'nd:exec:',
	'nd:pending-checks:',
	'nd:reopened:',
	'nd:contrast:',
	'nd:notice',
	'nd:intervention-requested',
	'nd:save-pending',
	'nd:delivery-pending',
	'nd:report-requested',
] as const

export const NUBEANDINA_RESOLVED_IDS = [
	'nd:save-pending',
	'nd:delivery-pending',
	'nd:guidance:resources',
	'nd:guidance:diagnosis',
	'nd:diagnosis-received',
	'nd:intervention-requested',
	'nd:explored',
	'nd:technical-received',
	'nd:report-requested',
	'nd:complete',
] as const

/**
 * NubeAndina only emits the initial Operaciones notice and its read
 * confirmation. Results live next to the operation that produced them and the
 * delivery confirmation lives in the activity itself.
 */
export function nubeAndinaNotificationFacts(
	snapshot: NubeAndinaSnapshot,
	options: { readonly attemptId: string | null; readonly explored?: boolean },
): NotificationFact[] {
	if (!options.attemptId) return []
	if (!snapshot.state.noticeRead)
		return [
			{
				id: 'nd:notice',
				order: 10,
				tone: 'pending',
				title: 'Nuevo mensaje de Operaciones',
				text: 'Hay un aviso sobre cambios al retomar sesiones. Puedes leerlo en Correo, en el PC de NubeAndina.',
				occurredAt: null,
				revision: null,
				pending: true,
			},
		]
	return [
		{
			id: 'nd:mail-read',
			order: 20,
			tone: 'confirmed',
			title: 'Aviso consultado',
			text: 'Ya consultaste el aviso.',
			occurredAt: null,
			revision: null,
			pending: false,
		},
	]
}
