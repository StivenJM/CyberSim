import {
	base64,
	documentById,
	documentBytes,
	initialPublished,
	type NdExecution,
	type NdSavedSession,
	ndReasonLabel,
	ND_DOCUMENTS as SAMPLES,
} from '@cybersim/exercises'
import { useState } from 'react'

import { useEscenario } from '../../../common/contexts'
import { useOptionalActivityRegistry } from '../../activity-registry/ActivityRegistryProvider'
import { useAnnotationTarget } from '../../activity-registry/annotationTarget'
import {
	ndApplicationRef,
	ndDependencyRef,
	ndExecutionRef,
	ndFileRef,
	ndSampleRef,
	ndSessionRef,
} from '../activity'
import { ND_LOG_PATH } from '../data/project'
import {
	dependencyLabel,
	executeNdSample,
	executeNdSavedSession,
	issueNdSavedSession,
	ND_BASE_SESSIONS,
	ND_SAVED_FORM_DEFAULT,
	nextExecutionId,
	publicationLabel,
} from '../engine'
import { useNubeAndinaCase } from '../hooks/useNubeAndinaCase'
import { useNubeAndinaSeeds } from '../hooks/useNubeAndinaSeeds'
import styles from '../styles/NubeAndinaApp.module.css'
import type { NdPortalView } from '../windowRequests'
import { requestNdWindow } from '../windowRequests'
import {
	NdExecutionDetails,
	NdExecutionRow,
	NdStateGrid,
	ndDate,
} from './NdExecutionView'
import { NubeAndinaIcon } from './NubeAndinaIcon'

const PROVENANCE: Readonly<Record<string, string>> = {
	report: 'Material conservado del reporte',
	routine: 'Sesión habitual del organizador de pruebas',
	development: 'Muestra preparada por Desarrollo',
}

function isLegitimateFixture(id: string): boolean {
	return id === 'S01' || id === 'S02' || id.startsWith('SAVED-')
}

function savedData(session: NdSavedSession): Record<string, unknown> {
	return session.session.data as Record<string, unknown>
}

function savedFilters(session: NdSavedSession): string {
	const filters = savedData(session).filters as
		| { track?: unknown; pageSize?: unknown }
		| undefined
	return `${String(filters?.track ?? '—')} / ${String(filters?.pageSize ?? '—')}`
}

