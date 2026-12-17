import {
	ANDINAPAY_CASE_VERSIONS,
	ANDINAPAY_REVIEW_CONDITIONS,
	type AndinaPayCommand,
	type AndinaPayDeliverableKind,
	type AndinaPayDeliverables,
	selectionNotes,
	selectionText,
} from '@cybersim/exercises'
import type { ActivityNoteType } from '@cybersim/scenario-contract'
import { useState } from 'react'
import { useOptionalActivityRegistry } from '../../activity-registry/ActivityRegistryProvider'
import { useAndinaPayCase } from '../hooks/useAndinaPayCase'
import {
	ANDINAPAY_PHASES,
	latestCurrentReview,
	phaseRequirements,
} from '../state/caseProgress'
import styles from '../styles/AndinaPayPartida.module.css'
import { DeliverableNotesPanel } from './DeliverableNotesPanel'

function reviewStatusLabel(
	status: 'unchecked' | 'met' | 'not_met' | 'incident',
): string {
	if (status === 'met') return 'Cumple'
	if (status === 'not_met') return 'No cumple'
	return 'Sin comprobar'
}

function reviewStatusSymbol(
	status: 'unchecked' | 'met' | 'not_met' | 'incident',
): string {
	if (status === 'met') return '✓'
	if (status === 'not_met') return '✕'
	if (status === 'incident') return '!'
	return '○'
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
			return `Decisión ${work.decision.trim() ? 'registrada' : 'sin registrar'}`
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
	const presentedReportNotes = [
		...selectionNotes(presentedReportSelection),
	].sort((a, b) =>
		a.noteType === b.noteType ? 0 : a.noteType === 'observation' ? -1 : 1,
	)
	const presentedReportLead =
		presentedReportSelection && 'notes' in presentedReportSelection
			? presentedReportSelection.additionalText.trim()
			: ''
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
								<div className={styles.deliverablePreview}>
									<p className={styles.label}>Diagnóstico presentado</p>
									<p className={styles.previewText}>
										{work.deliverables.diagnosis
											? selectionText(work.deliverables.diagnosis)
											: diagnosisText || 'Presentado sin texto.'}
									</p>
								</div>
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
								<div className={styles.deliverablePreview}>
									<p className={styles.label}>Decisión conservada</p>
									<p className={styles.previewText}>
										{work.deliverables.decision
											? selectionText(work.deliverables.decision)
											: work.decision}
									</p>
								</div>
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
							<section aria-label="Resultados de la revisión">
								<h3>Condiciones de la intervención</h3>
								<ul className={styles.reviewConditions}>
									{ANDINAPAY_REVIEW_CONDITIONS.map((definition) => {
										const result = currentReview
											? currentReview.conditions.find(
													(condition) =>
														condition.conditionId === definition.id,
												)
											: undefined
										const status = !currentReview
											? 'unchecked'
											: (result?.status ?? 'incident')
										const statusClass =
											status === 'met'
												? styles.done
												: status === 'not_met'
													? styles.failed
													: styles.pending
										return (
											<li key={definition.id} data-status={status}>
												<span className={statusClass} aria-hidden="true">
													{reviewStatusSymbol(status)}
												</span>
												<div className={styles.reviewConditionText}>
													<strong>{definition.statement}</strong>
													<span
														className={`${styles.reviewConditionStatus} ${statusClass}`}
														data-status={status}
													>
														{reviewStatusLabel(status)}
													</span>
													{currentReview && result?.summary ? (
														<p className={styles.muted}>{result.summary}</p>
													) : null}
												</div>
											</li>
										)
									})}
								</ul>
								{currentReview && currentReview.incidents.length > 0 ? (
									<p role="status" className={styles.notice}>
										No se pudo completar la comprobación por una incidencia del
										verificador. No es un incumplimiento de tu intervención.
									</p>
								) : null}
								{currentReview?.conditions.every(
									(condition) => condition.status === 'met',
								) ? (
									<>
										<p role="status" className={styles.reviewSuccess}>
											<strong>
												Objetivo técnico de la intervención cumplido.
											</strong>
										</p>
										<p className={styles.muted}>
											La entrega se confirma por separado en la actividad
											Entrega.
										</p>
									</>
								) : null}
							</section>
						</div>
					)}
					{selected === 4 && (
						<div className={styles.form}>
							{presented ? (
								<div className={styles.deliverablePreview}>
									<p className={styles.label}>Trabajo presentado</p>
									{presentedReportNotes.length > 0 || presentedReportLead ? (
										<>
											{presentedReportLead ? (
												<p className={styles.previewText}>
													{presentedReportLead}
												</p>
											) : null}
											{presentedReportNotes.length > 0 ? (
												<ul
													className={styles.presentedNotes}
													aria-label="Notas adjuntas al informe final"
												>
													{presentedReportNotes.map((note) => (
														<li key={`${note.noteId}:${note.revision}`}>
															<span
																className={styles.noteTypeChip}
																data-note-type={note.noteType}
															>
																{note.noteType === 'observation'
																	? 'Diagnóstico'
																	: 'Acción'}
															</span>
															<span className={styles.selectedTitle}>
																{note.text}
															</span>
														</li>
													))}
												</ul>
											) : null}
										</>
									) : (
										<p className={styles.previewText}>
											{presentedReportFallback}
										</p>
									)}
								</div>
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
