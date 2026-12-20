import { useEffect, useMemo, useRef, useState } from 'react'

import { useEscenario } from '../../../common/contexts'
import { useOptionalActivityRegistry } from '../../activity-registry/ActivityRegistryProvider'
import { toolRef } from '../../activity-registry/core/resources'
import andinaStyles from '../../andinapay/styles/AndinaPay.module.css'
import { useAndeanLogixCase } from '../hooks/useAndeanLogixCase'
import { alTimelineDate, buildAlTimeline } from '../state/timeline'
import styles from '../styles/AndeanLogix.module.css'
import type { AlDespliegueView } from '../windowRequests'

type ServiceAction = 'start_service' | 'stop_service' | 'restart_service'

const SERVICE_ACTIONS: Record<
	ServiceAction,
	{ readonly label: string; readonly confirmation: string }
> = {
	start_service: { label: 'Iniciar', confirmation: 'Servicio iniciado.' },
	stop_service: { label: 'Detener', confirmation: 'Servicio detenido.' },
	restart_service: { label: 'Reiniciar', confirmation: 'Servicio reiniciado.' },
}

const TABS: readonly [AlDespliegueView, string][] = [
	['servicio', 'Servicio'],
	['registros', 'Registros'],
]

export function AndeanLogixDespliegueWindow({
	view,
	onViewChange,
}: {
	readonly view?: AlDespliegueView
	readonly onViewChange?: (view: AlDespliegueView) => void
} = {}) {
	const { state, store } = useAndeanLogixCase()
	const { escenario } = useEscenario()
	const registry = useOptionalActivityRegistry()
	const [localView, setLocalView] = useState<AlDespliegueView>('servicio')
	const [operation, setOperation] = useState<ServiceAction | null>(null)
	const [expandedKey, setExpandedKey] = useState<string | null>(null)
	const busyRef = useRef(false)
	const [notice, setNotice] = useState('')
	const [error, setError] = useState('')
	const activeView = view ?? localView
	const savedRevisionId = state.savedRevision?.id ?? null
	const readOnly =
		state.artifactSubmitted ||
		state.reportSubmitted ||
		registry?.canWrite === false ||
		Boolean(registry?.readOnly)
	const running = state.serviceStatus !== 'stopped'
	const restarting = operation === 'restart_service'
	const timeline = useMemo(
		() => buildAlTimeline(state.executions),
		[state.executions],
	)

	useEffect(() => {
		if (savedRevisionId) setNotice('')
	}, [savedRevisionId])

	useEffect(() => {
		if (activeView !== 'registros' || state.reportSubmitted) return
		for (const materialId of [
			'al:admin:registros',
			'al:despliegue:registros',
		]) {
			if (state.materialsSeen.includes(materialId)) continue
			void store
				.run({ kind: 'mark_material_seen', materialId })
				.catch(() => undefined)
		}
	}, [activeView, state.materialsSeen, state.reportSubmitted, store])

	const selectView = (next: AlDespliegueView) => {
		if (view === undefined) setLocalView(next)
		if (onViewChange) onViewChange(next)
	}

	const controlService = async (kind: ServiceAction) => {
		if (busyRef.current || readOnly) return
		busyRef.current = true
		setOperation(kind)
		setNotice('')
		setError('')
		try {
			const before = store.getSnapshot().state.appliedRevision
			await store.run({ kind })
			const latest = store.getSnapshot().state
			const appliedChanged =
				latest.appliedRevision.id !== before.id ||
				latest.appliedRevision.appliedAt !== before.appliedAt
			const nextNotice = appliedChanged
				? 'El servicio ya usa los cambios guardados.'
				: SERVICE_ACTIONS[kind].confirmation
			setNotice(nextNotice)
			if (registry && escenario) {
				void registry.record(
					'action.result',
					[toolRef(escenario, 'andeanlogixDespliegue', 'Despliegue')],
					{
						actionId: kind,
						outcome: 'success',
						detail: nextNotice,
					},
				)
			}
		} catch {
			const what =
				kind === 'restart_service'
					? 'reiniciar'
					: kind === 'start_service'
						? 'iniciar'
						: 'detener'
			setError(`No se pudo ${what} el servicio. Inténtalo de nuevo.`)
		} finally {
			busyRef.current = false
			setOperation(null)
		}
	}

	const statusLabel = restarting
		? 'Reiniciando…'
		: running
			? 'En ejecución'
			: 'Detenido'
	const dotClass = restarting
		? andinaStyles.serviceDotRestarting
		: running
			? andinaStyles.serviceDotRunning
			: andinaStyles.serviceDotStopped

	return (
		<div className={styles.deployWindow} data-testid="andeanlogix-despliegue">
			<header className={styles.toolHeader}>
				<h1>Despliegue</h1>
				<span>Servicio y registros del servicio</span>
			</header>
			<nav className={styles.tabs} aria-label="Vistas de Despliegue">
				{TABS.map(([id, label]) => (
					<button
						key={id}
						type="button"
						className={activeView === id ? styles.tabActive : styles.tab}
						aria-current={activeView === id ? 'page' : undefined}
						onClick={() => {
							setError('')
							setNotice('')
							selectView(id)
						}}
					>
						{label}
					</button>
				))}
			</nav>

			{activeView === 'servicio' ? (
				<div className={andinaStyles.windowPanel}>
					<div className={andinaStyles.panel}>
						<h3>Despliegue del servicio</h3>
						<p className={andinaStyles.small}>
							Al iniciar o reiniciar, el servicio carga los cambios guardados en
							Visual Studio Code. Los borradores sin guardar se conservan.
						</p>
						<div className={andinaStyles.serviceCard}>
							<div className={andinaStyles.serviceRow}>
								<span
									className={`${andinaStyles.serviceDot} ${dotClass}`}
									aria-hidden="true"
								/>
								<strong>Servicio web de AndeanLogix</strong>
								<span className={andinaStyles.meta} role="status">
									{statusLabel}
								</span>
							</div>
							{state.savedRevision ? (
								<p role="status" className={andinaStyles.notice}>
									Hay cambios guardados pendientes de cargar.
								</p>
							) : null}
							{readOnly ? (
								<p className={andinaStyles.small}>
									Este intento está en solo lectura.
								</p>
							) : null}
							{notice ? (
								<p role="status" className={andinaStyles.notice}>
									{notice}
								</p>
							) : null}
							<div className={andinaStyles.actions}>
								<button
									type="button"
									disabled={Boolean(operation) || readOnly || running}
									onClick={() => void controlService('start_service')}
								>
									Iniciar
								</button>
								<button
									type="button"
									disabled={Boolean(operation) || readOnly || !running}
									onClick={() => void controlService('stop_service')}
								>
									Detener
								</button>
								<button
									type="button"
									disabled={Boolean(operation) || readOnly}
									onClick={() => void controlService('restart_service')}
								>
									Reiniciar
								</button>
							</div>
							{error ? (
								<p role="alert" className={andinaStyles.error}>
									{error}
								</p>
							) : null}
						</div>
					</div>
				</div>
			) : (
				<section
					className={styles.section}
					aria-label="Registros"
					ref={(node) => {
						if (node) node.scrollTop = 0
					}}
				>
					<h2>Registros</h2>
					<div className={styles.logHeader}>
						<span>Fecha y hora</span>
						<span>Qué ocurrió</span>
						<span>Envío</span>
						<span aria-hidden="true" />
					</div>
					<ol className={styles.timelineList}>
						{timeline.map((entry) => {
							const expanded = expandedKey === entry.key
							return (
								<li key={entry.key} className={styles.logItem}>
									<div className={styles.logRow}>
										<time className={styles.logDate}>
											{alTimelineDate(entry.at)}
										</time>
										<div className={styles.logEvent}>
											<strong>{entry.title}</strong>
											{entry.detail ? <span>{entry.detail}</span> : null}
										</div>
										<span>{entry.shipment ?? ''}</span>
										<button
											type="button"
											aria-expanded={expanded}
											onClick={() =>
												setExpandedKey((current) =>
													current === entry.key ? null : entry.key,
												)
											}
										>
											Ver detalles
										</button>
									</div>
									{expanded ? (
										<div className={styles.logDetails}>
											{entry.facts.map((fact) => (
												<p key={fact} className={styles.muted}>
													{fact}
												</p>
											))}
											<details>
												<summary>Datos técnicos</summary>
												<pre>{entry.technical}</pre>
											</details>
										</div>
									) : null}
								</li>
							)
						})}
					</ol>
				</section>
			)}
		</div>
	)
}
