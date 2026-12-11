import type { NdExecution } from '@cybersim/exercises'
import type { CaseEvidenceReceipt } from '@cybersim/scenario-contract'

import type {
	NdPersistence,
	NubeAndinaSnapshot,
} from '../nubeandina/state/caseProgress'
import type { NotificationFact } from './types'

export const NUBEANDINA_RESOLVED_PREFIXES = [
	'nd:stale-selection:',
	'nd:guidance:',
	'nd:revision-pending:',
	'nd:verification-requested:',
] as const

const ORDER = {
	notice: 10,
	mailRead: 20,
	resources: 30,
	explored: 40,
	diagnosisRequested: 45,
	diagnosisReceived: 50,
	interventionRequested: 55,
	interventionRegistered: 60,
	revisionSaved: 65,
	revisionPending: 68,
	revisionApplied: 70,
	verificationRequested: 75,
	pendingIntervention: 78,
	execution: 80,
	contrast: 84,
	staleSelection: 88,
	pendingChecks: 90,
	technicalReceived: 92,
	reportRequested: 94,
	reopened: 96,
	complete: 100,
	savePending: 5,
	deliveryPending: 6,
	technicalIncident: 7,
} as const

function receiptOf(
	persistence: NdPersistence | undefined,
	checkpoint: CaseEvidenceReceipt['checkpoint'],
): CaseEvidenceReceipt | null {
	return (
		persistence?.receipts.find(
			(receipt) => receipt.checkpoint === checkpoint,
		) ?? null
	)
}

function isLegitimateFixture(id: string): boolean {
	return id === 'S01' || id === 'S02' || id.startsWith('SAVED-')
}

function legitRestored(execution: NdExecution): boolean {
	return (
		execution.status === 'ok' &&
		execution.effects.length === 0 &&
		execution.after.role === 'organizer' &&
		execution.after.sessionOwner === 'org-7'
	)
}

/**
 * Guidance and observed facts for NubeAndina, derived only from the persisted
 * case snapshot, the student's own executions and the server receipts of this
 * attempt. The evaluator battery is never read as the student's verification.
 */