export function NubeAndinaAppWindow({
	view,
	onViewChange,
}: {
	readonly view: NdPortalView
	readonly onViewChange: (view: NdPortalView) => void
}) {
	const { state, work, store } = useNubeAndinaCase()
	useNubeAndinaSeeds()
	const { escenario } = useEscenario()
	const registry = useOptionalActivityRegistry()
	const applied = state.appliedRevision
	const [selectedSampleId, setSelectedSampleId] = useState<string | null>(null)
	const [showDecoded, setShowDecoded] = useState(false)
	const [expected, setExpected] = useState('')
	const [lastId, setLastId] = useState<string | null>(
		work.lastSampleExecutionId,
	)
	const [busy, setBusy] = useState(false)
	const [error, setError] = useState('')
	const [message, setMessage] = useState('')
	const [interpretation, setInterpretation] = useState('')
	const [recordFilter, setRecordFilter] = useState<
		'all' | 'legit' | 'contrast'
	>('all')
	const [recordRevision, setRecordRevision] = useState('all')
	const [recordSample, setRecordSample] = useState('all')
	const [recordQuery, setRecordQuery] = useState('')
	const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null)
	const [form, setForm] = useState(ND_SAVED_FORM_DEFAULT)

	const appTarget = useAnnotationTarget(
		escenario ? [ndApplicationRef(escenario)] : [],
		'Anotación · Portal NubeAndina',
	)
	const dependencyTarget = useAnnotationTarget(
		escenario ? [ndDependencyRef(escenario, applied.dependency)] : [],
		`Anotación · nubesession-lab ${applied.dependency}`,
	)
	const sample = selectedSampleId ? documentById(selectedSampleId) : undefined
	const lastExecution = state.executions.find((entry) => entry.id === lastId)
	const recordExecution = selectedRecordId
		? state.executions.find((entry) => entry.id === selectedRecordId)
		: undefined
	const lastServiceExecution = state.executions.at(-1)
	const serviceState = lastServiceExecution?.after ?? initialPublished()
	const protocol = applied.diff === 'N4' ? 'handle' : 'blob'

	const sampleTarget = useAnnotationTarget(
		escenario && sample
			? [ndSampleRef(escenario, sample.id, `Muestra ${sample.id}`)]
			: [],
		`Anotación · ${sample?.id ?? ''}`,
	)
	const sessionListTarget = useAnnotationTarget(
		escenario
			? ND_BASE_SESSIONS.map((session) =>
					ndSessionRef(escenario, session.id, `Sesión ${session.name}`),
				)
			: [],
		'Anotación · sesiones propias',
	)
	const logTarget = useAnnotationTarget(
		escenario
			? [ndFileRef(escenario, ND_LOG_PATH, 'R0', 'logs/incidente.log')]
			: [],
		'Anotación · logs/incidente.log',
	)
	const executionTarget = useAnnotationTarget(
		escenario && lastExecution
			? [
					ndExecutionRef(
						escenario,
						lastExecution.id,
						`Ejecución ${lastExecution.id}`,
						lastExecution.revisionId,
					),
				]
			: [],
		`Anotación · ${lastExecution?.id ?? ''}`,
	)

	const perform = async (action: () => Promise<void>, success: string) => {
		if (busy) return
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
					: 'No se pudo completar la operación.',
			)
		} finally {
			setBusy(false)
		}
	}

	const recordExecutionInState = async (
		execution: NdExecution,
		testId: string,
	) => {
		await store.run({ kind: 'record_execution', execution })
		setLastId(execution.id)
		setInterpretation(execution.interpretation)
		if (registry) {
			const refs = escenario
				? [
						ndExecutionRef(
							escenario,
							execution.id,
							`Ejecución ${execution.id}`,
							execution.revisionId,
						),
					]
				: []
			void registry.record('test.executed', refs, {
				testId,
				source: 'student',
				outcome:
					execution.status === 'ok'
						? 'success'
						: execution.status === 'technical_error'
							? 'technical-error'
							: 'failure',
				fixtureId: `${execution.fixtureVersion}:${execution.fixtureId}`,
				expectedRevision: execution.revisionNumber,
				detail: `${execution.id}: ${execution.status}/${execution.reason}`,
			})
			if (execution.status === 'technical_error') {
				void registry.record('technical.incident', refs, {
					code: 'ND_MODEL',
					detail: execution.detail ?? 'Fallo del modelo del laboratorio.',
				})
			}
		}
	}

	const runSample = (id: string) =>
		perform(async () => {
			const document = documentById(id)
			if (!document) throw new Error('No se encontró la muestra seleccionada.')
			const execution = await executeNdSample({
				id: nextExecutionId(state.executions),
				at: new Date().toISOString(),
				document,
				revision: applied,
				origin: 'student',
				savedSessions: state.savedSessions,
				expected,
			})
			await recordExecutionInState(execution, `sample:${id}`)
			store.updateWork({ lastSampleExecutionId: execution.id })
		}, 'Comprobación registrada en esta revisión.')

	const runBaseSession = (sessionId: 'S01' | 'S02') =>
		perform(async () => {
			const document = documentById(sessionId)
			const base = ND_BASE_SESSIONS.find((entry) => entry.id === sessionId)
			if (!document || !base)
				throw new Error('No se encontró la sesión seleccionada.')
			const execution = await executeNdSample({
				id: nextExecutionId(state.executions),
				at: new Date().toISOString(),
				document,
				revision: applied,
				origin: 'student',
				sessionRef: base.id,
				savedSessions: state.savedSessions,
			})
			await recordExecutionInState(execution, `session:${base.id}`)
		}, 'Sesión retomada con la revisión aplicada.')

	const runSavedSession = (session: NdSavedSession) =>
		perform(async () => {
			const execution = await executeNdSavedSession({
				id: nextExecutionId(state.executions),
				at: new Date().toISOString(),
				session,
				revision: applied,
				savedSessions: state.savedSessions,
			})
			await recordExecutionInState(execution, `session:${session.id}`)
		}, 'Sesión guardada retomada con la revisión aplicada.')

	const saveSession = () =>
		perform(async () => {
			const session = await issueNdSavedSession({
				form,
				savedSessions: state.savedSessions,
				at: new Date().toISOString(),
			})
			await store.run({ kind: 'add_saved_session', session })
		}, 'Sesión guardada por el emisor simulado. Puedes retomarla.')

	const saveInterpretation = () =>
		perform(async () => {
			if (!lastExecution) return
			await store.run({
				kind: 'set_execution_interpretation',
				executionId: lastExecution.id,
				text: interpretation,
			})
		}, 'Interpretación asociada a esta ejecución.')

	const studentChecks = state.executions.filter(
		(execution) => execution.origin === 'student',
	)
	const filteredChecks = studentChecks.filter((execution) => {
		if (recordRevision !== 'all' && execution.revisionId !== recordRevision)
			return false
		if (recordSample !== 'all' && execution.fixtureId !== recordSample)
			return false
		if (
			recordQuery.trim() &&
			!execution.id.toLowerCase().includes(recordQuery.trim().toLowerCase())
		)
			return false
		if (recordFilter === 'legit')
			return isLegitimateFixture(execution.fixtureId)
		if (recordFilter === 'contrast')
			return !isLegitimateFixture(execution.fixtureId)
		return true
	})
	const antecedents = state.executions.filter(
		(execution) => execution.origin === 'antecedent',
	)
	const revisions = [
		...state.revisions.filter((entry) => entry.appliedAt !== null),
		...state.revisions.filter((entry) => entry.appliedAt === null),
		applied,
	].filter(
		(entry, index, list) =>
			list.findIndex((candidate) => candidate.id === entry.id) === index,
	)
	const lastRestoration = (sessionId: string) =>
		[...state.executions]
			.reverse()
			.find(
				(execution) =>
					execution.sessionRef === sessionId ||
					execution.fixtureId === sessionId,
			)

	return (
		<div className={styles.app} {...appTarget}>
			<header className={styles.appHeader}>
				<div className={styles.brand}>
					<NubeAndinaIcon size={30} />
					<div>
						<h1>NubeAndina</h1>
						<p>Gestión de eventos</p>
					</div>
				</div>
				<section className={styles.identity} aria-label="Identidad autenticada">
					<span>Identidad autenticada</span>
					<strong>Organizador de pruebas · org-7</strong>
				</section>
			</header>

			<nav className={styles.tabs} aria-label="Vistas de NubeAndina">
				{(
					[
						['sessions', 'Sesiones'],
						['samples', 'Muestras'],
						['records', 'Registros'],
						['service', 'Servicio'],
					] as const
				).map(([id, label]) => (
					<button
						key={id}
						type="button"
						className={view === id ? styles.tabActive : styles.tab}
						aria-current={view === id ? 'page' : undefined}
						onClick={() => onViewChange(id)}
					>
						{label}
					</button>
				))}
			</nav>

			{view === 'sessions' ? (
				<section className={styles.panel} aria-label="Sesiones de trabajo">
					<p className={styles.policy}>
						El organizador de pruebas tiene identidad org-7. Puede retomar sus
						propias sesiones vigentes. Los permisos se determinan en el
						servicio.
					</p>
					<p className={styles.muted}>
						Revisión aplicada: <strong>{applied.id}</strong> · {applied.label}.
						Las sesiones se retoman con esta revisión.
					</p>
					<div className={styles.split}>
						<div className={styles.entries} {...sessionListTarget}>
							<h2 style={{ fontSize: '1rem', margin: 0 }}>Sesiones propias</h2>
							{ND_BASE_SESSIONS.map((session) => {
								const restoration = lastRestoration(session.id)
								return (
									<div key={session.id} className={styles.sessionRow}>
										<div>
											<strong>{session.name}</strong>
											<small>
												{session.id} · {session.owner} · {session.track}/
												{session.pageSize} · {session.template} ·{' '}
												{session.theme}
											</small>
											<small>
												Última restauración:{' '}
												{restoration
													? `${restoration.id} · ${ndReasonLabel(restoration.reason)}`
													: 'sin registrar'}
											</small>
										</div>
										<div className={styles.actions}>
											<button
												type="button"
												className={styles.primary}
												disabled={busy}
												onClick={() => runBaseSession(session.id)}
											>
												Retomar sesión
											</button>
											<button
												type="button"
												className={styles.secondary}
												disabled={!restoration}
												onClick={() => restoration && setLastId(restoration.id)}
											>
												Ver última restauración
											</button>
										</div>
									</div>
								)
							})}
							{state.savedSessions.map((session) => {
								const restoration = lastRestoration(session.id)
								return (
									<div key={session.id} className={styles.sessionRow}>
										<div>
											<strong>{session.label}</strong>
											<small>
												{session.id} · org-7 · {savedFilters(session)} ·{' '}
												{String(savedData(session).template ?? '—')}
											</small>
											<small>
												Última restauración:{' '}
												{restoration
													? `${restoration.id} · ${ndReasonLabel(restoration.reason)}`
													: 'sin registrar'}
											</small>
										</div>
										<div className={styles.actions}>
											<button
												type="button"
												className={styles.primary}
												disabled={busy}
												onClick={() => runSavedSession(session)}
											>
												Retomar sesión
											</button>
											<button
												type="button"
												className={styles.secondary}
												disabled={!restoration}
												onClick={() => restoration && setLastId(restoration.id)}
											>
												Ver última restauración
											</button>
										</div>
									</div>
								)
							})}
						</div>
						<div className={styles.card}>
							<div className={styles.cardHead}>
								<div>
									<h2>Guardar sesión de trabajo</h2>
									<p>
										Combinaciones legítimas del contrato. El autenticador válido
										lo emite el emisor simulado del laboratorio.
									</p>
								</div>
							</div>
							<div className={styles.formRow}>
								<label className={styles.field}>
									Sesión
									<select
										value={form.sessionName}
										onChange={(event) =>
											setForm({ ...form, sessionName: event.target.value })
										}
									>
										{ND_BASE_SESSIONS.map((session) => (
											<option key={session.id} value={session.name}>
												{session.name}
											</option>
										))}
									</select>
								</label>
								<label className={styles.field}>
									Área
									<select
										value={form.track}
										onChange={(event) =>
											setForm({
												...form,
												track: event.target.value as typeof form.track,
											})
										}
									>
										<option value="security">security</option>
										<option value="design">design</option>
										<option value="infra">infra</option>
									</select>
								</label>
								<label className={styles.field}>
									Resultados por página
									<input
										type="number"
										min={1}
										max={50}
										value={form.pageSize}
										onChange={(event) =>
											setForm({
												...form,
												pageSize: Number(event.target.value),
											})
										}
									/>
								</label>
								<label className={styles.field}>
									Plantilla
									<select
										value={form.template}
										onChange={(event) =>
											setForm({
												...form,
												template: event.target.value as typeof form.template,
											})
										}
									>
										<option value="basic">basic</option>
										<option value="report">report</option>
									</select>
								</label>
								<label className={styles.field}>
									Tema
									<select
										value={form.theme}
										onChange={(event) =>
											setForm({
												...form,
												theme: event.target.value as typeof form.theme,
											})
										}
									>
										<option value="dark">dark</option>
										<option value="light">light</option>
									</select>
								</label>
							</div>
							<p className={styles.muted}>
								No se permite escoger rol, tipos activos ni un propietario
								ajeno. Las referencias del laboratorio son públicas para
								investigar; no demuestran impredecibilidad criptográfica.
								Guardar no puntúa como corrección de seguridad.
							</p>
							<div className={styles.actions}>
								<button
									type="button"
									className={styles.primary}
									disabled={busy}
									onClick={() => void saveSession()}
								>
									Guardar sesión de trabajo
								</button>
							</div>
						</div>
					</div>
					{lastExecution ? (
						<div
							className={styles.card}
							style={{ marginTop: '0.8rem' }}
							{...executionTarget}
						>
							<NdExecutionDetails execution={lastExecution} />
						</div>
					) : null}
				</section>
			) : null}

			{view === 'samples' ? (
				<section className={styles.panel} aria-label="Muestras recibidas">
					<p className={styles.policy}>
						Cada comprobación usa una copia limpia del estado de prueba. La
						ejecución no modifica el portal ni el resto del expediente.
					</p>
					<div className={styles.split}>
						<div>
							<div className={styles.tableScroll}>
								<table className={styles.table}>
									<thead>
										<tr>
											<th scope="col">ID</th>
											<th scope="col">Procedencia</th>
											<th scope="col">Fecha</th>
											<th scope="col">Tamaño</th>
											<th scope="col">Protocolo</th>
											<th scope="col"> </th>
										</tr>
									</thead>
									<tbody>
										{SAMPLES.map((document) => (
											<tr key={document.id}>
												<td>{document.id}</td>
												<td>
													<span
														className={styles.badge}
														data-kind={document.provenance}
													>
														{PROVENANCE[document.provenance]}
													</span>
												</td>
												<td>
													{document.capturedAt
														? ndDate(document.capturedAt)
														: '—'}
												</td>
												<td>
													{protocol === 'handle'
														? `${document.handle.length} car.`
														: `${documentBytes(document)} B`}
												</td>
												<td>
													{protocol === 'handle' ? 'referencia' : 'objeto'}
												</td>
												<td>
													<button
														type="button"
														className={styles.secondary}
														onClick={() => {
															setSelectedSampleId(document.id)
															setShowDecoded(false)
															setExpected('')
															setError('')
															setMessage('')
														}}
													>
														Examinar
													</button>
												</td>
											</tr>
										))}
									</tbody>
								</table>
							</div>
							<p className={styles.muted}>
								La lista puede consultarse antes del diagnóstico. Las
								alternativas de intervención se habilitan después de
								presentarlo.
							</p>
						</div>
						<div className={styles.card} {...sampleTarget}>
							{sample ? (
								<>
									<div className={styles.cardHead}>
										<div>
											<h2>Muestra {sample.id}</h2>
											<p>{sample.context}</p>
										</div>
									</div>
									<div>
										<p className={styles.muted}>Representación recibida</p>
										<pre className={styles.codeBlock}>
											{protocol === 'handle'
												? sample.handle
												: base64(sample.json)}
										</pre>
										{protocol === 'blob' ? (
											<p className={styles.muted}>
												Autenticador recibido: <code>{sample.tag}</code>
											</p>
										) : null}
									</div>
									<div className={styles.actions}>
										<button
											type="button"
											className={styles.secondary}
											onClick={() => setShowDecoded((value) => !value)}
										>
											{showDecoded
												? 'Ocultar datos decodificados'
												: 'Ver datos decodificados'}
										</button>
									</div>
									{showDecoded ? (
										<pre className={styles.codeBlock}>
											{JSON.stringify(
												JSON.parse(sample.json) as unknown,
												null,
												2,
											)}
										</pre>
									) : null}
									<label className={styles.field}>
										Resultado esperado (opcional)
										<textarea
											value={expected}
											onChange={(event) => setExpected(event.target.value)}
											placeholder="Describe qué esperas observar al ejecutar."
										/>
									</label>
									<div className={styles.actions}>
										<button
											type="button"
											className={styles.primary}
											disabled={busy}
											onClick={() => void runSample(sample.id)}
										>
											Ejecutar comprobación
										</button>
									</div>
									<div aria-live="polite" className={styles.muted}>
										{message}
									</div>
									{error ? (
										<p role="alert" className={styles.error}>
											{error}
										</p>
									) : null}
								</>
							) : (
								<p className={styles.empty}>
									Selecciona una muestra para ver su representación y ejecutarla
									con la revisión aplicada.
								</p>
							)}
						</div>
					</div>
					{lastExecution ? (
						<div
							className={styles.card}
							style={{ marginTop: '0.8rem' }}
							{...executionTarget}
						>
							<NdExecutionDetails execution={lastExecution} />
							<label className={styles.field}>
								¿Qué te permite concluir este resultado?
								<textarea
									value={interpretation}
									onChange={(event) => setInterpretation(event.target.value)}
									disabled={state.artifactSubmitted}
								/>
							</label>
							<div className={styles.actions}>
								<button
									type="button"
									className={styles.secondary}
									disabled={busy || state.artifactSubmitted}
									onClick={() => void saveInterpretation()}
								>
									Guardar interpretación
								</button>
							</div>
						</div>
					) : null}
				</section>
			) : null}

			{view === 'records' ? (
				<section className={styles.panel} aria-label="Registros del caso">
					<h2 style={{ fontSize: '1rem', marginTop: 0 }}>
						Antecedentes del incidente
					</h2>
					<p className={styles.muted}>
						Registros inmutables con fecha narrativa. No desaparecen después de
						corregir y no se reinterpretan con la revisión actual.
					</p>
					<div className={styles.entries} {...logTarget}>
						{antecedents.map((execution) => (
							<details key={execution.id} className={styles.entry}>
								<summary className={styles.entrySummary}>
									<span className={styles.entryTime}>
										{ndDate(execution.at)}
									</span>
									<span className={styles.entryId}>{execution.id}</span>
									<span className={styles.entryTitle}>
										{execution.fixtureId}
									</span>
									<span
										className={
											execution.status === 'ok'
												? styles.statusOk
												: styles.statusRejected
										}
									>
										{execution.status}
									</span>
									<span className={styles.badge}>
										{ndReasonLabel(execution.reason)}
									</span>
								</summary>
								<div className={styles.entryBody}>
									<NdExecutionDetails execution={execution} />
								</div>
							</details>
						))}
					</div>

					<h2 style={{ fontSize: '1rem', marginTop: '1.2rem' }}>
						Comprobaciones de este intento
					</h2>
					<p className={styles.muted}>
						Ejecuciones reales del modelo iniciadas por el estudiante. La
						batería del corrector se conserva separada y no aparece aquí como
						prueba propia.
					</p>
					<div className={styles.filterRow}>
						{(
							[
								['all', 'Todas'],
								['legit', 'Sesiones legítimas'],
								['contrast', 'Muestras de contraste'],
							] as const
						).map(([id, label]) => (
							<button
								key={id}
								type="button"
								data-active={recordFilter === id}
								onClick={() => setRecordFilter(id)}
							>
								{label}
							</button>
						))}
						<select
							value={recordRevision}
							onChange={(event) => setRecordRevision(event.target.value)}
							aria-label="Filtrar por revisión"
							style={{ font: 'inherit', fontSize: '0.78rem' }}
						>
							<option value="all">Todas las revisiones</option>
							{revisions.map((revision) => (
								<option key={revision.id} value={revision.id}>
									{revision.id} · {revision.label}
								</option>
							))}
						</select>
						<select
							value={recordSample}
							onChange={(event) => setRecordSample(event.target.value)}
							aria-label="Filtrar por muestra"
							style={{ font: 'inherit', fontSize: '0.78rem' }}
						>
							<option value="all">Todas las muestras</option>
							{[...new Set(studentChecks.map((entry) => entry.fixtureId))]
								.sort()
								.map((fixtureId) => (
									<option key={fixtureId} value={fixtureId}>
										{fixtureId}
									</option>
								))}
						</select>
						<input
							type="search"
							value={recordQuery}
							onChange={(event) => setRecordQuery(event.target.value)}
							placeholder="Buscar ejecución"
							aria-label="Filtrar por ejecución"
							style={{
								font: 'inherit',
								fontSize: '0.78rem',
								padding: '0.2rem 0.4rem',
							}}
						/>
					</div>
					{filteredChecks.length === 0 ? (
						<p className={styles.empty}>
							Todavía no hay comprobaciones en este intento.
						</p>
					) : (
						<div className={styles.entries}>
							{filteredChecks.map((execution) => (
								<div key={execution.id} className={styles.entry}>
									<NdExecutionRow
										execution={execution}
										onSelect={() => setSelectedRecordId(execution.id)}
									/>
								</div>
							))}
						</div>
					)}
					{recordExecution ? (
						<div className={styles.card} style={{ marginTop: '0.8rem' }}>
							<NdExecutionDetails execution={recordExecution} />
						</div>
					) : null}
				</section>
			) : null}

			{view === 'service' ? (
				<section className={styles.panel} aria-label="Estado del servicio">
					<div className={styles.split}>
						<div className={styles.card} {...dependencyTarget}>
							<div className={styles.cardHead}>
								<div>
									<h2>Revisión y dependencia</h2>
									<p>Configuración operativa del servicio simulado.</p>
								</div>
							</div>
							<dl className={styles.meta}>
								<dt>Revisión guardada más reciente</dt>
								<dd>
									{state.savedRevision
										? `${state.savedRevision.id} · ${state.savedRevision.label}`
										: 'No hay una revisión guardada distinta de la aplicada.'}
								</dd>
								<dt>Revisión aplicada</dt>
								<dd>
									{applied.id} · {applied.label}
								</dd>
								<dt>Estrategia de restauración</dt>
								<dd>{applied.diff}</dd>
								<dt>Dependencia del laboratorio</dt>
								<dd>nubesession-lab {dependencyLabel(applied.dependency)}</dd>
								<dt>Modalidad de publicación</dt>
								<dd>{publicationLabel(applied.commit)}</dd>
								<dt>Última operación</dt>
								<dd>
									{lastServiceExecution
										? `${lastServiceExecution.id} · ${ndReasonLabel(lastServiceExecution.reason)}`
										: 'Sin operaciones registradas'}
								</dd>
							</dl>
							<div className={styles.actions}>
								<button
									type="button"
									className={styles.secondary}
									disabled={!lastServiceExecution}
									onClick={() =>
										lastServiceExecution &&
										setSelectedRecordId(lastServiceExecution.id)
									}
								>
									Ver último resultado
								</button>
							</div>
							<p className={styles.notice}>
								Los cambios del servicio se preparan en Visual Studio Code.
							</p>
							<div className={styles.actions}>
								<button
									type="button"
									className={styles.primary}
									onClick={() =>
										requestNdWindow({ window: 'nubeandinaVsCode' })
									}
								>
									Abrir Visual Studio Code
								</button>
							</div>
						</div>
						<div className={styles.card}>
							<div className={styles.cardHead}>
								<div>
									<h2>Estado del último espacio de trabajo</h2>
									<p>
										La identidad autenticada no cambia por el contenido
										recibido.
									</p>
								</div>
							</div>
							<dl className={styles.meta}>
								<dt>Identidad autenticada</dt>
								<dd>org-7 · organizer</dd>
								<dt>Propietario de la sesión</dt>
								<dd>{serviceState.sessionOwner ?? '—'}</dd>
							</dl>
							<NdStateGrid
								published={serviceState}
								label={
									lastServiceExecution
										? `Resultado de ${lastServiceExecution.id}`
										: 'Sin restauración aplicada'
								}
							/>
							<p className={styles.muted}>
								La modificación de configuración es un indicador inerte del
								modelo. No escribe archivos reales.
							</p>
						</div>
					</div>
					{recordExecution ? (
						<div className={styles.card} style={{ marginTop: '0.8rem' }}>
							<NdExecutionDetails execution={recordExecution} />
						</div>
					) : null}
				</section>
			) : null}

			<footer className={styles.footer}>
				<span>Datos sintéticos del laboratorio</span>
				<span>
					{state.executions.length} ejecuciones · {state.savedSessions.length}{' '}
					sesiones guardadas
				</span>
			</footer>
		</div>
	)
}
