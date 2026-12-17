import {
	ANDINAPAY_INSTRUMENTS,
	ANDINAPAY_LEAKED_TOKEN,
	type AndinaPayObservation,
	type AndinaPayState,
	type AndinaPayTestObservation,
	andinaPayConfigSignature,
	andinaPayServiceEnvironmentMatches,
	isAndinaPayObservationCurrent,
} from '@cybersim/exercises'
import type { CaseEvidenceReceipt } from '@cybersim/scenario-contract'
import type {
	CasePersistence,
	CaseSnapshot,
} from '../andinapay/state/caseProgress'
import type { NotificationFact, NotificationTone } from './types'

export { andinaPayConfigSignature }

/** Version-scoped pending families that a newer configuration supersedes. */
export const ANDINAPAY_RESOLVED_PREFIXES = [
	'ap:effects:',
	'ap:configuration-changed:',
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
	testResult: 60,
	configurationChanged: 65,
	confirmationPending: 68,
	technicalReceived: 70,
	reportRequested: 75,
	closurePending: 80,
	complete: 90,
} as const

function receiptOf(
	persistence: CasePersistence | undefined,
	checkpoint: CaseEvidenceReceipt['checkpoint'],
): CaseEvidenceReceipt | null {
	return (
		persistence?.receipts.find(
			(receipt) => receipt.checkpoint === checkpoint,
		) ?? null
	)
}

function instrumentLabel(instrumentId: string): string {
	return (
		ANDINAPAY_INSTRUMENTS.find((entry) => entry.id === instrumentId)?.label ??
		'Instrumento de comprobación'
	)
}

function observationFactContent(observation: AndinaPayObservation): {
	readonly tone: NotificationTone
	readonly title: string
	readonly text: string
} {
	const label = instrumentLabel(observation.instrumentId)
	if (observation.outcome === 'instrument_failure') {
		return {
			tone: 'pending',
			title: 'No se pudo ejecutar la comprobación',
			text: `${label}: ${observation.summary}`,
		}
	}
	const safe =
		observation.result === 'read_ok' ||
		observation.result === 'write_ok' ||
		observation.result === 'running_with_rotated_token' ||
		observation.result === 'current_copy_not_readable_with_exposed_key'
	return {
		tone: safe ? 'confirmed' : 'pending',
		title: `${label}: resultado observado`,
		text: observation.summary,
	}
}

function observationFact(
	observation: AndinaPayObservation,
	index: number,
	currentSignature: string,
	state: AndinaPayState,
): NotificationFact {
	const content = observationFactContent(observation)
	const fromPreviousConfiguration =
		!isAndinaPayObservationCurrent(observation, state) ||
		observation.effectiveVersion !== currentSignature
	return {
		id: `ap:test:${index}:${observation.observationId}`,
		order: ORDER.testResult,
		tone: content.tone,
		title: fromPreviousConfiguration
			? `${content.title} (versión anterior)`
			: content.title,
		text: fromPreviousConfiguration
			? `En la configuración anterior: ${content.text}`
			: content.text,
		occurredAt: observation.at,
		revision: observation.effectiveVersion,
		pending: false,
	}
}

