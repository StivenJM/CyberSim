import type { TalentoAndinoSnapshot } from '../talentoandino/state/caseProgress'
import type { NotificationFact } from './types'

/**
 * Historical families retained so previously stored pending notices are
 * resolved when the reduced feed observes the current attempt.
 */
export const TALENTOANDINO_RESOLVED_PREFIXES = [
	'ta:new-revision:',
	'ta:verification:',
	'ta:test:',
	'ta:inventory:',
	'ta:revision-saved:',
	'ta:revision-applied:',
	'ta:resources',
	'ta:exploration',
	'ta:diagnosis-received',
	'ta:intervention',
	'ta:stale-evidence',
	'ta:delivery-request',
	'ta:incomplete-delivery',
	'ta:technical-received',
	'ta:report-requested',
	'ta:report-received',
	'ta:storage-error',
	'ta:session-conflict',
] as const

/**
 * TalentoAndino only emits the initial Reclutamiento notice and its read
 * confirmation. Results live next to the operation that produced them and the
 * delivery confirmation lives in the activity itself.
 */
export function talentoAndinoNotificationFacts(
	snapshot: TalentoAndinoSnapshot,
	options: { readonly attemptId: string | null; readonly explored?: boolean },
): NotificationFact[] {
	if (!options.attemptId) return []
	if (!snapshot.state.noticeRead)
		return [
			{
				id: 'ta:notice',
				order: 10,
				tone: 'pending',
				title: 'Nuevo mensaje de Reclutamiento',
				text: 'Hay un aviso sobre archivos inesperados. Puedes leerlo en Correo, en el PC de TalentoAndino.',
				occurredAt: null,
				revision: null,
				pending: true,
			},
		]
	return [
		{
			id: 'ta:mail-read',
			order: 20,
			tone: 'confirmed',
			title: 'Aviso consultado',
			text: 'Veo que ya consultaste el aviso. Puedes seguir investigando los otros elementos, ayudanos a resolver este incidente.',
			occurredAt: null,
			revision: null,
			pending: false,
		},
	]
}
