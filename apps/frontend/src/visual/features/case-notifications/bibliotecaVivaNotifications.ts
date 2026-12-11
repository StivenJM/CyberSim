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
	mailRead: 20,
	resources: 30,
	initialExplanation: 35,
	diagnosisReceived: 40,
	interventionRequested: 45,
	interventionRegistered: 50,
	verification: 55,
	newRevision: 58,
	searchResult: 60,
	behaviorConfirmed: 65,
	confirmationPending: 68,
	technicalReceived: 70,
	reportRequested: 75,
	closurePending: 80,
	complete: 90,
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
 * Guidance and observed facts for BibliotecaViva, derived only from the
 * persisted case snapshot, the student's own executions and the server
 * receipts of this attempt. The evaluator battery is never read here.
 */
export function bibliotecaVivaNotificationFacts(
	snapshot: BibliotecaVivaSnapshot,
	options: { readonly attemptId: string | null; readonly explored?: boolean },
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
	const facts: NotificationFact[] = []

	if (!state.noticeRead) {
		facts.push({
			id: 'bv:notice',
			order: ORDER.notice,
			tone: 'pending',
			title: 'Reporte de la biblioteca',
			text: 'La bibliotecaria nos dejó un reporte sobre resultados inesperados en el historial de préstamos. Revisa el mensaje en Correo, en el PC de BibliotecaViva.',
			occurredAt: null,
			revision: null,
			pending: true,
		})
		return facts
	}

	facts.push({
		id: 'bv:mail-read',
		order: ORDER.mailRead,
		tone: 'confirmed',
		title: 'Reporte consultado',
		text: 'Veo que ya revisaste el reporte de la biblioteca. Tenemos que explicar por qué una estudiante vio préstamos de otras personas y cuál es el alcance.',
		occurredAt: null,
		revision: null,
		pending: false,
	})
	facts.push({
		id: 'bv:resources',
		order: ORDER.resources,
		tone: 'pending',
		title: 'Materiales del caso',
		text: 'En el PC de BibliotecaViva tienes el correo, el portal con el registro de consultas y el proyecto del servicio en Visual Studio Code. Revisa esos materiales y utiliza las herramientas para investigar; tú decides por dónde comenzar.',
		occurredAt: null,
		revision: null,
		pending: !confirmedDiagnosis,
	})

	if (work.briefingAcknowledged && (options.explored ?? true)) {
		facts.push({
			id: 'bv:initial-explanation',
			order: ORDER.initialExplanation,
			tone: 'pending',
			title: 'Explicación inicial',
			text: 'Cuando tengas una explicación inicial de lo que pudo ocurrir y de su alcance, déjala registrada. Puedes apoyarte en las consultas y en los materiales revisados, y señalar lo que todavía no puedas demostrar.',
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
			title: 'Explicación registrada',
			text: 'Tu explicación inicial quedó registrada. La revisaremos junto con las pruebas que hagas.',
			occurredAt: diagnosisReceipt?.storedAt ?? null,
			revision: null,
			pending: false,
		})
		facts.push({
			id: 'bv:intervention-requested',
			order: ORDER.interventionRequested,
			tone: 'pending',
			title: 'Intervención',
			text: 'Ahora necesitamos una intervención que atienda el comportamiento reportado y conserve las consultas legítimas. Registra tu decisión y aplica el cambio que consideres necesario.',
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
			title: 'Intervención preparada',
			text: 'Veo que registraste tu decisión y confirmaste la revisión aplicada. Su funcionamiento todavía debe comprobarse.',
			occurredAt: applied.appliedAt,
			revision: applied.id,
			pending: false,
		})
		facts.push({
			id: `bv:verification:${applied.id}`,
			order: ORDER.verification,
			tone: 'pending',
			title: 'Comprobaciones',
			text: 'Comprueba cómo responde la revisión aplicada ante una búsqueda habitual y ante la búsqueda del reporte. Conserva los resultados y explica qué permiten concluir.',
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
			title: 'Revisión nueva aplicada',
			text: 'Aplicaste una revisión nueva. Las búsquedas anteriores corresponden a otra revisión y no comprueban la que está aplicada ahora.',
			occurredAt: applied.appliedAt,
			revision: applied.id,
			pending: onAppliedRevision.length === 0,
		})
	}

	for (const execution of studentExecutions) {
		const conclusion = searchConclusion(execution)
		const fromPreviousRevision = execution.revisionId !== applied.id
		facts.push({
			id: `bv:search:${execution.id}`,
			order: ORDER.searchResult,
			tone: conclusion.tone,
			title: conclusion.title,
			text: fromPreviousRevision
				? `En la revisión anterior: ${conclusion.text}`
				: conclusion.text,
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
			text: 'Recibimos tu revisión técnica con las búsquedas seleccionadas y tu interpretación.',
			occurredAt: technicalReceipt?.storedAt ?? null,
			revision: applied.id,
			pending: false,
		})
		facts.push({
			id: 'bv:report-requested',
			order: ORDER.reportRequested,
			tone: 'pending',
			title: 'Informe final',
			text: 'Para cerrar, necesitamos tu informe: qué ocurrió, qué cambiaste y qué pudiste comprobar. Señala también cualquier aspecto que siga pendiente.',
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
			title: 'Cierre pendiente',
			text: 'Tu informe quedó registrado. Todavía falta confirmar el cierre de la entrega.',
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
				text: 'Tu versión técnica y tu informe quedaron registrados. La valoración de tu trabajo queda pendiente de revisión docente.',
				occurredAt: reportReceipt?.storedAt ?? null,
				revision: applied.id,
				pending: false,
			})
		}
	}

	return facts
}
