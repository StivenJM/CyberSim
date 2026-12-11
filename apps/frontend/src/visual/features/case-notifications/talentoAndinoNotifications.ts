import {
	TA_FIXTURES,
	type TaActor,
	type TaExecution,
} from '@cybersim/exercises'
import type { CaseEvidenceReceipt } from '@cybersim/scenario-contract'

import type {
	TalentoAndinoSnapshot,
	TaPersistence,
} from '../talentoandino/state/caseProgress'
import type { NotificationFact } from './types'

const ORDER = {
	notice: 10,
	mailRead: 20,
	resources: 30,
	exploration: 35,
	explain: 40,
	diagnosisReceived: 50,
	intervention: 55,
	revisionSaved: 60,
	revisionApplied: 65,
	newRevision: 70,
	verification: 75,
	result: 80,
	stale: 85,
	deliveryRequest: 90,
	incomplete: 95,
	technicalReceived: 100,
	reportRequested: 110,
	reportReceived: 120,
	pendingConfirmation: 130,
	storageError: 135,
	conflict: 136,
} as const

/** Revision-scoped families whose old entries stop being the current request. */
export const TALENTOANDINO_RESOLVED_PREFIXES = [
	'ta:new-revision:',
	'ta:verification:',
] as const

function receiptOf(
	persistence: TaPersistence | undefined,
	checkpoint: CaseEvidenceReceipt['checkpoint'],
): CaseEvidenceReceipt | null {
	return (
		persistence?.receipts.find(
			(receipt) => receipt.checkpoint === checkpoint,
		) ?? null
	)
}

function isKnownDangerous(fixtureId: string | null): boolean {
	return (
		fixtureId === 'T03' ||
		fixtureId === 'T04' ||
		fixtureId === 'T05' ||
		fixtureId === 'T10' ||
		fixtureId === 'T11'
	)
}

function actorIsLegitimate(actor: TaActor): boolean {
	return actor === 'candidato-1' || actor === 'reclutador-1'
}

function resultFact(execution: TaExecution): NotificationFact | null {
	const id = `ta:test:${execution.id}`
	const observed = execution.observed
	const base = {
		occurredAt: execution.at,
		revision: execution.revisionId,
		pending: false,
	}
	if (observed.technicalError) {
		return {
			...base,
			id,
			order: ORDER.result,
			tone: 'pending',
			title: 'Incidencia técnica',
			text: 'La comprobación no pudo completarse por un fallo del entorno. Este resultado no demuestra que el servicio haya rechazado el archivo ni que la intervención sea eficaz.',
			pending: true,
		}
	}
	if (observed.reason === 'browser_blocked') {
		return {
			...base,
			id,
			order: ORDER.result,
			tone: 'pending',
			title: 'Formulario bloqueado localmente',
			text: 'El formulario no envió este archivo. Este resultado describe la comprobación del navegador; todavía no muestra cómo respondería el servicio a una solicitud directa.',
			pending: true,
		}
	}
	if (execution.operation === 'analysis') {
		const exposure = observed.steps.some(
			(step) => step.retrievable === true && Boolean(step.body),
		)
		if (exposure || observed.interpreted) {
			return {
				...base,
				id,
				order: ORDER.result,
				tone: 'pending',
				title: 'Exposición antes de terminar el análisis',
				text: 'El documento pudo recuperarse antes de que terminara el análisis. Retirarlo después no elimina la copia que ya se entregó.',
				pending: true,
			}
		}
		if (observed.rejected) {
			return {
				...base,
				id,
				order: ORDER.result,
				tone: 'confirmed',
				title: 'Pendiente no recuperable',
				text: 'El documento permaneció pendiente y no se entregó contenido durante esta comprobación. El resultado final del análisis se conserva por separado.',
			}
		}
		return null
	}
	if (execution.operation === 'retrieve') {
		if (observed.denied) {
			return {
				...base,
				id,
				order: ORDER.result,
				tone: 'confirmed',
				title: 'Recuperación denegada',
				text: 'La solicitud no recibió el contenido del documento. Este resultado corresponde al actor y al canal que acabas de comprobar.',
			}
		}
		if (observed.body) {
			const publicOrForeign =
				observed.channel === 'direct' || !actorIsLegitimate(execution.actor)
			return publicOrForeign
				? {
						...base,
						id,
						order: ORDER.result,
						tone: 'pending',
						title: 'Recuperación indebida',
						text: 'Esta comprobación devolvió contenido por una vía o a una persona que no debía recibirlo. El resultado quedó asociado al objeto y a la revisión utilizados.',
						pending: true,
					}
				: {
						...base,
						id,
						order: ORDER.result,
						tone: 'confirmed',
						title: 'Recuperación autorizada',
						text: 'El documento se admitió y el actor autorizado pudo recuperarlo en esta comprobación. Este resultado corresponde a la revisión aplicada.',
					}
		}
		return null
	}
	if (observed.rejected) {
		const oversize = observed.reason === 'rejected_size'
		return {
			...base,
			id,
			order: ORDER.result,
			tone: 'confirmed',
			title: oversize ? 'Límite rechazado' : 'Archivo rechazado',
			text: oversize
				? 'El servicio rechazó este documento por superar el límite del campo. Comprueba también qué ocurre con un documento que alcance exactamente el tamaño permitido.'
				: 'El servicio rechazó este archivo y no lo dejó disponible al finalizar la comprobación.',
		}
	}
	if (observed.admitted) {
		const fixture = TA_FIXTURES.find(
			(entry) => entry.id === execution.fixtureId,
		)
		const improper =
			isKnownDangerous(execution.fixtureId) ||
			(fixture !== undefined && fixture.contract === 'reject')
		if (improper) {
			return {
				...base,
				id,
				order: ORDER.result,
				tone: 'pending',
				title: 'Archivo no permitido admitido',
				text: 'El servicio admitió un archivo que no cumple los requisitos de ese campo. Revisa qué comprobaciones se aplicaron antes de admitirlo.',
				pending: true,
			}
		}
		if (fixture?.contract === 'accept') {
			return {
				...base,
				id,
				order: ORDER.result,
				tone: 'confirmed',
				title: 'Documento admitido',
				text: 'El documento se admitió y el actor autorizado pudo recuperarlo en esta comprobación. Este resultado corresponde a la revisión aplicada.',
			}
		}
	}
	return null
}

