import {
	type BibliotecaVivaCaseWork,
	BV_REVIEW_CONDITIONS,
	type CaseDeliverableKind,
	type CaseNoteSelection,
	caseSelectionText,
} from '@cybersim/exercises'
import type { ActivityNoteType } from '@cybersim/scenario-contract'
import { useState } from 'react'

import { useOptionalActivityRegistry } from '../../activity-registry/ActivityRegistryProvider'
import { DeliverableNotesPanel } from '../../case-partida/components/DeliverableNotesPanel'
import { PresentedDeliverablePreview } from '../../case-partida/components/PresentedDeliverablePreview'
import { ReviewConditionsSection } from '../../case-partida/components/ReviewConditionsSection'
import styles from '../../case-partida/styles/CasePartida.module.css'
import { useBibliotecaVivaCase } from '../hooks/useBibliotecaVivaCase'
import { useBibliotecaVivaSeeds } from '../hooks/useBibliotecaVivaSeeds'
import { currentBibliotecaVivaReview } from '../state/caseProgress'
import { BIBLIOTECAVIVA_PHASES } from '../state/phases'

const ALLOWED_TYPES: Record<CaseDeliverableKind, readonly ActivityNoteType[]> =
	{
		diagnosis: ['observation'],
		decision: ['action'],
		interpretation: ['observation', 'action'],
		report: ['observation', 'action'],
	}

function diagnosisTextOf(
	work: BibliotecaVivaCaseWork,
	state: ReturnType<typeof useBibliotecaVivaCase>['state'],
): string {
	return (
		work.diagnosisDraft.trim() ||
		(work.deliverableDrafts.diagnosis
			? caseSelectionText(work.deliverableDrafts.diagnosis).trim()
			: '') ||
		(work.deliverables.diagnosis
			? caseSelectionText(work.deliverables.diagnosis).trim()
			: '') ||
		(state.sealedDiagnosis ?? '').trim()
	)
}

/**
 * Older persisted reviews keep their stored text for versioned replay. The
 * current view presents the equivalent current wording without rewriting them.
 */
function reviewConditionSummary(result: {
	readonly conditionId: string
	readonly summary: string
}): string {
	if (result.conditionId !== 'saved_version') return result.summary
	if (result.summary === 'El portal usa la versión guardada.') {
		return 'El portal usa los cambios guardados.'
	}
	return result.summary
}

