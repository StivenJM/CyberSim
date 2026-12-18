import {
	documentById,
	type NdExecution,
	type NdSavedSession,
	ndReasonLabel,
} from '@cybersim/exercises'
import { useRef, useState } from 'react'

import { useEscenario } from '../../../common/contexts'
import { useOptionalActivityRegistry } from '../../activity-registry/ActivityRegistryProvider'
import { useAnnotationTarget } from '../../activity-registry/annotationTarget'
import { ndApplicationRef, ndSessionRef } from '../activity'
import {
	executeNdSample,
	executeNdSavedSession,
	issueNdSavedSession,
	ND_BASE_SESSIONS,
	ND_SAVED_FORM_DEFAULT,
	nextExecutionId,
} from '../engine'
import { useNubeAndinaCase } from '../hooks/useNubeAndinaCase'
import { useNubeAndinaSeeds } from '../hooks/useNubeAndinaSeeds'
import styles from '../styles/NubeAndinaApp.module.css'
import { NubeAndinaIcon } from './NubeAndinaIcon'

function savedData(session: NdSavedSession): Record<string, unknown> {
	return session.session.data as Record<string, unknown>
}

function preferenceLabel(
	value: unknown,
	kind: 'track' | 'template' | 'theme',
): string {
	if (typeof value !== 'string' || !value) return '—'
	if (kind === 'track') {
		if (value === 'security') return 'Seguridad'
		if (value === 'design') return 'Diseño'
		if (value === 'infra') return 'Infraestructura'
	}
	if (kind === 'template') {
		if (value === 'basic') return 'Básica'
		if (value === 'report') return 'Informe'
	}
	if (kind === 'theme') {
		if (value === 'dark') return 'Oscuro'
		if (value === 'light') return 'Claro'
	}
	return value
}

function lastSessionExecution(
	executions: readonly NdExecution[],
	predicate: (execution: NdExecution) => boolean,
): NdExecution | undefined {
	for (let index = executions.length - 1; index >= 0; index -= 1) {
		const execution = executions[index]
		if (!execution) continue
		if (execution.origin !== 'student' || !execution.sessionRef) continue
		if (predicate(execution)) return execution
	}
	return undefined
}

