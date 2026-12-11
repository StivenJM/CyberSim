import type {
	AndinaPayState,
	AndinaPayTestObservation,
} from '@cybersim/exercises'
import type { CaseEvidenceReceipt } from '@cybersim/scenario-contract'
import { computeAttemptContentHash } from '@cybersim/scenario-contract'

import type {
	CasePersistence,
	CaseSnapshot,
} from '../andinapay/state/caseProgress'
import type { NotificationFact, NotificationTone } from './types'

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

/** Stable identity of the evaluated technical configuration. */
export function andinaPayConfigSignature(state: AndinaPayState): string {
	const hash = computeAttemptContentHash({
		headRevision: state.headRevision,
		index: state.index,
		staged: state.staged,
		stagedKeys: state.stagedKeys,
		keySource: state.keySource,
		writerKey: state.writerKey,
		appPaymentsKey: state.appPaymentsKey,
		retiredKeys: state.retiredKeys,
		prevention: state.prevention,
	})
	return hash.replace('sha256:', '').slice(0, 8)
}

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
						text: 'La política preventiva configurada superó el contraste de alcance y excepciones.',
					}
				: {
						tone: 'pending',
						title: 'Cobertura preventiva limitada',
						text: 'La política preventiva configurada no cubrió todos los casos del contraste.',
					}
		case 'C5':
			return passed
				? {
						tone: 'confirmed',
						title: 'Identificador público contrastado',
						text: 'El identificador evaluado se distinguió de una clave secreta.',
					}
				: {
						tone: 'pending',
						title: 'Identificador público no contrastado',
						text: 'El contraste no distinguió el identificador evaluado de una clave secreta.',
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

function testFact(
	test: AndinaPayTestObservation,
	index: number,
	currentSignature: string,
): NotificationFact | null {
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
	const signature = andinaPayConfigSignature(state)
	const facts: NotificationFact[] = []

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
			pending: !(work.interventionReady || frozen),
		})
	}

	if ((work.interventionReady || frozen) && work.decision.trim()) {
		facts.push({
			id: `ap:intervention:${signature}`,
			order: ORDER.interventionRegistered,
			tone: 'confirmed',
			title: 'Intervención preparada',
			text: 'Veo que registraste tu decisión y preparaste la configuración. Todavía falta comprobar sus efectos.',
			occurredAt: null,
			revision: signature,
			pending: false,
		})
		facts.push({
			id: `ap:verification:${signature}`,
			order: ORDER.verification,
			tone: 'pending',
			title: 'Comprobaciones',
			text: 'Comprueba qué cambió en la protección de los datos y en el funcionamiento de la aplicación. Conserva tus pruebas y tu interpretación.',
			occurredAt: null,
			revision: signature,
			pending: !frozen,
		})
	}

	const testedSignatures = work.testHistory.flatMap((test) =>
		test.state ? [andinaPayConfigSignature(test.state)] : [],
	)
	const hasStaleResults = testedSignatures.some(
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
			pending: !frozen && !testedSignatures.includes(signature),
		})
	}

	work.testHistory.forEach((test, index) => {
		const fact = testFact(test, index, signature)
		if (fact) facts.push(fact)
	})

	const pendingCheckpoint = persistence?.pendingCheckpoint ?? null
	const deliveryPending =
		((pendingCheckpoint === 'technical' || pendingCheckpoint === 'report') &&
			receiptOf(persistence, pendingCheckpoint) === null) ||
		(work.submittedAt !== null && technicalReceipt === null) ||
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

	if (confirmedTechnical) {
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

	if (confirmedReport) {
		const finalReceipt = persistence?.finalReceipt ?? null
		facts.push({
			id: 'ap:closure-pending',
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
				id: 'ap:complete',
				order: ORDER.complete,
				tone: 'confirmed',
				title: 'Entrega completa',
				text: 'Tu versión técnica y tu informe quedaron registrados. La valoración de tu trabajo queda pendiente de revisión docente.',
				occurredAt: reportReceipt?.storedAt ?? null,
				revision: null,
				pending: false,
			})
		}
	}

	return facts
}
