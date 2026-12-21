import type { NdServiceAction } from '@cybersim/exercises'
import { useEffect, useRef, useState } from 'react'

import { useEscenario } from '../../../common/contexts'
import { useOptionalActivityRegistry } from '../../activity-registry/ActivityRegistryProvider'
import { toolRef } from '../../activity-registry/core/resources'
import { useNubeAndinaCase } from '../hooks/useNubeAndinaCase'
import styles from '../styles/NubeAndinaDespliegue.module.css'
import type { NdDespliegueView } from '../windowRequests'
import { NdRecordsView } from './NdRecordsView'

type ServiceAction = 'start_service' | 'stop_service' | 'restart_service'

const SERVICE_ACTIONS: Record<
	ServiceAction,
	{
		readonly label: string
		readonly confirmation: string
		readonly action: NdServiceAction
	}
> = {
	start_service: {
		label: 'Iniciar servicio',
		confirmation: 'Servicio iniciado.',
		action: 'start',
	},
	stop_service: {
		label: 'Detener servicio',
		confirmation: 'Servicio detenido.',
		action: 'stop',
	},
	restart_service: {
		label: 'Reiniciar servicio',
		confirmation: 'Servicio reiniciado.',
		action: 'restart',
	},
}

const TABS: readonly [NdDespliegueView, string][] = [
	['servicio', 'Servicio'],
	['registros', 'Registros'],
]

