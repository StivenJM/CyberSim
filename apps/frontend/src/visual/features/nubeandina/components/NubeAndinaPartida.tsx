import {
	type CaseDeliverableKind,
	type CaseNoteSelection,
	caseSelectionText,
	isNdProfileDiff,
	ND_REPORT_FIELDS,
	type NubeAndinaCaseWork,
} from '@cybersim/exercises'
import type { ActivityNoteType } from '@cybersim/scenario-contract'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'

import { useOptionalActivityRegistry } from '../../activity-registry/ActivityRegistryProvider'
import { DeliverableNotesPanel } from '../../case-partida/components/DeliverableNotesPanel'
import { PresentedDeliverablePreview } from '../../case-partida/components/PresentedDeliverablePreview'
import { ReviewConditionsSection } from '../../case-partida/components/ReviewConditionsSection'
import styles from '../../case-partida/styles/CasePartida.module.css'
import { useNubeAndinaCase } from '../hooks/useNubeAndinaCase'
import { useNubeAndinaSeeds } from '../hooks/useNubeAndinaSeeds'
import { markNubeAndinaBriefingAcknowledged } from '../state/briefing'
import { currentNubeAndinaReview } from '../state/caseProgress'
import { NUBEANDINA_PHASES } from '../state/phases'
import {
	buildNdVisibleReview,
	ND_CHECK_FAILED_MESSAGE,
	ND_CHECK_GUIDANCE,
	ND_PROFILE_VISIBLE_REVIEW_CONDITIONS,
	ND_SERVICE_STOPPED_MESSAGE,
	ND_STALE_MESSAGE,
	ND_TECHNICAL_SCOPE_NOTE,
	ND_VISIBLE_REVIEW_CONDITIONS,
} from '../state/reviewView'
import { requestNdLaunch, requestNdWindow } from '../windowRequests'

const ALLOWED_TYPES: Record<CaseDeliverableKind, readonly ActivityNoteType[]> =
	{
		diagnosis: ['observation'],
		decision: ['action'],
		interpretation: ['observation', 'action'],
		report: ['observation', 'action'],
	}

const COMPANY_INTRO =
	'NubeAndina es una plataforma que ayuda a los organizadores a gestionar eventos y sus actividades. Al volver a un evento, el portal recupera la vista de trabajo que la persona estaba utilizando.'

const INTRO_TEXT =
	'El equipo de operaciones detectó un cambio de permisos no reconocido al abrir un evento. Investiga qué ocurrió y corrige el problema sin impedir que los organizadores sigan recuperando sus preferencias de visualización.'

const RESOURCES_TEXT =
	'En Correo está el aviso del incidente, el resumen de operaciones y el contexto del servicio. En NubeAndina puedes consultar los eventos y continuar trabajando en ellos. En Despliegue puedes revisar el servicio y sus registros. El código está disponible en Visual Studio Code.'

const DECISION_FOOTER =
	'Guarda tus cambios en Visual Studio Code y ponlos en uso desde Despliegue.'

const DELIVERY_TEXT =
	'Se guardarán tu diagnóstico, tu decisión, los cambios aplicados, tus comprobaciones y el informe. Después de entregar, podrás consultar tu trabajo.'

const PENDING_DELIVERY_TEXT =
	'Hay cambios guardados pendientes de aplicar. La entrega conservará los cambios que usa el servicio.'

const CONFIRMATION_FAILED =
	'No se pudo confirmar la recepción. Puedes reintentar la confirmación.'

