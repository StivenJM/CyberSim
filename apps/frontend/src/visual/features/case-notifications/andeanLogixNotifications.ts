import type { AndeanLogixSnapshot } from '../andeanlogix/state/caseProgress'
import {
	alCurrentTechnicalReview,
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
				text: 'Soporte dejó un aviso sobre envíos cancelados. Puedes leerlo en Correo, en el PC de AndeanLogix.',
				occurredAt: null,
				revision: null,
				pending: true,
			},
		]
	}
	facts.push({
		id: 'al:mail-read',
		order: ORDER.mailRead,
		tone: 'confirmed',
		title: 'Aviso consultado',
		text: 'Ya abriste el mensaje. En Administración AndeanLogix puedes revisar los envíos y sus registros.',
		occurredAt: null,
		revision: null,
		pending: false,
	})
	if (alHasIncidentConsult(state) && !hasProgress(snapshot)) {
		facts.push({
			id: 'al:case-tools',
			order: ORDER.caseTools,
			tone: 'pending',
			title: 'Herramientas del caso',
			text: 'Puedes comparar lo que viste en Envíos con los registros. El código del servicio está en Visual Studio Code.',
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
			text: 'El servicio ya usa tus cambios. Puedes revisar el seguimiento de un envío y probar una operación de Operaciones.',
			occurredAt: state.appliedRevision.appliedAt,
			revision: null,
			pending: false,
		})
	}
	const review = alCurrentTechnicalReview(state)
	if (review) {
		facts.push({
			id: `al:result-available:${review.reviewId}`,
			order: ORDER.resultAvailable,
			tone: 'pending',
			title: 'Resultado disponible',
			text: 'Puedes revisar qué ocurrió en Comprobación y decidir qué resultados incluir en tu informe.',
			occurredAt: review.at,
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
			text: 'Tu trabajo quedó guardado. La valoración queda pendiente del docente.',
			occurredAt: reportReceipt.storedAt ?? null,
			revision: null,
			pending: false,
		})
	}
	return facts
}
