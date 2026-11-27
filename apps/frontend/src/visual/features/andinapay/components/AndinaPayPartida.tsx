import {
	ANDINAPAY_CHECKS,
	type AndinaPayCommand,
	sha256Hex,
} from '@cybersim/exercises'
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

const TEST_NAMES: Record<string, string> = {
	B1: 'Lectura de registros de la aplicación',
	B2: 'Escritura y lectura de una operación nueva',
	Q1: 'Acceso a la copia operativa',
	Q2: 'Custodia y escritura operativa',
	Q3: 'Permisos y referencias de la aplicación',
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
	const { state, work, store, storageError } = snapshot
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
	const canWork = selected <= current
	const update = store.updateWork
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
	const exportCase = () =>
		perform(async () => {
			const copy = store.getSnapshot()
			const content = JSON.stringify({
				version: 'andinapay-partida-1',
				attemptId: snapshot.persistence?.attemptId ?? null,
				...copy,
			})
			const hash = await sha256Hex(content)
			const blob = new Blob(
				[
					JSON.stringify(
						{ hash: `sha256:${hash}`, expediente: JSON.parse(content) },
						null,
						2,
					),
				],
				{ type: 'application/json' },
			)
			const url = URL.createObjectURL(blob)
			const link = document.createElement('a')
			link.href = url
			link.download = 'andinapay-expediente.json'
			link.click()
			setTimeout(() => URL.revokeObjectURL(url), 1000)
		}, 'Expediente exportado con su versión y huella SHA-256.')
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
					comercios a cobrar con tarjeta. Su plataforma almacena identificadores
					y tokens de pago cifrados. Soporte ha reenviado un aviso con una
					muestra de datos y un archivo que se presenta como una copia de la
					aplicación. Todavía no se ha establecido quién obtuvo ese material ni
					por qué medio.
				</p>
				<p>
					Te incorporas como analista de respuesta a incidentes. Gerencia
					necesita un diagnóstico sustentado, una intervención en el entorno
					simulado y pruebas que permitan valorar su alcance. Distingue lo
					demostrado de lo que sigue por investigar.
				</p>
				<details>
					<summary>Recursos y condiciones del caso</summary>
					<p>
						En el PC Analista dispones de Correo, Visual Studio Code,
						Repositorio y Banco criptográfico. Consulta y contrasta las fuentes
						en el orden que decidas; conserva las referencias que respalden tus
						conclusiones.
					</p>
					<p>
						Los datos y las personas son sintéticos. No necesitas contactar a
						nadie ni utilizar servicios externos. Las fases organizan los
						productos de evaluación; no prescriben una ruta de clics.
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
				<button type="button" onClick={exportCase} disabled={operationBusy}>
					Exportar expediente
				</button>
			</div>
			<section
				className={styles.notice}
				aria-label="Estado de los entregables"
				aria-live="polite"
			>
				<strong>
					{snapshot.persistence?.status === 'synchronized'
						? 'Copia confirmada en el servidor'
						: snapshot.persistence?.status === 'sending'
							? 'Esperando confirmación del servidor'
							: snapshot.persistence?.status === 'conflict'
								? 'Hay otra versión del expediente'
								: 'Expediente pendiente de sincronizar'}
				</strong>
				<p>
					{snapshot.persistence?.message ??
						'Conecta el registro del caso para confirmar los productos. Los borradores se conservan en este navegador.'}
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
						registrados. El registro de un producto no acredita su calidad.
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
								Lee el aviso en Correo o Visual Studio Code y añade las fuentes
								pertinentes desde las herramientas del caso. El avance se
								actualiza al conservarlas.
							</p>
						</div>
					)}
					{selected === 1 && canWork && (
						<div className={styles.form}>
							<TextField
								id="ap-diagnosis"
								label="Tu diagnóstico inicial"
								hint="Explica el mecanismo que propones, las observaciones que lo sostienen, el alcance y lo que aún desconoces. Cita las referencias del expediente."
								value={state.sealedDiagnosis ?? work.diagnosisDraft}
								onChange={(diagnosisDraft) => update({ diagnosisDraft })}
								disabled={Boolean(state.sealedDiagnosis) || busy}
							/>
							{state.sealedDiagnosis ? (
								<p className={styles.notice}>
									Diagnóstico conservado antes de la intervención. Su contenido
									queda pendiente de revisión docente; puedes revisar tus
									conclusiones en el informe final.
								</p>
							) : (
								<>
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
											busy || !work.diagnosisDraft.trim() || !confirmDiagnosis
										}
										onClick={() =>
											perform(async () => {
												await store.run({
													kind: 'submit_diagnosis',
													text: work.diagnosisDraft,
												})
											}, 'Diagnóstico sellado. La explicación queda pendiente de valoración docente.')
										}
									>
										Sellar diagnóstico inicial
									</button>
								</>
							)}
						</div>
					)}
					{selected === 2 && canWork && (
						<div className={styles.form}>
							<TextField
								id="ap-decision"
								label="Decisión y justificación"
								hint="Describe qué propones cambiar, por qué lo priorizas y qué alternativa consideraste. Si decides conservar un control, justifica esa decisión."
								value={work.decision}
								onChange={(decision) =>
									update({ decision, interventionReady: false })
								}
								disabled={frozen || busy}
							/>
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
										Fuente operativa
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
												'Fuente de clave actualizada. Faltan las comprobaciones.',
											)
										}
									>
										Aplicar fuente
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
									<dt>Fuente</dt>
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
							{!frozen && (
								<button
									type="button"
									disabled={busy || !work.decision.trim()}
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
							<TextField
								id="ap-interpretation"
								label="Interpretación de tus pruebas"
								hint="Relaciona resultados esperados y obtenidos. Explica qué respaldan y qué límites conservan; un fallo del entorno debe registrarse como incidencia."
								value={work.interpretation}
								onChange={(interpretation) => update({ interpretation })}
								disabled={frozen || busy}
							/>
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
										Congelar la configuración, las fuentes y mis pruebas como
										entrega técnica. Ya no podré modificarlas.
									</label>
									<button
										type="button"
										disabled={
											busy ||
											!confirmDelivery ||
											!work.review ||
											!state.checks.length ||
											!work.interpretation.trim()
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
							<TextField
								id="ap-report"
								label="Informe de alcance y cierre"
								hint="Incluye hallazgo y evidencia, mecanismo, datos afectados, decisión y alternativas, verificación, exposición que permanece y hechos desconocidos. Explica también las propiedades que no lograste cumplir."
								value={work.reportDraft}
								onChange={(reportDraft) => update({ reportDraft })}
								disabled={state.reportSubmitted || busy}
							/>
							{!state.reportSubmitted && (
								<button
									type="button"
									disabled={busy || !work.reportDraft.trim()}
									onClick={() =>
										perform(async () => {
											await store.run({
												kind: 'submit_report',
												text: work.reportDraft,
											})
										}, 'Informe conservado junto a la entrega técnica. Revisión docente pendiente.')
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
				<aside className={styles.sidebar} aria-label="Expediente del intento">
					<h2>Tu expediente</h2>
					<p className={styles.muted}>
						Los borradores pendientes se conservan en este navegador. Los
						productos confirmados tienen una copia recuperable en el servidor.
						También puedes exportar el expediente completo.
					</p>
					<dl>
						<dt>Fuentes conservadas</dt>
						<dd>{state.evidence.length}</dd>
						<dt>Diagnóstico</dt>
						<dd>
							{state.sealedDiagnosis
								? 'Sellado · Revisión docente pendiente'
								: 'Sin entregar'}
						</dd>
						<dt>Pruebas propias</dt>
						<dd>
							{state.checks.length
								? `${state.checks.filter((check) => check.passed).length} de ${state.checks.length} cumplen la propiedad`
								: 'Sin ejecutar'}
						</dd>
						<dt>Identificador de intento</dt>
						<dd>
							{snapshot.persistence?.attemptId ?? 'Pendiente de conexión'}
						</dd>
						<dt>Revisión del expediente en el servidor</dt>
						<dd>{snapshot.persistence?.serverRevision ?? 0}</dd>
						<dt>Entrega técnica</dt>
						<dd>{frozen ? 'Congelada' : 'En preparación'}</dd>
						<dt>Comprobación automática</dt>
						<dd>
							{work.review
								? work.review.checks.every((check) => check.passed)
									? 'Propiedades comprobadas'
									: `${work.review.checks.filter((check) => !check.passed).length} propiedades sin cumplir`
								: 'Pendiente'}
						</dd>
						<dt>Informe</dt>
						<dd>
							{state.reportSubmitted
								? 'Entregado · Revisión docente pendiente'
								: 'Sin entregar'}
						</dd>
					</dl>
					{snapshot.persistence?.receipts.some(
						(entry) => entry.checkpoint !== 'draft',
					) && (
						<details>
							<summary>Recibos de los productos</summary>
							<ul>
								{snapshot.persistence.receipts
									.filter((entry) => entry.checkpoint !== 'draft')
									.map((receipt) => (
										<li key={receipt.operationId}>
											<strong>
												{receipt.checkpoint === 'diagnosis'
													? 'Diagnóstico inicial'
													: receipt.checkpoint === 'technical'
														? 'Entrega técnica'
														: 'Informe final'}
											</strong>{' '}
											· Revisión {receipt.revision}
											<br />
											<time dateTime={receipt.storedAt}>
												{new Date(receipt.storedAt).toLocaleString('es-EC', {
													timeZone: 'America/Guayaquil',
												})}
											</time>
											<br />
											<small style={{ overflowWrap: 'anywhere' }}>
												{receipt.contentHash}
											</small>
										</li>
									))}
							</ul>
						</details>
					)}
					{snapshot.persistence?.finalReceipt && (
						<p className={styles.notice}>
							Recibo final: {snapshot.persistence.finalReceipt.id}
						</p>
					)}
					{state.evidence.length > 0 && (
						<details>
							<summary>Ver referencias conservadas</summary>
							<ul>
								{state.evidence.map((reference) => (
									<li key={reference}>{reference}</li>
								))}
							</ul>
						</details>
					)}
					{work.submittedAt && (
						<p className={styles.muted}>
							Entrega técnica:{' '}
							<time dateTime={work.submittedAt}>
								{new Date(work.submittedAt).toLocaleString('es-EC', {
									timeZone: 'America/Guayaquil',
								})}
							</time>
						</p>
					)}
					{work.delivery && (
						<p className={styles.muted}>
							Entrega identificada: revisión {work.delivery.revision}. Su copia
							y huella se incluyen al exportar el expediente.
						</p>
					)}
					{work.testHistory.length > 0 && (
						<details>
							<summary>
								Historial de pruebas ({work.testHistory.length})
							</summary>
							<ul>
								{work.testHistory.map((test) => (
									<li key={`${test.revision}:${test.checkId}`}>
										{test.checkId} · Revisión {test.revision} ·{' '}
										{test.passed ? 'Se cumple' : 'No se cumple'}
										<br />
										Esperado: {test.expected}
									</li>
								))}
							</ul>
						</details>
					)}
					{(snapshot.persistence?.status === 'error'
						? snapshot.persistence.message
						: null) && (
						<p role="status" className={styles.notice}>
							El registro remoto no confirmó todas las operaciones. Se conserva
							la copia de este navegador; exporta el expediente.
						</p>
					)}
					{storageError && (
						<p role="alert" className={styles.error}>
							{storageError}
						</p>
					)}
				</aside>
			</div>
		</main>
	)
}
