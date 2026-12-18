import {
	ANDINAPAY_CASE_VERSIONS,
	ANDINAPAY_REVIEW_CONDITIONS,
	type AndinaPayCommand,
	type AndinaPayDeliverableKind,
	type AndinaPayDeliverables,
	selectionText,
} from '@cybersim/exercises'
import type { ActivityNoteType } from '@cybersim/scenario-contract'
import { useState } from 'react'
import { useOptionalActivityRegistry } from '../../activity-registry/ActivityRegistryProvider'
import { DeliverableNotesPanel } from '../../case-partida/components/DeliverableNotesPanel'
import { PresentedDeliverablePreview } from '../../case-partida/components/PresentedDeliverablePreview'
import { ReviewConditionsSection } from '../../case-partida/components/ReviewConditionsSection'
import styles from '../../case-partida/styles/CasePartida.module.css'
import { useAndinaPayCase } from '../hooks/useAndinaPayCase'
import {
	ANDINAPAY_PHASES,
	latestCurrentReview,
	phaseRequirements,
} from '../state/caseProgress'

/**
 * Older persisted reviews keep their stored text for versioned replay. The
 * current view presents the equivalent current wording without rewriting them.
 */
function reviewConditionSummary(result: {
	readonly conditionId: string
	readonly summary: string
}): string {
	if (result.conditionId !== 'saved_configuration') return result.summary
	switch (result.summary) {
		case 'El servicio usa la configuración guardada.':
			return 'El servicio usa todos los valores que guardaste.'
		case 'El servicio usa una configuración distinta de la guardada.':
		case 'El servicio no tiene activa la credencial de la configuración guardada.':
			return 'El servicio todavía no usa todos los valores que guardaste.'
		case 'El servicio no está aplicando la configuración guardada.':
			return 'El servicio está detenido.'
		case 'Reinicia el servicio para registrar las variables que usa.':
			return 'Todavía no se sabe qué valores está usando el servicio.'
		default:
			return result.summary
	}
}