/** Legacy internal check messages retained for old snapshots only. */
function resultOf(
	checkId: string,
	passed: boolean,
): {
	readonly tone: NotificationTone
	readonly title: string
	readonly text: string
} | null {
	switch (checkId) {
		case 'B1':
			return passed
				? {
						tone: 'confirmed',
						title: 'Lectura comprobada',
						text: 'La aplicación pudo leer correctamente los registros evaluados con esta configuración.',
					}
				: {
						tone: 'pending',
						title: 'Lectura no satisfactoria',
						text: 'La aplicación no pudo leer correctamente todos los registros evaluados con esta configuración.',
					}
		case 'B2':
			return passed
				? {
						tone: 'confirmed',
						title: 'Operación nueva comprobada',
						text: 'La escritura y relectura de una operación nueva coincidió con el escritor operativo evaluado.',
					}
				: {
						tone: 'pending',
						title: 'Operación nueva no satisfactoria',
						text: 'La escritura o relectura de una operación nueva no coincidió con el escritor operativo evaluado.',
					}
		case 'Q1':
			return passed
				? {
						tone: 'confirmed',
						title: 'Copia actual no legible con la clave anterior',
						text: 'Con la configuración evaluada, la copia actual de los registros no se descifró con la clave anterior.',
					}
				: {
						tone: 'pending',
						title: 'Copia actual legible con la clave anterior',
						text: 'Con la configuración evaluada, al menos un registro actual todavía se descifró con la clave anterior.',
					}
		case 'Q2':
			return passed
				? {
						tone: 'confirmed',
						title: 'Escritura operativa comprobada',
						text: 'Con la configuración evaluada, las escrituras nuevas usan una clave distinta de la anterior y una fuente restringida.',
					}
				: {
						tone: 'pending',
						title: 'Escritura operativa no satisfactoria',
						text: 'Con la configuración evaluada, no se cumplieron todas las condiciones de clave y fuente para las escrituras nuevas.',
					}
		case 'Q3':
			return passed
				? {
						tone: 'confirmed',
						title: 'Acceso de la aplicación de pagos actualizado',
						text: 'Con la configuración evaluada, la aplicación de pagos ya no usa la clave anterior.',
					}
				: {
						tone: 'pending',
						title: 'Acceso de la aplicación de pagos sin cambios',
						text: 'Con la configuración evaluada, la aplicación de pagos todavía usa la clave anterior.',
					}
		case 'C1':
			return passed
				? {
						tone: 'pending',
						title: 'Copia histórica todavía legible',
						text: 'La copia histórica evaluada se descifró con la clave anterior. La prueba se limita a esa copia.',
					}
				: {
						tone: 'confirmed',
						title: 'Copia histórica no legible en la prueba',
						text: 'La copia histórica evaluada no se descifró con la clave anterior en esta prueba.',
					}
		case 'C2':
			return passed
				? {
						tone: 'confirmed',
						title: 'Registro independiente rechazado',
						text: 'El registro independiente evaluado no se descifró con la clave anterior.',
					}
				: {
						tone: 'pending',
						title: 'Registro independiente legible',
						text: 'El registro independiente evaluado se descifró con la clave anterior.',
					}
		case 'C3':
			return passed
				? {
						tone: 'confirmed',
						title: 'Integridad de datos cifrados comprobada',
						text: 'La prueba rechazó la clave incorrecta y el registro alterado evaluados.',
					}
				: {
						tone: 'pending',
						title: 'Integridad de datos cifrados no satisfactoria',
						text: 'La prueba no rechazó la clave incorrecta o el registro alterado evaluados.',
					}
		case 'C4':
			return passed
				? {
						tone: 'confirmed',
						title: 'Cobertura preventiva evaluada',
						text: 'La política preventiva configurada en el estado simulado superó el contraste interno de alcance y excepciones.',
					}
				: {
						tone: 'pending',
						title: 'Cobertura preventiva limitada',
						text: 'La política preventiva registrada en el estado simulado no cubrió todos los casos del contraste interno.',
					}
		case 'C5':
			return passed
				? {
						tone: 'confirmed',
						title: 'Contraste interno de identificador público',
						text: 'Contraste interno de fixtures: el identificador público no coincide con las claves de prueba; este cálculo no demuestra una distinción realizada por el estudiante.',
					}
				: {
						tone: 'pending',
						title: 'Contraste interno de identificador público no concluyente',
						text: 'El contraste interno de fixtures no pudo separar el identificador público de las claves de prueba.',
					}
		default:
			return null
	}
}

export function andinaPayCheckResult(
	checkId: string,
	passed: boolean,
): {
	readonly tone: NotificationTone
	readonly title: string
	readonly text: string
} | null {
	return resultOf(checkId, passed)
}

function legacyTestFact(
	test: AndinaPayTestObservation,
	index: number,
	currentSignature: string,
): NotificationFact | null {
	if (!('checkId' in test)) return null
	const result = resultOf(test.checkId, test.passed)
	if (!result) return null
	const signature = test.state ? andinaPayConfigSignature(test.state) : null
	const fromPreviousConfiguration =
		signature !== null && signature !== currentSignature
	return {
		id: `ap:test:${index}:${test.checkId}`,
		order: ORDER.testResult,
		tone: result.tone,
		title: result.title,
		text: fromPreviousConfiguration
			? `En la configuración anterior: ${result.text}`
			: result.text,
		occurredAt: test.at,
		revision: signature,
		pending: false,
	}
}

/**
 * Guidance and observed facts for AndinaPay, derived only from the persisted
 * case snapshot and the server receipts of this attempt. Orange messages are
 * the current responsibility; green messages are observed facts.
 */
