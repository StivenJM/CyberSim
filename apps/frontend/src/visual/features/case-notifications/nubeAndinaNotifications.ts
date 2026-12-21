import type { NubeAndinaSnapshot } from '../nubeandina/state/caseProgress'
import {
	ndCurrentTechnicalReview,
	ndHasAppliedChange,
	ndHasEvidenceConsult,
} from '../nubeandina/state/reviewView'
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
	'nd:change-saved:',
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

const ORDER = {
	notice: 10,
	mailRead: 20,
	caseTools: 30,
	savedChange: 40,
	appliedChange: 50,
	resultAvailable: 60,
	deliveryReceived: 70,
} as const

function hasProgress(snapshot: NubeAndinaSnapshot): boolean {
	const { state } = snapshot
	return (
		state.savedRevision !== null ||
		ndHasAppliedChange(state) ||
		state.revisions.some((revision) => revision.number > 0)
	)
}

export function nubeAndinaNotificationFacts(
	snapshot: NubeAndinaSnapshot,
	options: { readonly attemptId: string | null; readonly explored?: boolean },
): NotificationFact[] {
	if (!options.attemptId) return []
	const { state } = snapshot
	const facts: NotificationFact[] = []
	if (!state.noticeRead) {
		return [
			{
				id: 'nd:notice',
				order: ORDER.notice,
				tone: 'pending',
				title: 'Nuevo mensaje de Operaciones',
				text: 'Operaciones dejó un aviso sobre cambios inesperados al recuperar vistas de trabajo. Puedes leerlo en Correo, en el PC de NubeAndina.',
				occurredAt: null,
				revision: null,
				pending: true,
			},
		]
	}
	facts.push({
		id: 'nd:mail-read',
		order: ORDER.mailRead,
		tone: 'confirmed',
		title: 'Aviso consultado',
		text: 'Ya abriste el mensaje. En Administración NubeAndina puedes revisar las evidencias y los registros.',
		occurredAt: null,
		revision: null,
		pending: false,
	})
	if (ndHasEvidenceConsult(state) && !hasProgress(snapshot)) {
		facts.push({
			id: 'nd:case-tools',
			order: ORDER.caseTools,
			tone: 'pending',
			title: 'Herramientas del caso',
			text: 'Puedes comparar los registros del incidente con lo que ocurre al abrir un evento y recuperar su vista de trabajo. El código del servicio está en Visual Studio Code.',
			occurredAt: null,
			revision: null,
			pending: false,
		})
	}
	if (state.savedRevision) {
		facts.push({
			id: `nd:change-saved:${state.savedRevision.id}`,
			order: ORDER.savedChange,
			tone: 'pending',
			title: 'Cambios guardados',
			text: 'Tu cambio está guardado. Puedes ponerlo en uso desde Despliegue.',
			occurredAt: state.savedRevision.savedAt,
			revision: null,
			pending: true,
		})
	}
	if (ndHasAppliedChange(state)) {
		facts.push({
			id: `nd:change-applied:${state.appliedRevision.id}`,
			order: ORDER.appliedChange,
			tone: 'confirmed',
			title: 'Cambios en uso',
			text: 'El servicio ya usa tus cambios. Puedes volver a abrir un evento y comprobar si se conserva tu vista de trabajo.',
			occurredAt: state.appliedRevision.appliedAt,
			revision: null,
			pending: false,
		})
	}
	const review = ndCurrentTechnicalReview(state)
	if (review) {
		facts.push({
			id: `nd:result-available:${review.reviewId}`,
			order: ORDER.resultAvailable,
			tone: 'pending',
			title: 'Resultado disponible',
			text: 'Revisa qué datos se conservaron y qué cambios observaste. Puedes usar ese resultado en tu informe.',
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
			id: `nd:delivery-received:${finalReceipt.id}`,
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