export default function AndinaPayPartida() {
	const snapshot = useAndinaPayCase()
	const { state, work, store } = snapshot
	const [selected, setSelected] = useState(0)
	const [operationBusy, setBusy] = useState(false)
	const [message, setMessage] = useState('')
	const [error, setError] = useState('')
	const registry = useOptionalActivityRegistry()
	const waitingConfirmation = Boolean(
		snapshot.persistence?.pendingCheckpoint &&
			snapshot.persistence.pendingCheckpoint !== 'draft',
	)
	const processing =
		operationBusy ||
		waitingConfirmation ||
		snapshot.persistence?.status === 'initializing' ||
		snapshot.persistence?.activityAttemptId !== registry?.attemptId
	const busy = processing || (registry?.readOnly ?? false)
	const phase = ANDINAPAY_PHASES[selected]
	const presented = state.reportSubmitted
	const requirements = phaseRequirements(snapshot)
	const update = store.updateWork
	const notes = registry?.notes ?? []
	const updateDeliverable = (
		kind: AndinaPayDeliverableKind,
		selection: Parameters<typeof selectionText>[0],
	) => {
		const text = selectionText(selection)
		setError('')
		setMessage('')
		const deliverableDrafts: AndinaPayDeliverables = {
			...work.deliverableDrafts,
			[kind]: selection,
		} as AndinaPayDeliverables
		const patch: {
			deliverableDrafts: typeof work.deliverableDrafts
			diagnosisDraft?: string
			decision?: string
			interpretation?: string
			reportDraft?: string
		} = { deliverableDrafts }
		if (kind === 'diagnosis') patch.diagnosisDraft = text
		if (kind === 'decision') patch.decision = text
		if (kind === 'interpretation') patch.interpretation = text
		if (kind === 'report') patch.reportDraft = text
		update(patch)
	}
	const deliverableAllowedTypes: Record<
		AndinaPayDeliverableKind,
		readonly ActivityNoteType[]
	> = {
		diagnosis: ['observation'],
		decision: ['action'],
		interpretation: ['observation', 'action'],
		report: ['observation', 'action'],
	}
	const perform = async (action: () => Promise<unknown>, success: string) => {
		setBusy(true)
		setError('')
		setMessage('')
		try {
			await action()
			setMessage(success)
		} catch (cause) {
			setError(
				cause instanceof Error
					? cause.message
					: 'No se pudo completar la operación. No se considera un fallo del estudiante.',
			)
		} finally {
			setBusy(false)
		}
	}
	const run = (command: AndinaPayCommand, success: string) =>
		perform(async () => {
			await store.run(command)
		}, success)
	const currentReview = latestCurrentReview(snapshot)
	const reviews = state.reviews ?? []
	const staleReview = reviews.length > 0 && currentReview === null
	const activitySummary = (index: number): string => {
		if (index === 0)
			return snapshot.noticeRead ? 'Aviso consultado' : 'Aviso sin consultar'
		if (index === 1) {
			if (presented) return 'Diagnóstico presentado'
			const diagnosis =
				work.diagnosisDraft.trim() ||
				(work.deliverables.diagnosis
					? selectionText(work.deliverables.diagnosis)
					: '') ||
				(state.sealedDiagnosis ?? '').trim()
			return diagnosis ? 'Diagnóstico guardado' : 'Sin diagnóstico registrado'
		}
		if (index === 2)
			return work.decision.trim()
				? 'Decisión registrada'
				: 'Decisión sin registrar'
		if (index === 3) {
			if (reviews.length === 0) return 'Sin comprobar'
			if (!currentReview) return 'Revisión desactualizada'
			const met = currentReview.conditions.filter(
				(condition) => condition.status === 'met',
			).length
			return `${met} de ${ANDINAPAY_REVIEW_CONDITIONS.length} condiciones cumplen`
		}
		if (presented)
			return snapshot.persistence?.finalReceipt
				? 'Presentado · cierre confirmado'
				: 'Presentado · confirmación de cierre pendiente'
		return 'Trabajo abierto'
	}
	const diagnosisText =
		work.diagnosisDraft.trim() ||
		(work.deliverables.diagnosis
			? selectionText(work.deliverables.diagnosis)
			: '') ||
		(state.sealedDiagnosis ?? '').trim()
	const finalText =
		work.reportDraft.trim() || work.interpretation.trim() || diagnosisText
	const presentedReportSelection = work.deliverables.report
	const presentedReportFallback =
		work.delivery?.report ??
		(presentedReportSelection
			? selectionText(presentedReportSelection)
			: work.reportDraft)
	const complete =
		presented &&
		snapshot.persistence?.status !== 'initializing' &&
		snapshot.persistence?.activityAttemptId === registry?.attemptId &&
		Boolean(snapshot.persistence?.finalReceipt)
	const presentWork = () =>
		perform(async () => {
			await store.run({ kind: 'submit_delivery', text: finalText })
			if (registry) {
				try {
					const receipt = await registry.confirmDelivery()
					if (receipt) store.confirmFinalReceipt(receipt)
				} catch (cause) {
					throw new Error(
						`La entrega quedó recibida por el servidor del caso, pero no se confirmó el cierre global: ${
							cause instanceof Error
								? cause.message
								: 'reintenta la confirmación.'
						}`,
					)
				}
			}
		}, 'Entrega confirmada por el servidor.')
	return (
		<main className={styles.page} aria-label="Partida de AndinaPay">
			<header className={styles.intro}>
				<p className={styles.eyebrow}>AndinaPay · Respuesta a incidentes</p>
				<h1>Un aviso por investigar</h1>
				<p>
					AndinaPay es una fintech quiteña de doce personas que ayuda a pequeños
					comercios a cobrar con tarjeta. Su plataforma almacena los números de
					tarjeta que usan sus clientes; por razones de seguridad esos números
					quedan cifrados al almacenarlos. Soporte ha reenviado un aviso con una
					muestra de datos de clientes que estaban circulando en Internet.
					Todavía no se ha establecido cómo se filtraron esos datos.
				</p>
				<p>
					Te incorporas como analista de respuesta a incidentes. Gerencia
					necesita una investigación, una intervención y una explicación de tus
					conclusiones. Explica qué problema identificaste, qué cambió con tu
					intervención, qué resultados respaldan tu conclusión y qué riesgos o
					asuntos quedan pendientes. También puedes declarar lo que todavía no
					pudiste determinar.
				</p>
				<details>
					<summary>Recursos del caso</summary>
					<p>
						En el PC Analista dispones de Correo (aviso inicial), Visual Studio
						Code (materiales de solo lectura; no puedes editar código),
						Repositorio, Variables de entorno y Despliegue (iniciar, detener y
						reiniciar el servicio API de AndinaPay). Puedes anotar seleccionando
						un elemento; las notas son opcionales.
					</p>
				</details>
			</header>
			<div className={styles.overview}>
				<div>
					<h2>Actividades del expediente</h2>
					<p aria-live="polite">
						{complete
							? 'Entrega presentada y cierre confirmado · Valoración docente pendiente'
							: presented
								? 'Entrega presentada · Confirmación de cierre pendiente'
								: 'Trabajo abierto · Puedes navegar y volver a cualquier actividad'}
					</p>
				</div>
			</div>
			{snapshot.persistence &&
			(snapshot.persistence.status === 'offline' ||
				snapshot.persistence.status === 'error') ? (
				<section
					className={styles.notice}
					aria-label="Estado de la sincronización"
					aria-live="polite"
				>
					<strong>
						{snapshot.persistence.status === 'offline'
							? 'Sin conexión; tu trabajo se conserva y se reintentará la sincronización'
							: 'No se pudo sincronizar; el trabajo local se conserva'}
					</strong>
					<p>
						{snapshot.persistence.message ??
							'No se muestra ninguna recepción como confirmada mientras falte persistencia.'}
					</p>
				</section>
			) : null}
			<nav aria-label="Actividades de AndinaPay" className={styles.phases}>
				{ANDINAPAY_PHASES.map((entry, index) => (
					<button
						key={entry.name}
						type="button"
						className={styles.phaseButton}
						data-state={index === selected ? 'current' : 'idle'}
						aria-current={index === selected ? 'step' : undefined}
						aria-controls="andinapay-phase-content"
						onClick={() => {
							setSelected(index)
							setMessage('')
							setError('')
						}}
					>
						<span className={styles.phaseDot}>{index + 1}</span>
						<span>
							{entry.name}
							<small>{activitySummary(index)}</small>
						</span>
					</button>
				))}
			</nav>
			<div className={styles.layout}>
				<section
					id="andinapay-phase-content"
					className={styles.phaseContent}
					aria-labelledby="andinapay-phase-title"
				>
					<p className={styles.eyebrow}>
						Actividad {selected + 1} de {ANDINAPAY_PHASES.length}
					</p>
					<h2 id="andinapay-phase-title">{phase.name}</h2>
					{selected !== 3 ? (
						<p className={styles.description}>{phase.description}</p>
					) : null}
					{selected === 4 ? (
						<p role="note" className={styles.warning}>
							<strong>Aviso:</strong> una vez entregado el trabajo, no podrás
							editar el diagnóstico, la intervención ni el informe final.
						</p>
					) : null}
					{selected < 3 ? (
						<>
							<p className={styles.product}>
								<strong>Qué queda registrado</strong>
								{phase.product}
							</p>
							<ul
								className={styles.requirements}
								aria-label="Lo que llevas registrado"
							>
								{requirements[selected].map(([label, present]) => (
									<li key={label}>
										<span
											className={present ? styles.done : styles.pending}
											aria-hidden="true"
										>
											{present ? '•' : '○'}
										</span>
										<span>
											{label}
											<small>{present ? 'Sí' : 'No'}</small>
										</span>
									</li>
								))}
							</ul>
						</>
					) : null}
					{selected === 0 && (
						<div className={styles.form}>
							<p className={styles.muted}>
								El aviso inicial está en Correo. Puedes volver aquí en cualquier
								momento.
							</p>
						</div>
					)}
					{selected === 1 && (
						<div className={styles.form}>
							{presented ? (
								<PresentedDeliverablePreview
									label="Diagnóstico presentado"
									selection={work.deliverables.diagnosis}
									fallbackText={diagnosisText}
								/>
							) : (
								<div>
									<DeliverableNotesPanel
										kind="diagnosis"
										allowedTypes={deliverableAllowedTypes.diagnosis}
										notes={notes}
										selection={work.deliverableDrafts.diagnosis}
										initialText={diagnosisText}
										onChange={(selection) =>
											updateDeliverable('diagnosis', selection)
										}
										disabled={busy}
									/>
									<p className={styles.muted}>
										El diagnóstico se conserva mientras trabajas y puedes
										cambiarlo hasta presentar el trabajo.
									</p>
								</div>
							)}
						</div>
					)}{' '}
					{selected === 2 && (
						<div className={styles.form}>
							{presented ? (
								<PresentedDeliverablePreview
									label="Decisión conservada"
									selection={work.deliverables.decision}
									fallbackText={work.decision}
								/>
							) : (
								<DeliverableNotesPanel
									kind="decision"
									allowedTypes={deliverableAllowedTypes.decision}
									notes={notes}
									selection={work.deliverableDrafts.decision}
									initialText={work.decision}
									onChange={(selection) =>
										updateDeliverable('decision', selection)
									}
									disabled={busy || presented}
								/>
							)}
						</div>
					)}
					{selected === 3 && (
						<div className={styles.form}>
							<p>
								Comprueba si tu intervención cumple los requisitos del ejercicio
								y si el servicio sigue funcionando.
							</p>
							<button
								type="button"
								disabled={busy || presented}
								onClick={() =>
									run(
										{ kind: 'run_intervention_review' },
										'Revisión realizada.',
									)
								}
							>
								Comprobar intervención
							</button>
							{staleReview ? (
								<p role="status" className={styles.notice}>
									{presented
										? 'Las comprobaciones anteriores quedaron guardadas con tu entrega.'
										: reviews.at(-1)?.verifierVersion ===
												ANDINAPAY_CASE_VERSIONS.review
											? 'Has realizado cambios; vuelve a comprobar tu intervención.'
											: 'Las condiciones de la revisión cambiaron. Vuelve a comprobar tu intervención.'}
								</p>
							) : null}
							<ReviewConditionsSection
								definitions={ANDINAPAY_REVIEW_CONDITIONS}
								review={currentReview}
								summaryFor={reviewConditionSummary}
								incidentNotice="No se pudo completar la comprobación por una incidencia del verificador. No es un incumplimiento de tu intervención."
								successNote="La entrega se confirma por separado en la actividad Entrega."
							/>
						</div>
					)}
					{selected === 4 && (
						<div className={styles.form}>
							{presented ? (
								<PresentedDeliverablePreview
									label="Trabajo presentado"
									selection={presentedReportSelection}
									fallbackText={presentedReportFallback}
									notesAriaLabel="Notas adjuntas al informe final"
								/>
							) : (
								<>
									<DeliverableNotesPanel
										kind="report"
										allowedTypes={deliverableAllowedTypes.report}
										notes={notes}
										selection={work.deliverableDrafts.report}
										initialText={work.reportDraft}
										onChange={(selection) =>
											updateDeliverable('report', selection)
										}
										disabled={busy || presented}
										showLead={false}
									/>
									<button
										type="button"
										className={styles.deliverButton}
										disabled={busy || !finalText.trim()}
										onClick={() => void presentWork()}
									>
										Entregar
									</button>
								</>
							)}
							{presented && !complete && (
								<div className={styles.actions}>
									<p>
										La entrega está confirmada por el expediente del caso. El
										cierre global de la actividad aún necesita confirmación del
										servidor.
									</p>
									<button
										type="button"
										disabled={operationBusy}
										onClick={() =>
											perform(async () => {
												const receipt = await registry?.confirmDelivery()
												if (!receipt)
													throw new Error(
														'No se confirmó el cierre global. Revisa conexión y reintenta; el trabajo presentado permanece conservado.',
													)
												store.confirmFinalReceipt(receipt)
											}, 'Cierre global confirmado por el servidor.')
										}
									>
										Reintentar confirmación de cierre
									</button>
								</div>
							)}
						</div>
					)}
					<div aria-live="polite" className={styles.feedback}>
						{processing ? 'Procesando…' : message}
					</div>
					{error && (
						<p role="alert" className={styles.error}>
							{error}
						</p>
					)}
				</section>
			</div>
		</main>
	)
}
