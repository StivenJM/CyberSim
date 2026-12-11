import {
	type CaseDeliverableKind,
	type CaseNoteSelection,
	caseDiagnosisSelectionReady,
	caseDiagnosisWithoutNotes,
	caseSelectionNotes,
	caseSelectionText,
	ND_REPORT_FIELDS,
	type NdExecution,
	ndClosureMessages,
} from '@cybersim/exercises'
import type { ActivityNoteType } from '@cybersim/scenario-contract'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'

import { useOptionalActivityRegistry } from '../../activity-registry/ActivityRegistryProvider'
import { DeliverableNotesPanel } from '../../andinapay/components/DeliverableNotesPanel'
import styles from '../../andinapay/styles/AndinaPayPartida.module.css'
import { useNubeAndinaCase } from '../hooks/useNubeAndinaCase'
import { useNubeAndinaSeeds } from '../hooks/useNubeAndinaSeeds'
import { markNubeAndinaBriefingAcknowledged } from '../state/briefing'
import {
	NUBEANDINA_PHASES,
	nubeAndinaPhaseIndex,
	nubeAndinaRequirements,
} from '../state/phases'
import type { NdPortalView } from '../windowRequests'
import { requestNdLaunch, requestNdWindow } from '../windowRequests'
import { NdExecutionDetails } from './NdExecutionView'

const ALLOWED_TYPES: Record<CaseDeliverableKind, readonly ActivityNoteType[]> =
	{
		diagnosis: ['observation'],
		decision: ['action'],
		interpretation: ['observation', 'action'],
		report: ['observation', 'action'],
	}

const INTRO_PARAGRAPHS = [
	'NubeAndina permite a los organizadores de eventos guardar filtros, plantillas y preferencias para continuar su trabajo más tarde.',
	'Operaciones reportó reinicios del servicio, permisos inesperados y cambios en un archivo de configuración. El equipo necesita averiguar qué relación tienen estos hechos con las peticiones recibidas por la plataforma.',
	'Te incorporas al equipo de desarrollo para investigar el reporte, preparar una intervención y comprobar qué comportamiento conserva el servicio.',
]

const RESPONSIBILITY =
	'Fundamenta tu explicación con los materiales del caso. La intervención debe impedir los comportamientos no admitidos y permitir que un organizador legítimo retome sus sesiones de trabajo.'

const RESOURCES_TEXT =
	'En el PC de NubeAndina encontrarás Correo, el portal de NubeAndina y el proyecto del servicio en Visual Studio Code. El portal reúne las sesiones de trabajo, las muestras recibidas, los registros y las comprobaciones disponibles.\n\nPuedes guardar observaciones sobre los elementos que revises y utilizarlas en tus entregas.'

const LIMIT_TEXT =
	'Todos los datos y efectos pertenecen al entorno de laboratorio. No necesitas conectar servicios externos ni construir cargas ejecutables.'

function isLegitimate(execution: NdExecution): boolean {
	return execution.fixtureId === 'S01' || execution.fixtureId === 'S02'
}

