import { BV_REPORT_TITLE, type BvExecution } from '@cybersim/exercises'
import type { CaseEvidenceReceipt } from '@cybersim/scenario-contract'

import type {
	BibliotecaVivaSnapshot,
	BvPersistence,
} from '../bibliotecaviva/state/caseProgress'
import type { NotificationFact, NotificationTone } from './types'

/** Revision-scoped pending families that a newer applied revision supersedes. */
export const BIBLIOTECAVIVA_RESOLVED_PREFIXES = [
	'bv:results:',
	'bv:new-revision:',
] as const

const ORDER = {
	notice: 10,
	reportReview: 20,
	diagnosisReceived: 30,
	responsePending: 31,
	interventionRegistered: 40,
	resultsPending: 41,
	newRevision: 45,
	searchResult: 50,
	behaviorConfirmed: 55,
	confirmationPending: 58,
	technicalReceived: 60,
	reportPending: 61,
	closurePending: 70,
	complete: 80,
} as const

function receiptOf(
	persistence: BvPersistence | undefined,
	checkpoint: CaseEvidenceReceipt['checkpoint'],
): CaseEvidenceReceipt | null {
	return (
		persistence?.receipts.find(
			(receipt) => receipt.checkpoint === checkpoint,
		) ?? null
	)
}

export interface BvSearchConclusion {
	readonly tone: NotificationTone
	readonly title: string
	readonly text: string
}

function searchConclusion(execution: BvExecution): BvSearchConclusion {
	if (execution.status === 'technical_error') {
		return {
			tone: 'pending',
			title: 'Incidencia técnica',
			text: 'La búsqueda no pudo ejecutarse por un fallo del entorno. Este resultado no demuestra un cambio en el comportamiento reportado.',
		}
	}
	if (execution.status === 'query_error') {
		return {
			tone: 'pending',
			title: 'Búsqueda con error',
			text: 'La búsqueda no pudo completarse. Este resultado no demuestra que el comportamiento reportado esté corregido.',
		}
	}
	if (execution.status === 'unauthenticated') {
		return {
			tone: 'pending',
			title: 'Búsqueda rechazada',
			text: 'La búsqueda no se ejecutó porque no había una sesión válida. Este resultado no demuestra cambios en el comportamiento.',
		}
	}
	const foreign = execution.rows.some(
		(row) => row.student_id !== execution.session,
	)
	if (foreign) {
		return {
			tone: 'pending',
			title: 'Préstamos ajenos en el resultado',
			text: 'Esta búsqueda devolvió préstamos que no pertenecen a la persona de la sesión.',
		}
	}
	if (execution.rows.length === 0) {
		return {
			tone: 'pending',
			title: 'Búsqueda sin resultados',
			text: 'La búsqueda terminó sin préstamos. Este resultado no confirma por sí solo que el comportamiento reportado esté corregido.',
		}
	}
	return {
		tone: 'confirmed',
		title: 'Búsqueda sin préstamos ajenos',
		text: 'Esta búsqueda devolvió únicamente préstamos de la persona de la sesión.',
	}
}

export function bibliotecaVivaSearchConclusion(
	execution: BvExecution,
): BvSearchConclusion {
	return searchConclusion(execution)
}

function ownsOnlyOwnLoans(execution: BvExecution): boolean {
	return (
		execution.status === 'ok' &&
		execution.session !== null &&
		execution.rows.every((row) => row.student_id === execution.session)
	)
}

/**
 * Orientation and result notifications for BibliotecaViva, derived only from
 * the persisted case snapshot, the student's own executions and the server
 * receipts of this attempt. The evaluator battery is never read here.
 */
