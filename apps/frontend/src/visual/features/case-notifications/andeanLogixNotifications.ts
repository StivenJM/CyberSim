import type { CaseEvidenceReceipt } from '@cybersim/scenario-contract'

import type {
	AlPersistence,
	AndeanLogixSnapshot,
} from '../andeanlogix/state/caseProgress'
import type { NotificationFact } from './types'

export const ANDEANLOGIX_RESOLVED_PREFIXES = [
	'al:verification:',
	'al:applied:',
] as const

export const ANDEANLOGIX_RESOLVED_IDS = [
	'al:notice',
	'al:resources',
	'al:diagnosis-pending',
	'al:intervention-pending',
	'al:report-pending',
	'al:confirmation-pending',
] as const

const ORDER = {
	incident: 5,
	notice: 10,
	mailRead: 20,
	resources: 30,
	exploration: 40,
	initialExplanation: 45,
	diagnosisReceived: 50,
	interventionRequested: 55,
	revisionSaved: 60,
	applied: 65,
	otherRevision: 66,
	decisionRegistered: 70,
	verificationRequested: 75,
	execution: 80,
	interpretation: 85,
	technicalReceived: 90,
	reportRequested: 95,
	complete: 100,
	outcome: 110,
} as const

function receiptOf(
	persistence: AlPersistence | undefined,
	checkpoint: CaseEvidenceReceipt['checkpoint'],
): CaseEvidenceReceipt | null {
	return (
		persistence?.receipts.find(
			(receipt) => receipt.checkpoint === checkpoint,
		) ?? null
	)
}

function revisionLabel(number: number): string {
	return number === 0 ? 'Revisión 0' : `Revisión ${number}`
}