export function andinaPayNotificationFacts(
	snapshot: CaseSnapshot,
	options: { readonly attemptId: string | null; readonly explored?: boolean },
): readonly NotificationFact[] {
	if (!options.attemptId) return []
	const { state, work, noticeRead, persistence } = snapshot
	const diagnosisReceipt = receiptOf(persistence, 'diagnosis')
	const reportReceipt = receiptOf(persistence, 'report')
	const confirmedDiagnosis =
		state.sealedDiagnosis !== null &&
		(!persistence || diagnosisReceipt !== null)
	const confirmedReport =
		state.reportSubmitted && (!persistence || reportReceipt !== null)
	const legacyTechnical = state.artifactSubmitted && !state.reportSubmitted
	const signature = andinaPayConfigSignature(state)
	const facts: NotificationFact[] = []
	const configured = (state.environment.SETTLEMENT_ARCHIVE_TOKEN ?? '').trim()
	const active = state.serviceToken.trim()
	const configuredChanged =
		configured !== '' && configured !== ANDINAPAY_LEAKED_TOKEN
	const applied =
		state.serviceStatus === 'running' &&
		active !== '' &&
		active === configured &&
		active !== ANDINAPAY_LEAKED_TOKEN &&
		andinaPayServiceEnvironmentMatches(state) === true
	const currentObservations = state.observations.filter((observation) =>
		isAndinaPayObservationCurrent(observation, state),
	)

	if (!noticeRead) {
		facts.push({
			id: 'ap:notice',
			order: ORDER.notice,
			tone: 'pending',
			title: 'Aviso de Soporte',
			text: 'Soporte nos reenvió un aviso sobre una posible exposición de datos de clientes. Revisa el mensaje que dejaron en Correo, en el PC Analista.',
			occurredAt: null,
			revision: null,
			pending: true,
		})
		return facts
	}

	facts.push({
		id: 'ap:mail-read',
		order: ORDER.mailRead,
		tone: 'confirmed',
		title: 'Aviso consultado',
		text: 'Veo que ya consultaste el aviso de Soporte. Tenemos un reporte que investigar, pero todavía necesitamos comprobar qué ocurrió.',
		occurredAt: null,
		revision: null,
		pending: false,
	})
	facts.push({
		id: 'ap:resources',
		order: ORDER.resources,
		tone: 'pending',
		title: 'Materiales del caso',
		text: 'En tu equipo tienes los archivos del caso en Visual Studio Code, el Repositorio, las Variables de entorno de los servicios y en Despliegue acceso a los servicios en línea. Revisa los materiales disponibles y utiliza esas herramientas para investigar el aviso; tú decides por dónde comenzar.',
		occurredAt: null,
		revision: null,
		pending: !confirmedDiagnosis,
	})

	if (work.briefingAcknowledged && (options.explored ?? true)) {
		facts.push({
			id: 'ap:initial-explanation',
			order: ORDER.initialExplanation,
			tone: 'pending',
			title: 'Explicación inicial',
			text: 'Cuando tengas una explicación inicial de lo que pudo ocurrir y de los datos afectados, déjala registrada. Puedes apoyarte en lo que encontraste y señalar lo que todavía no puedas demostrar.',
			occurredAt: null,
			revision: null,
			pending: !confirmedDiagnosis,
		})
	}

	if (confirmedDiagnosis) {
		facts.push({
			id: 'ap:diagnosis-received',
			order: ORDER.diagnosisReceived,
			tone: 'confirmed',
			title: 'Explicación registrada',
			text: 'Tu explicación inicial quedó registrada. La revisaremos junto con las pruebas que hagas.',
			occurredAt: diagnosisReceipt?.storedAt ?? null,
			revision: null,
			pending: false,
		})
		facts.push({
			id: 'ap:intervention-requested',
			order: ORDER.interventionRequested,
			tone: 'pending',
			title: 'Intervención',
			text: 'Ahora necesitamos una intervención que atienda el riesgo y conserve las operaciones legítimas. Registra tu decisión y aplica los cambios que consideres necesarios.',
			occurredAt: null,
			revision: null,
			pending: !(configuredChanged && applied),
		})
	}

	if (work.decision.trim()) {
		facts.push({
			id: `ap:intervention:${signature}`,
			order: ORDER.interventionRegistered,
			tone: 'confirmed',
			title: 'Decisión guardada',
			text: 'Tu decisión quedó registrada. La configuración guardada y la aplicación efectiva en el servicio se informan por separado.',
			occurredAt: null,
			revision: signature,
			pending: false,
		})
		facts.push({
			id: `ap:configuration:${signature}`,
			order: ORDER.interventionRegistered + 1,
			tone: 'confirmed',
			title: 'Configuración guardada',
			text: 'La configuración del expediente se guardó. Guardar no equivale a que el servicio en ejecución ya la use.',
			occurredAt: null,
			revision: signature,
			pending: false,
		})
		if (configuredChanged || applied) {
			facts.push({
				id: `ap:applied:${signature}`,
				order: ORDER.interventionRegistered + 2,
				tone: applied ? 'confirmed' : 'pending',
				title: applied
					? 'Configuración aplicada en el servicio'
					: 'Configuración pendiente en el servicio',
				text: applied
					? 'El servicio usa todas las variables guardadas, incluida una credencial distinta de la publicada en el aviso.'
					: 'El servicio en ejecución no coincide todavía con la configuración guardada o no está disponible.',
				occurredAt: null,
				revision: signature,
				pending: !applied,
			})
		}
		facts.push({
			id: `ap:verification:${signature}`,
			order: ORDER.verification,
			tone: 'pending',
			title: 'Comprobaciones',
			text: 'Puedes usar los instrumentos de comprobación y revisar sus resultados. Distingue los obtenidos con la configuración actual de los anteriores a tus cambios.',
			occurredAt: null,
			revision: signature,
			pending: currentObservations.length === 0,
		})
	}

	const observationSignatures = [
		...state.observations.map((observation) => observation.effectiveVersion),
		...work.testHistory.flatMap((test) =>
			'checkId' in test && test.state
				? [andinaPayConfigSignature(test.state)]
				: [],
		),
	]
	const hasCurrentLegacyResult = work.testHistory.some(
		(test) =>
			'checkId' in test &&
			test.state &&
			andinaPayConfigSignature(test.state) === signature,
	)
	const hasStaleResults = observationSignatures.some(
		(tested) => tested !== signature,
	)
	if (hasStaleResults) {
		facts.push({
			id: `ap:configuration-changed:${signature}`,
			order: ORDER.configurationChanged,
			tone: 'pending',
			title: 'Configuración modificada',
			text: 'Cambiaste la configuración después de las comprobaciones anteriores. Aquellos resultados corresponden a la versión previa.',
			occurredAt: null,
			revision: signature,
			pending:
				currentObservations.length === 0 &&
				!hasCurrentLegacyResult &&
				!state.reportSubmitted,
		})
	}

	if (state.observations.length > 0) {
		state.observations.forEach((observation, index) => {
			facts.push(observationFact(observation, index, signature, state))
		})
	} else {
		work.testHistory.forEach((test, index) => {
			const fact = legacyTestFact(test, index, signature)
			if (fact) facts.push(fact)
		})
	}

	const pendingCheckpoint = persistence?.pendingCheckpoint ?? null
	const deliveryPending =
		((pendingCheckpoint === 'technical' || pendingCheckpoint === 'report') &&
			receiptOf(persistence, pendingCheckpoint) === null) ||
		(work.submittedAt !== null &&
			!state.reportSubmitted &&
			receiptOf(persistence, 'technical') === null) ||
		(state.reportSubmitted && !confirmedReport)
	if (deliveryPending) {
		facts.push({
			id: 'ap:confirmation-pending',
			order: ORDER.confirmationPending,
			tone: 'pending',
			title: 'Confirmación pendiente',
			text: 'Todavía no se confirmó la recepción de tu entrega. El caso permanecerá abierto hasta recibir la confirmación.',
			occurredAt: null,
			revision: null,
			pending: true,
		})
	}

	if (legacyTechnical) {
		const technicalReceipt = receiptOf(persistence, 'technical')
		const technicalReceived = !persistence || technicalReceipt !== null
		if (technicalReceived) {
			facts.push({
				id: 'ap:technical-received',
				order: ORDER.technicalReceived,
				tone: 'confirmed',
				title: 'Versión técnica recibida',
				text: 'Recibimos tu versión técnica con la configuración, las pruebas y tu interpretación.',
				occurredAt: technicalReceipt?.storedAt ?? null,
				revision: null,
				pending: false,
			})
			facts.push({
				id: 'ap:report-requested',
				order: ORDER.reportRequested,
				tone: 'pending',
				title: 'Informe final',
				text: 'Para cerrar, necesitamos tu informe: qué demostraste, qué cambió con tu intervención y qué riesgos o dudas permanecen.',
				occurredAt: null,
				revision: null,
				pending: !confirmedReport,
			})
		}
	}

	if (confirmedReport) {
		const finalReceipt = persistence?.finalReceipt ?? null
		facts.push({
			id: 'ap:closure-pending',
			order: ORDER.closurePending,
			tone: 'pending',
			title: 'Cierre pendiente',
			text: 'Tu entrega quedó registrada. Todavía falta confirmar el cierre global de la actividad.',
			occurredAt: reportReceipt?.storedAt ?? null,
			revision: null,
			pending: finalReceipt === null,
		})
		if (finalReceipt) {
			facts.push({
				id: 'ap:complete',
				order: ORDER.complete,
				tone: 'confirmed',
				title: 'Entrega confirmada',
				text: 'Tu trabajo quedó registrado con su explicación, configuración, resultados y ayudas. La valoración académica queda pendiente de revisión docente.',
				occurredAt: reportReceipt?.storedAt ?? null,
				revision: null,
				pending: false,
			})
		}
	}

	return facts
}