export default function NubeAndinaPartida() {
	const snapshot = useNubeAndinaCase()
	const { state, work, store } = snapshot
	useNubeAndinaSeeds()
	const current = nubeAndinaPhaseIndex(snapshot)
	const [selected, setSelected] = useState(current)
	const [busy, setBusy] = useState(false)
	const [message, setMessage] = useState('')
	const [error, setError] = useState('')
	const [confirmDiagnosis, setConfirmDiagnosis] = useState(false)
	const [confirmDelivery, setConfirmDelivery] = useState(false)
	const [confirmReopen, setConfirmReopen] = useState(false)
	const [confirmReport, setConfirmReport] = useState(false)
	const [declareNoIntervention, setDeclareNoIntervention] = useState(false)
	const [pendingDeclaration, setPendingDeclaration] = useState(false)
	const [pendingText, setPendingText] = useState('')
	const registry = useOptionalActivityRegistry()
	const navigate = useNavigate()
	const notes = registry?.notes ?? []
	const requirements = nubeAndinaRequirements(snapshot)
	const phase = NUBEANDINA_PHASES[selected]
	const canWork = selected <= current
	const complete =
		state.reportSubmitted && Boolean(snapshot.persistence?.finalReceipt)
	const frozen = state.artifactSubmitted

	useEffect(() => {
		setSelected(current)
	}, [current])

	useEffect(() => {
		store.markNoticeShown()
	}, [store])

	const openApp = (
		window: 'nubeandinaCorreo' | 'nubeandinaPortal' | 'nubeandinaVsCode',
		view?: NdPortalView,
	) => {
		markNubeAndinaBriefingAcknowledged()
		store.updateWork({ briefingAcknowledged: true })
		requestNdWindow({ window, view })
		requestNdLaunch()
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
			deliverableDrafts: typeof work.deliverableDrafts
			diagnosisDraft?: string
			decision?: string
			interpretation?: string
		} = { deliverableDrafts }
		if (kind === 'diagnosis') {
			patch.diagnosisDraft = text
			setConfirmDiagnosis(false)
		}
		if (kind === 'decision') patch.decision = text
		if (kind === 'interpretation') patch.interpretation = text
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

	const submitDecision = () =>
		perform(async () => {
			store.updateWork({ decision: work.decision })
		}, 'Decisión conservada.')

	const confirmIntervention = () =>
		perform(
			() => store.run({ kind: 'confirm_intervention' }),
			'Paso a verificación confirmado.',
		)

	const continueWithoutIntervention = () =>
		perform(
			() => store.run({ kind: 'declare_pending_intervention' }),
			'Quedó registrada tu decisión de continuar sin una intervención aplicada.',
		)

	const submitArtifact = async (pending: string | null) => {
		setBusy(true)
		setError('')
		setMessage('')
		try {
			if (pending !== null) store.updateWork({ pendingChecks: pending })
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
		} catch (cause) {
			setError(
				cause instanceof Error
					? cause.message
					: 'No se pudo confirmar la entrega. Tu trabajo sigue disponible.',
			)
		} finally {
			setBusy(false)
		}
	}

	const reopenTechnical = () =>
		perform(async () => {
			await store.run({ kind: 'reopen_technical' })
		}, 'Entrega técnica reabierta. La versión anterior se conserva como antecedente.')

	const saveReport = () =>
		perform(async () => {
			store.updateWork({
				reportDraft: reportText(),
				reportFields: work.reportFields,
			})
		}, 'Borrador del informe guardado.')

	const submitReport = () =>
		perform(async () => {
			await store.run({ kind: 'submit_report', text: reportText() })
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

	const currentExecutions = state.executions.filter(
		(execution) =>
			execution.revisionId === state.appliedRevision.id &&
			execution.origin === 'student',
	)
	const routineOptions = currentExecutions.filter(isLegitimate)
	const contrastOptions = currentExecutions.filter(
		(execution) => !isLegitimate(execution),
	)
	const selectedRoutine = state.executions.find(
		(entry) => entry.id === work.selectedRoutineExecutionId,
	)
	const selectedContrast = state.executions.find(
		(entry) => entry.id === work.selectedContrastExecutionId,
	)
	const staleSelection =
		(selectedRoutine &&
			selectedRoutine.revisionId !== state.appliedRevision.id) ||
		(selectedContrast &&
			selectedContrast.revisionId !== state.appliedRevision.id)
	const hasPendingSelection =
		!routineOptions.some(
			(entry) => entry.id === work.selectedRoutineExecutionId,
		) ||
		!contrastOptions.some(
			(entry) => entry.id === work.selectedContrastExecutionId,
		)

	const reportText = () => {
		const sections = ND_REPORT_FIELDS.map(([key, label]) => {
			const value = work.reportFields[key].trim()
			return value ? `${label}: ${value}` : ''
		}).filter(Boolean)
		if (work.reportNotes.trim())
			sections.push(`Notas seleccionadas:\n${work.reportNotes.trim()}`)
		return sections.join('\n\n')
	}

	const submitDisabled =
		busy ||
		(registry?.readOnly ?? false) ||
		snapshot.persistence?.status === 'initializing' ||
		snapshot.persistence?.activityAttemptId !== registry?.attemptId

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
		const reportSelection =
			selection && 'principal' in selection ? selection : null
		store.updateWork({
			deliverableDrafts: {
				...work.deliverableDrafts,
				report: reportSelection,
			},
			reportNotes: caseSelectionText(reportSelection),
		})
	}

	return (
		<main className={styles.page} aria-label="Partida de NubeAndina">
			<header className={styles.intro}>
				<p className={styles.eyebrow}>NubeAndina · Respuesta a incidentes</p>
				<h1>NubeAndina</h1>
				<p className={styles.description}>
					Investigación de un incidente en sesiones de trabajo
				</p>
				{INTRO_PARAGRAPHS.map((paragraph) => (
					<p key={paragraph}>{paragraph}</p>
				))}
				<p className={styles.notice}>{RESPONSIBILITY}</p>
				<details>
					<summary>Recursos del caso</summary>
					<p>{RESOURCES_TEXT}</p>
				</details>
				<details>
					<summary>Límites del laboratorio</summary>
					<p>{LIMIT_TEXT}</p>
				</details>
			</header>

			<div className={styles.overview}>
				<div>
					<h2>Fases del caso</h2>
					<p aria-live="polite">
						{complete
							? 'Productos entregados · Revisión docente pendiente'
							: `En curso: fase ${current + 1} de ${NUBEANDINA_PHASES.length} · ${NUBEANDINA_PHASES[current].name}`}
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
							? 'Sin conexión; tu trabajo se sincronizará automáticamente'
							: 'No se pudo sincronizar; se reintentará automáticamente'}
					</strong>
					<p>
						{snapshot.persistence.message ??
							'El servidor conserva la fuente de verdad del expediente.'}
					</p>
				</section>
			) : null}

			<nav aria-label="Fases de NubeAndina" className={styles.phases}>
				{NUBEANDINA_PHASES.map((entry, index) => (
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
						aria-controls="nubeandina-phase-content"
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
					id="nubeandina-phase-content"
					className={styles.phaseContent}
					aria-labelledby="nubeandina-phase-title"
				>
					<p className={styles.eyebrow}>
						Fase {selected + 1} de {NUBEANDINA_PHASES.length}
						{selected !== current ? ' · Consulta' : ''}
					</p>
					<h2 id="nubeandina-phase-title">{phase.name}</h2>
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
						<div className={styles.form}>
							<p className={styles.description}>
								<strong>Consigna</strong> Consulta el aviso de Operaciones y
								ubica los materiales disponibles. Identifica qué comportamiento
								se reportó y qué funcionamiento necesita conservar la
								organización.
							</p>
							<p className={styles.muted}>
								Abre la Oficina desde la barra lateral y accede al PC de
								NubeAndina desde su monitor. El aviso está en Correo. El portal
								reúne sesiones, muestras, registros y estado del servicio.
							</p>
						</div>
					) : null}

					{selected === 1 && canWork ? (
						<div className={styles.form}>
							<p className={styles.description}>
								<strong>Consigna</strong> Explica qué crees que está ocurriendo
								y qué observaciones respaldan esa explicación. Distingue lo
								comprobado de lo que todavía necesitas investigar.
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
									<p className={styles.muted}>
										Las ampliaciones posteriores se conservan como anexos
										identificables; el diagnóstico inicial no se sobrescribe.
									</p>
								</div>
							) : (
								<>
									<DeliverableNotesPanel
										kind="diagnosis"
										allowedTypes={ALLOWED_TYPES.diagnosis}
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
											Presentar diagnóstico inicial
										</button>
										<button
											type="button"
											disabled={submitDisabled}
											onClick={() => void submitDiagnosis(true)}
										>
											No lo sé todavía
										</button>
									</div>
								</>
							)}
						</div>
					) : null}

					{selected === 2 && canWork ? (
						<div className={styles.form}>
							<p className={styles.description}>
								<strong>Consigna</strong> Prepara una intervención sobre el
								flujo de restauración y explica por qué la eliges. Puedes
								comparar las alternativas disponibles y revisar la dependencia
								del proyecto.
							</p>
							<label className={styles.checkbox}>
								<input
									type="checkbox"
									checked={work.requiresReview}
									onChange={(event) =>
										store.updateWork({
											requiresReview: event.target.checked,
											decision: event.target.checked ? '' : work.decision,
										})
									}
								/>
								Mi propuesta no está en el catálogo y requiere revisión humana.
							</label>
							{work.requiresReview ? (
								<label className={styles.field}>
									Otra solución propuesta
									<textarea
										value={work.decision}
										onChange={(event) =>
											store.updateWork({ decision: event.target.value })
										}
										placeholder="Describe la solución que no aparece en el catálogo."
									/>
								</label>
							) : (
								<DeliverableNotesPanel
									kind="decision"
									allowedTypes={ALLOWED_TYPES.decision}
									notes={notes}
									selection={work.deliverableDrafts.decision}
									onChange={(selection) =>
										updateDeliverable('decision', selection)
									}
									onCreateNote={() => void registry?.openGeneralAnnotation()}
									disabled={frozen || submitDisabled}
								/>
							)}
							<label className={styles.field}>
								Propuesta sobre la dependencia
								<textarea
									value={work.dependencyProposal}
									onChange={(event) =>
										store.updateWork({
											dependencyProposal: event.target.value,
										})
									}
									placeholder="Qué examinaste, qué propones y qué comprobaciones consideras."
								/>
							</label>
							<dl className={styles.configuration}>
								<dt>Revisión aplicada</dt>
								<dd>
									{state.appliedRevision.id} · {state.appliedRevision.label}
								</dd>
								<dt>Dependencia</dt>
								<dd>nubesession-lab {state.appliedRevision.dependency}</dd>
								<dt>Publicación</dt>
								<dd>{state.appliedRevision.commit}</dd>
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
							<p className={styles.muted}>
								La etiqueta «Acciones» describe tu propuesta o lo que hiciste;
								no demuestra por sí sola que el cambio se haya ejecutado. La
								ejecución real se comprueba con la revisión aplicada y sus
								resultados.
							</p>
							<div className={styles.actions}>
								<button
									type="button"
									onClick={() => openApp('nubeandinaVsCode')}
								>
									Abrir Visual Studio Code
								</button>
								<button
									type="button"
									disabled={submitDisabled || !work.decision.trim()}
									onClick={() => void submitDecision()}
								>
									Guardar decisión
								</button>
							</div>
							<div className={styles.actions}>
								<button
									type="button"
									disabled={
										submitDisabled ||
										!work.decision.trim() ||
										(!work.requiresReview && state.appliedRevision.number < 1)
									}
									onClick={() => void confirmIntervention()}
								>
									Continuar a verificación
								</button>
							</div>
							{!work.requiresReview && state.appliedRevision.number < 1 ? (
								<p className={styles.notice}>
									Aplica una revisión desde Visual Studio Code antes de pasar a
									verificación.
								</p>
							) : null}
							<details>
								<summary>Continuar con la intervención pendiente</summary>
								<label className={styles.checkbox}>
									<input
										type="checkbox"
										checked={declareNoIntervention}
										onChange={(event) =>
											setDeclareNoIntervention(event.target.checked)
										}
									/>
									No he aplicado una intervención y quiero conservar ese estado
									en mi entrega.
								</label>
								<div className={styles.actions}>
									<button
										type="button"
										disabled={
											submitDisabled ||
											!declareNoIntervention ||
											!work.decision.trim()
										}
										onClick={() => void continueWithoutIntervention()}
									>
										Continuar con la intervención pendiente
									</button>
								</div>
							</details>
						</div>
					) : null}

					{selected === 3 && canWork ? (
						<div className={styles.form}>
							<p className={styles.description}>
								<strong>Consigna</strong> Comprueba cómo responde la revisión
								aplicada a las sesiones que elijas. Contrasta el funcionamiento
								habitual con el comportamiento investigado y explica qué
								muestran los resultados.
							</p>
							{frozen ? (
								<div className={styles.deliverablePreview}>
									<p className={styles.label}>Interpretación conservada</p>
									<p className={styles.previewText}>
										{work.deliverables.interpretation
											? caseSelectionText(work.deliverables.interpretation)
											: work.interpretation}
									</p>
									<p className={styles.muted}>
										La entrega está conservada. Puedes consultar sus resultados,
										pero no modificarla salvo que la reabras.
									</p>
								</div>
							) : (
								<DeliverableNotesPanel
									kind="interpretation"
									allowedTypes={ALLOWED_TYPES.interpretation}
									notes={notes}
									selection={work.deliverableDrafts.interpretation}
									onChange={(selection) =>
										updateDeliverable('interpretation', selection)
									}
									onCreateNote={() => void registry?.openGeneralAnnotation()}
									disabled={frozen || submitDisabled}
								/>
							)}
							{!frozen ? (
								<>
									<section aria-label="Comprobación legítima">
										<h3>Sesión legítima</h3>
										{routineOptions.length === 0 ? (
											<p className={styles.notice}>
												No hay comprobaciones de sesiones legítimas en la
												revisión aplicada. Abre NubeAndina, retoma una sesión o
												ejecuta una muestra habitual.
											</p>
										) : (
											<div className={styles.notePickList}>
												{routineOptions.map((execution) => (
													<label key={execution.id} className={styles.notePick}>
														<input
															type="radio"
															name="nd-routine"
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
															{execution.id} · {execution.fixtureId}
														</span>
														<span className={styles.notePickExcerpt}>
															{execution.status} · {execution.reason} · revisión{' '}
															{execution.revisionId}
														</span>
													</label>
												))}
											</div>
										)}
									</section>
									<section aria-label="Comprobación de contraste">
										<h3>Muestra de contraste</h3>
										{contrastOptions.length === 0 ? (
											<p className={styles.notice}>
												Aún no hay una comprobación de contraste en la revisión
												aplicada. Ejecuta una muestra de S03–S09 desde
												NubeAndina.
											</p>
										) : (
											<div className={styles.notePickList}>
												{contrastOptions.map((execution) => (
													<label key={execution.id} className={styles.notePick}>
														<input
															type="radio"
															name="nd-contrast"
															checked={
																work.selectedContrastExecutionId ===
																execution.id
															}
															onChange={() =>
																store.updateWork({
																	selectedContrastExecutionId: execution.id,
																})
															}
															disabled={submitDisabled}
														/>
														<span className={styles.notePickTitle}>
															{execution.id} · {execution.fixtureId}
														</span>
														<span className={styles.notePickExcerpt}>
															{execution.status} · {execution.reason} · revisión{' '}
															{execution.revisionId}
														</span>
													</label>
												))}
											</div>
										)}
									</section>
								</>
							) : null}
							{staleSelection ? (
								<p className={styles.notice}>
									Una comprobación seleccionada pertenece a otra revisión.
									Puedes conservarla como comparación histórica, pero no
									demuestra cómo responde la versión que vas a entregar.
								</p>
							) : null}
							<dl className={styles.configuration}>
								<dt>Revisión aplicada</dt>
								<dd>{state.appliedRevision.id}</dd>
								<dt>Comprobación legítima</dt>
								<dd>{work.selectedRoutineExecutionId ?? 'Sin seleccionar'}</dd>
								<dt>Comprobación de contraste</dt>
								<dd>{work.selectedContrastExecutionId ?? 'Sin seleccionar'}</dd>
								<dt>Pruebas pendientes</dt>
								<dd>{work.pendingChecks ?? 'Ninguna declarada'}</dd>
							</dl>
							{!frozen ? (
								<>
									<div className={styles.actions}>
										<button
											type="button"
											onClick={() => openApp('nubeandinaPortal', 'samples')}
										>
											Abrir NubeAndina
										</button>
										<button
											type="button"
											disabled={submitDisabled}
											onClick={() => setConfirmDelivery(true)}
										>
											Entregar versión y comprobaciones
										</button>
									</div>
									<details>
										<summary>Entregar con comprobaciones pendientes</summary>
										<label className={styles.checkbox}>
											<input
												type="checkbox"
												checked={pendingDeclaration}
												onChange={(event) =>
													setPendingDeclaration(event.target.checked)
												}
											/>
											Declaro que faltan comprobaciones actuales y quiero
											conservar esa limitación en la entrega.
										</label>
										<label className={styles.field}>
											Qué falta y por qué
											<textarea
												value={pendingText}
												onChange={(event) => setPendingText(event.target.value)}
											/>
										</label>
										<div className={styles.actions}>
											<button
												type="button"
												disabled={
													submitDisabled ||
													!pendingDeclaration ||
													!pendingText.trim()
												}
												onClick={() => {
													setConfirmDelivery(false)
													void submitArtifact(
														pendingText.trim() ||
															'Comprobaciones pendientes declaradas.',
													)
												}}
											>
												Entregar con comprobaciones pendientes
											</button>
										</div>
									</details>
									{work.pendingChecks ? (
										<div className={styles.actions}>
											<p className={styles.muted}>
												Declaración conservada: {work.pendingChecks}
											</p>
											<button
												type="button"
												onClick={() =>
													store.updateWork({ pendingChecks: null })
												}
											>
												Quitar declaración de pruebas pendientes
											</button>
										</div>
									) : null}
								</>
							) : null}
							{confirmDelivery && !frozen ? (
								<div
									className={styles.deliverablePreview}
									role="dialog"
									aria-modal="false"
								>
									<p className={styles.previewText}>
										Vas a entregar la revisión aplicada y las comprobaciones
										seleccionadas. Después de confirmar, estos elementos
										quedarán conservados sin cambios.
									</p>
									{hasPendingSelection ? (
										<p className={styles.notice}>
											Faltan comprobaciones actuales. Si entregas así, declara
											qué falta antes de continuar.
										</p>
									) : null}
									<div className={styles.actions}>
										<button
											type="button"
											onClick={() => setConfirmDelivery(false)}
										>
											Volver
										</button>
										<button
											type="button"
											disabled={busy || hasPendingSelection}
											onClick={() => {
												setConfirmDelivery(false)
												void submitArtifact(null)
											}}
										>
											Confirmar entrega
										</button>
									</div>
								</div>
							) : null}
							{frozen && !state.reportSubmitted ? (
								<div className={styles.actions}>
									<button
										type="button"
										disabled={busy}
										onClick={() => setConfirmReopen(true)}
									>
										Reabrir entrega técnica
									</button>
								</div>
							) : null}
							{confirmReopen ? (
								<div className={styles.deliverablePreview}>
									<p className={styles.previewText}>
										La versión anterior se conservará como antecedente. Las
										nuevas conclusiones deberán identificar la versión que
										finalmente presentes.
									</p>
									<div className={styles.actions}>
										<button
											type="button"
											onClick={() => setConfirmReopen(false)}
										>
											Volver
										</button>
										<button
											type="button"
											disabled={busy}
											onClick={() => {
												setConfirmReopen(false)
												void reopenTechnical()
											}}
										>
											Confirmar reapertura
										</button>
									</div>
								</div>
							) : null}
							{work.delivery ? (
								<section
									className={styles.review}
									aria-label="Comprobaciones técnicas"
								>
									<h3>Comprobaciones técnicas de la versión</h3>
									<ul>
										{work.verification?.checks.map((check) => (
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
							{work.delivery?.executions.length ? (
								<details>
									<summary>Comprobaciones conservadas en la entrega</summary>
									<div className={styles.entries}>
										{work.delivery.executions.map((execution) => (
											<div key={execution.id} className={styles.entry}>
												<NdExecutionDetails execution={execution} />
											</div>
										))}
									</div>
								</details>
							) : null}
						</div>
					) : null}

					{selected === 4 && canWork ? (
						<div className={styles.form}>
							<p className={styles.description}>
								<strong>Consigna</strong> Comunica qué ocurrió, qué intervención
								entregaste y qué pudiste comprobar. Explica el alcance de tus
								conclusiones y los asuntos que siguen pendientes.
							</p>
							<p className={styles.notice}>
								La entrega técnica está conservada. El informe se vincula a esa
								versión y a sus resultados.
							</p>
							{state.reportSubmitted ? (
								<div className={styles.deliverablePreview}>
									<p className={styles.label}>Informe presentado</p>
									<p className={styles.previewText}>{work.reportDraft}</p>
								</div>
							) : (
								<>
									{ND_REPORT_FIELDS.map(([key, label]) => (
										<label key={key} className={styles.field}>
											{label}
											<textarea
												value={work.reportFields[key]}
												onChange={(event) =>
													updateReportField(key, event.target.value)
												}
												disabled={submitDisabled}
											/>
										</label>
									))}
									<DeliverableNotesPanel
										kind="report"
										allowedTypes={ALLOWED_TYPES.report}
										notes={notes}
										selection={work.deliverableDrafts.report}
										onChange={updateReportNotes}
										onCreateNote={() => void registry?.openGeneralAnnotation()}
										disabled={submitDisabled}
									/>
									<p className={styles.muted}>
										Admite respuestas breves, notas seleccionadas y
										declaraciones de desconocimiento. Una entrega incompleta
										puede cerrarse de forma explícita.
									</p>
								</>
							)}
							{!state.reportSubmitted ? (
								<div className={styles.actions}>
									<button
										type="button"
										disabled={submitDisabled}
										onClick={() => void saveReport()}
									>
										Guardar borrador
									</button>
									<button
										type="button"
										disabled={submitDisabled || !reportText().trim()}
										onClick={() => setConfirmReport(true)}
									>
										Presentar informe y cerrar entrega
									</button>
								</div>
							) : null}
							{confirmReport && !state.reportSubmitted ? (
								<div className={styles.deliverablePreview}>
									<p className={styles.previewText}>
										Se conservarán el informe, la versión entregada y sus
										evidencias. Después del cierre podrás consultarlos, pero no
										modificarlos dentro de esta entrega.
									</p>
									<div className={styles.actions}>
										<button
											type="button"
											onClick={() => setConfirmReport(false)}
										>
											Volver
										</button>
										<button
											type="button"
											disabled={busy}
											onClick={() => {
												setConfirmReport(false)
												void submitReport()
											}}
										>
											Confirmar y presentar
										</button>
									</div>
								</div>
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
							{state.reportSubmitted ? (
								<section
									className={styles.review}
									aria-label="Cierre narrativo"
								>
									<h3>Resultado de las comprobaciones</h3>
									{ndClosureMessages(work.verification).map((closure) => (
										<p key={closure}>{closure}</p>
									))}
									{work.delivery ? (
										<ul>
											{work.verification?.checks.map((check) => (
												<li key={check.id}>
													<span
														className={
															check.passed ? styles.done : styles.failed
														}
													>
														{check.id}
													</span>
													<span>{check.evidence}</span>
												</li>
											))}
										</ul>
									) : null}
								</section>
							) : null}
							{complete ? (
								<p className={styles.notice}>
									Productos entregados. La valoración del razonamiento requiere
									revisión docente; este registro no certifica por sí solo una
									competencia.
								</p>
							) : null}
							{state.reportSubmitted ? (
								<p className={styles.muted}>
									Esta entrega está cerrada. Puedes consultar el trabajo y sus
									resultados.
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
