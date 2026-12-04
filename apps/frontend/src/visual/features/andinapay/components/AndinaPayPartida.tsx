import {
	ANDINAPAY_CHECKS,
	type AndinaPayCommand,
	type AndinaPayDeliverableKind,
	type AndinaPayDeliverables,
	diagnosisSelectionReady,
	diagnosisWithoutNotes,
	selectionNotes,
	selectionText,
} from '@cybersim/exercises'
import type { ActivityNoteType } from '@cybersim/scenario-contract'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useOptionalActivityRegistry } from '../../activity-registry/ActivityRegistryProvider'
import { useAndinaPayCase } from '../hooks/useAndinaPayCase'
import {
	ANDINAPAY_PHASES,
	phaseIndex,
	phaseRequirements,
} from '../state/caseProgress'
import styles from '../styles/AndinaPayPartida.module.css'
import { DeliverableNotesPanel } from './DeliverableNotesPanel'

const TEST_NAMES: Record<string, string> = {
	B1: 'Lectura de registros de la aplicación',
	B2: 'Escritura y lectura de una operación nueva',
	Q1: 'Acceso a la copia operativa',
	Q2: 'Custodia y escritura operativa',
	Q3: 'Permisos y configuración de claves',
	C1: 'Contraste con la copia histórica',
	C2: 'Contraste con un registro independiente',
	C3: 'Integridad de los datos cifrados',
	C4: 'Revisión actual e historial',
	C5: 'Prevención de recurrencia',
}

function TextField({
	id,
	label,
	value,
	onChange,
	disabled = false,
	hint,
}: {
	readonly id: string
	readonly label: string
	readonly value: string
	readonly onChange: (value: string) => void
	readonly disabled?: boolean
	readonly hint?: string
}) {
	return (
		<div className={styles.field}>
			<label htmlFor={id}>{label}</label>
			{hint && <small id={`${id}-hint`}>{hint}</small>}
			<textarea
				id={id}
				value={value}
				onChange={(event) => onChange(event.target.value)}
				disabled={disabled}
				rows={4}
				maxLength={5000}
				aria-describedby={hint ? `${id}-hint` : undefined}
			/>
		</div>
	)
}

