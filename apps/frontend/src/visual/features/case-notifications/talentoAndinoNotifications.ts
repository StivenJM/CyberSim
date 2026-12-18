import { isTaReviewCurrent, type TaReview } from '@cybersim/exercises'

import type { TalentoAndinoSnapshot } from '../talentoandino/state/caseProgress'
import {
	taHasAppliedChange,
	taHasIncidentFilePreview,
	taIncidentDocumentState,
} from '../talentoandino/state/reviewView'
import type { NotificationFact } from './types'

/**
 * Historical families retained so previously stored pending notices are
 * resolved when the reduced feed observes the current attempt. New identifiers
 * deliberately avoid these prefixes so their notices are never discarded.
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

const ORDER = {
	notice: 10,
	mailRead: 20,
	caseTools: 30,
	savedChange: 40,
	appliedChange: 50,
	reviewResult: 60,
	filesRetired: 70,
	deliveryReceived: 80,
} as const

function currentTechnicalReview(
	snapshot: TalentoAndinoSnapshot,
): TaReview | null {
	const { state } = snapshot
	const review = [...state.reviews]
		.reverse()
		.find(
			(entry) =>
				entry.appliedRevisionNumber > 0 &&
				(entry.incidents?.length ?? 0) === 0 &&
				entry.conditions.every(
					(condition) => condition.status !== 'incident',
				) &&
				isTaReviewCurrent(entry, state),
		)
	return review ?? null
}

function hasSavedOrAppliedChange(snapshot: TalentoAndinoSnapshot): boolean {
	const { state } = snapshot
	return (
		state.savedRevision !== null ||
		taHasAppliedChange(state) ||
		state.revisions.some((revision) => revision.number > 0)
	)
}

function lastDeleteAt(snapshot: TalentoAndinoSnapshot): string | null {
	const deletes = snapshot.state.documentEvents.filter(
		(event) => event.action === 'delete',
	)
	return deletes.at(-1)?.at ?? null
}

/**
 * TalentoAndino derives its guidance and confirmations only from persisted
 * attempt evidence. Identifiers are stable per attempt and per confirmed fact,
 * so reloading or revisiting a window never announces the same fact again.
 */
export function talentoAndinoNotificationFacts(
	snapshot: TalentoAndinoSnapshot,
	options: { readonly attemptId: string | null; readonly explored?: boolean },
): NotificationFact[] {
	if (!options.attemptId) return []
	const { state } = snapshot
	const facts: NotificationFact[] = []
	if (!state.noticeRead) {
		return [
			{
				id: 'ta:notice',
				order: ORDER.notice,
				tone: 'pending',
				title: 'Nuevo mensaje de Reclutamiento',
				text: 'Reclutamiento dejó un aviso sobre archivos inesperados. Puedes leerlo en Correo, en el PC de TalentoAndino.',
				occurredAt: null,
				revision: null,
				pending: true,
			},
		]
	}
	facts.push({
		id: 'ta:mail-read',
		order: ORDER.mailRead,
		tone: 'confirmed',
		title: 'Aviso consultado',
		text: 'Ya abriste el mensaje de Reclutamiento. En Administración TalentoAndino puedes consultar los archivos y los registros.',
		occurredAt: null,
		revision: null,
		pending: false,
	})
	if (taHasIncidentFilePreview(state) && !hasSavedOrAppliedChange(snapshot)) {
		facts.push({
			id: 'ta:case-tools',
			order: ORDER.caseTools,
			tone: 'pending',
			title: 'Herramientas del caso',
			text: 'Ya puedes comparar lo que viste en Archivos con lo que aparece en Registros. Si necesitas revisar cómo se reciben los documentos, el código del servicio está en Visual Studio Code.',
			occurredAt: null,
			revision: null,
			pending: false,
		})
	}
	if (state.savedRevision) {
		facts.push({
			id: 'ta:saved-change',
			order: ORDER.savedChange,
			tone: 'pending',
			title: 'Cambios guardados',
			text: 'Tu cambio está guardado. En Despliegue puedes revisar el estado del servicio y poner los cambios en uso.',
			occurredAt: state.savedRevision.savedAt ?? null,
			revision: null,
			pending: true,
		})
	}
	if (taHasAppliedChange(state)) {
		facts.push({
			id: 'ta:applied-change',
			order: ORDER.appliedChange,
			tone: 'confirmed',
			title: 'Cambios en uso',
			text: 'El servicio ya usa tus cambios. Puedes enviar un documento de ejemplo en el Portal y revisar qué ocurrió en Comprobación.',
			occurredAt: state.appliedRevision.appliedAt,
			revision: null,
			pending: false,
		})
	}
	const review = currentTechnicalReview(snapshot)
	if (review) {
		facts.push({
			id: `ta:review-result:${review.reviewId}`,
			order: ORDER.reviewResult,
			tone: 'pending',
			title: 'Resultado disponible',
			text: 'Ya puedes consultar el resultado en Comprobación. Los documentos que estaban guardados durante el incidente se pueden revisar desde Administración TalentoAndino.',
			occurredAt: review.at,
			revision: null,
			pending: false,
		})
	}
	if (taIncidentDocumentState(state).allIncidentRetired) {
		facts.push({
			id: 'ta:files-retired',
			order: ORDER.filesRetired,
			tone: 'confirmed',
			title: 'Archivos retirados',
			text: 'Las eliminaciones quedaron registradas en Administración TalentoAndino. Puedes dejar constancia de lo que comprobaste y de lo que quedó pendiente en Entrega.',
			occurredAt: lastDeleteAt(snapshot),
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
			id: `ta:delivery-received:${finalReceipt.id}`,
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
