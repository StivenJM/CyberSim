import {
	type CaseDeliverableKind,
	type CaseNoteSelection,
	caseSelectionText,
} from '@cybersim/exercises'
import type { ActivityNoteType } from '@cybersim/scenario-contract'
import { useRef, useState } from 'react'

import { useOptionalActivityRegistry } from '../../activity-registry/ActivityRegistryProvider'
import { CaseSubmissionError } from '../../andinapay/state/CaseSubmissionClient'
import { DeliverableNotesPanel } from '../../case-partida/components/DeliverableNotesPanel'
import { PresentedDeliverablePreview } from '../../case-partida/components/PresentedDeliverablePreview'
import { ReviewConditionsSection } from '../../case-partida/components/ReviewConditionsSection'
import styles from '../../case-partida/styles/CasePartida.module.css'
import { useTalentoAndinoCase } from '../hooks/useTalentoAndinoCase'
import { currentTalentoAndinoReview } from '../state/caseProgress'
import { TA_PHASES } from '../state/phases'
import {
	buildTaVisibleReview,
	TA_CHECK_FAILED_MESSAGE,
	TA_SERVICE_STOPPED_MESSAGE,
	TA_STALE_INVENTORY_MESSAGE,
	TA_STALE_SERVICE_MESSAGE,
	TA_TECHNICAL_SCOPE_NOTE,
	TA_VISIBLE_REVIEW_CONDITIONS,
} from '../state/reviewView'

const ALLOWED_TYPES: Record<CaseDeliverableKind, readonly ActivityNoteType[]> =
	{
		diagnosis: ['observation'],
		decision: ['action'],
		interpretation: ['observation', 'action'],
		report: ['observation', 'action'],
	}

const INTRO =
	'Reclutamiento encontró archivos que requieren revisión y dejó los nuevos envíos en espera. Investiga qué ocurrió, trata los archivos sospechosos y restablece la recepción de documentos válidos.'

const RESOURCES =
	'En el PC de TalentoAndino puedes leer el aviso en Correo, ver lo que usa un postulante en Portal TalentoAndino, consultar archivos y registros en Administración TalentoAndino, revisar la recepción de documentos en Visual Studio Code y controlar el servicio en Despliegue.'

const DECISION_FOOTER =
	'Puedes revisar la recepción en Visual Studio Code, gestionar los archivos en Administración TalentoAndino y controlar el servicio en Despliegue.'

const DELIVERY_NOTICE =
	'Se guardarán tu diagnóstico, tu decisión, los cambios que usa el servicio, tus comprobaciones y el informe. Después de entregar, podrás consultar tu trabajo.'

const PENDING_DELIVERY_NOTICE =
	'Hay cambios guardados pendientes de aplicar. La entrega conservará los cambios que usa el servicio.'

const DELIVERY_CONFIRMATION_FAILED =
	'No se pudo confirmar la recepción. Puedes reintentar la confirmación.'