export function NubeAndinaAppWindow() {
	const { state, store } = useNubeAndinaCase()
	useNubeAndinaSeeds()
	const { escenario } = useEscenario()
	const registry = useOptionalActivityRegistry()
	const writable = registry ? registry.canWrite : true
	const frozen = state.artifactSubmitted || state.reportSubmitted
	const locked = !writable || frozen
	const stopped = state.serviceStatus === 'stopped'
	const [busy, setBusy] = useState(false)
	const busyRef = useRef(false)
	const [error, setError] = useState('')
	const [message, setMessage] = useState('')
	const [form, setForm] = useState({
		...ND_SAVED_FORM_DEFAULT,
		sessionName: '',
	})

	const appTarget = useAnnotationTarget(
		escenario ? [ndApplicationRef(escenario, 'NubeAndina')] : [],
		'Anotación · NubeAndina',
	)
	const sessionListTarget = useAnnotationTarget(
		escenario
			? ND_BASE_SESSIONS.map((session) =>
					ndSessionRef(escenario, session.id, `Sesión ${session.name}`),
				)
			: [],
		'Anotación · sesiones propias',
	)

	const latestSession = lastSessionExecution(state.executions, () => true)
	const lastSuccessfulSession = lastSessionExecution(
		state.executions,
		(execution) => execution.status === 'ok',
	)
	const workspaceName = (() => {
		if (!lastSuccessfulSession) return null
		const saved = state.savedSessions.find(
			(entry) =>
				entry.id === lastSuccessfulSession.sessionRef ||
				entry.id === lastSuccessfulSession.fixtureId,
		)
		if (saved) return saved.sessionName?.trim() || saved.label
		if (lastSuccessfulSession.fixtureId === 'S01') {
			return 'Programa del encuentro'
		}
		if (lastSuccessfulSession.fixtureId === 'S02') {
			return 'Informe de actividades'
		}
		return lastSuccessfulSession.fixtureId
	})()

	const perform = async (
		action: () => Promise<void>,
		onSuccess?: (execution?: NdExecution) => void,
	) => {
		if (busyRef.current) return
		if (locked) {
			setError('Esta entrega es de solo lectura.')
			return
		}
		if (stopped) {
			setError('El servicio está detenido. Puedes iniciarlo desde Despliegue.')
			return
		}
		busyRef.current = true
		setBusy(true)
		setError('')
		setMessage('')
		try {
			await action().then(() => onSuccess?.())
		} catch (cause) {
			setError(
				cause instanceof Error
					? cause.message
					: 'No se pudo completar la operación.',
			)
		} finally {
			busyRef.current = false
			setBusy(false)
		}
	}

	const runBaseSession = (sessionId: 'S01' | 'S02') =>
		perform(async () => {
			const base = ND_BASE_SESSIONS.find((entry) => entry.id === sessionId)
			const document = documentById(sessionId)
			if (!base || !document)
				throw new Error('No se encontró la sesión seleccionada.')
			const current = store.getSnapshot().state
			const execution = await executeNdSample({
				id: nextExecutionId(current.executions),
				at: new Date().toISOString(),
				document,
				revision: current.appliedRevision,
				origin: 'student',
				sessionRef: base.id,
				savedSessions: current.savedSessions,
			})
			await store.run({ kind: 'record_execution', execution })
		})

	const runSavedSession = (session: NdSavedSession) =>
		perform(async () => {
			const current = store.getSnapshot().state
			const execution = await executeNdSavedSession({
				id: nextExecutionId(current.executions),
				at: new Date().toISOString(),
				session,
				revision: current.appliedRevision,
				savedSessions: current.savedSessions,
			})
			await store.run({ kind: 'record_execution', execution })
		})

	const saveSession = () =>
		perform(
			async () => {
				const current = store.getSnapshot().state
				const session = await issueNdSavedSession({
					form: {
						...form,
						sessionName: form.sessionName.trim() || 'Sesión guardada',
					},
					savedSessions: current.savedSessions,
					at: new Date().toISOString(),
				})
				await store.run({ kind: 'add_saved_session', session })
			},
			() => setMessage('Sesión guardada.'),
		)

	const sessionName = (session: NdSavedSession) =>
		session.sessionName?.trim() || session.label

	const workspaceState = lastSuccessfulSession?.after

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
			</header>

			<section className={styles.panel} aria-label="Mis sesiones">
				<h2>Mis sesiones</h2>
				<p className={styles.policy}>
					Guarda tu vista de trabajo para retomarla más tarde.
				</p>
				{stopped ? (
					<p role="status" className={styles.notice}>
						El servicio está detenido. Puedes iniciarlo desde Despliegue.
					</p>
				) : null}
				{locked ? (
					<p className={styles.notice}>Esta entrega es de solo lectura.</p>
				) : null}

				<div className={styles.split}>
					<div className={styles.entries} {...sessionListTarget}>
						<h3>Sesiones disponibles</h3>
						{ND_BASE_SESSIONS.map((session) => (
							<div key={session.id} className={styles.sessionRow}>
								<div>
									<strong>{session.name}</strong>
									<small>
										Área: {preferenceLabel(session.track, 'track')} · Resultados
										por página: {session.pageSize} · Plantilla:{' '}
										{preferenceLabel(session.template, 'template')} · Tema:{' '}
										{preferenceLabel(session.theme, 'theme')}
									</small>
								</div>
								<div className={styles.actions}>
									<button
										type="button"
										className={styles.primary}
										disabled={busy || locked || stopped}
										onClick={() => runBaseSession(session.id)}
									>
										Retomar sesión
									</button>
								</div>
							</div>
						))}
						{state.savedSessions.map((session) => {
							const data = savedData(session)
							const filters = data.filters as
								| { track?: unknown; pageSize?: unknown }
								| undefined
							return (
								<div key={session.id} className={styles.sessionRow}>
									<div>
										<strong>{sessionName(session)}</strong>
										<small>
											Área: {preferenceLabel(filters?.track, 'track')} ·
											Resultados por página: {String(filters?.pageSize ?? '—')}{' '}
											· Plantilla: {preferenceLabel(data.template, 'template')}{' '}
											· Tema:{' '}
											{preferenceLabel(
												(data.preferences as { theme?: unknown } | undefined)
													?.theme,
												'theme',
											)}
										</small>
									</div>
									<div className={styles.actions}>
										<button
											type="button"
											className={styles.primary}
											disabled={busy || locked || stopped}
											onClick={() => runSavedSession(session)}
										>
											Retomar sesión
										</button>
									</div>
								</div>
							)
						})}
					</div>

					<div className={styles.card}>
						<div className={styles.cardHead}>
							<div>
								<h2>Guardar sesión</h2>
								<p>Dale un nombre a esta vista para retomarla después.</p>
							</div>
						</div>
						<div className={styles.formRow}>
							<label className={styles.field}>
								Nombre de la sesión
								<input
									value={form.sessionName}
									onChange={(event) =>
										setForm({ ...form, sessionName: event.target.value })
									}
									placeholder="Programa del encuentro"
									disabled={busy || locked}
								/>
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
									disabled={busy || locked}
								>
									<option value="security">Seguridad</option>
									<option value="design">Diseño</option>
									<option value="infra">Infraestructura</option>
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
									disabled={busy || locked}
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
									disabled={busy || locked}
								>
									<option value="basic">Básica</option>
									<option value="report">Informe</option>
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
									disabled={busy || locked}
								>
									<option value="dark">Oscuro</option>
									<option value="light">Claro</option>
								</select>
							</label>
						</div>
						<div className={styles.actions}>
							<button
								type="button"
								className={styles.primary}
								disabled={busy || locked || stopped}
								onClick={() => void saveSession()}
							>
								Guardar sesión
							</button>
						</div>
						{message ? (
							<p role="status" className={styles.statusOk}>
								{message}
							</p>
						) : null}
						{error ? (
							<p role="alert" className={styles.error}>
								{error}
							</p>
						) : null}
					</div>
				</div>

				{latestSession && latestSession.status !== 'ok' ? (
					<div className={styles.card} style={{ marginTop: '0.8rem' }}>
						<p role="alert" className={styles.statusRejected}>
							{latestSession.status === 'technical_error'
								? 'No se pudo retomar la sesión. Inténtalo de nuevo.'
								: `No se pudo retomar esta sesión.${
										latestSession.reason
											? ` ${ndReasonLabel(latestSession.reason)}`
											: ''
									}`}
						</p>
					</div>
				) : null}

				{workspaceState ? (
					<div className={styles.card} style={{ marginTop: '0.8rem' }}>
						<div className={styles.cardHead}>
							<div>
								<h2>Espacio de trabajo</h2>
								<p>Resultado de la sesión retomada</p>
							</div>
						</div>
						{latestSession?.status === 'ok' ? (
							<p role="status" className={styles.statusOk}>
								Sesión retomada.
							</p>
						) : null}
						<dl className={styles.meta}>
							{workspaceName ? (
								<>
									<dt>Sesión</dt>
									<dd>{workspaceName}</dd>
								</>
							) : null}
							<dt>Área</dt>
							<dd>{preferenceLabel(workspaceState.filters?.track, 'track')}</dd>
							<dt>Resultados por página</dt>
							<dd>{workspaceState.filters?.pageSize ?? '—'}</dd>
							<dt>Plantilla</dt>
							<dd>{preferenceLabel(workspaceState.template, 'template')}</dd>
							<dt>Tema</dt>
							<dd>{preferenceLabel(workspaceState.theme, 'theme')}</dd>
						</dl>
					</div>
				) : null}
			</section>
		</div>
	)
}