function diagnosisTextOf(
	work: NubeAndinaCaseWork,
	state: ReturnType<typeof useNubeAndinaCase>['state'],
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

export default function NubeAndinaPartida() {
	const snapshot = useNubeAndinaCase()
	const { state, work, store } = snapshot
	useNubeAndinaSeeds()
	const [selected, setSelected] = useState(0)
	const [busy, setBusy] = useState(false)
	const [checking, setChecking] = useState(false)
	const [message, setMessage] = useState('')
	const [error, setError] = useState('')
	const busyRef = useRef(false)
	const checkingRef = useRef(false)
	const registry = useOptionalActivityRegistry()
	const navigate = useNavigate()
	const notes = registry?.notes ?? []
	const writable = registry ? registry.canWrite : true
	const presented = state.reportSubmitted
	const serviceStopped = state.serviceStatus === 'stopped'
	const profile3 = isNdProfileDiff(state.appliedRevision.diff)
	const legacyAttempt =
		state.sealedDiagnosis !== null ||
		work.delivery !== null ||
		state.reopenCount > 0 ||
		work.pendingIntervention ||
		work.interventionReady ||
		work.requiresReview
	const legacyFrozenTechnical =
		state.artifactSubmitted && !state.reportSubmitted && work.closure === null
	const openForEditing = !presented && !state.artifactSubmitted && writable
	const diagnosisText = diagnosisTextOf(work, state)
	const currentReview = currentNubeAndinaReview(snapshot)
	const closure = work.closure
	const preservedReview = closure
		? ([...closure.reviews]
				.reverse()
				.find(
					(review) => review.appliedRevisionId === closure.appliedRevision.id,
				) ??
			closure.reviews.at(-1) ??
			null)
		: null
	const displayedReview = presented
		? (preservedReview ?? currentReview)
		: currentReview
	const visibleReview = buildNdVisibleReview(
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

	useEffect(() => {
		store.markNoticeShown()
	}, [store])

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
			deliverableDrafts: NubeAndinaCaseWork['deliverableDrafts']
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

	const updateReportField = (
		key: (typeof ND_REPORT_FIELDS)[number][0],
		value: string,
	) => {
		setError('')
		setMessage('')
		store.updateWork({
			reportFields: { ...work.reportFields, [key]: value },
		})
	}

	const updateReportNotes = (selection: CaseNoteSelection | null) => {
		setError('')
		setMessage('')
		store.updateWork({
			deliverableDrafts: {
				...work.deliverableDrafts,
				report: selection,
			},
			reportNotes: caseSelectionText(selection),
		})
	}

	const legacyReportText = () => {
		const sections = ND_REPORT_FIELDS.map(([key, label]) => {
			const value = work.reportFields[key].trim()
			return value ? `${label}: ${value}` : ''
		}).filter(Boolean)
		if (work.reportNotes.trim())
			sections.push(`Notas seleccionadas:\n${work.reportNotes.trim()}`)
		return sections.join('\n\n')
	}

	const currentReportText = legacyAttempt
		? legacyReportText().trim() || work.reportDraft.trim()
		: work.reportDraft.trim()

	const openMail = () => {
		markNubeAndinaBriefingAcknowledged()
		store.updateWork({ briefingAcknowledged: true })
		requestNdWindow({ window: 'nubeandinaCorreo' })
		requestNdLaunch()
		navigate('/')
	}

	const checkReview = async () => {
		if (
			checkingRef.current ||
			busyRef.current ||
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
			setError(ND_CHECK_FAILED_MESSAGE)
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
		if (busyRef.current || presented) return
		const reportText = currentReportText.trim()
		if (!reportText) {
			setError('Escribe el informe antes de entregar.')
			setMessage('')
			return
		}
		busyRef.current = true
		setBusy(true)
		setError('')
		setMessage('')
		try {
			await store.run({ kind: 'submit_report', text: reportText })
		} catch {
			setError('No se pudo enviar la entrega. Tu trabajo se conserva.')
			busyRef.current = false
			setBusy(false)
			return
		}
		const confirmed = await confirmDeliveryReceipt()
		if (!confirmed) setError(CONFIRMATION_FAILED)
		busyRef.current = false
		setBusy(false)
	}

	const retryConfirmation = async () => {
		if (busyRef.current) return
		busyRef.current = true
		setBusy(true)
		setError('')
		try {
			const confirmed = await confirmDeliveryReceipt()
			if (!confirmed) setError(CONFIRMATION_FAILED)
		} finally {
			busyRef.current = false
			setBusy(false)
		}
	}

	const reportSelection =
		work.deliverableDrafts.report ?? work.deliverables.report

	return (
		<main className={styles.page} aria-label="Partida de NubeAndina">
			<header className={styles.intro}>
				<p className={styles.eyebrow}>NubeAndina · Respuesta a incidentes</p>
				<h1>NubeAndina</h1>
				<p>{COMPANY_INTRO}</p>
				<p>{INTRO_TEXT}</p>
				<details>
					<summary>Recursos del caso</summary>
					<p>{RESOURCES_TEXT}</p>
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
				{NUBEANDINA_PHASES.map((entry, index) => (
					<button
						key={entry.name}
						type="button"
						className={styles.phaseButton}
						data-state={index === selected ? 'current' : 'idle'}
						aria-current={selected === index ? 'step' : undefined}
						aria-controls="nubeandina-phase-content"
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
					id="nubeandina-phase-content"
					className={styles.phaseContent}
					aria-labelledby="nubeandina-phase-title"
				>
					<p className={styles.eyebrow}>
						Actividad {selected + 1} de {NUBEANDINA_PHASES.length}
					</p>
					<h2 id="nubeandina-phase-title">
						{NUBEANDINA_PHASES[selected].name}
					</h2>
					<p className={styles.description}>
						{NUBEANDINA_PHASES[selected].description}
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
							{presented ? (
								<PresentedDeliverablePreview
									label="Diagnóstico presentado"
									selection={work.deliverables.diagnosis}
									fallbackText={diagnosisText}
								/>
							) : (
								<>
									<p className={styles.meta}>
										¿Qué ocurrió y en qué evidencia te apoyas?
									</p>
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
								</>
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
									<p className={styles.meta}>
										Explica qué cambiaste y por qué.
									</p>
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
									<p className={styles.muted}>{DECISION_FOOTER}</p>
								</>
							)}
						</div>
					) : null}

					{selected === 3 ? (
						<div className={styles.form}>
							{!presented && !profile3 ? (
								<p className={styles.meta}>{ND_CHECK_GUIDANCE}</p>
							) : null}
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
									{ND_SERVICE_STOPPED_MESSAGE}
								</p>
							) : null}
							{visibleReview.stale ? (
								<p role="status" className={styles.notice}>
									{visibleReview.staleMessage ?? ND_STALE_MESSAGE}
								</p>
							) : null}
							<ReviewConditionsSection
								definitions={
									profile3
										? ND_PROFILE_VISIBLE_REVIEW_CONDITIONS
										: ND_VISIBLE_REVIEW_CONDITIONS
								}
								review={{
									conditions: visibleReview.conditions,
									incidents: [],
								}}
								successNote={ND_TECHNICAL_SCOPE_NOTE}
							/>
							{visibleReview.automaticObservation ? (
								<p
									role={
										visibleReview.automaticObservation ===
										ND_CHECK_FAILED_MESSAGE
											? 'alert'
											: 'status'
									}
									className={
										visibleReview.automaticObservation ===
										ND_CHECK_FAILED_MESSAGE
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
									{legacyAttempt ? (
										<>
											{ND_REPORT_FIELDS.map(([key, label]) => (
												<label key={key} className={styles.field}>
													{label}
													<textarea
														value={work.reportFields[key]}
														onChange={(event) =>
															updateReportField(key, event.target.value)
														}
														disabled={busy || !writable}
													/>
												</label>
											))}
											<DeliverableNotesPanel
												kind="report"
												allowedTypes={ALLOWED_TYPES.report}
												notes={notes}
												selection={work.deliverableDrafts.report}
												onChange={updateReportNotes}
												disabled={busy || !writable}
											/>
										</>
									) : (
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
									)}
									<p className={styles.notice}>{DELIVERY_TEXT}</p>
									{state.savedRevision ? (
										<p className={styles.notice}>{PENDING_DELIVERY_TEXT}</p>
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