export default function AndinaPayPartida() {
	const snapshot = useAndinaPayCase()
	const { state, work, store } = snapshot
	const current = phaseIndex(snapshot)
	const [selected, setSelected] = useState(current)
	const [operationBusy, setBusy] = useState(false)
	const [message, setMessage] = useState('')
	const [error, setError] = useState('')
	const [confirmDelivery, setConfirmDelivery] = useState(false)
	const [confirmDiagnosis, setConfirmDiagnosis] = useState(false)
	const [records, setRecords] = useState<('R01' | 'R02')[]>([])
	const [source, setSource] = useState<
		'restricted-key-service' | 'restricted-runtime-file'
	>('restricted-key-service')
	const [scope, setScope] = useState<'head-only' | 'history-and-new-diff'>(
		state.prevention.scope,
	)
	const [exception, setException] = useState<
		'silent-bypass' | 'review-required'
	>(state.prevention.exceptionPolicy)
	const registry = useOptionalActivityRegistry()
	const waitingConfirmation = Boolean(
		snapshot.persistence?.pendingCheckpoint &&
			snapshot.persistence.pendingCheckpoint !== 'draft',
	)
	const busy =
		operationBusy ||
		waitingConfirmation ||
		(registry?.readOnly ?? false) ||
		snapshot.persistence?.status === 'initializing' ||
		snapshot.persistence?.activityAttemptId !== registry?.attemptId
	useEffect(() => {
		setSelected(current)
	}, [current])
	const phase = ANDINAPAY_PHASES[selected]
	const frozen = state.artifactSubmitted
	const recoveryCommitted =
		state.writerKey === 'recovery-v2' &&
		state.retiredKeys.includes('legacy-demo')
	const serviceReady =
		state.serviceStatus === 'running' &&
		(!recoveryCommitted || state.serviceKey === 'recovery-v2')
	const canWork = selected <= current
	const update = store.updateWork
	const notes = registry?.notes ?? []
	const updateDeliverable = (
		kind: AndinaPayDeliverableKind,
		selection: Parameters<typeof selectionText>[0],
	) => {
		const text = selectionText(selection)
		if (kind !== 'diagnosis' && selection && 'notes' in selection) return
		setError('')
		setMessage('')
		const deliverableDrafts: AndinaPayDeliverables =
			kind === 'diagnosis'
				? { ...work.deliverableDrafts, diagnosis: selection }
				: { ...work.deliverableDrafts, [kind]: selection }
		const patch: {
			deliverableDrafts: typeof work.deliverableDrafts
			diagnosisDraft?: string
			decision?: string
			interventionReady?: boolean
			interpretation?: string
			reportDraft?: string
		} = { deliverableDrafts }
		if (kind === 'diagnosis') {
			patch.diagnosisDraft = text
			setConfirmDiagnosis(false)
		}
		if (kind === 'decision') {
			patch.decision = text
			patch.interventionReady = false
		}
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
	const requirements = phaseRequirements(snapshot)
	const doneCount = requirements[selected].filter(([, done]) => done).length
	const complete =
		state.reportSubmitted &&
		snapshot.persistence?.status !== 'initializing' &&
		snapshot.persistence?.activityAttemptId === registry?.attemptId &&
		Boolean(snapshot.persistence?.finalReceipt)
	return (
		<main className={styles.page} aria-label="Partida de AndinaPay">
			<header className={styles.intro}>
				<p className={styles.eyebrow}>AndinaPay · Respuesta a incidentes</p>
				<h1>Un aviso por investigar</h1>
				<p>
					AndinaPay es una fintech quiteña de doce personas que ayuda a pequeños
					comercios a cobrar con tarjeta. Su plataforma almacena los números de
					tarjeta que usan sus clientes, por razones de seguridad estos números
					quedan cifrados al almacenarlos. Soporte ha reenviado un aviso con una
					muestra que se han filtrado tarjetas de los clientes. Todavía no se ha
					establecido cómo es que lograron obtener esos datos.
				</p>
				<p>
					Te incorporas como analista de respuesta a incidentes. Gerencia
					necesita un diagnóstico y una intervención ante este problema.
				</p>
				<details>
					<summary>Recursos y condiciones del caso</summary>
					<p>
						En el PC Analista dispones de Correo, Visual Studio Code (en este
						entorno simulado no puedes editar el código, es de solo lectura),
						Repositorio y Banco criptográfico. Explora los archivos y
						herramientas en el orden que decidas. Para anotar, selecciona un
						elemento, escribe tu comentario y guárdalo; la nota queda asociada a
						ese elemento.
					</p>
				</details>
			</header>
			<div className={styles.overview}>
				<div>
					<h2>Fases del caso</h2>
					<p aria-live="polite">
						{complete
							? 'Productos entregados · Revisión docente pendiente'
							: `En curso: fase ${current + 1} de ${ANDINAPAY_PHASES.length} · ${ANDINAPAY_PHASES[current].name}`}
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
					{waitingConfirmation && (
						<p>
							Se conserva la versión exacta que intentaste presentar. Reintenta
							para comprobar si fue recibida antes de editarla.
						</p>
					)}
					<button
						type="button"
						disabled={operationBusy}
						onClick={() =>
							perform(
								() => store.synchronize(),
								'Sincronización comprobada. Los productos con recibo están guardados en el servidor.',
							)
						}
					>
						Reintentar sincronización
					</button>
					{snapshot.persistence?.status === 'conflict' && (
						<button
							type="button"
							disabled={operationBusy}
							onClick={() =>
								perform(
									() => store.restoreServerCopy(),
									'Se conservó una copia local de respaldo y se recuperó el expediente del servidor.',
								)
							}
						>
							Conservar respaldo local y cargar versión del servidor
						</button>
					)}
					{registry?.status === 'other-session' && (
						<button type="button" onClick={() => void registry.continueHere()}>
							Continuar este registro aquí
						</button>
					)}
				</section>
			) : null}
			<nav aria-label="Fases de AndinaPay" className={styles.phases}>
				{ANDINAPAY_PHASES.map((entry, index) => (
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
						aria-controls="andinapay-phase-content"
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
									? 'Producto registrado'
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
					id="andinapay-phase-content"
					className={styles.phaseContent}
					aria-labelledby="andinapay-phase-title"
				>
					<p className={styles.eyebrow}>
						Fase {selected + 1} de {ANDINAPAY_PHASES.length}
						{selected !== current ? ' · Consulta' : ''}
					</p>
					<h2 id="andinapay-phase-title">{phase.name}</h2>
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
						{doneCount} de {requirements[selected].length} requisitos
						registrados.
					</p>
					{!canWork && (
						<p className={styles.notice}>
							Puedes consultar esta consigna. Sus herramientas se habilitarán
							cuando hayas registrado los productos de las fases anteriores.
						</p>
					)}
					{selected === 0 && (
						<div className={styles.actions}>
							<Link
								to="/"
								onClick={() => update({ briefingAcknowledged: true })}
							>
								Ir al puesto de trabajo
							</Link>
							<p className={styles.muted}>
								Lee el aviso del incidente en Correo. Puedes escribir notas
								sobre los elementos que selecciones mientras investigas.
							</p>
						</div>
					)}
					{selected === 1 && canWork && (
						<div className={styles.form}>
							{state.sealedDiagnosis !== null ? (
								<div className={styles.deliverablePreview}>
									<p className={styles.label}>Diagnóstico presentado</p>
									<p className={styles.previewText}>
										{(work.deliverables.diagnosis
											? selectionText(work.deliverables.diagnosis)
											: state.sealedDiagnosis) ||
											'Presentado sin notas ni comentario adicional.'}
									</p>
									{work.deliverables.diagnosis ? (
										<p className={styles.meta}>
											{diagnosisWithoutNotes(work.deliverables.diagnosis)
												? 'Presentado sin notas seleccionadas.'
												: `${selectionNotes(work.deliverables.diagnosis).length} notas de Observaciones presentadas.`}
										</p>
									) : null}
								</div>
							) : (
								<>
									<DeliverableNotesPanel
										kind="diagnosis"
										allowedTypes={deliverableAllowedTypes.diagnosis}
										notes={notes}
										selection={work.deliverableDrafts.diagnosis}
										initialText={work.diagnosisDraft}
										onChange={(selection) =>
											updateDeliverable('diagnosis', selection)
										}
										onCreateNote={() => void registry?.openGeneralAnnotation()}
										disabled={busy}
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
									<button
										type="button"
										disabled={
											busy ||
											!diagnosisSelectionReady(
												work.deliverableDrafts.diagnosis,
											) ||
											work.diagnosisDraft.length > 5000 ||
											!confirmDiagnosis
										}
										onClick={() =>
											perform(async () => {
												await store.run({
													kind: 'submit_diagnosis',
													text: work.diagnosisDraft,
												})
												if (registry) {
													const selection = work.deliverableDrafts.diagnosis
													const refs = selectionNotes(selection).flatMap(
														(copy) => copy.resourceRefs,
													)
													await registry.saveDiagnosis(
														'initial',
														work.diagnosisDraft,
														refs,
														{ omitNotes: diagnosisWithoutNotes(selection) },
													)
												}
											}, 'Diagnóstico presentado. La explicación queda pendiente de valoración docente.')
										}
									>
										Presentar diagnóstico
									</button>
								</>
							)}
						</div>
					)}
					{selected === 2 && canWork && (
						<div className={styles.form}>
							{frozen ? (
								<div className={styles.deliverablePreview}>
									<p className={styles.label}>Justificación conservada</p>
									<p className={styles.previewText}>
										{work.deliverables.decision
											? selectionText(work.deliverables.decision)
											: work.decision}
									</p>
									<p className={styles.meta}>
										{work.deliverables.decision
											? `Revisión ${work.deliverables.decision.principal.revision} · `
											: ''}
										la ejecución real se comprueba en la configuración y el
										registro técnico.
									</p>
								</div>
							) : (
								<DeliverableNotesPanel
									kind="decision"
									allowedTypes={deliverableAllowedTypes.decision}
									notes={notes}
									selection={work.deliverableDrafts.decision}
									onChange={(selection) =>
										updateDeliverable('decision', selection)
									}
									onCreateNote={() => void registry?.openGeneralAnnotation()}
									disabled={frozen || busy}
								/>
							)}
							{!work.deliverableDrafts.decision && work.decision.trim() ? (
								<p className={styles.notice}>
									Hay una justificación anterior conservada. Puedes usarla o
									reemplazarla por una nota de Acciones.
								</p>
							) : null}
							<p className={styles.muted}>
								La etiqueta «Acciones» describe tu propuesta o lo que hiciste;
								no demuestra por sí sola que el cambio se haya ejecutado. La
								ejecución real se comprueba con el estado técnico del simulador
								y su registro.
							</p>
							<fieldset
								disabled={frozen || busy || !work.decision.trim()}
								className={styles.controls}
							>
								<legend>Controles del entorno simulado</legend>
								<p className={styles.muted}>
									Las operaciones aplican cambios al caso. Su ejecución no
									significa que resuelvan el problema; deberás contrastar el
									resultado.
								</p>
								<div className={styles.controlRow}>
									<span>
										Material de clave disponible para preparar: recovery-v2
									</span>
									<button
										type="button"
										onClick={() =>
											run(
												{ kind: 'stage_key', keyId: 'recovery-v2' },
												'Material preparado en el entorno simulado.',
											)
										}
									>
										Preparar material
									</button>
								</div>
								<div className={styles.controlRow}>
									<label>
										Ubicación de la clave
										<select
											value={source}
											onChange={(event) =>
												setSource(event.target.value as typeof source)
											}
										>
											<option value="restricted-key-service">
												Servicio de claves restringido
											</option>
											<option value="restricted-runtime-file">
												Archivo de ejecución restringido
											</option>
										</select>
									</label>
									<button
										type="button"
										onClick={() =>
											run(
												{ kind: 'set_key_source', source },
												'Ubicación de la clave actualizada. Faltan las comprobaciones.',
											)
										}
									>
										Aplicar ubicación
									</button>
								</div>
								<div className={styles.controlRow}>
									<div>
										<span>Registros para el lote de migración</span>
										<div className={styles.actions}>
											{(['R01', 'R02'] as const).map((record) => (
												<label className={styles.checkbox} key={record}>
													<input
														type="checkbox"
														checked={records.includes(record)}
														onChange={(event) =>
															setRecords((previous) =>
																event.target.checked
																	? [...previous, record]
																	: previous.filter(
																			(entry) => entry !== record,
																		),
															)
														}
													/>
													{record}
												</label>
											))}
										</div>
									</div>
									<button
										type="button"
										disabled={!records.length}
										onClick={() =>
											run(
												{ kind: 'rekey_records', records },
												'Lote preparado; el estado publicado todavía no ha cambiado.',
											)
										}
									>
										Preparar lote
									</button>
									<button
										type="button"
										onClick={() =>
											run(
												{ kind: 'commit_recovery' },
												'Operación de publicación ejecutada. Verifica sus efectos.',
											)
										}
									>
										Publicar recuperación
									</button>
								</div>
								<div className={styles.controlRow}>
									<span>Clave operativa anterior: legacy-demo</span>
									<button
										type="button"
										onClick={() =>
											run(
												{ kind: 'retire_key_early', keyId: 'legacy-demo' },
												'Retiro solicitado. Comprueba la continuidad de las operaciones.',
											)
										}
									>
										Retirar del uso operativo
									</button>
									<button
										type="button"
										onClick={() =>
											run(
												{
													kind: 'restore_key_for_recovery',
													keyId: 'legacy-demo',
												},
												'Disponibilidad de recuperación restablecida.',
											)
										}
									>
										Restaurar para recuperación
									</button>
								</div>
								<div className={styles.controlRow}>
									<label>
										Alcance del control preventivo
										<select
											value={scope}
											onChange={(event) =>
												setScope(event.target.value as typeof scope)
											}
										>
											<option value="head-only">Revisión actual</option>
											<option value="history-and-new-diff">
												Historial y cambios nuevos
											</option>
										</select>
									</label>
									<label>
										Excepciones
										<select
											value={exception}
											onChange={(event) =>
												setException(event.target.value as typeof exception)
											}
										>
											<option value="silent-bypass">
												Omisión sin revisión
											</option>
											<option value="review-required">
												Revisión requerida
											</option>
										</select>
									</label>
									<button
										type="button"
										onClick={() =>
											run(
												{
													kind: 'configure_prevention',
													scope,
													exceptionPolicy: exception,
												},
												'Política preventiva actualizada.',
											)
										}
									>
										Aplicar política
									</button>
								</div>
							</fieldset>
							<details>
								<summary>Configuración actual del caso</summary>
								<dl className={styles.configuration}>
									<dt>Escritor</dt>
									<dd>{state.writerKey}</dd>
									<dt>Ubicación de la clave</dt>
									<dd>{state.keySource ?? 'Sin configurar'}</dd>
									<dt>Registros</dt>
									<dd>
										{Object.entries(state.index)
											.map(([id, ref]) => `${id}: ${ref.keyId}/v${ref.version}`)
											.join(' · ')}
									</dd>
									<dt>Lote preparado</dt>
									<dd>
										{Object.keys(state.staged ?? {}).join(', ') || 'Ninguno'}
									</dd>
									<dt>Claves retiradas</dt>
									<dd>{state.retiredKeys.join(', ') || 'Ninguna'}</dd>
								</dl>
							</details>
							{!frozen && !serviceReady ? (
								<p role="status" className={styles.notice}>
									{state.serviceStatus !== 'running'
										? 'El servicio de aplicación está detenido. Inícialo desde Despliegue para continuar.'
										: 'El servicio aún usa la clave anterior. Abre Despliegue y reinícialo para que tome la clave nueva.'}
								</p>
							) : null}
							{!frozen && (
								<button
									type="button"
									disabled={
										busy ||
										!work.decision.trim() ||
										work.decision.length > 5000 ||
										!serviceReady
									}
									onClick={() => update({ interventionReady: true })}
								>
									Pasar a verificación
								</button>
							)}
						</div>
					)}
					{selected === 3 && canWork && (
						<div className={styles.form}>
							{!frozen && (
								<>
									<p>
										Elige tus pruebas. Escribe el resultado esperado antes de
										ejecutarlas; los resultados se invalidan si vuelves a
										cambiar la configuración.
									</p>
									<div className={styles.tests}>
										{ANDINAPAY_CHECKS.map((id) => {
											const result = state.checks.find(
												(entry) => entry.checkId === id,
											)
											return (
												<details key={id}>
													<summary>
														{id} · {TEST_NAMES[id]}{' '}
														<span
															className={
																result
																	? result.passed
																		? styles.done
																		: styles.failed
																	: styles.muted
															}
														>
															{result
																? result.passed
																	? 'Se cumple'
																	: 'No se cumple'
																: 'Sin ejecutar'}
														</span>
													</summary>
													<TextField
														id={`ap-expected-${id}`}
														label="Resultado esperado y motivo de esta prueba"
														value={work.expected[id] ?? ''}
														onChange={(value) =>
															update({
																expected: { ...work.expected, [id]: value },
															})
														}
														disabled={busy || Boolean(result)}
													/>
													<button
														type="button"
														disabled={busy || !work.expected[id]?.trim()}
														onClick={() =>
															run(
																{ kind: 'run_check', checkId: id },
																`Prueba ${id} registrada. Interpreta lo que permite concluir.`,
															)
														}
													>
														Ejecutar {id}
													</button>
												</details>
											)
										})}
									</div>
								</>
							)}
							{frozen ? (
								<div className={styles.deliverablePreview}>
									<p className={styles.label}>Interpretación conservada</p>
									<p className={styles.previewText}>
										{work.deliverables.interpretation
											? selectionText(work.deliverables.interpretation)
											: work.interpretation}
									</p>
									<p className={styles.meta}>
										La batería automática y tus pruebas se conservan por
										separado de esta explicación.
									</p>
								</div>
							) : (
								<DeliverableNotesPanel
									kind="interpretation"
									allowedTypes={deliverableAllowedTypes.interpretation}
									notes={notes}
									selection={work.deliverableDrafts.interpretation}
									onChange={(selection) =>
										updateDeliverable('interpretation', selection)
									}
									onCreateNote={() => void registry?.openGeneralAnnotation()}
									disabled={frozen || busy}
								/>
							)}
							{!work.deliverableDrafts.interpretation &&
							work.interpretation.trim() ? (
								<p className={styles.notice}>
									Hay una interpretación anterior conservada. Puedes presentarla
									o reemplazarla por una nota.
								</p>
							) : null}
							{!frozen && (
								<div className={styles.actions}>
									<button
										type="button"
										disabled={
											busy ||
											!state.checks.length ||
											!work.interpretation.trim()
										}
										onClick={() =>
											perform(
												() => store.review(),
												'Revisión técnica calculada sobre la configuración actual.',
											)
										}
									>
										Revisar versión actual
									</button>
									<button
										type="button"
										disabled={busy}
										onClick={() => {
											update({ interventionReady: false })
											setSelected(2)
										}}
									>
										Volver a intervenir
									</button>
								</div>
							)}
							{work.review && (
								<section
									className={styles.review}
									aria-label="Resultado técnico"
								>
									<h3>Comprobación automática de la versión</h3>
									<p>
										Esta batería revisa propiedades técnicas. Tus pruebas
										elegidas y tu interpretación se conservan por separado.
									</p>
									<ul>
										{work.review.checks.map((check) => (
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
									<p className={styles.notice}>
										Diagnóstico, decisión e informe: pendientes de revisión
										docente. No se asigna una calificación por longitud de texto
										ni por número de clics.
									</p>
								</section>
							)}
							{!frozen && (
								<>
									<label className={styles.checkbox}>
										<input
											type="checkbox"
											checked={confirmDelivery}
											onChange={(event) =>
												setConfirmDelivery(event.target.checked)
											}
										/>
										Conservar la configuración, las notas seleccionadas y mis
										pruebas como entrega técnica. Ya no podré modificar esta
										entrega.
									</label>
									<button
										type="button"
										disabled={
											busy ||
											!confirmDelivery ||
											!work.review ||
											!state.checks.length ||
											!work.interpretation.trim() ||
											work.interpretation.length > 5000 ||
											work.decision.length > 5000
										}
										onClick={() =>
											perform(async () => {
												await store.run({
													kind: 'submit_artifact',
												})
											}, 'Entrega técnica congelada. Puedes completar el informe final.')
										}
									>
										Entregar versión técnica
									</button>
									<p className={styles.muted}>
										Puedes entregar una versión con propiedades pendientes. Ese
										estado se conserva para su evaluación.
									</p>
								</>
							)}
						</div>
					)}
					{selected === 4 && canWork && (
						<div className={styles.form}>
							<p className={styles.notice}>
								La entrega técnica está congelada. El informe se vincula a esa
								configuración y a sus resultados.
							</p>
							{state.reportSubmitted ? (
								<div className={styles.deliverablePreview}>
									<p className={styles.label}>Informe presentado</p>
									<p className={styles.previewText}>
										{work.deliverables.report
											? selectionText(work.deliverables.report)
											: work.reportDraft}
									</p>
									<p className={styles.meta}>
										Entregado. La valoración queda pendiente de revisión
										docente.
									</p>
								</div>
							) : (
								<DeliverableNotesPanel
									kind="report"
									allowedTypes={deliverableAllowedTypes.report}
									notes={notes}
									selection={work.deliverableDrafts.report}
									onChange={(selection) =>
										updateDeliverable('report', selection)
									}
									onCreateNote={() => void registry?.openGeneralAnnotation()}
									disabled={busy}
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
							{!state.reportSubmitted && (
								<button
									type="button"
									disabled={
										busy ||
										!work.reportDraft.trim() ||
										work.reportDraft.length > 5000
									}
									onClick={() =>
										perform(async () => {
											await store.run({
												kind: 'submit_report',
												text: work.reportDraft,
											})
										}, 'Informe presentado junto a la entrega técnica. Revisión docente pendiente.')
									}
								>
									Entregar informe final
								</button>
							)}
							{state.reportSubmitted && !complete && (
								<div className={styles.actions}>
									<p>
										El informe está guardado. Falta confirmar el cierre
										completo, incluidas las notas de la bitácora.
									</p>
									<button
										type="button"
										disabled={operationBusy}
										onClick={() =>
											perform(async () => {
												const receipt = await registry?.confirmDelivery()
												if (!receipt)
													throw new Error(
														'El informe se conserva, pero no se confirmó el cierre. Revisa conexión y borradores pendientes en la bitácora y reintenta.',
													)
												store.confirmFinalReceipt(receipt)
											}, 'Entrega completa confirmada por el servidor.')
										}
									>
										Confirmar cierre y obtener recibo
									</button>
								</div>
							)}
							{complete && (
								<p className={styles.notice}>
									Productos entregados. La comprobación automática y la
									valoración docente se informan por separado; este registro no
									certifica por sí solo una competencia.
								</p>
							)}
						</div>
					)}
					<div aria-live="polite" className={styles.feedback}>
						{busy ? 'Procesando…' : message}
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
