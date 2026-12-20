import type { AndeanLogixSnapshot } from '../andeanlogix/state/caseProgress'
import {
	alHasAppliedChange,
	alHasIncidentConsult,
} from '../andeanlogix/state/reviewView'
import type { NotificationFact } from './types'

/**
 * Historical version-scoped families retained so previously stored pending
 * notices are resolved when the reduced feed observes the current attempt.
 */
export const ANDEANLOGIX_RESOLVED_PREFIXES = [
	'al:verification:',
	'al:applied:',
	'al:saved:',
	'al:change-saved:',
	'al:other-revision:',
	'al:decision:',
	'al:execution:',
	'al:interpretation:',
	'al:technical:',
	'al:outcome:',
	'al:result-available:',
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

const ORDER = {
	notice: 10,
	mailRead: 20,
	caseTools: 30,
	savedChange: 40,
	appliedChange: 50,
	resultAvailable: 60,
	deliveryReceived: 70,
} as const

function hasProgress(snapshot: AndeanLogixSnapshot): boolean {
	const { state } = snapshot
	return (
		state.savedRevision !== null ||
		alHasAppliedChange(state) ||
		state.revisions.some((revision) => revision.number > 0)
	)
}

export function andeanLogixNotificationFacts(
	snapshot: AndeanLogixSnapshot,
	options: { readonly attemptId: string | null; readonly explored?: boolean },
): NotificationFact[] {
	if (!options.attemptId) return []
	const { state } = snapshot
	const facts: NotificationFact[] = []
	if (!state.noticeRead) {
		return [
			{
				id: 'al:notice',
				order: ORDER.notice,
				tone: 'pending',
				title: 'Nuevo mensaje de Soporte',
				text: 'Soporte informó de dos cancelaciones que Operaciones no reconoce. Puedes leer el aviso en Correo.',
				occurredAt: null,
				revision: null,
				pending: true,
			},
		]
	}
	const shouldOrient = !hasProgress(snapshot) && !alHasIncidentConsult(state)
	facts.push({
		id: 'al:mail-read',
		order: ORDER.mailRead,
		tone: 'confirmed',
		title: 'Aviso consultado',
		text: 'Ya abriste el aviso de Soporte.',
		occurredAt: null,
		revision: null,
		pending: false,
	})
	if (shouldOrient) {
		facts.push({
			id: 'al:case-tools',
			order: ORDER.caseTools,
			tone: 'pending',
			title: 'Herramientas del caso',
			text: 'En Despliegue puedes consultar qué registró el servicio durante el incidente.',
			occurredAt: null,
			revision: null,
			pending: false,
		})
	}
	if (state.savedRevision) {
		facts.push({
			id: `al:change-saved:${state.savedRevision.id}`,
			order: ORDER.savedChange,
			tone: 'pending',
			title: 'Cambios guardados',
			text: 'Tu cambio está guardado. Puedes ponerlo en uso desde Despliegue.',
			occurredAt: state.savedRevision.savedAt,
			revision: null,
			pending: true,
		})
	}
	if (alHasAppliedChange(state)) {
		facts.push({
			id: `al:change-applied:${state.appliedRevision.id}`,
			order: ORDER.appliedChange,
			tone: 'confirmed',
			title: 'Cambios en uso',
			text: 'El servicio ya usa los cambios guardados.',
			occurredAt: state.appliedRevision.appliedAt,
			revision: null,
			pending: false,
		})
	}
	const persistence = snapshot.persistence
	const reportReceipt = persistence?.receipts.find(
		(receipt) => receipt.checkpoint === 'report',
	)
	const finalReceipt = persistence?.finalReceipt ?? null
	if (state.reportSubmitted && reportReceipt && finalReceipt) {
		facts.push({
			id: `al:delivery-received:${finalReceipt.id}`,
			order: ORDER.deliveryReceived,
			tone: 'confirmed',
			title: 'Entrega recibida',
			text: 'Entrega recibida. La valoración queda pendiente del docente.',
			occurredAt: reportReceipt.storedAt ?? null,
			revision: null,
			pending: false,
		})
	}
	return facts
}