export function andeanLogixNotificationFacts(
	snapshot: AndeanLogixSnapshot,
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
	const facts: NotificationFact[] = []
	const applied = state.appliedRevision
	const appliedLabel = revisionLabel(applied.number)

	facts.push({
		id: state.noticeRead ? 'al:mail-read' : 'al:notice',
		order: state.noticeRead ? ORDER.mailRead : ORDER.notice,
		tone: state.noticeRead ? 'confirmed' : 'pending',
		title: state.noticeRead ? 'Aviso consultado' : 'Aviso de Soporte',
		text: state.noticeRead
			? 'Veo que ya consultaste el aviso de Soporte. Tenemos cancelaciones que investigar, pero todavía necesitamos comprobar qué ocurrió.'
			: 'Soporte nos dejó un aviso sobre cancelaciones que Operaciones no reconoce. Revisa el mensaje en Correo, en el PC de AndeanLogix; ahí encontrarás lo que recibimos.',
		occurredAt: null,
		revision: null,
		pending: !state.noticeRead,
	})

	if (state.noticeRead && !confirmedDiagnosis) {
		facts.push({
			id: 'al:resources',
			order: ORDER.resources,
			tone: 'pending',
			title: 'Materiales del caso',
			text: 'En el Portal AndeanLogix están el expediente y la política de trabajo. También tienes el proyecto en Visual Studio Code y el Inspector de peticiones. Contrasta esos materiales con el aviso; tú decides por dónde comenzar.',
			occurredAt: null,
			revision: null,
			pending: true,
		})
	}

	if (options.explored) {
		facts.push({
			id: 'al:exploration',
			order: ORDER.exploration,
			tone: 'confirmed',
			title: 'Materiales revisados',
			text: 'Veo que ya empezaste a revisar los materiales de AndeanLogix. Podemos contrastar el reporte con lo que muestran el servicio y sus registros.',
			occurredAt: null,
			revision: null,
			pending: false,
		})
		if (!confirmedDiagnosis) {
			facts.push({
				id: 'al:diagnosis-pending',
				order: ORDER.initialExplanation,
				tone: 'pending',
				title: 'Explicación inicial',
				text: 'Guarda las observaciones que te ayuden a explicar el comportamiento del servicio. Cuando tengas una conclusión inicial, déjala en la plataforma y distingue lo comprobado de lo que sigue siendo una duda.',
				occurredAt: null,
				revision: null,
				pending: true,
			})
		}
	}

	if (confirmedDiagnosis) {
		facts.push({
			id: 'al:diagnosis-received',
			order: ORDER.diagnosisReceived,
			tone: 'confirmed',
			title: 'Explicación registrada',
			text: 'Ya recibí tu explicación inicial y conservaremos esa versión para revisar cómo evoluciona el análisis.',
			occurredAt: diagnosisReceipt?.storedAt ?? null,
			revision: null,
			pending: false,
		})
		facts.push({
			id: 'al:intervention-pending',
			order: ORDER.interventionRequested,
			tone: 'pending',
			title: 'Intervención',
			text: 'Prepara la intervención que consideres adecuada y deja sus razones. Puedes comparar alternativas en Visual Studio Code y revisar la configuración del servicio en el Portal AndeanLogix. Tendremos que comprobar sus efectos antes de sacar conclusiones.',
			occurredAt: null,
			revision: null,
			pending: !work.interventionReady,
		})
	}

	for (const revision of state.revisions) {
		facts.push({
			id: `al:saved:${revision.id}`,
			order: ORDER.revisionSaved,
			tone: 'confirmed',
			title: 'Revisión guardada',
			text: `${revisionLabel(revision.number)} quedó guardada. El servicio sigue utilizando ${appliedLabel} hasta que apliques otra versión.`,
			occurredAt: revision.savedAt,
			revision: revision.id,
			pending: false,
		})
	}

	if (applied.number >= 1 && applied.appliedAt) {
		facts.push({
			id: `al:applied:${applied.id}:${applied.appliedAt}`,
			order: ORDER.applied,
			tone: 'confirmed',
			title: 'Revisión aplicada',
			text: `El servicio ya utiliza ${appliedLabel}. Las siguientes peticiones se ejecutarán sobre esa versión.`,
			occurredAt: applied.appliedAt,
			revision: applied.id,
			pending: false,
		})
		const earlierExecutions = state.executions.some(
			(execution) => execution.revisionId !== applied.id,
		)
		if (earlierExecutions) {
			facts.push({
				id: `al:other-revision:${applied.id}:${applied.appliedAt}`,
				order: ORDER.otherRevision,
				tone: 'pending',
				title: 'Pruebas de otra revisión',
				text: 'Conservamos las pruebas anteriores como antecedentes. Para comprobar esta versión necesitas resultados obtenidos sobre la revisión que acabas de aplicar.',
				occurredAt: applied.appliedAt,
				revision: applied.id,
				pending: false,
			})
		}
	}

	if (work.interventionReady) {
		facts.push({
			id: `al:decision:${applied.id}`,
			order: ORDER.decisionRegistered,
			tone: 'confirmed',
			title: 'Decisión registrada',
			text: 'Ya quedó registrada tu decisión y la versión que preparaste. Podemos contrastar ahora cómo responde el servicio.',
			occurredAt: applied.appliedAt ?? null,
			revision: applied.id,
			pending: false,
		})
		if (!state.artifactSubmitted) {
			facts.push({
				id: `al:verification:${applied.id}`,
				order: ORDER.verificationRequested,
				tone: 'pending',
				title: 'Comprobaciones',
				text: 'Elige comprobaciones que permitan distinguir la protección del servicio de una interrupción de sus funciones. Conserva las peticiones, sus efectos y tu interpretación; si necesitas cambiar algo, puedes volver a intervenir antes de entregar.',
				occurredAt: null,
				revision: applied.id,
				pending: true,
			})
		}
	}

	for (const execution of state.executions) {
		if (execution.outcome.reason === 'technical_error') continue
		const revision = revisionLabel(execution.revisionNumber)
		facts.push({
			id: `al:execution:${execution.id}`,
			order: ORDER.execution,
			tone: 'confirmed',
			title: 'Petición ejecutada',
			text: `La petición ${execution.id} terminó sobre ${revision}. Ya puedes revisar la respuesta y comparar el estado anterior con el posterior.`,
			occurredAt: execution.at,
			revision: execution.revisionId,
			pending: false,
		})
	}

	if (work.interpretationSealedAt && work.selectedExecutionIds.length > 0) {
		facts.push({
			id: `al:interpretation:${work.interpretationSealedAt}`,
			order: ORDER.interpretation,
			tone: 'confirmed',
			title: 'Interpretación registrada',
			text: 'Ya quedó registrada tu interpretación de los resultados seleccionados. Conservaremos las pruebas a las que se refiere.',
			occurredAt: work.interpretationSealedAt,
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
			id: 'al:confirmation-pending',
			order: ORDER.technicalReceived,
			tone: 'pending',
			title: 'Confirmación pendiente',
			text: 'No recibimos confirmación de la entrega. Conservamos el contenido para reintentar; el expediente todavía no está cerrado.',
			occurredAt: null,
			revision: null,
			pending: true,
		})
	}

	if (confirmedTechnical) {
		facts.push({
			id: 'al:technical:received',
			order: ORDER.technicalReceived,
			tone: 'confirmed',
			title: 'Revisión recibida',
			text: `Recibí ${appliedLabel} y la evidencia que entregaste. Conservaremos ese estado para revisar el caso.`,
			occurredAt: technicalReceipt?.storedAt ?? null,
			revision: applied.id,
			pending: false,
		})
		if (!confirmedReport) {
			facts.push({
				id: 'al:report-pending',
				order: ORDER.reportRequested,
				tone: 'pending',
				title: 'Informe',
				text: 'Prepara un informe breve para gerencia: qué observaste, qué intervención entregaste, qué muestran las comprobaciones y qué sigue pendiente. Distingue los hechos de las suposiciones.',
				occurredAt: null,
				revision: null,
				pending: true,
			})
		}
	}

	const finalReceipt = persistence?.finalReceipt ?? null
	if (confirmedReport && finalReceipt) {
		facts.push({
			id: 'al:complete',
			order: ORDER.complete,
			tone: 'confirmed',
			title: 'Expediente cerrado',
			text: 'Ya recibí tu informe y quedó cerrado el expediente de este intento. Revisaremos tus conclusiones junto con la evidencia que presentaste.',
			occurredAt: reportReceipt?.storedAt ?? null,
			revision: applied.id,
			pending: false,
		})
		const verification = work.verification
		if (verification) {
			const bFailed = verification.checks.some(
				(check) => check.kind === 'B' && !check.passed,
			)
			const qFailed = verification.checks.some(
				(check) => check.kind === 'Q' && !check.passed,
			)
			const cFailed = Object.values(verification.C).some((passed) => !passed)
			if (!bFailed && !qFailed && !cFailed) {
				facts.push({
					id: 'al:outcome:complete',
					order: ORDER.outcome,
					tone: 'confirmed',
					title: 'Comprobaciones del expediente',
					text: 'En las comprobaciones del expediente, las funciones administrativas conservaron el acceso autorizado, rechazaron las peticiones no permitidas y el panel quedó limitado a Operaciones. Esta conclusión se limita a la revisión y a las pruebas realizadas.',
					occurredAt: reportReceipt?.storedAt ?? null,
					revision: applied.id,
					pending: false,
				})
			} else if (!bFailed && !qFailed && cFailed) {
				facts.push({
					id: 'al:outcome:exposure',
					order: ORDER.outcome,
					tone: 'pending',
					title: 'Exposición residual',
					text: 'Las comprobaciones respaldan el control de las funciones y el trabajo autorizado, pero el acceso de red al panel sigue pendiente de revisión. El informe debe considerar esa exposición residual.',
					occurredAt: reportReceipt?.storedAt ?? null,
					revision: applied.id,
					pending: true,
				})
			} else if (bFailed) {
				facts.push({
					id: 'al:outcome:function',
					order: ORDER.outcome,
					tone: 'pending',
					title: 'Función legítima afectada',
					text: 'La revisión entregada no conserva todas las operaciones legítimas comprobadas. Conservamos los resultados para revisar qué dejó de funcionar y qué protección pudo demostrarse.',
					occurredAt: reportReceipt?.storedAt ?? null,
					revision: applied.id,
					pending: true,
				})
			} else {
				facts.push({
					id: 'al:outcome:policy',
					order: ORDER.outcome,
					tone: 'pending',
					title: 'Política incompleta',
					text: 'Las comprobaciones todavía muestran peticiones que no cumplen la política del servicio. El expediente conserva los casos observados y la revisión sobre la que ocurrieron.',
					occurredAt: reportReceipt?.storedAt ?? null,
					revision: applied.id,
					pending: true,
				})
			}
		}
	}

	if (state.technicalFailure) {
		facts.push({
			id: `al:incident:${state.technicalFailure}`,
			order: ORDER.incident,
			tone: 'pending',
			title: 'Incidencia técnica',
			text: 'No pudimos completar una comprobación técnica del expediente. Conservamos lo recibido, pero todavía no hay evidencia suficiente para afirmar el resultado de esa comprobación.',
			occurredAt: null,
			revision: null,
			pending: true,
		})
	}

	return facts
}
