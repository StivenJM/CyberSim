import {
	type CaseDeliverableKind,
	type CaseNoteSelection,
	caseDiagnosisSelectionReady,
	caseDiagnosisWithoutNotes,
	caseSelectionNotes,
	caseSelectionText,
	taClosureMessages,
	taInventoryLabel,
} from '@cybersim/exercises'
import type { ActivityNoteType } from '@cybersim/scenario-contract'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'

import { useOptionalActivityRegistry } from '../../activity-registry/ActivityRegistryProvider'
import { DeliverableNotesPanel } from '../../andinapay/components/DeliverableNotesPanel'
import styles from '../../andinapay/styles/AndinaPayPartida.module.css'
import { useTalentoAndinoCase } from '../hooks/useTalentoAndinoCase'
import {
	TA_PHASES,
	talentoAndinoPhaseIndex,
	talentoAndinoRequirements,
} from '../state/phases'
import type { TaPortalView } from '../windowRequests'
import { requestTaLaunch, requestTaWindow } from '../windowRequests'

const ALLOWED_TYPES: Record<CaseDeliverableKind, readonly ActivityNoteType[]> =
	{
		diagnosis: ['observation'],
		decision: ['action'],
		interpretation: ['observation', 'action'],
		report: ['observation', 'action'],
	}

const INTRO_PARAGRAPHS = [
	'TalentoAndino es una bolsa de empleo donde los postulantes cargan su hoja de vida y una fotografía para que los reclutadores revisen sus postulaciones.',
	'El área de Reclutamiento ha reportado páginas que nadie diseñó, archivos que no reconoce y episodios de lentitud durante la noche. Todavía no se ha establecido si todos esos hechos tienen la misma causa.',
	'Trabajas con el equipo de desarrollo para investigar el reporte y preparar una intervención dentro del entorno de prueba. Necesitamos conservar las postulaciones legítimas, documentar lo que encuentres y explicar qué pudiste comprobar y qué sigue siendo incierto.',
]

const RESPONSIBILITY =
	'Investiga cómo recibe, guarda y entrega archivos el portal. Presenta una explicación inicial respaldada por tus observaciones; después prepara una intervención, comprueba sus efectos y entrega un informe con los resultados y los aspectos pendientes.'

const RESOURCES =
	'En el PC de TalentoAndino encontrarás Correo, el Portal TalentoAndino y Visual Studio Code. El portal reúne las postulaciones de prueba, los archivos almacenados, los registros y las comprobaciones. Visual Studio Code contiene los requisitos y los archivos del servicio.'

const CONDITIONS =
	'Trabajarás con documentos de laboratorio y datos ficticios. Puedes investigar los materiales en el orden que consideres útil. Guarda las observaciones que quieras conservar; consultar una pantalla o recibir una confirmación no significa que una explicación haya sido validada.'

const CONTINUE_INITIAL =
	'Continuar con la revisión actual sin aplicar una intervención nueva; conservaré el estado observado para comprobar sus efectos.'

