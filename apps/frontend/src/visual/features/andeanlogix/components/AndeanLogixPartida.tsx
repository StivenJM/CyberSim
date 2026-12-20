import {
	type CaseDeliverableKind,
	type CaseNoteSelection,
	caseSelectionText,
} from '@cybersim/exercises'
import type { ActivityNoteType } from '@cybersim/scenario-contract'
import { useRef, useState } from 'react'

import { useOptionalActivityRegistry } from '../../activity-registry/ActivityRegistryProvider'
import { DeliverableNotesPanel } from '../../case-partida/components/DeliverableNotesPanel'
import { PresentedDeliverablePreview } from '../../case-partida/components/PresentedDeliverablePreview'
import styles from '../../case-partida/styles/CasePartida.module.css'
import { useAndeanLogixCase } from '../hooks/useAndeanLogixCase'
import { ANDEANLOGIX_PHASES } from '../state/phases'
import {
	AL_NO_EVIDENCE_MESSAGE,
	AL_PREVIOUS_REVISION_MESSAGE,
	buildAlEvidenceView,
} from '../state/reviewView'

const ALLOWED_TYPES: Record<CaseDeliverableKind, readonly ActivityNoteType[]> =
	{
		diagnosis: ['observation'],
		decision: ['action'],
		interpretation: ['observation', 'action'],
		report: ['observation', 'action'],
	}

const INTRO =
	'Operaciones encontró dos envíos cancelados que no reconoce. Investiga qué ocurrió y comprueba que el personal autorizado y los clientes puedan seguir usando el servicio.'

const RESOURCES =
	'En Correo está el aviso de Soporte. En Despliegue puedes consultar los registros del servicio y poner tus cambios en uso. En Visual Studio Code está el proyecto. Tu cuenta de Operaciones te permite gestionar envíos en Administración. El Portal muestra lo que puede consultar un cliente.'

const DECISION_FOOTER =
	'Puedes editar en Visual Studio Code y poner los cambios en uso desde Despliegue.'

const DELIVERY_NOTICE =
	'Se guardarán tu diagnóstico, tu decisión, la revisión en uso, tus evidencias y tu informe. Después de entregar podrás consultar tu trabajo.'

const PENDING_DELIVERY_NOTICE =
	'Hay cambios guardados pendientes de aplicar. La entrega conservará los cambios que usa el servicio.'

const CONFIRMATION_FAILED =
	'No se pudo confirmar la recepción. Puedes reintentar la confirmación.'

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
	const busyRef = useRef(false)
	const [error, setError] = useState('')
	const [message, setMessage] = useState('')
	const registry = useOptionalActivityRegistry()
	const notes = registry?.notes ?? []
	const writable = registry ? registry.canWrite : true
	const presented = state.reportSubmitted
	const legacyFrozenTechnical =
		state.artifactSubmitted && !state.reportSubmitted && work.closure === null
	const openForEditing = !presented && !state.artifactSubmitted && writable
	const diagnosisText = diagnosisTextOf(work, state)
	const closure = work.closure
	const evidence = buildAlEvidenceView(snapshot)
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
		if (index === 3) return evidence.activitySummary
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
			interpretation?: string
			reportDraft?: string
		} = { deliverableDrafts }
		if (kind === 'diagnosis') patch.diagnosisDraft = text
		if (kind === 'decision') patch.decision = text
		if (kind === 'interpretation') patch.interpretation = text
		if (kind === 'report') patch.reportDraft = text
		store.updateWork(patch)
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
		if (busyRef.current || busy) return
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
		<main className={styles.page} aria-label="Partida de AndeanLogix">
			<header className={styles.intro}>
				<p className={styles.eyebrow}>AndeanLogix · Respuesta a incidentes</p>
				<h1>AndeanLogix</h1>
				<p>
					AndeanLogix es una empresa ecuatoriana de logística. Sus clientes
					consultan el estado de sus envíos en el portal y el equipo de
					Operaciones usa un panel interno para gestionar las entregas.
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
										Explica qué decidiste cambiar y por qué.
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
									<p className={styles.meta}>{DECISION_FOOTER}</p>
								</>
							)}
						</div>
					) : null}

					{selected === 3 ? (
						<div className={styles.form}>
							<section aria-label="Revisión efectiva del servicio">
								<h3>Revisión efectiva del servicio</h3>
								<p role="status" className={styles.notice}>
									{evidence.serviceSummary}
								</p>
								<p className={styles.meta}>
									Revisión en uso: {evidence.revisionId}.
								</p>
							</section>
							<section aria-label="Hechos observados en Administración">
								<h3>Hechos observados en Administración</h3>
								{evidence.admin.length === 0 ? (
									<p className={styles.meta}>
										Sin operaciones registradas en esta revisión.
									</p>
								) : (
									<ul>
										{evidence.admin.map((entry) => (
											<li key={entry.id}>
												<strong>{entry.title}</strong>
												<span> · {entry.detail}</span>
												<span> · Revisión aplicada: {entry.revisionId}</span>
											</li>
										))}
									</ul>
								)}
							</section>
							<section aria-label="Consultas reales del Portal">
								<h3>Consultas reales del Portal</h3>
								{evidence.portal.length === 0 ? (
									<p className={styles.meta}>
										Sin consultas registradas en esta revisión.
									</p>
								) : (
									<ul>
										{evidence.portal.map((entry) => (
											<li key={entry.id}>
												<strong>{entry.title}</strong>
												<span> · {entry.detail}</span>
												<span> · Revisión aplicada: {entry.revisionId}</span>
											</li>
										))}
									</ul>
								)}
							</section>
							{evidence.emptyCurrent ? (
								<p role="status" className={styles.notice}>
									{AL_NO_EVIDENCE_MESSAGE}
								</p>
							) : null}
							{evidence.previous.length > 0 ? (
								<section aria-label="Evidencia de revisión anterior">
									<p role="status" className={styles.notice}>
										{AL_PREVIOUS_REVISION_MESSAGE}
									</p>
								</section>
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
