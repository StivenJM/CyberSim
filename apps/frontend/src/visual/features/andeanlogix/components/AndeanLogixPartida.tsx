import {
	AL_REVIEW_CONDITIONS,
	type CaseDeliverableKind,
	type CaseNoteSelection,
	caseSelectionText,
} from '@cybersim/exercises'
import type { ActivityNoteType } from '@cybersim/scenario-contract'
import { useRef, useState } from 'react'
import { useNavigate } from 'react-router'

import { useOptionalActivityRegistry } from '../../activity-registry/ActivityRegistryProvider'
import { DeliverableNotesPanel } from '../../case-partida/components/DeliverableNotesPanel'
import { ReviewConditionsSection } from '../../case-partida/components/ReviewConditionsSection'
import styles from '../../case-partida/styles/CasePartida.module.css'
import { alVersionLabel } from '../engine'
import { useAndeanLogixCase } from '../hooks/useAndeanLogixCase'
import { currentAndeanLogixReview } from '../state/caseProgress'
import { ANDEANLOGIX_PHASES } from '../state/phases'
import { requestAlLaunch, requestAlWindow } from '../windowRequests'

const ALLOWED_TYPES: Record<CaseDeliverableKind, readonly ActivityNoteType[]> =
	{
		diagnosis: ['observation'],
		decision: ['action'],
		interpretation: ['observation', 'action'],
		report: ['observation', 'action'],
	}

const INTRO =
	'AndeanLogix usa un panel interno para gestionar envíos y un portal público para seguirlos. Soporte encontró dos envíos cancelados que Operaciones no reconoce. Te encargaron investigar qué ocurrió y conservar el trabajo legítimo del servicio.'

const RESOURCES =
	'En el PC de AndeanLogix encontrarás Correo, el portal con el seguimiento, el panel y la configuración del servicio, y Visual Studio Code con el proyecto. El Inspector permite revisar operaciones simuladas. Las notas son opcionales.'

const DECISION_FOOTER =
	'Puedes guardar y aplicar el cambio en Configuración del servicio, dentro del portal.'

const DELIVERY_NOTICE =
	'Se guardarán tu diagnóstico, tu decisión, la versión en uso, tus comprobaciones y el informe. Después de entregar, el trabajo será de solo lectura.'

