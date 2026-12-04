import {
	type BibliotecaVivaCaseWork,
	BV_REPORT_TITLE,
	bvClosureMessages,
	type CaseDeliverableKind,
	type CaseNoteSelection,
	caseDiagnosisSelectionReady,
	caseDiagnosisWithoutNotes,
	caseSelectionNotes,
	caseSelectionText,
} from '@cybersim/exercises'
import type { ActivityNoteType } from '@cybersim/scenario-contract'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'

import { useOptionalActivityRegistry } from '../../activity-registry/ActivityRegistryProvider'
import { DeliverableNotesPanel } from '../../andinapay/components/DeliverableNotesPanel'
import styles from '../../andinapay/styles/AndinaPayPartida.module.css'
import { useBibliotecaVivaCase } from '../hooks/useBibliotecaVivaCase'
import { useBibliotecaVivaSeeds } from '../hooks/useBibliotecaVivaSeeds'
import { markBibliotecaVivaBriefingAcknowledged } from '../state/briefing'
import {
	BIBLIOTECAVIVA_PHASES,
	bibliotecaVivaPhaseIndex,
	bibliotecaVivaRequirements,
} from '../state/phases'
import type { BvPortalView } from '../windowRequests'
import { requestBvLaunch, requestBvWindow } from '../windowRequests'

const ALLOWED_TYPES: Record<CaseDeliverableKind, readonly ActivityNoteType[]> =
	{
		diagnosis: ['observation'],
		decision: ['action'],
		interpretation: ['observation', 'action'],
		report: ['observation', 'action'],
	}

const INTRO_PARAGRAPHS = [
	'BibliotecaViva permite a los estudiantes consultar sus préstamos de libros y recursos digitales.',
	'La biblioteca recibió un reporte de resultados inesperados: una estudiante encontró préstamos de otras personas al utilizar el buscador de su historial.',
	'Formas parte del equipo técnico encargado de investigar lo ocurrido. Revisa los materiales disponibles, presenta tu diagnóstico, realiza una intervención y comprueba si el historial conserva su funcionamiento esperado.',
]

const RESOURCES_TEXT =
	'En el PC de BibliotecaViva encontrarás el correo de la bibliotecaria, el portal con los registros de consultas y el proyecto del servicio en Visual Studio Code.\n\nPuedes guardar notas sobre los elementos que revises y utilizarlas en tus entregas.'

