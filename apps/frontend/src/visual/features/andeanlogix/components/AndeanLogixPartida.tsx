import {
	AL_REPORT_FIELD_LABELS,
	type AlCaseWork,
	type AlExecution,
	type AlReportFields,
	alClosureMessages,
	alReportDraft,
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
import {
	alCurrentRevisionLabel,
	alResultTitle,
	alRevisionLabel,
} from '../engine'
import { useAndeanLogixCase } from '../hooks/useAndeanLogixCase'
import {
	ANDEANLOGIX_PHASES,
	andeanLogixPhaseIndex,
	andeanLogixRequirements,
} from '../state/phases'
import alStyles from '../styles/AndeanLogix.module.css'
import {
	type AlPortalView,
	requestAlLaunch,
	requestAlWindow,
} from '../windowRequests'
import { ExecutionResult } from './ExecutionResult'

const ALLOWED_TYPES: Record<CaseDeliverableKind, readonly ActivityNoteType[]> =
	{
		diagnosis: ['observation'],
		decision: ['action'],
		interpretation: ['observation', 'action'],
		report: ['observation', 'action'],
	}

const INTRO_PARAGRAPHS = [
	'AndeanLogix es una empresa ecuatoriana de logística. Sus clientes consultan el seguimiento de envíos y el personal interno utiliza un panel para gestionar operaciones.',
	'Soporte reportó varios envíos cancelados que ningún operador reconoce. Necesitamos investigar qué ocurrió y conservar la información disponible.',
	'Formas parte del equipo técnico encargado del caso. Revisa el aviso, contrástalo con los materiales del servicio, presenta una explicación inicial y prepara una intervención. Después comprueba sus efectos y comunica qué pudiste demostrar y qué sigue pendiente.',
]

const RESOURCES_TEXT =
	'En el PC de AndeanLogix encontrarás Correo, el Portal AndeanLogix, Visual Studio Code y el Inspector de peticiones. Puedes guardar observaciones sobre los elementos que revises y utilizarlas en tus entregas.'

const CONDITIONS_TEXT =
	'Trabajarás con datos ficticios en un entorno aislado. Las pruebas utilizan copias independientes de los datos y no afectan envíos reales. Puedes consultar los materiales del caso y repetir pruebas. La entrega conserva la versión que elijas, sus resultados y tus explicaciones. Terminar el expediente no significa que la intervención haya sido correcta.'

const REPORT_KEYS = [
	'occurred',
	'impact',
	'cause',
	'intervention',
	'checks',
	'pending',
] as const

function TextField({
	id,
	label,
	value,
	onChange,
	disabled = false,
	rows = 3,
}: {
	readonly id: string
	readonly label: string
	readonly value: string
	readonly onChange: (value: string) => void
	readonly disabled?: boolean
	readonly rows?: number
}) {
	return (
		<div className={styles.field}>
			<label htmlFor={id}>{label}</label>
			<textarea
				id={id}
				value={value}
				onChange={(event) => onChange(event.target.value)}
				disabled={disabled}
				rows={rows}
				maxLength={20000}
			/>
		</div>
	)
}

export default function AndeanLogixPartida() {
	const snapshot = useAndeanLogixCase()
	const { state, work, store } = snapshot
	const current = andeanLogixPhaseIndex(snapshot)
	const [selected, setSelected] = useState(current)
	const [busy, setBusy] = useState(false)
	const [message, setMessage] = useState('')
	const [error, setError] = useState('')
	const [confirmDiagnosis, setConfirmDiagnosis] = useState(false)
	const [confirmDelivery, setConfirmDelivery] = useState(false)
	const [confirmFinal, setConfirmFinal] = useState(false)
	const registry = useOptionalActivityRegistry()
	const navigate = useNavigate()
	const notes = registry?.notes ?? []
	const requirements = andeanLogixRequirements(snapshot)
	const phase = ANDEANLOGIX_PHASES[selected]
	const canWork = selected <= current
	const complete =
		state.reportSubmitted && Boolean(snapshot.persistence?.finalReceipt)
	const frozen = state.artifactSubmitted
	const decisionSelection = work.deliverableDrafts.decision
	const reportSelection = work.deliverableDrafts.report
	const reportText = reportSelection
		? caseSelectionText(reportSelection)
		: alReportDraft(work.reportFields)
	const reportReady =
		Boolean(reportText.trim()) &&
		(reportSelection !== null ||
			REPORT_KEYS.every(
				(key) =>
					work.reportFields[key].trim() !== '' ||
					work.reportFields.pendingDeclared.includes(key),
			))

	useEffect(() => {
		setSelected(current)
	}, [current])

	const openApp = (
		window:
			| 'andeanlogixCorreo'
			| 'andeanlogixPortal'
			| 'andeanlogixVsCode'
			| 'andeanlogixInspector',
		view?: AlPortalView,
	) => {
		store.updateWork({ briefingAcknowledged: true })
		requestAlWindow({ window, view })
		requestAlLaunch()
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
			deliverableDrafts: AlCaseWork['deliverableDrafts']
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

	const registerDecision = async () => {
		const record = work.decisionRecord
		const text = decisionSelection
			? caseSelectionText(decisionSelection)
			: [record.change, record.discarded, record.preserve]
					.map((value) => value.trim())
					.filter(Boolean)
					.join('\n')
		if (!text.trim() && !record.declaredEmpty) {
			setError(
				'Registra el cambio, la alternativa descartada o la declaración de entrega sin explicación.',
			)
			return
		}
		await perform(
			() => store.run({ kind: 'register_decision', record, text }),
			'Decisión registrada.',
		)
	}

	const confirmIntervention = async () => {
		await perform(
			() => store.run({ kind: 'confirm_intervention' }),
			'Paso a verificación confirmado.',
		)
	}

	const selectExecution = (execution: AlExecution) => {
		const currentIds = work.selectedExecutionIds
		const next = currentIds.includes(execution.id)
			? currentIds.filter((id) => id !== execution.id)
			: [...currentIds, execution.id]
		store.updateWork({ selectedExecutionIds: next })
	}

	const sealInterpretation = async () => {
		if (
			work.selectedExecutionIds.length === 0 &&
			!work.evidencePendingDeclared
		) {
			setError(
				'Selecciona al menos una prueba o declara que entregarás con evidencia pendiente.',
			)
			return
		}
		await perform(
			() =>
				store.run({
					kind: 'seal_interpretation',
					selectedIds: work.selectedExecutionIds,
					interpretation: work.interpretation,
					evidencePending: work.evidencePendingDeclared,
				}),
			'Interpretación guardada con las pruebas seleccionadas.',
		)
	}

	const deliverVersion = async (pendingOverride?: boolean) => {
		setBusy(true)
		setError('')
		setMessage('')
		const evidencePending = pendingOverride ?? work.evidencePendingDeclared
		try {
			if (work.selectedExecutionIds.length === 0 && !evidencePending)
				throw new Error(
					'Selecciona al menos una prueba o declara la evidencia pendiente.',
				)
			await store.run({
				kind: 'seal_interpretation',
				selectedIds: work.selectedExecutionIds,
				interpretation: work.interpretation,
				evidencePending,
			})
			await store.run({ kind: 'submit_artifact' })
			const receipt = store.getSnapshot().persistence?.receipts.at(-1)
			if (receipt) {
				void registry?.record('delivery.confirmed', [], {
					deliveryId: receipt.operationId,
				})
			}
			setMessage(
				'Revisión entregada y conservada. Puedes completar el informe final.',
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

	const deliverWithPendingEvidence = async () => {
		store.updateWork({ evidencePendingDeclared: true })
		await deliverVersion(true)
	}

	const updateReportField = (key: keyof AlReportFields, value: string) => {
		const fields: AlReportFields = {
			...work.reportFields,
			[key]: value,
		}
		store.updateWork({
			reportFields: fields,
			reportDraft: reportSelection
				? caseSelectionText(reportSelection)
				: alReportDraft(fields),
		})
	}

	const toggleReportPending = (key: keyof AlReportFields) => {
		const pendingDeclared = work.reportFields.pendingDeclared.includes(key)
			? work.reportFields.pendingDeclared.filter((entry) => entry !== key)
			: [...work.reportFields.pendingDeclared, key]
		const fields: AlReportFields = { ...work.reportFields, pendingDeclared }
		store.updateWork({
			reportFields: fields,
			reportDraft: reportSelection
				? caseSelectionText(reportSelection)
				: alReportDraft(fields),
		})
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

	const submitDisabled =
		busy ||
		(registry?.readOnly ?? false) ||
		snapshot.persistence?.status === 'initializing' ||
		snapshot.persistence?.activityAttemptId !== registry?.attemptId

	const currentExecutions = state.executions.filter(
		(execution) => execution.revisionId === state.appliedRevision.id,
	)
	const otherExecutions = state.executions.filter(
		(execution) => execution.revisionId !== state.appliedRevision.id,
	)

	return (
		<main className={styles.page} aria-label="Partida de AndeanLogix">
			<header className={styles.intro}>
				<p className={styles.eyebrow}>AndeanLogix · Respuesta a incidentes</p>
				<h1>AndeanLogix</h1>
				{INTRO_PARAGRAPHS.map((paragraph) => (
					<p key={paragraph}>{paragraph}</p>
				))}
				<details>
					<summary>Recursos del caso</summary>
					<p>{RESOURCES_TEXT}</p>
				</details>
				<details>
					<summary>Condiciones del intento</summary>
					<p>{CONDITIONS_TEXT}</p>
				</details>
			</header>

			<div className={styles.overview}>
				<div>
					<h2>Fases del caso</h2>
					<p aria-live="polite">
						{complete
							? 'Productos entregados · Revisión docente pendiente'
							: `En curso: fase ${current + 1} de ${ANDEANLOGIX_PHASES.length} · ${ANDEANLOGIX_PHASES[current].name}`}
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

			<nav aria-label="Fases de AndeanLogix" className={styles.phases}>
				{ANDEANLOGIX_PHASES.map((entry, index) => (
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
						aria-controls="andeanlogix-phase-content"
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
					id="andeanlogix-phase-content"
					className={styles.phaseContent}
					aria-labelledby="andeanlogix-phase-title"
				>
					<p className={styles.eyebrow}>
						Fase {selected + 1} de {ANDEANLOGIX_PHASES.length}
						{selected !== current ? ' · Consulta' : ''}
					</p>
					<h2 id="andeanlogix-phase-title">{phase.name}</h2>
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
								onClick={() => openApp('andeanlogixCorreo')}
							>
								Abrir Correo
							</button>
							<button
								type="button"
								onClick={() => openApp('andeanlogixPortal', 'tracking')}
							>
								Abrir Portal AndeanLogix
							</button>
							<button
								type="button"
								onClick={() => openApp('andeanlogixInspector')}
							>
								Abrir Inspector de peticiones
							</button>
							<button
								type="button"
								onClick={() => openApp('andeanlogixVsCode')}
							>
								Abrir Visual Studio Code
							</button>
							<p className={styles.muted}>
								Lee el aviso del incidente en Correo. Puedes guardar notas sobre
								los elementos que selecciones mientras investigas.
							</p>
						</div>
					) : null}

					{selected === 1 && canWork ? (
						<div className={styles.form}>
							<p className={styles.description}>
								<strong>Consigna</strong> Explica qué crees que ocurrió y en qué
								observaciones te apoyas. Distingue lo comprobado de lo que
								todavía necesitas verificar.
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
											Presentar «No lo sé»
										</button>
									</div>
								</>
							)}
						</div>
					) : null}

					{selected === 2 && canWork ? (
						<div className={styles.form}>
							<p className={styles.description}>
								<strong>Consigna</strong> Decide qué cambiar en el servicio y
								justifica tu elección. Guarda y aplica la revisión que quieras
								comprobar, procurando conservar el trabajo autorizado.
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
								<>
									<TextField
										id="al-decision-change"
										label="¿Qué cambiarás y por qué?"
										value={work.decisionRecord.change}
										onChange={(value) =>
											store.updateWork({
												decisionRecord: {
													...work.decisionRecord,
													change: value,
												},
											})
										}
										disabled={submitDisabled}
									/>
									<TextField
										id="al-decision-discard"
										label="¿Qué alternativa descartas?"
										value={work.decisionRecord.discarded}
										onChange={(value) =>
											store.updateWork({
												decisionRecord: {
													...work.decisionRecord,
													discarded: value,
												},
											})
										}
										disabled={submitDisabled}
									/>
									<TextField
										id="al-decision-preserve"
										label="¿Qué funcionamiento necesitas conservar?"
										value={work.decisionRecord.preserve}
										onChange={(value) =>
											store.updateWork({
												decisionRecord: {
													...work.decisionRecord,
													preserve: value,
												},
											})
										}
										disabled={submitDisabled}
									/>
									<DeliverableNotesPanel
										kind="decision"
										allowedTypes={ALLOWED_TYPES.decision}
										notes={notes}
										selection={work.deliverableDrafts.decision}
										onChange={(selection) =>
											updateDeliverable('decision', selection)
										}
										onCreateNote={() => void registry?.openGeneralAnnotation()}
										disabled={submitDisabled}
									/>
									<label className={styles.checkbox}>
										<input
											type="checkbox"
											checked={work.decisionRecord.declaredEmpty}
											onChange={(event) =>
												store.updateWork({
													decisionRecord: {
														...work.decisionRecord,
														declaredEmpty: event.target.checked,
													},
												})
											}
										/>
										Entregar sin explicación de esta decisión
									</label>
									<div className={styles.actions}>
										<button
											type="button"
											disabled={submitDisabled}
											onClick={() => void registerDecision()}
										>
											Registrar decisión
										</button>
										<button
											type="button"
											onClick={() => openApp('andeanlogixVsCode')}
										>
											Abrir Visual Studio Code
										</button>
										<button
											type="button"
											onClick={() => openApp('andeanlogixPortal', 'config')}
										>
											Abrir configuración del servicio
										</button>
										<button
											type="button"
											onClick={() =>
												void perform(
													() => store.run({ kind: 'keep_initial_revision' }),
													'Se conservará la revisión inicial. Entrego el estado inicial sin cambios.',
												)
											}
											disabled={submitDisabled}
										>
											Conservar revisión inicial
										</button>
										<button
											type="button"
											disabled={
												submitDisabled ||
												(!work.decision.trim() &&
													!work.decisionRecord.declaredEmpty) ||
												(state.appliedRevision.number < 1 &&
													!work.keepInitialRevision)
											}
											onClick={() => void confirmIntervention()}
										>
											Pasar a verificación
										</button>
									</div>
								</>
							)}
							<dl className={styles.configuration}>
								<dt>Revisión aplicada</dt>
								<dd>{alRevisionLabel(state.appliedRevision)}</dd>
								<dt>Estado del editor</dt>
								<dd>
									{state.draftRevision
										? 'Borrador sin guardar'
										: state.savedRevision
											? `${alCurrentRevisionLabel(state.savedRevision)} guardada sin aplicar`
											: 'Sin cambios pendientes'}
								</dd>
								<dt>Decisión registrada</dt>
								<dd>
									{work.decision.trim() || work.decisionRecord.declaredEmpty
										? 'Sí'
										: 'Pendiente'}
								</dd>
							</dl>
						</div>
					) : null}

					{selected === 3 && canWork ? (
						<div className={styles.form}>
							<p className={styles.description}>
								<strong>Consigna</strong> Elige comprobaciones para contrastar
								la protección y el funcionamiento legítimo de la revisión
								aplicada. Explica los resultados y decide si necesitas
								intervenir otra vez antes de entregar.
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
									allowedTypes={ALLOWED_TYPES.interpretation}
									notes={notes}
									selection={work.deliverableDrafts.interpretation}
									onChange={(selection) =>
										updateDeliverable('interpretation', selection)
									}
									onCreateNote={() => void registry?.openGeneralAnnotation()}
									disabled={submitDisabled}
								/>
							)}
							{!frozen ? (
								<>
									<section aria-label="Pruebas de la revisión aplicada">
										<h3>Pruebas de {state.appliedRevision.id}</h3>
										{currentExecutions.length === 0 ? (
											<p className={styles.notice}>
												Todavía no hay peticiones ejecutadas en esta revisión.
												Usa el Inspector o el panel del Portal para obtener
												resultados.
											</p>
										) : (
											<div className={styles.notePickList}>
												{currentExecutions.map((execution) => (
													<label key={execution.id} className={styles.notePick}>
														<input
															type="checkbox"
															checked={work.selectedExecutionIds.includes(
																execution.id,
															)}
															onChange={() => selectExecution(execution)}
															disabled={submitDisabled}
														/>
														<span className={styles.notePickTitle}>
															{execution.id} ·{' '}
															{execution.origin === 'panel'
																? 'Panel'
																: 'Inspector'}
														</span>
														<span className={styles.notePickExcerpt}>
															{alResultTitle(execution)} ·{' '}
															{execution.maintenance
																? 'mantenimiento'
																: 'normal'}
														</span>
													</label>
												))}
											</div>
										)}
									</section>
									{otherExecutions.length > 0 ? (
										<section aria-label="Resultados de otra revisión">
											<h3>Resultados de otra revisión</h3>
											<p className={styles.notice}>
												Conservamos las pruebas anteriores como antecedentes.
												Para comprobar esta versión necesitas resultados
												obtenidos sobre la revisión que acabas de aplicar.
											</p>
											<ul className={styles.muted}>
												{otherExecutions.map((execution) => (
													<li key={execution.id}>
														{execution.id} · {execution.revisionId} ·{' '}
														{alResultTitle(execution)}
													</li>
												))}
											</ul>
										</section>
									) : null}
									<label className={styles.checkbox}>
										<input
											type="checkbox"
											checked={work.evidencePendingDeclared}
											onChange={(event) =>
												store.updateWork({
													evidencePendingDeclared: event.target.checked,
												})
											}
										/>
										Entregar con esta evidencia pendiente
									</label>
									<TextField
										id="al-interpretation"
										label="¿Qué te permiten concluir las pruebas seleccionadas?"
										value={work.interpretation}
										onChange={(value) =>
											store.updateWork({ interpretation: value })
										}
										disabled={submitDisabled}
									/>
									<p className={styles.muted}>
										Orienta a contrastar acceso indebido y uso legítimo. No se
										impone una combinación específica de pruebas.
									</p>
									<div className={styles.actions}>
										<button
											type="button"
											disabled={submitDisabled}
											onClick={() => void sealInterpretation()}
										>
											Guardar interpretación
										</button>
										<button
											type="button"
											onClick={() => openApp('andeanlogixInspector')}
										>
											Abrir Inspector de peticiones
										</button>
										<button
											type="button"
											onClick={() => {
												setSelected(2)
												setMessage('')
												setError('')
											}}
										>
											Volver a intervenir
										</button>
										<button
											type="button"
											disabled={submitDisabled}
											onClick={() => setConfirmDelivery(true)}
										>
											Entregar revisión
										</button>
									</div>
									{confirmDelivery && !frozen ? (
										<div
											className={styles.deliverablePreview}
											role="dialog"
											aria-modal="false"
										>
											<p className={styles.previewText}>
												Vas a entregar{' '}
												{alCurrentRevisionLabel(state.appliedRevision)}, las
												pruebas seleccionadas y tu interpretación. Conservaremos
												una copia de ese estado. Después podrás completar el
												informe, pero no cambiar esta entrega dentro del mismo
												intento.
											</p>
											{work.selectedExecutionIds.length === 0 ? (
												<p className={styles.notice}>
													Falta evidencia propia de la revisión aplicada. Puedes
													volver a comprobar o entregar dejando esta parte
													pendiente.
												</p>
											) : null}
											<div className={styles.actions}>
												<button
													type="button"
													onClick={() => setConfirmDelivery(false)}
												>
													Volver a revisar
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
												<button
													type="button"
													disabled={busy}
													onClick={() => {
														setConfirmDelivery(false)
														void deliverWithPendingEvidence()
													}}
												>
													Entregar con evidencia pendiente
												</button>
											</div>
										</div>
									) : null}
								</>
							) : null}
							{work.selectedExecutionIds.length > 0 ? (
								<section aria-label="Resultados seleccionados">
									<h3>Resultados seleccionados</h3>
									{state.executions
										.filter((execution) =>
											work.selectedExecutionIds.includes(execution.id),
										)
										.map((execution) => (
											<ExecutionResult
												key={execution.id}
												execution={execution}
												appliedRevisionId={state.appliedRevision.id}
											/>
										))}
								</section>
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
								<strong>Consigna</strong> Comunica qué ocurrió, qué intervención
								entregaste, qué pudiste comprobar y qué queda pendiente. Separa
								los hechos de las suposiciones.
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
								<>
									{REPORT_KEYS.map((key) => (
										<div key={key} className={alStyles.reportField}>
											<TextField
												id={`al-report-${key}`}
												label={AL_REPORT_FIELD_LABELS[key]}
												value={work.reportFields[key]}
												onChange={(value) => updateReportField(key, value)}
												disabled={submitDisabled}
												rows={3}
											/>
											<label className={styles.checkbox}>
												<input
													type="checkbox"
													checked={work.reportFields.pendingDeclared.includes(
														key,
													)}
													onChange={() => toggleReportPending(key)}
												/>
												No pude determinarlo; queda pendiente.
											</label>
										</div>
									))}
									<DeliverableNotesPanel
										kind="report"
										allowedTypes={ALLOWED_TYPES.report}
										notes={notes}
										selection={reportSelection}
										onChange={(selection) =>
											updateDeliverable('report', selection)
										}
										onCreateNote={() => void registry?.openGeneralAnnotation()}
										disabled={submitDisabled}
									/>
									<p className={styles.muted}>
										Si seleccionas notas, su texto conforma el informe
										entregado; los campos anteriores quedan como registro de tu
										preparación.
									</p>
									<button
										type="button"
										disabled={submitDisabled || !reportReady}
										onClick={() => void submitReport()}
									>
										Presentar informe y cerrar
									</button>
								</>
							)}
							{state.reportSubmitted && !complete ? (
								<div className={styles.actions}>
									{confirmFinal ? (
										<>
											<p>
												Vas a cerrar el expediente con la revisión técnica que
												entregaste y este informe. Conservaremos ambos para su
												revisión. Cerrar no certifica que todos los controles
												sean correctos.
											</p>
											<button
												type="button"
												disabled={busy}
												onClick={() => setConfirmFinal(false)}
											>
												Seguir revisando el informe
											</button>
											<button
												type="button"
												disabled={busy}
												onClick={() => void confirmClosure()}
											>
												Confirmar cierre
											</button>
										</>
									) : (
										<button
											type="button"
											disabled={busy}
											onClick={() => setConfirmFinal(true)}
										>
											Confirmar cierre
										</button>
									)}
								</div>
							) : null}
							{state.reportSubmitted && work.verification ? (
								<section
									className={styles.review}
									aria-label="Cierre narrativo"
								>
									<h3>Resultado de las comprobaciones</h3>
									{alClosureMessages(work.verification).map((closure) => (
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
