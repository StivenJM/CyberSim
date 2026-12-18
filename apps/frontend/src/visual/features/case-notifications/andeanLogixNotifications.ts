import type { AndeanLogixSnapshot } from '../andeanlogix/state/caseProgress'
import type { NotificationFact } from './types'

/**
 * Historical version-scoped families retained so previously stored pending
 * notices are resolved when the reduced feed observes the current attempt.
 */
export const ANDEANLOGIX_RESOLVED_PREFIXES = [
	'al:verification:',
	'al:applied:',
	'al:saved:',
	'al:other-revision:',
	'al:decision:',
	'al:execution:',
	'al:interpretation:',
	'al:technical:',
	'al:outcome:',
	'al:incident:',
] as const

export const ANDEANLOGIX_RESOLVED_IDS = [
	'al:notice',
	'al:resources',
	'al:exploration',
	'al:diagnosis-pending',
	'al:diagnosis-received',
	'al:intervention-pending',
	'al:report-pending',
	'al:confirmation-pending',
	'al:complete',
] as const

/**
 * AndeanLogix only emits the initial Soporte notice and its read
 * confirmation. Results live next to the operation that produced them and the
 * delivery confirmation lives in the activity itself.
 */
export function andeanLogixNotificationFacts(
	snapshot: AndeanLogixSnapshot,
	options: { readonly attemptId: string | null; readonly explored?: boolean },
): NotificationFact[] {
	if (!options.attemptId) return []
	if (!snapshot.state.noticeRead)
		return [
			{
				id: 'al:notice',
				order: 10,
				tone: 'pending',
				title: 'Nuevo mensaje de Soporte',
				text: 'Hay un aviso sobre cancelaciones que Operaciones no reconoce. Puedes leerlo en Correo, en el PC de AndeanLogix.',
				occurredAt: null,
				revision: null,
				pending: true,
			},
		]
	return [
		{
			id: 'al:mail-read',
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