export function nubeAndinaNotificationFacts(
	snapshot: NubeAndinaSnapshot,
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
	const applied = state.appliedRevision
	const explored = options.explored ?? false
	const facts: NotificationFact[] = []

	if (!state.noticeRead) {
		facts.push({
			id: 'nd:notice',
			order: ORDER.notice,
			tone: 'pending',
			title: 'Aviso de Operaciones',
			text: 'Operaciones dejó un aviso sobre cambios inesperados al retomar sesiones de trabajo. Revísalo en Correo, en el PC de NubeAndina; ahí encontrarás lo que recibimos.',
			occurredAt: null,
			revision: null,
			pending: true,
		})
		return facts
	}

	facts.push({
		id: 'nd:mail-read',
		order: ORDER.mailRead,
		tone: 'confirmed',
		title: 'Aviso consultado',
		text: 'Veo que ya consultaste el aviso de Operaciones. Tenemos hechos reportados que investigar, pero todavía necesitamos comprobar cómo se relacionan.',
		occurredAt: null,
		revision: null,
		pending: false,
	})

	if (!explored && !confirmedDiagnosis) {
		facts.push({
			id: 'nd:guidance:resources',
			order: ORDER.resources,
			tone: 'pending',
			title: 'Materiales del caso',
			text: 'En NubeAndina puedes consultar las sesiones, las muestras recibidas, los registros y el estado del servicio. En Visual Studio Code está el proyecto con sus dependencias. Contrasta esos recursos con el aviso; tú decides por dónde comenzar.',
			occurredAt: null,
			revision: null,
			pending: true,
		})
	}

	if (explored) {
		facts.push({
			id: 'nd:explored',
			order: ORDER.explored,
			tone: 'confirmed',
			title: 'Materiales consultados',
			text: 'Veo que ya empezaste a consultar los materiales de NubeAndina. Ahora podemos contrastar el reporte con lo que muestran el servicio y sus registros.',
			occurredAt: null,
			revision: null,
			pending: false,
		})
		if (!confirmedDiagnosis) {
			facts.push({
				id: 'nd:guidance:diagnosis',
				order: ORDER.diagnosisRequested,
				tone: 'pending',
				title: 'Explicación inicial',
				text: 'Relaciona las peticiones, el comportamiento del servicio y los materiales del proyecto. Guarda las observaciones que te ayuden y deja una explicación inicial de lo que crees que ocurrió, separando los hechos de las dudas.',
				occurredAt: null,
				revision: null,
				pending: true,
			})
		}
	}

	if (confirmedDiagnosis) {
		facts.push({
			id: 'nd:diagnosis-received',
			order: ORDER.diagnosisReceived,
			tone: 'confirmed',
			title: 'Explicación registrada',
			text: 'Ya recibí tu explicación inicial y las observaciones que decidiste presentar. La conservaremos para contrastarla con tu intervención y tus comprobaciones.',
			occurredAt: diagnosisReceipt?.storedAt ?? null,
			revision: null,
			pending: false,
		})
		facts.push({
			id: 'nd:intervention-requested',
			order: ORDER.interventionRequested,
			tone: 'pending',
			title: 'Intervención',
			text: 'Prepara una intervención desde Visual Studio Code y explica por qué la eliges. Necesitamos que el organizador pueda retomar su trabajo sin aceptar comportamientos ni permisos que no le correspondan.',
			occurredAt: null,
			revision: null,
			pending: !(work.interventionReady || state.artifactSubmitted),
		})
	}

	if (state.savedRevision) {
		const saved = state.savedRevision
		const alreadyApplied = saved.id === applied.id
		facts.push({
			id: alreadyApplied
				? `nd:revision-kept:${saved.id}`
				: `nd:revision-saved:${saved.id}`,
			order: ORDER.revisionSaved,
			tone: 'confirmed',
			title: 'Revisión conservada',
			text: alreadyApplied
				? 'La revisión quedó conservada. El portal continúa utilizando esa misma revisión.'
				: 'Los cambios quedaron guardados como una revisión. El portal todavía utiliza la revisión que estaba aplicada.',
			occurredAt: saved.savedAt,
			revision: saved.id,
			pending: false,
		})
		if (!alreadyApplied && !state.artifactSubmitted) {
			facts.push({
				id: `nd:revision-pending:${saved.id}`,
				order: ORDER.revisionPending,
				tone: 'pending',
				title: 'Revisión sin aplicar',
				text: 'Cuando decidas comprobar esta revisión, aplícala al servicio. Guardarla todavía no cambia cómo responde el portal.',
				occurredAt: null,
				revision: saved.id,
				pending: true,
			})
		}
	}

	const appliedExecutions = state.executions.filter(
		(execution) =>
			execution.origin === 'student' && execution.revisionId === applied.id,
	)
	if (applied.number >= 1 && applied.appliedAt) {
		facts.push({
			id: `nd:applied:${applied.id}`,
			order: ORDER.revisionApplied,
			tone: 'confirmed',
			title: 'Revisión aplicada',
			text: 'El servicio ya utiliza la revisión que aplicaste. Los resultados anteriores siguen disponibles como antecedentes de otras revisiones.',
			occurredAt: applied.appliedAt,
			revision: applied.id,
			pending: false,
		})
		if (appliedExecutions.length === 0) {
			facts.push({
				id: `nd:verification-requested:${applied.id}`,
				order: ORDER.verificationRequested,
				tone: 'pending',
				title: 'Comprobaciones',
				text: 'Comprueba cómo responde esta revisión a las sesiones que elijas. Necesitamos observar tanto el funcionamiento habitual como el comportamiento que estás investigando.',
				occurredAt: null,
				revision: applied.id,
				pending: true,
			})
		}
	}

	if (work.pendingIntervention) {
		facts.push({
			id: `nd:pending-intervention:${state.reopenCount}`,
			order: ORDER.pendingIntervention,
			tone: 'confirmed',
			title: 'Intervención pendiente',
			text: 'Quedó registrada tu decisión de continuar sin una intervención aplicada. Conservaremos el estado actual y podrás explicar qué quedó pendiente.',
			occurredAt: null,
			revision: null,
			pending: false,
		})
	}

	for (const execution of appliedExecutions) {
		if (execution.status === 'technical_error') {
			facts.push({
				id: `nd:exec:${execution.id}`,
				order: ORDER.technicalIncident,
				tone: 'pending',
				title: 'Incidencia técnica',
				text: 'No fue posible completar esta comprobación por un problema del entorno. Este intento no demuestra que la muestra haya sido aceptada o bloqueada.',
				occurredAt: execution.at,
				revision: execution.revisionId,
				pending: true,
			})
			continue
		}
		if (isLegitimateFixture(execution.fixtureId)) {
			if (legitRestored(execution)) {
				facts.push({
					id: `nd:exec:${execution.id}`,
					order: ORDER.execution,
					tone: 'confirmed',
					title: 'Sesión legítima restaurada',
					text: 'La sesión seleccionada recuperó los datos esperados y mantuvo el rol del organizador. Este resultado corresponde a la muestra y a la revisión indicadas.',
					occurredAt: execution.at,
					revision: execution.revisionId,
					pending: false,
				})
			} else {
				facts.push({
					id: `nd:exec:${execution.id}`,
					order: ORDER.execution,
					tone: 'pending',
					title: 'Sesión legítima no restaurada',
					text: 'La sesión habitual no recuperó el estado esperado. Revisa este resultado junto con las demás comprobaciones antes de valorar si la intervención conserva el trabajo del organizador.',
					occurredAt: execution.at,
					revision: execution.revisionId,
					pending: true,
				})
			}
			continue
		}
		if (
			execution.status === 'rejected' &&
			(execution.effects.length > 0 || execution.partial)
		) {
			facts.push({
				id: `nd:exec:${execution.id}`,
				order: ORDER.execution,
				tone: 'pending',
				title: 'Rechazo con cambios',
				text: 'La petición terminó rechazada, pero el resultado conserva cambios producidos durante su procesamiento. Revisa la secuencia y el estado final antes de concluir qué evitó el servicio.',
				occurredAt: execution.at,
				revision: execution.revisionId,
				pending: true,
			})
		} else if (
			execution.status === 'rejected' &&
			execution.hooksInvoked === 0 &&
			execution.effects.length === 0
		) {
			facts.push({
				id: `nd:exec:${execution.id}`,
				order: ORDER.execution,
				tone: 'confirmed',
				title: 'Muestra contenida',
				text: 'Esta muestra fue rechazada sin modificar el estado de trabajo ni producir los efectos observados en el incidente. El resultado se limita a esta comprobación.',
				occurredAt: execution.at,
				revision: execution.revisionId,
				pending: false,
			})
		} else {
			facts.push({
				id: `nd:exec:${execution.id}`,
				order: ORDER.execution,
				tone: 'pending',
				title: 'Resultado disponible',
				text: 'La comprobación terminó y dejó un resultado disponible. Contrasta la respuesta con los cambios de estado y explica qué permite concluir.',
				occurredAt: execution.at,
				revision: execution.revisionId,
				pending: true,
			})
		}
	}

	const staleId =
		work.selectedRoutineExecutionId ?? work.selectedContrastExecutionId
	if (staleId) {
		const stale = state.executions.find((entry) => entry.id === staleId)
		if (stale && stale.revisionId !== applied.id) {
			facts.push({
				id: `nd:stale-selection:${stale.id}:${applied.id}`,
				order: ORDER.staleSelection,
				tone: 'pending',
				title: 'Comprobación de otra revisión',
				text: 'La comprobación seleccionada corresponde a otra revisión. Puedes conservarla como comparación, pero todavía no demuestra cómo responde la versión que vas a entregar.',
				occurredAt: null,
				revision: stale.revisionId,
				pending: true,
			})
		}
	}

	if (work.pendingChecks) {
		facts.push({
			id: `nd:pending-checks:${work.pendingChecks.length}:${applied.id}`,
			order: ORDER.pendingChecks,
			tone: 'confirmed',
			title: 'Comprobaciones pendientes declaradas',
			text: 'Quedó registrado que entregarás con comprobaciones pendientes. Esa limitación acompañará a la versión y a las evidencias presentadas.',
			occurredAt: null,
			revision: applied.id,
			pending: false,
		})
	}

	const pendingCheckpoint = persistence?.pendingCheckpoint ?? null
	if (
		pendingCheckpoint === 'draft' &&
		receiptOf(persistence, 'draft') === null
	) {
		facts.push({
			id: 'nd:save-pending',
			order: ORDER.savePending,
			tone: 'pending',
			title: 'Guardado pendiente',
			text: 'Todavía no pudimos confirmar la recepción de los cambios. Tu borrador sigue disponible; reintentaremos el envío cuando se recupere la conexión.',
			occurredAt: null,
			revision: null,
			pending: true,
		})
	}

	const deliveryPending =
		((pendingCheckpoint === 'technical' || pendingCheckpoint === 'report') &&
			receiptOf(persistence, pendingCheckpoint) === null) ||
		(work.submittedAt !== null && technicalReceipt === null) ||
		(state.reportSubmitted && !confirmedReport)
	if (deliveryPending) {
		facts.push({
			id: 'nd:delivery-pending',
			order: ORDER.deliveryPending,
			tone: 'pending',
			title: 'Entrega pendiente de recibo',
			text: 'El envío quedó pendiente de confirmación. Conservamos el trabajo disponible, pero todavía no podemos dar la entrega por recibida.',
			occurredAt: null,
			revision: null,
			pending: true,
		})
	}

	if (state.reopenCount > 0) {
		facts.push({
			id: `nd:reopened:${state.reopenCount}`,
			order: ORDER.reopened,
			tone: 'pending',
			title: 'Entrega técnica reabierta',
			text: 'Reabriste la entrega técnica. Conservaremos la versión anterior como antecedente; las nuevas conclusiones deberán identificar la versión que finalmente presentes.',
			occurredAt: null,
			revision: null,
			pending: true,
		})
	}

	if (work.verification && work.delivery) {
		const c1 = work.verification.C['NA-C1']
		if (c1 === false) {
			facts.push({
				id: `nd:contrast:${work.deliveryHash ?? work.delivery.revision}`,
				order: ORDER.contrast,
				tone: 'pending',
				title: 'Publicación parcial en la interrupción',
				text: 'Durante la interrupción de prueba quedó publicado parte del estado nuevo. El resultado permite revisar qué conserva el servicio cuando la restauración no llega a completarse.',
				occurredAt: work.submittedAt,
				revision: applied.id,
				pending: true,
			})
		} else if (c1 === true) {
			facts.push({
				id: `nd:contrast:${work.deliveryHash ?? work.delivery.revision}`,
				order: ORDER.contrast,
				tone: 'confirmed',
				title: 'Estado anterior conservado',
				text: 'Durante esta interrupción de prueba se conservó el estado anterior. No se publicó una restauración parcial en la revisión comprobada.',
				occurredAt: work.submittedAt,
				revision: applied.id,
				pending: false,
			})
		}
	}

	if (confirmedTechnical) {
		facts.push({
			id: 'nd:technical-received',
			order: ORDER.technicalReceived,
			tone: 'confirmed',
			title: 'Versión técnica recibida',
			text: 'Recibí la versión que entregaste y sus comprobaciones. Conservaremos ese estado para revisar el caso, incluidos los aspectos que dejaste pendientes.',
			occurredAt: technicalReceipt?.storedAt ?? null,
			revision: applied.id,
			pending: false,
		})
		facts.push({
			id: 'nd:report-requested',
			order: ORDER.reportRequested,
			tone: 'pending',
			title: 'Informe final',
			text: 'Prepara el informe para Operaciones. Explica qué ocurrió según la evidencia, qué intervención entregaste, qué funcionamiento comprobaste y qué riesgos o dudas permanecen.',
			occurredAt: null,
			revision: null,
			pending: !confirmedReport,
		})
	}

	if (confirmedReport) {
		const finalReceipt = persistence?.finalReceipt ?? null
		if (finalReceipt) {
			facts.push({
				id: 'nd:complete',
				order: ORDER.complete,
				tone: 'confirmed',
				title: 'Entrega cerrada',
				text: 'Ya recibí tu informe y la entrega quedó cerrada. Revisaremos tus conclusiones junto con la versión, las comprobaciones y los asuntos pendientes que presentaste.',
				occurredAt: reportReceipt?.storedAt ?? null,
				revision: applied.id,
				pending: false,
			})
		}
	}

	return facts
}