function diagnosisTextOf(
	work: ReturnType<typeof useTalentoAndinoCase>['work'],
	state: ReturnType<typeof useTalentoAndinoCase>['state'],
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

export default function TalentoAndinoPartida() {
	const snapshot = useTalentoAndinoCase()
	const { state, work, store } = snapshot
	const [selected, setSelected] = useState(0)
	const [busy, setBusy] = useState(false)
	const [checking, setChecking] = useState(false)
	const busyRef = useRef(false)
	const checkingRef = useRef(false)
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
	const currentReview = currentTalentoAndinoReview(snapshot)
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
	const displayedReview = presented
		? (preservedReview ?? currentReview)
		: currentReview
	const visibleReview = buildTaVisibleReview(
		snapshot,
		presented ? displayedReview : null,
	)
	const reportReceipt = snapshot.persistence
		? snapshot.persistence.receipts.some(
				(receipt) => receipt.checkpoint === 'report',
			)
		: true
	const finalReceipt = Boolean(
		snapshot.persistence?.finalReceipt ?? work.closureReceipt,
	)
	const complete = presented && reportReceipt && finalReceipt

	const activitySummary = (index: number): string => {
		if (index === 0)
			return state.noticeRead ? 'Aviso consultado' : 'Aviso sin consultar'
		if (index === 1) {
			if (presented) return 'Diagnóstico presentado'
			return diagnosisText
				? 'Diagnóstico guardado'
				: 'Sin diagnóstico registrado'
		}
		if (index === 2)
			return work.decision.trim()
				? 'Decisión registrada'
				: 'Decisión sin registrar'
		if (index === 3) {
			if (state.reviews.length === 0 && !presented) return 'Sin comprobar'
			if (visibleReview.stale) return 'Comprobación desactualizada'
			const met = visibleReview.conditions.filter(
				(condition) => condition.status === 'met',
			).length
			return `${met} de ${visibleReview.conditions.length} condiciones cumplen`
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
		store.updateWork(patch)
	}

	const checkReview = async () => {
		if (
			checkingRef.current ||
			checking ||
			busy ||
			presented ||
			legacyFrozenTechnical ||
			serviceStopped ||
			!writable
		)
			return
		checkingRef.current = true
		setChecking(true)
		setError('')
		setMessage('')
		try {
			await store.run({ kind: 'run_intervention_review' })
		} catch {
			setError(TA_CHECK_FAILED_MESSAGE)
		} finally {
			checkingRef.current = false
			setChecking(false)
		}
	}

	const confirmDeliveryReceipt = async (): Promise<boolean> => {
		let receipt: Awaited<
			ReturnType<NonNullable<typeof registry>['confirmDelivery']>
		> | null = null
		try {
			receipt = (await registry?.confirmDelivery()) ?? null
		} catch {
			receipt = null
		}
		if (!receipt) return false
		store.confirmFinalReceipt(receipt)
		return true
	}

	const deliver = async () => {
		if (busyRef.current || busy || presented) return
		const reportText = work.reportDraft.trim()
		if (!reportText) {
			setError('Escribe el informe antes de entregar.')
			return
		}
		busyRef.current = true
		setBusy(true)
		setError('')
		setMessage('')
		try {
			await store.run({ kind: 'submit_report', text: reportText })
		} catch (cause) {
			setError(
				cause instanceof CaseSubmissionError &&
					cause.code.startsWith('DELIVERABLE_')
					? 'No se pudo verificar una nota adjunta. Selecciónala de nuevo o quítala antes de volver a entregar.'
					: 'No se pudo enviar la entrega. Tu trabajo se conserva.',
			)
			busyRef.current = false
			setBusy(false)
			return
		}
		const confirmed = await confirmDeliveryReceipt()
		if (!confirmed) setError(DELIVERY_CONFIRMATION_FAILED)
		busyRef.current = false
		setBusy(false)
	}

	const retryConfirmation = async () => {
		if (busyRef.current || busy) return
		busyRef.current = true
		setBusy(true)
		setError('')
		try {
			const confirmed = await confirmDeliveryReceipt()
			if (!confirmed) setError(DELIVERY_CONFIRMATION_FAILED)
		} finally {
			busyRef.current = false
			setBusy(false)
		}
	}

	const reportSelection =
		work.deliverableDrafts.report ?? work.deliverables.report

	return (
		<main className={styles.page} aria-label="Partida de TalentoAndino">
			<header className={styles.intro}>
				<p className={styles.eyebrow}>TalentoAndino · Respuesta a incidentes</p>
				<h1>TalentoAndino: archivos inesperados</h1>
				<p>
					TalentoAndino es una bolsa de empleo en línea. Las personas que buscan
					trabajo envían su hoja de vida y su fotografía desde el portal, y el
					equipo de Reclutamiento revisa las postulaciones.
				</p>
				<p>{INTRO}</p>
				<details>
					<summary>Recursos del caso</summary>
					<p>{RESOURCES}</p>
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
				{TA_PHASES.map((entry, index) => (
					<button
						key={entry.name}
						type="button"
						className={styles.phaseButton}
						data-state={index === selected ? 'current' : 'idle'}
						aria-current={selected === index ? 'step' : undefined}
						aria-controls="talentoandino-phase-content"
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
					id="talentoandino-phase-content"
					className={styles.phaseContent}
					aria-labelledby="talentoandino-phase-title"
				>
					<p className={styles.eyebrow}>
						Actividad {selected + 1} de {TA_PHASES.length}
					</p>
					<h2 id="talentoandino-phase-title">{TA_PHASES[selected].name}</h2>
					<p className={styles.description}>
						{TA_PHASES[selected].description}
					</p>

					{selected === 1 ? (
						<div className={styles.form}>
							{presented ? (
								<PresentedDeliverablePreview
									label="Diagnóstico presentado"
									selection={work.deliverables.diagnosis}
									fallbackText={diagnosisText}
								/>
							) : (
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
								<>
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
									<p className={styles.meta}>{DECISION_FOOTER}</p>
								</>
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
									{TA_SERVICE_STOPPED_MESSAGE}
								</p>
							) : null}
							{visibleReview.stale === 'service' ? (
								<p role="status" className={styles.notice}>
									{TA_STALE_SERVICE_MESSAGE}
								</p>
							) : null}
							{visibleReview.stale === 'inventory' ? (
								<p role="status" className={styles.notice}>
									{TA_STALE_INVENTORY_MESSAGE}
								</p>
							) : null}
							<ReviewConditionsSection
								definitions={TA_VISIBLE_REVIEW_CONDITIONS}
								review={{
									conditions: visibleReview.conditions,
									incidents: [],
								}}
								successNote={TA_TECHNICAL_SCOPE_NOTE}
							/>
							{visibleReview.automaticObservation ? (
								<p
									role={
										visibleReview.automaticObservation ===
										TA_CHECK_FAILED_MESSAGE
											? 'alert'
											: 'status'
									}
									className={
										visibleReview.automaticObservation ===
										TA_CHECK_FAILED_MESSAGE
											? styles.error
											: styles.notice
									}
								>
									{visibleReview.automaticObservation}
								</p>
							) : null}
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
											<strong>Entrega recibida.</strong> La valoración queda
											pendiente del docente.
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
											La entrega técnica que realizaste se conserva. Puedes
											completar el informe final.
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
									<p className={styles.notice}>{DELIVERY_NOTICE}</p>
									{state.savedRevision ? (
										<p className={styles.notice}>{PENDING_DELIVERY_NOTICE}</p>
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
