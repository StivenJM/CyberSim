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
	reportReview: 20,
	diagnosisReceived: 30,
	responsePending: 31,
	interventionRegistered: 40,
	effectsPending: 41,
	configurationChanged: 45,
	testResult: 50,
	confirmationPending: 58,
	technicalReceived: 60,
	reportPending: 61,
	closurePending: 70,
	complete: 80,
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
): NotificationFact | null {
	const result = resultOf(test.checkId, test.passed)
	if (!result) return null
	const signature = test.state ? andinaPayConfigSignature(test.state) : null
	return {
		id: `ap:test:${index}:${test.checkId}`,
		order: ORDER.testResult,
		tone: result.tone,
		title: result.title,
		text: result.text,
		occurredAt: test.at,
		revision: signature ? `Configuración ${signature}` : null,
		pending: false,
	}
}

/**
 * Orientation and result notifications for AndinaPay, derived only from the
 * persisted case snapshot and the server receipts of this attempt.
 */
export function andinaPayNotificationFacts(
	snapshot: CaseSnapshot,
	options: { readonly attemptId: string | null },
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
	const facts: NotificationFact[] = [
		{
			id: 'ap:notice',
			order: ORDER.notice,
			tone: 'pending',
			title: 'Aviso por revisar',
			text: 'Soporte de AndinaPay te reenvió un aviso sobre una posible exposición de datos. Puedes consultarlo en Correo, en el PC Analista.',
			occurredAt: null,
			revision: null,
			pending: !noticeRead,
		},
	]

	if (noticeRead) {
		facts.push({
			id: 'ap:report-review',
			order: ORDER.reportReview,
			tone: 'pending',
			title: 'Causa y alcance por establecer',
			text: 'El reporte necesita una explicación: qué pudo ocurrir, qué datos están afectados y qué puedes demostrar con los materiales disponibles. Cuando tengas una conclusión inicial, presenta tu diagnóstico en Partida.',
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
			title: 'Diagnóstico recibido',
			text: 'Tu diagnóstico inicial quedó conservado para su evaluación.',
			occurredAt: diagnosisReceipt?.storedAt ?? null,
			revision: null,
			pending: false,
		})
		facts.push({
			id: 'ap:response-pending',
			order: ORDER.responsePending,
			tone: 'pending',
			title: 'Respuesta pendiente',
			text: 'Se necesita una intervención sustentada en tu diagnóstico que atienda el riesgo y conserve las operaciones legítimas. Registra tu decisión en Partida y realiza los cambios que consideres necesarios.',
			occurredAt: null,
			revision: null,
			pending: !(work.interventionReady || state.artifactSubmitted),
		})
	}

	if (
		(work.interventionReady || state.artifactSubmitted) &&
		work.decision.trim()
	) {
		facts.push({
			id: `ap:intervention:${signature}`,
			order: ORDER.interventionRegistered,
			tone: 'confirmed',
			title: 'Intervención registrada',
			text: 'Registraste tu decisión y preparaste la configuración para verificarla. Sus efectos todavía deben comprobarse.',
			occurredAt: null,
			revision: `Configuración ${signature}`,
			pending: false,
		})
		facts.push({
			id: `ap:effects:${signature}`,
			order: ORDER.effectsPending,
			tone: 'pending',
			title: 'Efectos por comprobar',
			text: 'Falta demostrar qué cambió en la protección de los datos y en el funcionamiento de la aplicación. Conserva tus pruebas y su interpretación en Partida.',
			occurredAt: null,
			revision: `Configuración ${signature}`,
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
			text: 'Cambió la configuración después de las comprobaciones anteriores. Esos resultados corresponden al estado previo.',
			occurredAt: null,
			revision: `Configuración ${signature}`,
			pending: !frozen && !testedSignatures.includes(signature),
		})
	}

	work.testHistory.forEach((test, index) => {
		const fact = testFact(test, index)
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
			text: 'Se conservaron la configuración entregada, tus pruebas y su interpretación.',
			occurredAt: technicalReceipt?.storedAt ?? null,
			revision: null,
			pending: false,
		})
		facts.push({
			id: 'ap:report-pending',
			order: ORDER.reportPending,
			tone: 'pending',
			title: 'Informe pendiente',
			text: 'Gerencia necesita conocer qué demostraste, qué cambió con tu intervención y qué riesgos o incertidumbres permanecen. Presenta tu informe en Partida.',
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
			title: 'Informe recibido; cierre pendiente',
			text: 'Tu informe quedó registrado, pero todavía falta confirmar el cierre de la entrega.',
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
				text: 'Tu versión técnica y tu informe quedaron registrados. La valoración de tu trabajo está pendiente de revisión docente.',
				occurredAt: reportReceipt?.storedAt ?? null,
				revision: null,
				pending: false,
			})
		}
	}

	return facts
}