export default function BibliotecaVivaPartida() {
	const snapshot = useBibliotecaVivaCase()
	const { state, work, store } = snapshot
	useBibliotecaVivaSeeds()
	const current = bibliotecaVivaPhaseIndex(snapshot)
	const [selected, setSelected] = useState(current)
	const [busy, setBusy] = useState(false)
	const [message, setMessage] = useState('')
	const [error, setError] = useState('')
	const [confirmDelivery, setConfirmDelivery] = useState(false)
	const [confirmDiagnosis, setConfirmDiagnosis] = useState(false)
	const registry = useOptionalActivityRegistry()
	const navigate = useNavigate()
	const notes = registry?.notes ?? []
	const requirements = bibliotecaVivaRequirements(snapshot)
	const phase = BIBLIOTECAVIVA_PHASES[selected]
	const canWork = selected <= current
	const waitingConfirmation = Boolean(
		snapshot.persistence?.pendingCheckpoint &&
			snapshot.persistence.pendingCheckpoint !== 'draft',
	)
	const complete =
		state.reportSubmitted && Boolean(snapshot.persistence?.finalReceipt)
	const frozen = state.artifactSubmitted

	useEffect(() => {
		setSelected(current)
	}, [current])

	const openApp = (
		window:
			| 'bibliotecavivaCorreo'
			| 'bibliotecavivaPortal'
			| 'bibliotecavivaVsCode',
		view?: BvPortalView,
	) => {
		markBibliotecaVivaBriefingAcknowledged()
		store.updateWork({ briefingAcknowledged: true })
		requestBvWindow({ window, view })
		requestBvLaunch()
		navigate('/')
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
		if (kind === 'diagnosis') {
			patch.diagnosisDraft = text
			setConfirmDiagnosis(false)
		}
		if (kind === 'decision') patch.decision = text
		if (kind === 'interpretation') patch.interpretation = text
		if (kind === 'report') patch.reportDraft = text
		store.updateWork(patch)
	}

	const submitDiagnosis = async (declareUnknown = false) => {
		if (declareUnknown) {
			const selection: CaseNoteSelection = {
				notes: [],
				additionalText: 'No lo sé',
				omitNotes: true,
			}
			store.updateWork({
				deliverableDrafts: {
					...work.deliverableDrafts,
					diagnosis: selection,
				},
				diagnosisDraft: 'No lo sé',
			})
		}
		await perform(async () => {
			await store.run({
				kind: 'submit_diagnosis',
				text: declareUnknown ? 'No lo sé' : work.diagnosisDraft,
			})
			const selection = declareUnknown
				? ({
						notes: [],
						additionalText: 'No lo sé',
						omitNotes: true,
					} satisfies CaseNoteSelection)
				: work.deliverableDrafts.diagnosis
			if (registry) {
				const refs = caseSelectionNotes(selection).flatMap(
					(copy) => copy.resourceRefs,
				)
				const diagnosis = await registry.saveDiagnosis(
					'initial',
					declareUnknown ? 'No lo sé' : work.diagnosisDraft,
					refs,
					{ omitNotes: caseDiagnosisWithoutNotes(selection) },
				)
				if (diagnosis) {
					void registry.record('diagnosis.sealed', refs, {
						diagnosisId: diagnosis.id,
					})
				}
			}
		}, 'Diagnóstico presentado. La explicación queda conservada para revisión docente.')
	}

	const submitReport = () =>
		perform(async () => {
			await store.run({ kind: 'submit_report', text: work.reportDraft })
			const receipt = registry?.delivery
			if (receipt) {
				void registry.record('delivery.confirmed', [], {
					deliveryId: receipt.id,
				})
			}
		}, 'Informe presentado. La valoración queda pendiente de revisión docente.')

	const confirmClosure = () =>
		perform(async () => {
			const receipt = await registry?.confirmDelivery()
			if (!receipt)
				throw new Error(
					'El informe se conserva, pero no se confirmó el cierre. Revisa la conexión y reintenta.',
				)
			store.confirmFinalReceipt(receipt)
			void registry?.record('delivery.confirmed', [], {
				deliveryId: receipt.id,
			})
		}, 'Entrega completa confirmada por el servidor.')

	const deliverVersion = async () => {
		setBusy(true)
		setError('')
		setMessage('')
		try {
			await store.run({ kind: 'submit_artifact' })
			const receipt = store.getSnapshot().persistence?.receipts.at(-1)
			if (receipt) {
				void registry?.record('delivery.confirmed', [], {
					deliveryId: receipt.operationId,
				})
			}
			setMessage(
				'Versión entregada y conservada. Puedes completar el informe final.',
			)
		} catch {
			setError('No se pudo confirmar la entrega. Tu trabajo sigue disponible.')
		} finally {
			setBusy(false)
		}
	}

	const deliverableAllowed = ALLOWED_TYPES
	const submitDisabled =
		busy ||
		(registry?.readOnly ?? false) ||
		snapshot.persistence?.status === 'initializing' ||
		snapshot.persistence?.activityAttemptId !== registry?.attemptId

	const currentExecutions = state.executions.filter(
		(execution) =>
			execution.revisionId === state.appliedRevision.id &&
			execution.origin === 'student',
	)
	const routineExecutions = currentExecutions.filter(
		(execution) => execution.title.trim() !== BV_REPORT_TITLE,
	)
	const reportExecutions = currentExecutions.filter(
		(execution) => execution.title.trim() === BV_REPORT_TITLE,
	)

	return (
		<main className={styles.page} aria-label="Partida de BibliotecaViva">
			<header className={styles.intro}>
				<p className={styles.eyebrow}>
					BibliotecaViva · Respuesta a incidentes
				</p>
				<h1>BibliotecaViva</h1>
				{INTRO_PARAGRAPHS.map((paragraph) => (
					<p key={paragraph}>{paragraph}</p>
				))}
				<details>
					<summary>Recursos del caso</summary>
					<p>{RESOURCES_TEXT}</p>
				</details>
			</header>

			<div className={styles.overview}>
				<div>
					<h2>Fases del caso</h2>
					<p aria-live="polite">
						{complete
							? 'Productos entregados · Revisión docente pendiente'
							: `En curso: fase ${current + 1} de ${BIBLIOTECAVIVA_PHASES.length} · ${BIBLIOTECAVIVA_PHASES[current].name}`}
					</p>
				</div>
			</div>

			{snapshot.persistence &&
			snapshot.persistence.status !== 'synchronized' &&
			snapshot.persistence.status !== 'initializing' ? (
				<section
					className={styles.notice}
					aria-label="Estado de los entregables"
					aria-live="polite"
				>
					<strong>
						{snapshot.persistence.status === 'sending' ||
						snapshot.persistence.status === 'pending'
							? 'Guardando los productos'
							: snapshot.persistence.status === 'conflict'
								? 'Hay otra versión del expediente'
								: snapshot.persistence.status === 'offline'
									? 'Sin conexión; se conserva tu trabajo'
									: 'No se confirmó la recepción'}
					</strong>
					<p>
						{snapshot.persistence.message ??
							'Se conserva tu trabajo en este navegador.'}
					</p>
					{waitingConfirmation ? (
						<p>
							Se conserva la versión exacta que intentaste presentar. Reintenta
							para comprobar si fue recibida antes de editarla.
						</p>
					) : null}
					<button
						type="button"
						disabled={busy}
						onClick={() =>
							perform(
								() => store.synchronize(),
								'Sincronización comprobada. Los productos con recibo están guardados en el servidor.',
							)
						}
					>
						Reintentar sincronización
					</button>
					{snapshot.persistence?.status === 'conflict' ? (
						<button
							type="button"
							disabled={busy}
							onClick={() =>
								perform(
									() => store.restoreServerCopy(),
									'Se conservó una copia local de respaldo y se recuperó el expediente del servidor.',
								)
							}
						>
							Conservar respaldo local y cargar versión del servidor
						</button>
					) : null}
					{registry?.status === 'other-session' ? (
						<button type="button" onClick={() => void registry.continueHere()}>
							Continuar este registro aquí
						</button>
					) : null}
				</section>
			) : null}

			<nav aria-label="Fases de BibliotecaViva" className={styles.phases}>
				{BIBLIOTECAVIVA_PHASES.map((entry, index) => (
					<button
						key={entry.name}
						type="button"
						className={styles.phaseButton}
						data-state={
							index < current || complete
								? 'done'
								: index === current
									? 'current'
									: 'pending'
						}
						aria-current={selected === index ? 'step' : undefined}
						aria-controls="bibliotecaviva-phase-content"
						onClick={() => {
							setSelected(index)
							setMessage('')
							setError('')
						}}
					>
						<span className={styles.phaseDot}>
							{index < current || complete ? '✓' : index + 1}
						</span>
						<span>
							{entry.name}
							<small>
								{index < current || complete
									? 'Entregado'
									: index === current
										? 'En curso'
										: 'Pendiente'}
							</small>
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
						Fase {selected + 1} de {BIBLIOTECAVIVA_PHASES.length}
						{selected !== current ? ' · Consulta' : ''}
					</p>
					<h2 id="bibliotecaviva-phase-title">{phase.name}</h2>
					<p className={styles.description}>{phase.description}</p>
					<p className={styles.product}>
						<strong>Producto esperado</strong>
						{phase.product}
					</p>
					<ul
						className={styles.requirements}
						aria-label="Estado de los requisitos"
					>
						{requirements[selected].map(([label, done]) => (
							<li key={label}>
								<span
									className={done ? styles.done : styles.pending}
									aria-hidden="true"
								>
									{done ? '✓' : '○'}
								</span>
								<span>
									{label}
									<small>{done ? 'Registrado' : 'Pendiente'}</small>
								</span>
							</li>
						))}
					</ul>
					<p className={styles.muted}>
						{requirements[selected].filter(([, done]) => done).length} de{' '}
						{requirements[selected].length} requisitos registrados.
					</p>
					{!canWork ? (
						<p className={styles.notice}>
							Puedes consultar esta consigna. Sus herramientas se habilitarán
							cuando hayas registrado los productos de las fases anteriores.
						</p>
					) : null}

					{selected === 0 ? (
						<div className={styles.actions}>
							<button
								type="button"
								onClick={() => {
									markBibliotecaVivaBriefingAcknowledged()
									store.updateWork({ briefingAcknowledged: true })
									navigate('/')
								}}
							>
								Ir a la oficina
							</button>
							<button
								type="button"
								onClick={() => openApp('bibliotecavivaCorreo')}
							>
								Abrir Correo
							</button>
							<p className={styles.muted}>
								Lee el aviso del incidente en Correo. Puedes escribir notas
								sobre los elementos que selecciones mientras investigas.
							</p>
						</div>
					) : null}

					{selected === 1 && canWork ? (
						<div className={styles.form}>
							<p className={styles.description}>
								<strong>Consigna</strong> ¿Qué está pasando en el buscador y qué
								observación apoya tu explicación?
							</p>
							{state.sealedDiagnosis !== null ? (
								<div className={styles.deliverablePreview}>
									<p className={styles.label}>Diagnóstico presentado</p>
									<p className={styles.previewText}>
										{(work.deliverables.diagnosis
											? caseSelectionText(work.deliverables.diagnosis)
											: state.sealedDiagnosis) ||
											'Presentado sin notas ni comentario adicional.'}
									</p>
									{work.deliverables.diagnosis ? (
										<p className={styles.meta}>
											{caseDiagnosisWithoutNotes(work.deliverables.diagnosis)
												? 'Presentado sin notas seleccionadas.'
												: `${caseSelectionNotes(work.deliverables.diagnosis).length} notas de Observaciones presentadas.`}
										</p>
									) : null}
								</div>
							) : (
								<>
									<DeliverableNotesPanel
										kind="diagnosis"
										allowedTypes={deliverableAllowed.diagnosis}
										notes={notes}
										selection={work.deliverableDrafts.diagnosis}
										initialText={work.diagnosisDraft}
										onChange={(selection) =>
											updateDeliverable('diagnosis', selection)
										}
										onCreateNote={() => void registry?.openGeneralAnnotation()}
										disabled={submitDisabled}
									/>
									{!work.deliverableDrafts.diagnosis &&
									work.diagnosisDraft.trim() ? (
										<p className={styles.notice}>
											Hay un borrador anterior conservado en el comentario
											adicional. Selecciona notas o indica que no usarás
											ninguna.
										</p>
									) : null}
									<label className={styles.checkbox}>
										<input
											type="checkbox"
											checked={confirmDiagnosis}
											onChange={(event) =>
												setConfirmDiagnosis(event.target.checked)
											}
										/>
										Conservar esta versión como diagnóstico inicial. No podré
										sobrescribirla.
									</label>
									<div className={styles.actions}>
										<button
											type="button"
											disabled={
												submitDisabled ||
												!caseDiagnosisSelectionReady(
													work.deliverableDrafts.diagnosis,
												) ||
												work.diagnosisDraft.length > 5000 ||
												!confirmDiagnosis
											}
											onClick={() => void submitDiagnosis(false)}
										>
											Presentar diagnóstico
										</button>
										<button
											type="button"
											disabled={submitDisabled}
											onClick={() => void submitDiagnosis(true)}
										>
											No lo sé
										</button>
									</div>
								</>
							)}
						</div>
					) : null}

					{selected === 2 && canWork ? (
						<div className={styles.form}>
							<p className={styles.description}>
								<strong>Consigna</strong> ¿Qué decidiste cambiar y por qué?
							</p>
							{frozen ? (
								<div className={styles.deliverablePreview}>
									<p className={styles.label}>Decisión conservada</p>
									<p className={styles.previewText}>
										{work.deliverables.decision
											? caseSelectionText(work.deliverables.decision)
											: work.decision}
									</p>
								</div>
							) : (
								<DeliverableNotesPanel
									kind="decision"
									allowedTypes={deliverableAllowed.decision}
									notes={notes}
									selection={work.deliverableDrafts.decision}
									onChange={(selection) =>
										updateDeliverable('decision', selection)
									}
									onCreateNote={() => void registry?.openGeneralAnnotation()}
									disabled={frozen || submitDisabled}
								/>
							)}
							{!work.deliverableDrafts.decision && work.decision.trim() ? (
								<p className={styles.notice}>
									Hay una decisión anterior conservada. Puedes usarla o
									reemplazarla por una nota de Acciones.
								</p>
							) : null}
							<p className={styles.muted}>
								La etiqueta «Acciones» describe tu propuesta o lo que hiciste;
								no demuestra por sí sola que el cambio se haya ejecutado. La
								ejecución real se comprueba con la revisión aplicada y sus
								resultados.
							</p>
							<dl className={styles.configuration}>
								<dt>Revisión aplicada</dt>
								<dd>
									{state.appliedRevision.id} · {state.appliedRevision.label}
								</dd>
								<dt>Estado del editor</dt>
								<dd>
									{state.draftRevision
										? 'Borrador sin guardar'
										: state.savedRevision
											? `Revisión ${state.savedRevision.id} guardada sin aplicar`
											: 'Sin cambios pendientes'}
								</dd>
								<dt>Decisión registrada</dt>
								<dd>{work.decision.trim() ? 'Sí' : 'Pendiente'}</dd>
							</dl>
							<div className={styles.actions}>
								<button
									type="button"
									onClick={() => openApp('bibliotecavivaVsCode')}
								>
									Abrir Visual Studio Code
								</button>
								<button
									type="button"
									disabled={
										submitDisabled ||
										!work.decision.trim() ||
										state.appliedRevision.number < 1
									}
									onClick={() =>
										perform(
											() => store.run({ kind: 'confirm_intervention' }),
											'Paso a verificación confirmado. Puedes comparar las búsquedas.',
										)
									}
								>
									Pasar a verificación
								</button>
							</div>
							{state.appliedRevision.number < 1 ? (
								<p className={styles.notice}>
									Aplica una revisión del bloque de consulta desde Visual Studio
									Code antes de pasar a verificación.
								</p>
							) : null}
						</div>
					) : null}

					{selected === 3 && canWork ? (
						<div className={styles.form}>
							<p className={styles.description}>
								<strong>Consigna</strong> ¿Qué comprobaste y qué muestran los
								resultados sobre el cambio aplicado?
							</p>
							{frozen ? (
								<div className={styles.deliverablePreview}>
									<p className={styles.label}>Interpretación conservada</p>
									<p className={styles.previewText}>
										{work.deliverables.interpretation
											? caseSelectionText(work.deliverables.interpretation)
											: work.interpretation}
									</p>
								</div>
							) : (
								<DeliverableNotesPanel
									kind="interpretation"
									allowedTypes={deliverableAllowed.interpretation}
									notes={notes}
									selection={work.deliverableDrafts.interpretation}
									onChange={(selection) =>
										updateDeliverable('interpretation', selection)
									}
									onCreateNote={() => void registry?.openGeneralAnnotation()}
									disabled={frozen || submitDisabled}
								/>
							)}
							{!work.deliverableDrafts.interpretation &&
							work.interpretation.trim() ? (
								<p className={styles.notice}>
									Hay una interpretación anterior conservada. Puedes presentarla
									o reemplazarla por una nota.
								</p>
							) : null}
							{!frozen ? (
								<>
									<section aria-label="Búsqueda habitual">
										<h3>Búsqueda habitual</h3>
										{routineExecutions.length === 0 ? (
											<p className={styles.notice}>
												No hay búsquedas habituales ejecutadas en la revisión
												aplicada. Abre BibliotecaViva, elige una búsqueda y
												pulsa Buscar.
											</p>
										) : (
											<div className={styles.notePickList}>
												{routineExecutions.map((execution) => (
													<label key={execution.id} className={styles.notePick}>
														<input
															type="radio"
															name="bv-routine"
															checked={
																work.selectedRoutineExecutionId === execution.id
															}
															onChange={() =>
																store.updateWork({
																	selectedRoutineExecutionId: execution.id,
																})
															}
															disabled={submitDisabled}
														/>
														<span className={styles.notePickTitle}>
															{execution.id} ·{' '}
															{execution.title.trim() || '(vacío)'}
														</span>
														<span className={styles.notePickExcerpt}>
															{execution.status} · {execution.rows.length}{' '}
															préstamo(s) · revisión {execution.revisionId}
														</span>
													</label>
												))}
											</div>
										)}
									</section>
									<section aria-label="Búsqueda del reporte">
										<h3>Búsqueda del reporte</h3>
										{reportExecutions.length === 0 ? (
											<p className={styles.notice}>
												Aún no hay una ejecución de la búsqueda del reporte en
												la revisión aplicada. Puedes reutilizarla desde Registro
												de consultas.
											</p>
										) : (
											<div className={styles.notePickList}>
												{reportExecutions.map((execution) => (
													<label key={execution.id} className={styles.notePick}>
														<input
															type="radio"
															name="bv-report"
															checked={
																work.selectedReportExecutionId === execution.id
															}
															onChange={() =>
																store.updateWork({
																	selectedReportExecutionId: execution.id,
																})
															}
															disabled={submitDisabled}
														/>
														<span className={styles.notePickTitle}>
															{execution.id} · Búsqueda del reporte
														</span>
														<span className={styles.notePickExcerpt}>
															{execution.status} · {execution.rows.length}{' '}
															préstamo(s) · revisión {execution.revisionId}
														</span>
													</label>
												))}
											</div>
										)}
									</section>
								</>
							) : null}
							<dl className={styles.configuration}>
								<dt>Revisión aplicada</dt>
								<dd>{state.appliedRevision.id}</dd>
								<dt>Búsqueda habitual</dt>
								<dd>{work.selectedRoutineExecutionId ?? 'Sin seleccionar'}</dd>
								<dt>Búsqueda del reporte</dt>
								<dd>{work.selectedReportExecutionId ?? 'Sin seleccionar'}</dd>
							</dl>
							{!frozen ? (
								<div className={styles.actions}>
									<button
										type="button"
										onClick={() => openApp('bibliotecavivaPortal', 'loans')}
									>
										Abrir BibliotecaViva
									</button>
									<button
										type="button"
										disabled={submitDisabled}
										onClick={() => setConfirmDelivery(true)}
									>
										Entregar versión
									</button>
								</div>
							) : null}
							{confirmDelivery && !frozen ? (
								<div
									className={styles.deliverablePreview}
									role="dialog"
									aria-modal="false"
								>
									<p className={styles.previewText}>
										Vas a entregar la versión aplicada y las pruebas
										seleccionadas. Después de confirmar, estos elementos
										quedarán conservados sin cambios.
									</p>
									<div className={styles.actions}>
										<button
											type="button"
											onClick={() => setConfirmDelivery(false)}
										>
											Volver
										</button>
										<button
											type="button"
											disabled={busy}
											onClick={() => {
												setConfirmDelivery(false)
												void deliverVersion()
											}}
										>
											Confirmar entrega
										</button>
									</div>
								</div>
							) : null}
							{work.verification ? (
								<section
									className={styles.review}
									aria-label="Comprobaciones técnicas"
								>
									<h3>Comprobaciones técnicas de la versión</h3>
									<ul>
										{work.verification.checks.map((check) => (
											<li key={check.id}>
												<span
													className={check.passed ? styles.done : styles.failed}
												>
													{check.passed ? 'Se cumple' : 'No se cumple'}
												</span>
												<span>
													{check.id} · {check.property}
												</span>
											</li>
										))}
									</ul>
									<p className={styles.muted}>
										Esta batería es del verificador y se conserva separada de
										tus pruebas elegidas.
									</p>
								</section>
							) : null}
						</div>
					) : null}

					{selected === 4 && canWork ? (
						<div className={styles.form}>
							<p className={styles.description}>
								<strong>Consigna</strong> Explica el incidente y el resultado de
								tu intervención para el equipo de la biblioteca.
							</p>
							<p className={styles.notice}>
								La entrega técnica está conservada. El informe se vincula a esa
								versión y a sus resultados.
							</p>
							{state.reportSubmitted ? (
								<div className={styles.deliverablePreview}>
									<p className={styles.label}>Informe presentado</p>
									<p className={styles.previewText}>
										{work.deliverables.report
											? caseSelectionText(work.deliverables.report)
											: work.reportDraft}
									</p>
								</div>
							) : (
								<DeliverableNotesPanel
									kind="report"
									allowedTypes={deliverableAllowed.report}
									notes={notes}
									selection={work.deliverableDrafts.report}
									onChange={(selection) =>
										updateDeliverable('report', selection)
									}
									onCreateNote={() => void registry?.openGeneralAnnotation()}
									disabled={submitDisabled}
								/>
							)}
							{!state.reportSubmitted &&
							!work.deliverableDrafts.report &&
							work.reportDraft.trim() ? (
								<p className={styles.notice}>
									Hay un informe anterior conservado. Puedes presentarlo o
									reemplazarlo por una selección de notas.
								</p>
							) : null}
							{!state.reportSubmitted ? (
								<button
									type="button"
									disabled={
										submitDisabled ||
										!work.reportDraft.trim() ||
										work.reportDraft.length > 5000
									}
									onClick={() => void submitReport()}
								>
									Presentar informe
								</button>
							) : null}
							{state.reportSubmitted && !complete ? (
								<div className={styles.actions}>
									<p>
										El informe está guardado. Falta confirmar el cierre
										completo, incluidas las notas de la bitácora.
									</p>
									<button
										type="button"
										disabled={busy}
										onClick={() => void confirmClosure()}
									>
										Confirmar cierre y obtener recibo
									</button>
								</div>
							) : null}
							{state.reportSubmitted && work.verification ? (
								<section
									className={styles.review}
									aria-label="Cierre narrativo"
								>
									<h3>Resultado de las comprobaciones</h3>
									{bvClosureMessages(work.verification).map((closure) => (
										<p key={closure}>{closure}</p>
									))}
									<ul>
										{work.verification.checks.map((check) => (
											<li key={check.id}>
												<span
													className={check.passed ? styles.done : styles.failed}
												>
													{check.id}
												</span>
												<span>{check.evidence}</span>
											</li>
										))}
									</ul>
								</section>
							) : null}
							{complete ? (
								<p className={styles.notice}>
									Productos entregados. La valoración del razonamiento requiere
									revisión docente; este registro no certifica por sí solo una
									competencia.
								</p>
							) : null}
						</div>
					) : null}

					<div aria-live="polite" className={styles.feedback}>
						{busy ? 'Procesando…' : message}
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