export function NubeAndinaDespliegueWindow({
	view,
	onViewChange,
	notice: externalNotice,
	onDismissNotice,
}: {
	readonly view?: NdDespliegueView
	readonly onViewChange?: (view: NdDespliegueView) => void
	readonly notice?: string
	readonly onDismissNotice?: () => void
} = {}) {
	const { state, store } = useNubeAndinaCase()
	const { escenario } = useEscenario()
	const registry = useOptionalActivityRegistry()
	const [localView, setLocalView] = useState<NdDespliegueView>('servicio')
	const [operation, setOperation] = useState<ServiceAction | null>(null)
	const busyRef = useRef(false)
	const [notice, setNotice] = useState('')
	const [error, setError] = useState('')
	const tabRefs = useRef<Array<HTMLButtonElement | null>>([])
	const activeView = view ?? localView
	const savedRevisionId = state.savedRevision?.id ?? null
	const readOnly =
		state.artifactSubmitted ||
		state.reportSubmitted ||
		registry?.canWrite === false ||
		Boolean(registry?.readOnly)
	const running = state.serviceStatus !== 'stopped'
	const restarting = operation === 'restart_service'

	useEffect(() => {
		if (savedRevisionId) setNotice('')
	}, [savedRevisionId])

	const selectView = (next: NdDespliegueView) => {
		if (view === undefined) setLocalView(next)
		onViewChange?.(next)
	}

	const moveTab = (currentIndex: number, key: string) => {
		if (
			key !== 'ArrowRight' &&
			key !== 'ArrowLeft' &&
			key !== 'Home' &&
			key !== 'End'
		)
			return false
		let nextIndex = currentIndex
		if (key === 'ArrowRight') nextIndex = (currentIndex + 1) % TABS.length
		if (key === 'ArrowLeft')
			nextIndex = (currentIndex - 1 + TABS.length) % TABS.length
		if (key === 'Home') nextIndex = 0
		if (key === 'End') nextIndex = TABS.length - 1
		selectView(TABS[nextIndex][0])
		tabRefs.current[nextIndex]?.focus()
		return true
	}

	const controlService = async (kind: ServiceAction) => {
		if (busyRef.current || readOnly) return
		busyRef.current = true
		setOperation(kind)
		setNotice('')
		setError('')
		const action = SERVICE_ACTIONS[kind].action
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
					[toolRef(escenario, 'nubeandinaDespliegue', 'Despliegue')],
					{
						actionId: kind,
						outcome: 'success',
						detail: nextNotice,
					},
				)
			}
		} catch {
			try {
				await store.run({
					kind: 'record_service_operation',
					action,
					outcome: 'error',
				})
			} catch {
				// El error original sigue siendo el que se comunica al usuario.
			}
			setError('No se pudo completar la operación. Inténtalo de nuevo.')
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
		? styles.statusDotRestarting
		: running
			? styles.statusDotRunning
			: styles.statusDotStopped
	const startPrimary = !running && !operation
	const restartPrimary = running && Boolean(state.savedRevision)

	return (
		<div className={styles.deploy} data-testid="nubeandina-despliegue">
			<header className={styles.header}>
				<h1>Despliegue</h1>
				<p>Servicio de NubeAndina</p>
			</header>

			<div
				className={styles.tabs}
				role="tablist"
				aria-label="Secciones de Despliegue"
			>
				{TABS.map(([id, label], index) => {
					const active = activeView === id
					return (
						<button
							key={id}
							ref={(node) => {
								tabRefs.current[index] = node
							}}
							type="button"
							role="tab"
							id={`nd-despliegue-tab-${id}`}
							aria-selected={active}
							aria-controls={`nd-despliegue-panel-${id}`}
							tabIndex={active ? 0 : -1}
							className={active ? styles.tabActive : styles.tab}
							onClick={() => {
								setError('')
								selectView(id)
							}}
							onKeyDown={(event) => {
								if (moveTab(index, event.key)) event.preventDefault()
							}}
						>
							{label}
						</button>
					)
				})}
			</div>

			<div className={styles.content}>
				{externalNotice ? (
					<div className={styles.legacyNotice} role="status">
						<p>{externalNotice}</p>
						{onDismissNotice ? (
							<button type="button" onClick={onDismissNotice}>
								Cerrar aviso
							</button>
						) : null}
					</div>
				) : null}

				{activeView === 'servicio' ? (
					<section
						id="nd-despliegue-panel-servicio"
						role="tabpanel"
						aria-labelledby="nd-despliegue-tab-servicio"
						className={styles.page}
					>
						<div className={styles.sectionHeading}>
							<h2>Servicio de NubeAndina</h2>
							<p>Controla el servicio y consulta su estado actual.</p>
						</div>
						<div className={styles.serviceSurface}>
							<div className={styles.statusRow}>
								<div className={styles.statusMain}>
									<span
										className={`${styles.statusDot} ${dotClass}`}
										aria-hidden="true"
									/>
									<div className={styles.statusText}>
										<span>Estado del servicio</span>
										<strong role="status">{statusLabel}</strong>
									</div>
								</div>
							</div>

							{state.draftRevision ? (
								<p className={styles.draftNotice}>
									Hay cambios sin guardar en Visual Studio Code. Los borradores
									no se aplican al servicio.
								</p>
							) : null}
							{state.savedRevision ? (
								<p role="status" className={styles.notice}>
									Hay cambios guardados pendientes de aplicar.
								</p>
							) : null}
							{readOnly ? (
								<p className={styles.muted}>
									Este intento está en solo lectura.
								</p>
							) : null}
							{notice ? (
								<p role="status" className={styles.successNotice}>
									{notice}
								</p>
							) : null}

							<div className={styles.serviceActions}>
								<button
									type="button"
									className={
										startPrimary ? styles.actionPrimary : styles.actionButton
									}
									disabled={Boolean(operation) || readOnly || running}
									onClick={() => void controlService('start_service')}
								>
									Iniciar servicio
								</button>
								<button
									type="button"
									className={styles.actionButton}
									disabled={Boolean(operation) || readOnly || !running}
									onClick={() => void controlService('stop_service')}
								>
									Detener servicio
								</button>
								<button
									type="button"
									className={
										restartPrimary ? styles.actionPrimary : styles.actionButton
									}
									disabled={Boolean(operation) || readOnly}
									onClick={() => void controlService('restart_service')}
								>
									Reiniciar servicio
								</button>
							</div>

							{error ? (
								<p role="alert" className={styles.error}>
									{error}
								</p>
							) : null}
						</div>
					</section>
				) : (
					<section
						id="nd-despliegue-panel-registros"
						role="tabpanel"
						aria-labelledby="nd-despliegue-tab-registros"
					>
						<NdRecordsView state={state} />
					</section>
				)}
			</div>
		</div>
	)
}
