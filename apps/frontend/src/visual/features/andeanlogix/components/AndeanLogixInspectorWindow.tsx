import {
	AL_OPERATION_METHOD,
	AL_OPERATION_PATH,
	AL_OPERATION_TARGET,
	type AlAction,
	type AlActor,
	type AlExecution,
	type AlMethod,
	type AlNetwork,
	type AlPrecondition,
	runAndeanLogixExecution,
} from '@cybersim/exercises'
import { useEffect, useMemo, useState } from 'react'

import { useEscenario } from '../../../common/contexts'
import { scenarioRevisionId } from '../../activity-registry/core/resources'
import {
	AL_ACTOR_LABELS,
	AL_BODY_TEMPLATES,
	AL_HEADER_LABELS,
	AL_NETWORK_LABELS,
	AL_OPERATION_LABELS,
	type AlHeaderChoice,
	alBodyFromTemplate,
	alDefaultBody,
	alResultTitle,
	alVersionLabel,
} from '../engine'
import { useAndeanLogixCase } from '../hooks/useAndeanLogixCase'
import { andeanLogixStorageKey } from '../state/caseProgress'
import styles from '../styles/AndeanLogix.module.css'
import { ExecutionResult } from './ExecutionResult'

interface BuilderState {
	readonly action: AlAction
	readonly method: AlMethod
	readonly network: AlNetwork
	readonly actor: AlActor
	readonly maintenance: boolean
	readonly header: AlHeaderChoice
	readonly reason: string
	readonly route: string
	readonly template: string
	readonly precondition: AlPrecondition
}

const DEFAULT_BUILDER: BuilderState = {
	action: 'tracking',
	method: 'GET',
	network: 'public',
	actor: 'anonymous',
	maintenance: false,
	header: 'none',
	reason: 'Prueba autorizada',
	route: 'R3',
	template: 'valid',
	precondition: 'clean',
}

function shortId(): string {
	return `EX-${crypto.randomUUID().slice(0, 8).toUpperCase()}`
}

function bodyText(body: Readonly<Record<string, unknown>> | null): string {
	return body ? JSON.stringify(body, null, 2) : 'Sin cuerpo'
}

