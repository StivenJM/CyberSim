import { caseSelectionText } from '@cybersim/exercises'
import type { BibliotecaVivaSnapshot } from '../bibliotecaviva/state/caseProgress'
import type { NotificationFact } from './types'

/** Historical version-scoped families retained for compatibility. */
export const BIBLIOTECAVIVA_RESOLVED_PREFIXES = [
	'bv:results:',
	'bv:new-revision:',
	'bv:search:',
	'bv:intervention:',
	'bv:verification:',
	'bv:behavior-confirmed:',
] as const

/** Evidence confirmations that only announce when observed live, never on first load. */
export const BIBLIOTECAVIVA_MILESTONE_IDS = [
	'bv:diagnosis-saved',
	'bv:change-applied',
	'bv:review-registered',
	'bv:delivery-received',
] as const

function diagnosisSaved(snapshot: BibliotecaVivaSnapshot): boolean {
	const { work } = snapshot
	const text =
		work.diagnosisDraft.trim() ||
		(work.deliverableDrafts.diagnosis
			? caseSelectionText(work.deliverableDrafts.diagnosis).trim()
			: '') ||
		(work.deliverables.diagnosis
			? caseSelectionText(work.deliverables.diagnosis).trim()
			: '') ||
		(snapshot.state.sealedDiagnosis ?? '').trim()
	if (!text || snapshot.storageError !== null) return false
	return snapshot.persistence === undefined
		? true
		: snapshot.persistence.status === 'synchronized'
}

function changeApplied(snapshot: BibliotecaVivaSnapshot): boolean {
	return (
		snapshot.state.appliedRevision.number > 0 &&
		snapshot.state.appliedRevision.id !== 'R0'
	)
}

function reviewRegistered(
	snapshot: BibliotecaVivaSnapshot,
): BibliotecaVivaSnapshot['state']['reviews'][number] | null {
	return (
		snapshot.state.reviews.find((review) => review.incidents?.length === 0) ??
		null
	)
}

function deliveryReceived(snapshot: BibliotecaVivaSnapshot): boolean {
	const persistence = snapshot.persistence
	return (
		snapshot.state.reportSubmitted &&
		persistence?.receipts.some((receipt) => receipt.checkpoint === 'report') ===
			true &&
		Boolean(persistence?.finalReceipt)
	)
}

/**
 * BibliotecaViva confirms the initial notice, its read receipt and the
 * persisted milestones of the current attempt. Every fact is derived only from
 * persisted state evidence and keeps a stable per-attempt identifier.
 */
export function bibliotecaVivaNotificationFacts(
	snapshot: BibliotecaVivaSnapshot,
	options: { readonly attemptId: string | null; readonly explored?: boolean },
): NotificationFact[] {
	if (!options.attemptId) return []
	const facts: NotificationFact[] = []
	if (!snapshot.state.noticeRead) {
		facts.push({
			id: 'bv:notice',
			order: 10,
			tone: 'pending',
			title: 'Nuevo mensaje de la biblioteca',
			text: 'Hay un aviso sobre el historial de préstamos. Puedes leerlo en Correo, en el PC de BibliotecaViva.',
			occurredAt: null,
			revision: null,
			pending: true,
		})
	} else {
		facts.push({
			id: 'bv:mail-read',
			order: 20,
			tone: 'confirmed',
			title: 'Aviso consultado',
			text: 'Ya consultaste el aviso de la biblioteca.',
			occurredAt: null,
			revision: null,
			pending: false,
		})
	}
	if (diagnosisSaved(snapshot)) {
		facts.push({
			id: 'bv:diagnosis-saved',
			order: 30,
			tone: 'confirmed',
			title: 'Diagnóstico guardado',
			text: 'Tu explicación quedó guardada en Partida. Puedes actualizarla mientras el intento siga abierto.',
			occurredAt: null,
			revision: null,
			pending: false,
		})
	}
	if (changeApplied(snapshot)) {
		facts.push({
			id: 'bv:change-applied',
			order: 40,
			tone: 'confirmed',
			title: 'Cambio aplicado',
			text: 'El servicio web de BibliotecaViva ya usa el cambio que guardaste en Visual Studio Code.',
			occurredAt: snapshot.state.appliedRevision.appliedAt,
			revision: null,
			pending: false,
		})
	}
	const review = reviewRegistered(snapshot)
	if (review) {
		facts.push({
			id: 'bv:review-registered',
			order: 50,
			tone: 'confirmed',
			title: 'Comprobación registrada',
			text: 'Veo que acabas de realizar una comprobación. Revisa que todo esté bien.',
			occurredAt: review.at,
			revision: null,
			pending: false,
		})
	}
	if (deliveryReceived(snapshot)) {
		const reportReceipt = snapshot.persistence?.receipts.find(
			(receipt) => receipt.checkpoint === 'report',
		)
		facts.push({
			id: 'bv:delivery-received',
			order: 60,
			tone: 'confirmed',
			title: 'Entrega recibida',
			text: 'Recibimos tu informe y el trabajo que presentaste.',
			occurredAt: reportReceipt?.storedAt ?? null,
			revision: null,
			pending: false,
		})
	}
	return facts
}