export function bibliotecaVivaNotificationFacts(
	snapshot: BibliotecaVivaSnapshot,
	options: { readonly attemptId: string | null },
): NotificationFact[] {
	if (!options.attemptId) return []
	const { state, work, persistence } = snapshot
	const diagnosisReceipt = receiptOf(persistence, 'diagnosis')
	const technicalReceipt = receiptOf(persistence, 'technical')
	const reportReceipt = receiptOf(persistence, 'report')
	const confirmedDiagnosis =
		state.sealedDiagnosis !== null &&
		(!persistence || diagnosisReceipt !== null)
	const confirmedTechnical =
		state.artifactSubmitted && (!persistence || technicalReceipt !== null)
	const confirmedReport =
		state.reportSubmitted && (!persistence || reportReceipt !== null)
	const frozen = state.artifactSubmitted
	const applied = state.appliedRevision
	const facts: NotificationFact[] = [
		{
			id: 'bv:notice',
			order: ORDER.notice,
			tone: 'pending',
			title: 'Reporte por revisar',
			text: 'La bibliotecaria dejó un reporte sobre resultados inesperados en el historial de préstamos. Puedes consultarlo en Correo, en el PC de BibliotecaViva.',
			occurredAt: null,
			revision: null,
			pending: !state.noticeRead,
		},
	]

	if (state.noticeRead) {
		facts.push({
			id: 'bv:report-review',
			order: ORDER.reportReview,
			tone: 'pending',
			title: 'Comportamiento por explicar',
			text: 'Una estudiante reportó préstamos de otras personas en su historial. Aún falta establecer qué explica ese resultado y cuál es su alcance. Investiga los materiales disponibles y presenta tu diagnóstico inicial en Partida.',
			occurredAt: null,
			revision: null,
			pending: !confirmedDiagnosis,
		})
	}

	if (confirmedDiagnosis) {
		facts.push({
			id: 'bv:diagnosis-received',
			order: ORDER.diagnosisReceived,
			tone: 'confirmed',
			title: 'Diagnóstico recibido',
			text: 'Tu diagnóstico inicial quedó conservado para su evaluación.',
			occurredAt: diagnosisReceipt?.storedAt ?? null,
			revision: null,
			pending: false,
		})
		facts.push({
			id: 'bv:response-pending',
			order: ORDER.responsePending,
			tone: 'pending',
			title: 'Respuesta pendiente',
			text: 'La biblioteca necesita atender el comportamiento reportado y conservar las consultas legítimas de los estudiantes. Registra tu decisión en Partida y realiza la intervención que consideres necesaria.',
			occurredAt: null,
			revision: null,
			pending: !(work.interventionReady || frozen),
		})
	}

	if (
		applied.number >= 1 &&
		work.decision.trim() &&
		(work.interventionReady || frozen)
	) {
		facts.push({
			id: `bv:intervention:${applied.id}`,
			order: ORDER.interventionRegistered,
			tone: 'confirmed',
			title: 'Intervención registrada',
			text: 'Registraste tu decisión y confirmaste la revisión aplicada para verificarla. Su funcionamiento todavía debe comprobarse.',
			occurredAt: applied.appliedAt,
			revision: applied.id,
			pending: false,
		})
		facts.push({
			id: `bv:results:${applied.id}`,
			order: ORDER.resultsPending,
			tone: 'pending',
			title: 'Resultados por contrastar',
			text: 'Falta comprobar cómo responde la revisión aplicada ante una búsqueda habitual y ante la búsqueda del reporte. Conserva los resultados y explica qué permiten concluir.',
			occurredAt: null,
			revision: applied.id,
			pending: !frozen,
		})
	}

	const studentExecutions = state.executions.filter(
		(execution) => execution.origin === 'student',
	)
	const onAppliedRevision = studentExecutions.filter(
		(execution) => execution.revisionId === applied.id,
	)
	const searchedEarlierRevision = studentExecutions.some(
		(execution) => execution.revisionId !== applied.id,
	)
	if (applied.number >= 1 && searchedEarlierRevision) {
		facts.push({
			id: `bv:new-revision:${applied.id}`,
			order: ORDER.newRevision,
			tone: 'pending',
			title: 'Nueva revisión aplicada',
			text: 'Las búsquedas anteriores corresponden a otra revisión. Sus resultados no comprueban la revisión que está aplicada ahora.',
			occurredAt: applied.appliedAt,
			revision: applied.id,
			pending: onAppliedRevision.length === 0,
		})
	}

	for (const execution of studentExecutions) {
		const conclusion = searchConclusion(execution)
		facts.push({
			id: `bv:search:${execution.id}`,
			order: ORDER.searchResult,
			tone: conclusion.tone,
			title: conclusion.title,
			text: conclusion.text,
			occurredAt: execution.at,
			revision: execution.revisionId,
			pending: false,
		})
	}

	const routine = studentExecutions.find(
		(execution) => execution.id === work.selectedRoutineExecutionId,
	)
	const reported = studentExecutions.find(
		(execution) => execution.id === work.selectedReportExecutionId,
	)
	if (
		applied.number >= 1 &&
		routine &&
		reported &&
		routine.revisionId === applied.id &&
		reported.revisionId === applied.id &&
		routine.title.trim() !== BV_REPORT_TITLE &&
		reported.title.trim() === BV_REPORT_TITLE &&
		ownsOnlyOwnLoans(routine) &&
		routine.rows.length > 0 &&
		ownsOnlyOwnLoans(reported)
	) {
		facts.push({
			id: `bv:behavior-confirmed:${applied.id}`,
			order: ORDER.behaviorConfirmed,
			tone: 'confirmed',
			title: 'Comportamiento comprobado',
			text: 'En las búsquedas evaluadas se conservó el funcionamiento esperado y no aparecieron préstamos de otras personas.',
			occurredAt: [routine.at, reported.at].sort().at(-1) ?? null,
			revision: applied.id,
			pending: false,
		})
	}

	const pendingCheckpoint = persistence?.pendingCheckpoint ?? null
	const deliveryPending =
		((pendingCheckpoint === 'technical' || pendingCheckpoint === 'report') &&
			receiptOf(persistence, pendingCheckpoint) === null) ||
		(work.submittedAt !== null && technicalReceipt === null) ||
		(state.reportSubmitted && !confirmedReport)
	if (deliveryPending) {
		facts.push({
			id: 'bv:confirmation-pending',
			order: ORDER.confirmationPending,
			tone: 'pending',
			title: 'Confirmación pendiente',
			text: 'Todavía no se confirmó la recepción de tu entrega. El caso permanecerá abierto hasta recibir la confirmación.',
			occurredAt: null,
			revision: null,
			pending: true,
		})
	}

	if (confirmedTechnical) {
		facts.push({
			id: 'bv:technical-received',
			order: ORDER.technicalReceived,
			tone: 'confirmed',
			title: 'Versión técnica recibida',
			text: 'Se conservaron la revisión entregada, las búsquedas seleccionadas y tu interpretación.',
			occurredAt: technicalReceipt?.storedAt ?? null,
			revision: applied.id,
			pending: false,
		})
		facts.push({
			id: 'bv:report-pending',
			order: ORDER.reportPending,
			tone: 'pending',
			title: 'Informe pendiente',
			text: 'La biblioteca necesita conocer qué ocurrió, qué cambiaste y qué pudiste comprobar. Presenta tu informe en Partida e indica cualquier aspecto que siga pendiente.',
			occurredAt: null,
			revision: null,
			pending: !confirmedReport,
		})
	}

	if (confirmedReport) {
		const finalReceipt = persistence?.finalReceipt ?? null
		facts.push({
			id: 'bv:closure-pending',
			order: ORDER.closurePending,
			tone: 'pending',
			title: 'Informe recibido; cierre pendiente',
			text: 'Tu informe quedó registrado, pero todavía falta confirmar el cierre de la entrega.',
			occurredAt: reportReceipt?.storedAt ?? null,
			revision: null,
			pending: finalReceipt === null,
		})
		if (finalReceipt) {
			facts.push({
				id: 'bv:complete',
				order: ORDER.complete,
				tone: 'confirmed',
				title: 'Entrega completa',
				text: 'Tu versión técnica y tu informe quedaron registrados. La valoración de tu trabajo está pendiente de revisión docente.',
				occurredAt: reportReceipt?.storedAt ?? null,
				revision: applied.id,
				pending: false,
			})
		}
	}

	return facts
}