export default function TalentoAndinoPartida() {
	const snapshot = useTalentoAndinoCase()
	const { state, work, store } = snapshot
	const current = talentoAndinoPhaseIndex(snapshot)
	const [selected, setSelected] = useState(current)
	const [busy, setBusy] = useState(false)
	const [message, setMessage] = useState('')
	const [error, setError] = useState('')
	const [confirmDelivery, setConfirmDelivery] = useState(false)
	const [confirmDiagnosis, setConfirmDiagnosis] = useState(false)
	const [amendment, setAmendment] = useState('')
	const [omission, setOmission] = useState('')
	const registry = useOptionalActivityRegistry()
	const navigate = useNavigate()
	const notes = registry?.notes ?? []
	const requirements = talentoAndinoRequirements(snapshot)
	const phase = TA_PHASES[selected]
	const canWork = selected <= current
	const complete = state.reportSubmitted && Boolean(work.closureReceipt)
	const frozen = state.artifactSubmitted

	useEffect(() => {
		setSelected(current)
	}, [current])

	useEffect(() => {
		store.markNoticeShown()
	}, [store])

	const openApp = (
		window:
			| 'talentoandinoCorreo'
			| 'talentoandinoPortal'
			| 'talentoandinoVsCode',
		view?: TaPortalView,
	) => {
		requestTaWindow({ window, view })
		requestTaLaunch()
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
			store.updateWork({
				deliverableDrafts: {
					...work.deliverableDrafts,
					diagnosis: {
						notes: [],
						additionalText: 'No lo sé',
						omitNotes: true,
					},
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

	const addAmendment = () =>
		perform(async () => {
			await store.run({ kind: 'add_amendment', text: amendment })
			setAmendment('')
		}, 'Ampliación conservada sin reemplazar la explicación inicial.')

	const confirmIntervention = (continueInitial: boolean) =>
		perform(
			async () => {
				if (continueInitial) {
					store.updateWork({
						decision: work.decision.trim() || CONTINUE_INITIAL,
					})
				}
				await store.run({ kind: 'confirm_intervention', continueInitial })
			},
			continueInitial
				? 'Decisión conservada. Podemos comprobar cómo responde el estado actual.'
				: 'Paso a verificación confirmado. La revisión aplicada será la que se compruebe.',
		)

	const addOmission = () =>
		perform(async () => {
			await store.run({ kind: 'declare_omission', text: omission })
			setOmission('')
		}, 'Omisión declarada y conservada junto con la entrega.')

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

	const deliverableAllowed = ALLOWED_TYPES
	const submitDisabled =
		busy ||
		(registry?.readOnly ?? false) ||
		snapshot.persistence?.status === 'initializing' ||
		snapshot.persistence?.activityAttemptId !== registry?.attemptId

	const selectedExecutions = state.executions.filter((execution) =>
		work.selectedExecutionIds.includes(execution.id),
	)
	const currentExecutions = state.executions.filter(
		(execution) => execution.revisionId === state.appliedRevision.id,
	)

	return (
		<main className={styles.page} aria-label="Partida de TalentoAndino">
			<header className={styles.intro}>
				<p className={styles.eyebrow}>TalentoAndino · Respuesta a incidentes</p>
				<h1>TalentoAndino: archivos inesperados</h1>
				{INTRO_PARAGRAPHS.map((paragraph) => (
					<p key={paragraph}>{paragraph}</p>
				))}
				<details>
					<summary>Tu responsabilidad</summary>
					<p>{RESPONSIBILITY}</p>
				</details>
				<details>
					<summary>Recursos disponibles</summary>
					<p>{RESOURCES}</p>
				</details>
				<details>
					<summary>Condiciones de trabajo</summary>
					<p>{CONDITIONS}</p>
				</details>
			</header>

			<div className={styles.overview}>
				<div>
					<h2>Fases del caso</h2>
					<p aria-live="polite">
						{complete
							? 'Productos entregados · Revisión docente pendiente'
							: `En curso: fase ${current + 1} de ${TA_PHASES.length} · ${TA_PHASES[current].name}`}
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

			<nav aria-label="Fases de TalentoAndino" className={styles.phases}>
				{TA_PHASES.map((entry, index) => (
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
						aria-controls="talentoandino-phase-content"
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
					id="talentoandino-phase-content"
					className={styles.phaseContent}
					aria-labelledby="talentoandino-phase-title"
				>
					<p className={styles.eyebrow}>
						Fase {selected + 1} de {TA_PHASES.length}
						{selected !== current ? ' · Consulta' : ''}
					</p>
					<h2 id="talentoandino-phase-title">{phase.name}</h2>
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
								onClick={() => openApp('talentoandinoCorreo')}
							>
								Abrir Correo
							</button>
							<button
								type="button"
								onClick={() => openApp('talentoandinoPortal', 'applications')}
							>
								Abrir Portal TalentoAndino
							</button>
							<button
								type="button"
								onClick={() => openApp('talentoandinoVsCode')}
							>
								Abrir Visual Studio Code
							</button>
							<p className={styles.muted}>
								La barra lateral permite volver a Oficina o a esta Partida sin
								perder el progreso.
							</p>
						</div>
					) : null}

					{selected === 1 && canWork ? (
						<div className={styles.form}>
							{state.sealedDiagnosis !== null ? (
								<>
									<div className={styles.deliverablePreview}>
										<p className={styles.label}>Diagnóstico presentado</p>
										<p className={styles.previewText}>
											{work.deliverables.diagnosis
												? caseSelectionText(work.deliverables.diagnosis)
												: state.sealedDiagnosis}
										</p>
										{work.deliverables.diagnosis ? (
											<p className={styles.meta}>
												{caseDiagnosisWithoutNotes(work.deliverables.diagnosis)
													? 'Presentado sin notas seleccionadas.'
													: `${caseSelectionNotes(work.deliverables.diagnosis).length} notas de Observaciones presentadas.`}
											</p>
										) : null}
									</div>
									<label className={styles.fullWidth}>
										Ampliación posterior (opcional)
										<textarea
											value={amendment}
											maxLength={5000}
											rows={3}
											onChange={(event) => setAmendment(event.target.value)}
										/>
									</label>
									<div className={styles.actions}>
										<button
											type="button"
											disabled={submitDisabled || !amendment.trim()}
											onClick={() => void addAmendment()}
										>
											Guardar ampliación
										</button>
									</div>
									{state.amendments.length > 0 ? (
										<div className={styles.deliverablePreview}>
											<p className={styles.label}>Ampliaciones conservadas</p>
											{state.amendments.map((entry) => (
												<p key={entry.id} className={styles.previewText}>
													{entry.text}
												</p>
											))}
										</div>
									) : null}
								</>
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
									{state.draft
										? 'Borrador sin guardar'
										: state.savedRevision
											? `Revisión ${state.savedRevision.id} guardada sin aplicar`
											: 'Sin cambios pendientes'}
								</dd>
								<dt>Inventario aplicado</dt>
								<dd>
									{state.appliedRevision.inventory.length === 0
										? 'Sin acciones'
										: state.appliedRevision.inventory
												.map((action) => taInventoryLabel(action))
												.join(', ')}
								</dd>
								<dt>Decisión registrada</dt>
								<dd>{work.decision.trim() ? 'Sí' : 'Pendiente'}</dd>
							</dl>
							<div className={styles.actions}>
								<button
									type="button"
									onClick={() => openApp('talentoandinoVsCode')}
								>
									Abrir Visual Studio Code
								</button>
								<button
									type="button"
									onClick={() => openApp('talentoandinoPortal', 'files')}
								>
									Preparar inventario en el portal
								</button>
								<button
									type="button"
									disabled={submitDisabled || !work.decision.trim()}
									onClick={() => void confirmIntervention(false)}
								>
									Pasar a verificación
								</button>
								{state.appliedRevision.number < 1 ? (
									<button
										type="button"
										disabled={submitDisabled}
										onClick={() => void confirmIntervention(true)}
									>
										Continuar con la revisión actual
									</button>
								) : null}
							</div>
							{state.appliedRevision.number < 1 ? (
								<p className={styles.notice}>
									Si no aplicas una revisión nueva, puedes continuar con la
									revisión actual. Ese camino registra que no hubo una
									intervención aplicada y permite observar un desempeño
									incompleto.
								</p>
							) : null}
						</div>
					) : null}

					{selected === 3 && canWork ? (
						<div className={styles.form}>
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
							<section aria-label="Comprobaciones seleccionadas">
								<h3>Comprobaciones seleccionadas</h3>
								{selectedExecutions.length === 0 ? (
									<p className={styles.notice}>
										No has seleccionado comprobaciones propias. Puedes
										seleccionarlas en el portal o declarar una omisión.
									</p>
								) : (
									<ul className={styles.requirements}>
										{selectedExecutions.map((execution) => (
											<li key={execution.id}>
												<span className={styles.done}>✓</span>
												<span>
													{execution.id} · {execution.revisionId}
													<small>
														{execution.cannotInterpret
															? 'Sin interpretación declarada'
															: execution.interpretation}
													</small>
												</span>
											</li>
										))}
									</ul>
								)}
								<p className={styles.muted}>
									{currentExecutions.length} comprobación(es) pertenecen a la
									revisión aplicada.
								</p>
								<label className={styles.fullWidth}>
									Declarar una omisión o comprobación pendiente
									<textarea
										value={omission}
										maxLength={500}
										rows={2}
										onChange={(event) => setOmission(event.target.value)}
									/>
								</label>
								<div className={styles.actions}>
									<button
										type="button"
										disabled={submitDisabled || !omission.trim()}
										onClick={() => void addOmission()}
									>
										Declarar omisión
									</button>
									<button
										type="button"
										onClick={() => openApp('talentoandinoPortal', 'checks')}
									>
										Abrir Comprobaciones
									</button>
								</div>
								{work.declaredOmissions.length > 0 ? (
									<ul className={styles.requirements}>
										{work.declaredOmissions.map((entry, index) => (
											<li key={entry}>
												<span className={styles.pending}>!</span>
												<span>
													{entry}
													<small>Omisión declarada</small>
												</span>
												<button
													type="button"
													disabled={frozen}
													onClick={() =>
														void perform(
															() =>
																store.run({
																	kind: 'remove_omission',
																	index,
																}),
															'Omisión retirada.',
														)
													}
												>
													Retirar
												</button>
											</li>
										))}
									</ul>
								) : null}
							</section>
							<dl className={styles.configuration}>
								<dt>Revisión a entregar</dt>
								<dd>
									{state.appliedRevision.id} · {state.appliedRevision.label}
								</dd>
								<dt>Inventario entregado</dt>
								<dd>
									{state.appliedRevision.inventory.length === 0
										? 'Sin acciones'
										: state.appliedRevision.inventory
												.map((action) => taInventoryLabel(action))
												.join(', ')}
								</dd>
								<dt>Comprobaciones seleccionadas</dt>
								<dd>{work.selectedExecutionIds.length}</dd>
								<dt>Omisiones declaradas</dt>
								<dd>{work.declaredOmissions.length}</dd>
							</dl>
							{!frozen ? (
								<div className={styles.actions}>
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
										Vas a entregar la revisión aplicada y el estado de archivos
										correspondiente, junto con las comprobaciones seleccionadas.
										Después de confirmar, estos elementos quedarán conservados
										sin cambios.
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
									{taClosureMessages(work.verification).map((closure) => (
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