function diagnosisTextOf(
	work: ReturnType<typeof useAndeanLogixCase>['work'],
	state: ReturnType<typeof useAndeanLogixCase>['state'],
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

export default function AndeanLogixPartida() {
	const snapshot = useAndeanLogixCase()
	const { state, work, store } = snapshot
	const [selected, setSelected] = useState(0)
	const [busy, setBusy] = useState(false)
	const [checking, setChecking] = useState(false)
	const busyRef = useRef(false)
	const checkingRef = useRef(false)
	const [error, setError] = useState('')
	const [message, setMessage] = useState('')
	const registry = useOptionalActivityRegistry()
	const navigate = useNavigate()
	const notes = registry?.notes ?? []
	const writable = registry ? registry.canWrite : true
	const presented = state.reportSubmitted
	const legacyFrozenTechnical =
		state.artifactSubmitted && !state.reportSubmitted && work.closure === null
	const openForEditing = !presented && !state.artifactSubmitted && writable
	const diagnosisText = diagnosisTextOf(work, state)
	const currentReview = currentAndeanLogixReview(snapshot)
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
	const staleReview = !presented && state.reviews.length > 0 && !currentReview
	const reportReceipt = snapshot.persistence
		? snapshot.persistence.receipts.some(
				(receipt) => receipt.checkpoint === 'report',
			)
		: true
	const finalReceipt = Boolean(snapshot.persistence?.finalReceipt)
	const complete = presented && reportReceipt && finalReceipt
	const portalVersion = alVersionLabel(state.appliedRevision)

	const activitySummary = (index: number): string => {
		if (index === 0)
			return state.noticeRead ? 'Aviso consultado' : 'Aviso sin consultar'
		if (index === 1)
			return diagnosisText
				? 'Diagnóstico guardado'
				: 'Sin diagnóstico registrado'
		if (index === 2)
			return work.decision.trim()
				? 'Decisión registrada'
				: 'Decisión sin registrar'
		if (index === 3) {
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
			return `${met} de ${AL_REVIEW_CONDITIONS.length} condiciones cumplen`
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
			deliverableDrafts: ReturnType<
				typeof useAndeanLogixCase
			>['work']['deliverableDrafts']
			diagnosisDraft?: string
			decision?: string
			reportDraft?: string
		} = { deliverableDrafts }
		if (kind === 'diagnosis') patch.diagnosisDraft = text
		if (kind === 'decision') patch.decision = text
		if (kind === 'report') patch.reportDraft = text
		store.updateWork(patch)
	}

	const openMail = () => {
		store.updateWork({ briefingAcknowledged: true })
		requestAlWindow({ window: 'andeanlogixCorreo' })
		requestAlLaunch()
		navigate('/')
	}

	const checkReview = async () => {
		if (
			checkingRef.current ||
			checking ||
			busy ||
			presented ||
			legacyFrozenTechnical ||
			!writable
		)
			return
		checkingRef.current = true
		setChecking(true)
		setError('')
		setMessage('')
		try {
			await store.run({ kind: 'run_intervention_review' })
		} catch (cause) {
			setError(
				cause instanceof Error
					? cause.message
					: 'No se pudo completar la comprobación.',
			)
		} finally {
			checkingRef.current = false
			setChecking(false)
		}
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
			busyRef.current = false
			setBusy(false)
		}
	}

	const retryConfirmation = async () => {
		if (busyRef.current || busy) return
		busyRef.current = true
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
			busyRef.current = false
			setBusy(false)
		}
	}

	const reportSelection =
		work.deliverableDrafts.report ?? work.deliverables.report

	return (
		<main className={styles.page} aria-label="Partida de AndeanLogix">
			<header className={styles.intro}>
				<p className={styles.eyebrow}>AndeanLogix · Respuesta a incidentes</p>
				<h1>AndeanLogix</h1>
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
				{ANDEANLOGIX_PHASES.map((entry, index) => (
					<button
						key={entry.name}
						type="button"
						className={styles.phaseButton}
						data-state={index === selected ? 'current' : 'idle'}
						aria-current={selected === index ? 'step' : undefined}
						aria-controls="andeanlogix-phase-content"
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
					id="andeanlogix-phase-content"
					className={styles.phaseContent}
					aria-labelledby="andeanlogix-phase-title"
				>
					<p className={styles.eyebrow}>
						Actividad {selected + 1} de {ANDEANLOGIX_PHASES.length}
					</p>
					<h2 id="andeanlogix-phase-title">
						{ANDEANLOGIX_PHASES[selected].name}
					</h2>
					<p className={styles.description}>
						{ANDEANLOGIX_PHASES[selected].description}
					</p>

					{selected === 0 ? (
						<div className={styles.form}>
							<button type="button" onClick={openMail}>
								Abrir Correo
							</button>
						</div>
					) : null}

					{selected === 1 ? (
						<div className={styles.form}>
							<DeliverableNotesPanel
								kind="diagnosis"
								variant="simplified"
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
						</div>
					) : null}

					{selected === 2 ? (
						<div className={styles.form}>
							<DeliverableNotesPanel
								kind="decision"
								variant="simplified"
								allowedTypes={ALLOWED_TYPES.decision}
								notes={notes}
								selection={
									work.deliverableDrafts.decision ?? work.deliverables.decision
								}
								initialText={work.decision}
								onChange={(selection) =>
									updateDeliverable('decision', selection)
								}
								disabled={busy || !openForEditing}
							/>
							<p className={styles.meta}>{DECISION_FOOTER}</p>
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
									!writable
								}
								onClick={() => void checkReview()}
							>
								{checking ? 'Comprobando…' : 'Comprobar intervención'}
							</button>
							{staleReview ? (
								<p role="status" className={styles.notice}>
									La versión cambió. Vuelve a comprobar la intervención.
								</p>
							) : null}
							<ReviewConditionsSection
								definitions={AL_REVIEW_CONDITIONS}
								review={activeReview}
							/>
						</div>
					) : null}

					{selected === 4 ? (
						<div className={styles.form}>
							{presented ? (
								<>
									<div className={styles.deliverablePreview}>
										<p className={styles.label}>Informe final</p>
										<p className={styles.previewText}>
											{closure?.report ?? work.reportDraft}
										</p>
									</div>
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
											La versión que entregaste se conserva. Puedes completar el
											informe final.
										</p>
									) : null}
									<DeliverableNotesPanel
										kind="report"
										variant="simplified"
										allowedTypes={ALLOWED_TYPES.report}
										notes={notes}
										selection={reportSelection}
										initialText={work.reportDraft}
										onChange={(selection) =>
											updateDeliverable('report', selection)
										}
										disabled={busy || !writable}
									/>
									<p className={styles.notice}>{DELIVERY_NOTICE}</p>
									<p className={styles.meta}>
										Versión en uso: {portalVersion}.
									</p>
									{state.savedRevision ? (
										<p className={styles.notice}>
											Tu último cambio está guardado. La entrega conservará la
											versión que usa el servicio.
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