export default function BibliotecaVivaPartida() {
	const snapshot = useBibliotecaVivaCase()
	const { state, work, store } = snapshot
	useBibliotecaVivaSeeds()
	const [selected, setSelected] = useState(0)
	const [busy, setBusy] = useState(false)
	const [checking, setChecking] = useState(false)
	const [error, setError] = useState('')
	const [message, setMessage] = useState('')
	const registry = useOptionalActivityRegistry()
	const notes = registry?.notes ?? []
	const writable = registry ? registry.canWrite : true
	const presented = state.reportSubmitted
	const serviceStopped = state.serviceStatus === 'stopped'
	const legacyFrozenTechnical =
		state.artifactSubmitted && !state.reportSubmitted && work.closure === null
	const openForEditing = !presented && !state.artifactSubmitted && writable
	const diagnosisText = diagnosisTextOf(work, state)
	const currentReview = currentBibliotecaVivaReview(snapshot)
	const closure = work.closure
	const preservedReview =
		closure?.reviews
			.slice()
			.reverse()
			.find(
				(review) => review.appliedRevisionId === closure.appliedRevision.id,
			) ??
		closure?.reviews.at(-1) ??
		null
	const activeReview = presented
		? (preservedReview ?? currentReview)
		: currentReview
	const staleReview =
		!presented && !serviceStopped && state.reviews.length > 0 && !currentReview
	const reportReceipt = snapshot.persistence
		? snapshot.persistence.receipts.some(
				(receipt) => receipt.checkpoint === 'report',
			)
		: true
	const finalReceipt = Boolean(snapshot.persistence?.finalReceipt)
	const complete = presented && reportReceipt && finalReceipt

	const activitySummary = (index: number): string => {
		if (index === 0)
			return state.noticeRead ? 'Aviso consultado' : 'Aviso sin consultar'
		if (index === 1)
			return presented
				? 'Diagnóstico presentado'
				: diagnosisText
					? 'Diagnóstico guardado'
					: 'Sin diagnóstico registrado'
		if (index === 2)
			return work.decision.trim()
				? 'Decisión registrada'
				: 'Decisión sin registrar'
		if (index === 3) {
			if (serviceStopped && !presented) return 'Servicio web detenido'
			if (!activeReview)
				return staleReview ? 'Comprobación desactualizada' : 'Sin comprobar'
			if (
				activeReview.conditions.some(
					(condition) => condition.status === 'incident',
				)
			)
				return 'Comprobación incompleta'
			const met = activeReview.conditions.filter(
				(condition) => condition.status === 'met',
			).length
			return `${met} de 3 condiciones cumplen`
		}
		if (complete) return 'Entrega recibida'
		if (presented) return 'Confirmación pendiente'
		return 'Trabajo abierto'
	}

	const updateDeliverable = (
		kind: CaseDeliverableKind,
		selection: CaseNoteSelection | null,
	) => {
		setError('')
		setMessage('')
		const text = caseSelectionText(selection)
		const deliverableDrafts = {
			...work.deliverableDrafts,
			[kind]: selection,
		}
		const patch: {
			deliverableDrafts: BibliotecaVivaCaseWork['deliverableDrafts']
			diagnosisDraft?: string
			decision?: string
			interpretation?: string
			reportDraft?: string
		} = { deliverableDrafts }
		if (kind === 'diagnosis') patch.diagnosisDraft = text
		if (kind === 'decision') patch.decision = text
		if (kind === 'interpretation') patch.interpretation = text
		if (kind === 'report') patch.reportDraft = text
		store.updateWork(patch)
	}

	const checkReview = async () => {
		if (checking || busy || presented || legacyFrozenTechnical) return
		setChecking(true)
		setError('')
		setMessage('')
		try {
			await store.run({ kind: 'run_intervention_review' })
			setMessage('Revisión realizada.')
		} catch (cause) {
			setError(
				cause instanceof Error
					? cause.message
					: 'No se pudo completar la comprobación.',
			)
		} finally {
			setChecking(false)
		}
	}

	const deliver = async () => {
		if (busy || presented) return
		const reportText = work.reportDraft.trim()
		if (!reportText) {
			setError('Escribe el informe antes de entregar.')
			return
		}
		setBusy(true)
		setError('')
		setMessage('')
		try {
			await store.run({ kind: 'submit_report', text: reportText })
			let receipt: Awaited<
				ReturnType<NonNullable<typeof registry>['confirmDelivery']>
			> | null = null
			try {
				receipt = (await registry?.confirmDelivery()) ?? null
			} catch {
				receipt = null
			}
			if (receipt) store.confirmFinalReceipt(receipt)
		} catch {
			setError('No se pudo enviar la entrega. Tu trabajo se conserva.')
		} finally {
			setBusy(false)
		}
	}

	const retryConfirmation = async () => {
		if (busy) return
		setBusy(true)
		setError('')
		try {
			let receipt: Awaited<
				ReturnType<NonNullable<typeof registry>['confirmDelivery']>
			> | null = null
			try {
				receipt = (await registry?.confirmDelivery()) ?? null
			} catch {
				receipt = null
			}
			if (receipt) store.confirmFinalReceipt(receipt)
		} finally {
			setBusy(false)
		}
	}

	const reportSelection =
		work.deliverableDrafts.report ?? work.deliverables.report

	return (
		<main className={styles.page} aria-label="Partida de BibliotecaViva">
			<header className={styles.intro}>
				<p className={styles.eyebrow}>
					BibliotecaViva · Respuesta a incidentes
				</p>
				<h1>BibliotecaViva</h1>
				<p>
					BibliotecaViva es la plataforma de préstamos de una biblioteca
					universitaria. Los estudiantes la usan para consultar qué libros han
					pedido prestados y revisar su historial.
				</p>
				<p>
					Una estudiante informó que el buscador de su historial mostró también
					préstamos de otras personas.
				</p>
				<p>
					Formas parte del equipo técnico de la biblioteca. Investiga lo
					ocurrido, decide qué cambiar y comprueba si el historial funciona como
					debería. En el informe, explica qué pudiste comprobar y qué quedó
					pendiente.
				</p>
				<details>
					<summary>Recursos del caso</summary>
					<p>
						En el PC de BibliotecaViva encontrarás Correo con el aviso,
						BibliotecaViva con el buscador y el Registro de consultas, Visual
						Studio Code con el proyecto y Despliegue con el servicio web. Solo
						puedes editar la consulta del historial. Las notas son opcionales.
					</p>
				</details>
			</header>

			<div className={styles.overview}>
				<div>
					<h2>Actividades del expediente</h2>
					<p aria-live="polite">
						{complete
							? 'Entrega recibida.'
							: presented
								? 'Confirmación pendiente'
								: 'Trabajo abierto · Puedes volver a cualquier actividad.'}
					</p>
				</div>
			</div>

			{snapshot.storageError ? (
				<section
					className={styles.notice}
					aria-label="Estado del guardado local"
				>
					<p>{snapshot.storageError}</p>
				</section>
			) : null}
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
							? 'Sin conexión. Tu trabajo se conserva en este equipo.'
							: 'No se pudo sincronizar tu trabajo. Revisa la conexión y vuelve a intentarlo.'}
					</strong>
				</section>
			) : null}
			{registry?.readOnly ? (
				<section className={styles.notice} aria-label="Estado de la sesión">
					<p>Este intento está en solo lectura.</p>
				</section>
			) : null}

			<nav aria-label="Actividades del expediente" className={styles.phases}>
				{BIBLIOTECAVIVA_PHASES.map((entry, index) => (
					<button
						key={entry.name}
						type="button"
						className={styles.phaseButton}
						data-state={index === selected ? 'current' : 'idle'}
						aria-current={selected === index ? 'step' : undefined}
						aria-controls="bibliotecaviva-phase-content"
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
					id="bibliotecaviva-phase-content"
					className={styles.phaseContent}
					aria-labelledby="bibliotecaviva-phase-title"
				>
					<p className={styles.eyebrow}>
						Actividad {selected + 1} de {BIBLIOTECAVIVA_PHASES.length}
					</p>
					<h2 id="bibliotecaviva-phase-title">
						{BIBLIOTECAVIVA_PHASES[selected].name}
					</h2>
					<p className={styles.description}>
						{BIBLIOTECAVIVA_PHASES[selected].description}
					</p>
					{selected === 4 ? (
						<p role="note" className={styles.warning}>
							<strong>Aviso:</strong> una vez entregado el trabajo, no podrás
							editar el diagnóstico, la intervención ni el informe final.
						</p>
					) : null}

					{selected === 0 ? (
						<div className={styles.form}>
							<p className={styles.muted}>
								El aviso inicial está en Correo. Puedes volver aquí en cualquier
								momento.
							</p>
						</div>
					) : null}

					{selected === 1 ? (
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
										allowedTypes={ALLOWED_TYPES.diagnosis}
										notes={notes}
										selection={
											work.deliverableDrafts.diagnosis ??
											work.deliverables.diagnosis
										}
										initialText={diagnosisText}
										onChange={(selection) =>
											updateDeliverable('diagnosis', selection)
										}
										disabled={busy || !openForEditing}
									/>
									<p className={styles.muted}>
										El diagnóstico se conserva mientras trabajas y puedes
										cambiarlo hasta presentar el trabajo.
									</p>
								</div>
							)}
						</div>
					) : null}

					{selected === 2 ? (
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
									allowedTypes={ALLOWED_TYPES.decision}
									notes={notes}
									selection={
										work.deliverableDrafts.decision ??
										work.deliverables.decision
									}
									initialText={work.decision}
									onChange={(selection) =>
										updateDeliverable('decision', selection)
									}
									disabled={busy || !openForEditing}
								/>
							)}
						</div>
					) : null}

					{selected === 3 ? (
						<div className={styles.form}>
							<button
								type="button"
								disabled={
									busy ||
									checking ||
									presented ||
									legacyFrozenTechnical ||
									serviceStopped ||
									!writable
								}
								onClick={() => void checkReview()}
							>
								{checking ? 'Comprobando…' : 'Comprobar intervención'}
							</button>
							{serviceStopped && !presented ? (
								<p role="status" className={styles.notice}>
									El servicio web está detenido. La comprobación no está
									disponible.
								</p>
							) : null}
							{staleReview ? (
								<p role="status" className={styles.notice}>
									Hay cambios desde la última comprobación. Vuelve a comprobar
									la intervención
								</p>
							) : null}
							<ReviewConditionsSection
								definitions={BV_REVIEW_CONDITIONS}
								review={activeReview}
								summaryFor={reviewConditionSummary}
								emptyHint={
									!presented &&
									!legacyFrozenTechnical &&
									!serviceStopped &&
									!staleReview &&
									!activeReview
										? 'Pulsa Comprobar intervención para revisar el estado actual.'
										: undefined
								}
							/>
						</div>
					) : null}

					{selected === 4 ? (
						<div className={styles.form}>
							{presented ? (
								<>
									<PresentedDeliverablePreview
										label="Trabajo presentado"
										selection={work.deliverables.report}
										fallbackText={closure?.report ?? work.reportDraft}
										notesAriaLabel="Notas adjuntas al informe final"
									/>
									{complete ? (
										<p role="status" className={styles.reviewSuccess}>
											<strong>Entrega recibida.</strong>
										</p>
									) : (
										<div className={styles.actions}>
											<p className={styles.notice}>
												Tu informe está guardado. Falta confirmar la recepción.
											</p>
											<button
												type="button"
												disabled={busy}
												onClick={() => void retryConfirmation()}
											>
												Reintentar confirmación
											</button>
										</div>
									)}
								</>
							) : (
								<>
									{legacyFrozenTechnical ? (
										<p className={styles.notice}>
											La entrega que realizaste se conserva. Puedes completar el
											informe final.
										</p>
									) : null}
									<DeliverableNotesPanel
										kind="report"
										allowedTypes={ALLOWED_TYPES.report}
										notes={notes}
										selection={reportSelection}
										initialText={work.reportDraft}
										onChange={(selection) =>
											updateDeliverable('report', selection)
										}
										disabled={busy || !writable}
										showLead={false}
									/>
									<p className={styles.notice}>
										Se guardarán tu diagnóstico, tu decisión, los cambios
										guardados, tus búsquedas y el informe. Después de entregar,
										el trabajo será de solo lectura.
									</p>
									{serviceStopped ? (
										<p className={styles.notice}>
											El servicio web está detenido.
										</p>
									) : null}
									{state.savedRevision ? (
										<p className={styles.notice}>
											Tu último cambio está guardado. La entrega conservará los
											cambios que usa el portal.
										</p>
									) : null}
									<button
										type="button"
										className={styles.deliverButton}
										disabled={busy || !writable}
										onClick={() => void deliver()}
									>
										{busy ? 'Enviando entrega…' : 'Entregar'}
									</button>
								</>
							)}
						</div>
					) : null}

					<div aria-live="polite" className={styles.feedback}>
						{busy && selected !== 4 ? 'Procesando…' : message}
					</div>
					{error ? (
						<p role="alert" className={styles.error}>
							{error}
						</p>
					) : null}
				</section>
			</div>
		</main>
	)
}