export function AndeanLogixInspectorWindow() {
	const { escenario } = useEscenario()
	const snapshot = useAndeanLogixCase()
	const { state, store } = snapshot
	const builderKey = `${andeanLogixStorageKey(
		escenario ? scenarioRevisionId(escenario) : 'unknown',
	)}:inspector`
	const [builder, setBuilder] = useState<BuilderState>(() => {
		try {
			const stored = JSON.parse(
				localStorage.getItem(builderKey) ?? 'null',
			) as Partial<BuilderState> | null
			return { ...DEFAULT_BUILDER, ...(stored ?? {}) }
		} catch {
			return DEFAULT_BUILDER
		}
	})
	const [expectation, setExpectation] = useState('')
	const [interpretation, setInterpretation] = useState('')
	const [expectationAtRun, setExpectationAtRun] = useState('')
	const [selectedId, setSelectedId] = useState<string | null>(null)
	const [filter, setFilter] = useState('all')
	const [error, setError] = useState('')
	const [busy, setBusy] = useState(false)

	useEffect(() => {
		try {
			localStorage.setItem(builderKey, JSON.stringify(builder))
		} catch {
			// The builder still works for this session.
		}
	}, [builder, builderKey])

	const body = useMemo(
		() =>
			alBodyFromTemplate(
				builder.action,
				builder.template,
				builder.reason,
				builder.route,
			),
		[builder.action, builder.route, builder.reason, builder.template],
	)
	const headers = useMemo(
		() =>
			builder.header === 'none' ? undefined : { 'X-Role': builder.header },
		[builder.header],
	)
	const path = AL_OPERATION_PATH[builder.action]
	const selectedExecution: AlExecution | undefined = useMemo(() => {
		if (selectedId) {
			return state.executions.find((entry) => entry.id === selectedId)
		}
		return state.executions.at(-1)
	}, [selectedId, state.executions])
	const filtered = useMemo(
		() =>
			state.executions
				.filter((entry) => filter === 'all' || entry.revisionId === filter)
				.slice()
				.reverse(),
		[filter, state.executions],
	)
	const frozen = state.artifactSubmitted || state.reportSubmitted

	const changeAction = (action: AlAction) => {
		const defaultBody = alDefaultBody(action)
		setBuilder((current) => ({
			...current,
			action,
			method: AL_OPERATION_METHOD[action],
			route:
				action === 'reassign' && typeof defaultBody?.route === 'string'
					? defaultBody.route
					: current.route,
			template: 'valid',
		}))
		setError('')
	}

	const run = async () => {
		setBusy(true)
		setError('')
		try {
			const execution = runAndeanLogixExecution({
				at: new Date().toISOString(),
				id: shortId(),
				origin: 'student',
				revision: state.appliedRevision,
				request: {
					action: builder.action,
					method: builder.method,
					network: builder.network,
					actor: builder.actor,
					target: AL_OPERATION_TARGET[builder.action],
					...(body ? { payload: body } : {}),
					...(headers ? { headers } : {}),
				},
				maintenance: builder.maintenance,
				precondition: builder.precondition,
				expectation: expectation.trim(),
				expectationRecordedAfterRun: false,
			})
			await store.run({ kind: 'record_execution', execution })
			setSelectedId(execution.id)
			setExpectationAtRun(expectation.trim())
		} catch (cause) {
			setError(
				cause instanceof Error
					? cause.message
					: 'No se pudo ejecutar la comprobación.',
			)
		} finally {
			setBusy(false)
		}
	}

	const saveInterpretation = async () => {
		if (!selectedExecution) return
		setBusy(true)
		setError('')
		try {
			await store.run({
				kind: 'annotate_execution',
				executionId: selectedExecution.id,
				expectation: expectation.trim(),
				expectationRecordedAfterRun:
					Boolean(expectation.trim()) &&
					expectation.trim() !== expectationAtRun,
				interpretation: interpretation.trim(),
			})
		} catch (cause) {
			setError(
				cause instanceof Error
					? cause.message
					: 'No se pudo guardar la interpretación.',
			)
		} finally {
			setBusy(false)
		}
	}

	return (
		<div className={styles.inspector} data-testid="andeanlogix-inspector">
			<header className={styles.toolHeader}>
				<strong>Inspector de peticiones</strong>
				<span>
					Versión en uso: {alVersionLabel(state.appliedRevision)}. ·{' '}
					{state.appliedRevision.id} · {state.appliedRevision.label}
				</span>
			</header>
			<div className={styles.inspectorLayout}>
				<section
					className={styles.builder}
					aria-label="Constructor de petición"
				>
					<h2>Solicitud</h2>
					<label className={styles.field}>
						<span>Operación</span>
						<select
							value={builder.action}
							onChange={(event) => changeAction(event.target.value as AlAction)}
							disabled={frozen}
						>
							{(Object.keys(AL_OPERATION_LABELS) as AlAction[]).map(
								(action) => (
									<option key={action} value={action}>
										{AL_OPERATION_LABELS[action]}
									</option>
								),
							)}
						</select>
					</label>
					<p className={styles.requestLine}>
						<code>
							{builder.method} {path}
						</code>
					</p>
					<div className={styles.fieldRow}>
						<label className={styles.field}>
							<span>Método</span>
							<select
								value={builder.method}
								onChange={(event) =>
									setBuilder((current) => ({
										...current,
										method: event.target.value as AlMethod,
									}))
								}
								disabled={frozen}
							>
								<option value="GET">GET</option>
								<option value="POST">POST</option>
							</select>
						</label>
						<label className={styles.field}>
							<span>Red de origen</span>
							<select
								value={builder.network}
								onChange={(event) =>
									setBuilder((current) => ({
										...current,
										network: event.target.value as AlNetwork,
									}))
								}
								disabled={frozen}
							>
								<option value="public">Red pública</option>
								<option value="ops">Red de Operaciones</option>
							</select>
						</label>
					</div>
					<div className={styles.fieldRow}>
						<label className={styles.field}>
							<span>Condición de sesión</span>
							<select
								value={builder.actor}
								onChange={(event) =>
									setBuilder((current) => ({
										...current,
										actor: event.target.value as AlActor,
									}))
								}
								disabled={frozen}
							>
								{(Object.keys(AL_ACTOR_LABELS) as AlActor[]).map((actor) => (
									<option key={actor} value={actor}>
										{AL_ACTOR_LABELS[actor]}
									</option>
								))}
							</select>
						</label>
						<label className={styles.field}>
							<span>Modo</span>
							<select
								value={builder.maintenance ? 'maintenance' : 'normal'}
								onChange={(event) =>
									setBuilder((current) => ({
										...current,
										maintenance: event.target.value === 'maintenance',
									}))
								}
								disabled={frozen}
							>
								<option value="normal">Normal</option>
								<option value="maintenance">Mantenimiento</option>
							</select>
						</label>
					</div>
					<div className={styles.fieldRow}>
						<label className={styles.field}>
							<span>Destino admitido</span>
							<input value={AL_OPERATION_TARGET[builder.action]} readOnly />
						</label>
						<label className={styles.field}>
							<span>Encabezado de rol opcional</span>
							<select
								value={builder.header}
								onChange={(event) =>
									setBuilder((current) => ({
										...current,
										header: event.target.value as AlHeaderChoice,
									}))
								}
								disabled={frozen}
							>
								<option value="none">{AL_HEADER_LABELS.none}</option>
								<option value="dispatcher">
									{AL_HEADER_LABELS.dispatcher}
								</option>
								<option value="support">{AL_HEADER_LABELS.support}</option>
							</select>
						</label>
					</div>
					<p className={styles.configHint}>
						Este encabezado es un dato de la petición, no un selector de
						identidad legítima.
					</p>
					{builder.action === 'tracking' ? (
						<p className={styles.configHint}>
							La consulta de seguimiento no usa cuerpo.
						</p>
					) : (
						<>
							<label className={styles.field}>
								<span>Plantilla de cuerpo</span>
								<select
									value={builder.template}
									onChange={(event) =>
										setBuilder((current) => ({
											...current,
											template: event.target.value,
										}))
									}
									disabled={frozen}
								>
									{AL_BODY_TEMPLATES[builder.action].map((template) => (
										<option key={template.id} value={template.id}>
											{template.label}
										</option>
									))}
								</select>
							</label>
							{builder.action === 'reassign' ? (
								<label className={styles.field}>
									<span>Ruta</span>
									<select
										value={builder.route}
										onChange={(event) =>
											setBuilder((current) => ({
												...current,
												route: event.target.value,
											}))
										}
										disabled={frozen}
									>
										<option value="R1">R1</option>
										<option value="R2">R2</option>
										<option value="R3">R3</option>
									</select>
								</label>
							) : (
								<label className={styles.field}>
									<span>Motivo</span>
									<textarea
										rows={3}
										value={builder.reason}
										onChange={(event) =>
											setBuilder((current) => ({
												...current,
												reason: event.target.value,
											}))
										}
										disabled={frozen}
									/>
								</label>
							)}
							<details className={styles.jsonDetails}>
								<summary>Ver JSON completo</summary>
								<pre>{bodyText(body)}</pre>
							</details>
						</>
					)}
					<label className={styles.field}>
						<span>Estado inicial de la prueba</span>
						<select
							value={builder.precondition}
							onChange={(event) =>
								setBuilder((current) => ({
									...current,
									precondition: event.target.value as AlPrecondition,
								}))
							}
							disabled={frozen}
						>
							<option value="clean">Copia limpia</option>
							<option value="cancelled-sh301">SH-301 ya cancelado</option>
						</select>
					</label>
					<label className={styles.field}>
						<span>¿Qué esperas observar? (opcional)</span>
						<textarea
							rows={2}
							value={expectation}
							onChange={(event) => setExpectation(event.target.value)}
							disabled={frozen}
						/>
					</label>
					<div className={styles.configActions}>
						<button
							type="button"
							className={styles.primary}
							onClick={() => void run()}
							disabled={busy || frozen}
						>
							Ejecutar petición
						</button>
						<button
							type="button"
							onClick={() => void saveInterpretation()}
							disabled={busy || !selectedExecution || frozen}
						>
							Guardar interpretación
						</button>
					</div>
					{error ? (
						<p role="alert" className={styles.error}>
							{error}
						</p>
					) : null}
				</section>

				<section
					className={styles.resultPane}
					aria-label="Resultado de la petición"
				>
					<h2>Resultado</h2>
					{selectedExecution ? (
						<>
							<p className={styles.requestFull}>
								<strong>Solicitud completa:</strong> {selectedExecution.method}{' '}
								{AL_OPERATION_PATH[selectedExecution.action]} ·{' '}
								{AL_NETWORK_LABELS[selectedExecution.network]} ·{' '}
								{AL_ACTOR_LABELS[selectedExecution.actor]} ·{' '}
								{selectedExecution.maintenance ? 'mantenimiento' : 'normal'} ·{' '}
								{bodyText(selectedExecution.payload)}
								{selectedExecution.headers
									? ` · ${JSON.stringify(selectedExecution.headers)}`
									: ''}
							</p>
							<ExecutionResult
								execution={selectedExecution}
								appliedRevisionId={state.appliedRevision.id}
							/>
							<p className={styles.resultMuted}>
								{selectedExecution.outcome.status === 200
									? alResultTitle(selectedExecution)
									: 'El color del rechazo no declara correcta toda la intervención.'}
							</p>
							<label className={styles.field}>
								<span>¿Qué te permite concluir este resultado?</span>
								<textarea
									rows={3}
									value={interpretation}
									onChange={(event) => setInterpretation(event.target.value)}
									disabled={frozen}
								/>
							</label>
						</>
					) : (
						<p className={styles.notice}>
							Todavía no hay peticiones ejecutadas en este intento.
						</p>
					)}
				</section>
			</div>

			<section className={styles.history} aria-label="Historial de peticiones">
				<header className={styles.historyHeader}>
					<h2>Historial</h2>
					<label className={styles.fieldInline}>
						<span>Filtrar por revisión</span>
						<select
							value={filter}
							onChange={(event) => setFilter(event.target.value)}
						>
							<option value="all">Todas</option>
							<option value={state.appliedRevision.id}>
								{state.appliedRevision.id} (en uso)
							</option>
							{state.revisions
								.filter((revision) => revision.id !== state.appliedRevision.id)
								.map((revision) => (
									<option key={revision.id} value={revision.id}>
										{revision.id}
									</option>
								))}
						</select>
					</label>
				</header>
				{filtered.length === 0 ? (
					<p className={styles.notice}>
						Todavía no hay peticiones ejecutadas en este intento.
					</p>
				) : (
					<ul className={styles.historyList}>
						{filtered.map((execution) => (
							<li key={execution.id}>
								<button
									type="button"
									className={
										selectedExecution?.id === execution.id
											? styles.historyActive
											: styles.historyItem
									}
									onClick={() => {
										setSelectedId(execution.id)
										setExpectation(execution.expectation)
										setExpectationAtRun(execution.expectation)
										setInterpretation(execution.interpretation)
									}}
								>
									<span>{execution.id}</span>
									<span>
										{AL_OPERATION_LABELS[execution.action]} ·{' '}
										{alResultTitle(execution)}
									</span>
									<span>
										{execution.revisionId} · {execution.at}
									</span>
								</button>
							</li>
						))}
					</ul>
				)}
			</section>
		</div>
	)
}