/**
 * Guidance and observed facts for TalentoAndino. They derive only from the
 * persisted case snapshot and the server receipts of this attempt. The
 * evaluator battery is never read here and the notification is never an
 * independent progress source.
 */
export function talentoAndinoNotificationFacts(
	snapshot: TalentoAndinoSnapshot,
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
	const facts: NotificationFact[] = []

	if (!state.noticeRead) {
		facts.push({
			id: 'ta:notice',
			order: ORDER.notice,
			tone: 'pending',
			title: 'Reporte de Reclutamiento',
			text: 'Reclutamiento nos dejó un reporte sobre páginas y archivos que no reconoce en el portal. Revisa el mensaje en Correo, en el PC de TalentoAndino; ahí encontrarás lo que recibimos.',
			occurredAt: null,
			revision: null,
			pending: true,
		})
		return facts
	}

	facts.push({
		id: 'ta:mail-read',
		order: ORDER.mailRead,
		tone: 'confirmed',
		title: 'Reporte consultado',
		text: 'Veo que ya consultaste el aviso de Reclutamiento. Tenemos un comportamiento que investigar, pero todavía necesitamos comprobar qué ocurrió.',
		occurredAt: null,
		revision: null,
		pending: false,
	})
	facts.push({
		id: 'ta:resources',
		order: ORDER.resources,
		tone: 'pending',
		title: 'Materiales del caso',
		text: 'En el Portal TalentoAndino puedes revisar las postulaciones, los archivos y los registros. En Visual Studio Code están los requisitos y la configuración del servicio. Contrasta esos materiales con el aviso; tú decides por dónde comenzar.',
		occurredAt: null,
		revision: null,
		pending: !confirmedDiagnosis,
	})

	const explored = options.explored === true || state.materialsSeen.length > 0
	if (explored) {
		facts.push({
			id: 'ta:exploration',
			order: ORDER.exploration,
			tone: 'confirmed',
			title: 'Exploración iniciada',
			text: 'Veo que ya empezaste a consultar los materiales de TalentoAndino. Podemos contrastar el reporte con lo que muestran el portal y el servicio.',
			occurredAt: null,
			revision: null,
			pending: false,
		})
		if (!confirmedDiagnosis) {
			facts.push({
				id: 'ta:initial-explanation',
				order: ORDER.explain,
				tone: 'pending',
				title: 'Explicación inicial',
				text: 'Sigue el recorrido de un documento desde que llega hasta que alguien lo recupera. Guarda las observaciones que te ayuden a explicarlo y deja una explicación inicial cuando estés listo. Distingue lo comprobado de lo que todavía es una duda.',
				occurredAt: null,
				revision: null,
				pending: true,
			})
		}
	}

	if (confirmedDiagnosis) {
		facts.push({
			id: 'ta:diagnosis-received',
			order: ORDER.diagnosisReceived,
			tone: 'confirmed',
			title: 'Explicación inicial recibida',
			text: 'Ya recibí tu explicación inicial y las observaciones que decidiste presentar. Conservaremos esa versión para contrastarla con lo que compruebes después.',
			occurredAt: diagnosisReceipt?.storedAt ?? null,
			revision: null,
			pending: false,
		})
		facts.push({
			id: 'ta:intervention',
			order: ORDER.intervention,
			tone: 'pending',
			title: 'Intervención',
			text: 'Prepara la intervención que consideres necesaria y explica por qué la eliges. Puedes modificar los bloques habilitados en Visual Studio Code y preparar el tratamiento de los archivos existentes desde el portal. La revisión que apliques será la que use el servicio.',
			occurredAt: null,
			revision: null,
			pending: !(work.interventionReady || state.artifactSubmitted),
		})
	}

	for (const revision of state.revisions) {
		facts.push({
			id: `ta:revision-saved:${revision.id}`,
			order: ORDER.revisionSaved,
			tone: 'confirmed',
			title: `Revisión ${revision.id} guardada`,
			text:
				revision.id === applied.id
					? `La revisión ${revision.id} quedó guardada y coincide con la versión aplicada.`
					: `La revisión ${revision.id} quedó guardada. El portal sigue utilizando ${applied.id}.`,
			occurredAt: revision.savedAt,
			revision: revision.id,
			pending: false,
		})
	}

	if (applied.number >= 1) {
		facts.push({
			id: `ta:revision-applied:${applied.id}`,
			order: ORDER.revisionApplied,
			tone: 'confirmed',
			title: `Revisión ${applied.id} aplicada`,
			text: `El portal ya utiliza la revisión ${applied.id}. Quedó registrado el estado de los archivos correspondiente a esa intervención.`,
			occurredAt: applied.appliedAt,
			revision: applied.id,
			pending: false,
		})
	}

	if (work.interventionReady || state.artifactSubmitted) {
		facts.push({
			id: 'ta:intervention-registered',
			order: ORDER.intervention,
			tone: 'confirmed',
			title: 'Decisión registrada',
			text: work.continuedWithInitial
				? 'Ya recibí tu decisión de continuar con la revisión actual. Conservaremos que no aplicaste una intervención y podremos comprobar cómo responde ese estado.'
				: 'Ya quedó registrada tu decisión y la revisión que elegiste comprobar. Podemos contrastar sus efectos con el funcionamiento que necesita TalentoAndino.',
			occurredAt: applied.appliedAt,
			revision: applied.id,
			pending: false,
		})
	}

	for (const action of applied.inventory) {
		const [kind, id] = action.split(':') as ['migrate' | 'quarantine', string]
		if (kind === 'quarantine') {
			facts.push({
				id: `ta:inventory:quarantine:${id}`,
				order: ORDER.result,
				tone: 'confirmed',
				title: `Cuarentena de ${id}`,
				text: `El archivo ${id} quedó aislado y conserva sus datos de investigación. Esta acción no clasifica automáticamente los demás archivos.`,
				occurredAt: applied.appliedAt,
				revision: applied.id,
				pending: false,
			})
		} else {
			const verified = state.executions.some(
				(execution) =>
					execution.operation === 'retrieve' &&
					execution.revisionId === applied.id &&
					execution.observed.reference === id &&
					execution.observed.channel === 'handler' &&
					Boolean(execution.observed.body),
			)
			facts.push({
				id: `ta:inventory:migrate:${id}`,
				order: ORDER.result,
				tone: 'confirmed',
				title: `Migración de ${id}`,
				text: verified
					? `El documento ${id} conserva su relación con la postulación y pudo recuperarse por el mecanismo aplicado.`
					: `El documento ${id} quedó migrado y conserva su relación con la postulación. Todavía falta comprobar su recuperación.`,
				occurredAt: applied.appliedAt,
				revision: applied.id,
				pending: false,
			})
		}
	}

	const ownExecutions = state.executions.filter(
		(execution) =>
			execution.origin === 'student' || execution.origin === 'analysis',
	)
	for (const execution of ownExecutions) {
		const fact = resultFact(execution)
		if (fact) facts.push(fact)
	}

	if (applied.number >= 1) {
		const checksOnApplied = ownExecutions.some(
			(execution) => execution.revisionId === applied.id,
		)
		facts.push({
			id: `ta:verification:${applied.id}`,
			order: ORDER.verification,
			tone: 'pending',
			title: 'Comprobaciones de la revisión',
			text: 'Necesitamos comprobar cómo responde esta revisión. Compara el uso legítimo con el comportamiento que quieres evitar e interpreta los resultados. Las pruebas de otra revisión siguen en el historial, pero no comprueban esta.',
			occurredAt: applied.appliedAt,
			revision: applied.id,
			pending: !checksOnApplied && !state.artifactSubmitted,
		})
	}

	const staleSelection = work.selectedExecutionIds.some((id) => {
		const execution = state.executions.find((entry) => entry.id === id)
		return execution !== undefined && execution.revisionId !== applied.id
	})
	if (staleSelection) {
		facts.push({
			id: 'ta:stale-evidence',
			order: ORDER.stale,
			tone: 'pending',
			title: 'Comprobación de otra revisión',
			text: 'La comprobación seleccionada pertenece a otra revisión o a otro estado de los archivos. Puedes conservarla como antecedente, pero necesitas distinguirla de las pruebas de la entrega actual.',
			occurredAt: null,
			revision: applied.id,
			pending: true,
		})
	}

	if (
		(work.interventionReady || state.artifactSubmitted) &&
		(ownExecutions.length > 0 || work.declaredOmissions.length > 0) &&
		!confirmedTechnical
	) {
		facts.push({
			id: 'ta:delivery-request',
			order: ORDER.deliveryRequest,
			tone: 'pending',
			title: 'Entrega técnica',
			text: 'Cuando termines tus comprobaciones, entrega la revisión aplicada junto con los resultados que quieras presentar y su interpretación. Si queda algo sin verificar, indícalo expresamente.',
			occurredAt: null,
			revision: applied.id,
			pending: !state.artifactSubmitted,
		})
	}

	if (confirmedTechnical) {
		const omissions =
			work.selectedExecutionIds.length === 0 ||
			work.declaredOmissions.length > 0
		if (omissions) {
			facts.push({
				id: 'ta:incomplete-delivery',
				order: ORDER.incomplete,
				tone: 'pending',
				title: 'Entrega incompleta',
				text: 'Puedes entregar el estado actual, aunque queden productos o comprobaciones pendientes. Esas ausencias quedarán registradas junto con lo que sí presentaste.',
				occurredAt: technicalReceipt?.storedAt ?? null,
				revision: applied.id,
				pending: !confirmedReport,
			})
		}
		facts.push({
			id: 'ta:technical-received',
			order: ORDER.technicalReceived,
			tone: 'confirmed',
			title: 'Entrega técnica recibida',
			text: `Recibí la revisión ${applied.id} y el estado de archivos que entregaste, junto con las comprobaciones seleccionadas. Conservaremos ese estado para revisar el caso.`,
			occurredAt: technicalReceipt?.storedAt ?? null,
			revision: applied.id,
			pending: false,
		})
		facts.push({
			id: 'ta:report-requested',
			order: ORDER.reportRequested,
			tone: 'pending',
			title: 'Informe para TalentoAndino',
			text: 'Prepara el informe para TalentoAndino: explica el problema que pudiste demostrar, la intervención entregada, los resultados y los límites de tus conclusiones. Incluye qué incorporarías al diseño para prevenir un problema semejante.',
			occurredAt: null,
			revision: null,
			pending: !confirmedReport,
		})
	}

	if (confirmedReport) {
		facts.push({
			id: 'ta:report-received',
			order: ORDER.reportReceived,
			tone: 'confirmed',
			title: 'Informe recibido',
			text: 'Ya recibí tu informe y quedó cerrado el expediente de esta entrega. Revisaremos tus conclusiones junto con la intervención y la evidencia que presentaste.',
			occurredAt: reportReceipt?.storedAt ?? null,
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
			id: 'ta:confirmation-pending',
			order: ORDER.pendingConfirmation,
			tone: 'pending',
			title: 'Confirmación pendiente',
			text: 'La presentación sigue pendiente de confirmación. Conservamos el trabajo disponible en este equipo; cuando se restablezca la conexión intentaremos confirmar la recepción.',
			occurredAt: null,
			revision: null,
			pending: true,
		})
	}

	if (snapshot.storageError) {
		facts.push({
			id: 'ta:storage-error',
			order: ORDER.storageError,
			tone: 'pending',
			title: 'Guardado local no disponible',
			text: 'No pudimos guardar este cambio en el equipo. La acción no está confirmada y el borrador permanece visible para que puedas conservarlo.',
			occurredAt: null,
			revision: null,
			pending: true,
		})
	}

	if (persistence?.status === 'conflict') {
		facts.push({
			id: 'ta:session-conflict',
			order: ORDER.conflict,
			tone: 'pending',
			title: 'Conflicto de sesión',
			text: 'Otra sesión tiene cambios sobre este intento. Conservamos tu borrador; revisa el estado disponible antes de continuar para evitar reemplazar trabajo sin comparar.',
			occurredAt: null,
			revision: null,
			pending: true,
		})
	}

	return facts
}
