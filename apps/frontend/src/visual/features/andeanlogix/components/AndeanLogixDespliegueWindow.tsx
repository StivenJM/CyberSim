import { useEffect, useRef, useState } from 'react'

import { useEscenario } from '../../../common/contexts'
import { useOptionalActivityRegistry } from '../../activity-registry/ActivityRegistryProvider'
import { toolRef } from '../../activity-registry/core/resources'
import styles from '../../andinapay/styles/AndinaPay.module.css'
import { useAndeanLogixCase } from '../hooks/useAndeanLogixCase'

type ServiceAction = 'start_service' | 'stop_service' | 'restart_service'

const SERVICE_ACTIONS: Record<
	ServiceAction,
	{ readonly label: string; readonly confirmation: string }
> = {
	start_service: { label: 'Iniciar', confirmation: 'Servicio iniciado.' },
	stop_service: { label: 'Detener', confirmation: 'Servicio detenido.' },
	restart_service: { label: 'Reiniciar', confirmation: 'Servicio reiniciado.' },
}

export function AndeanLogixDespliegueWindow() {
	const { state, store } = useAndeanLogixCase()
	const { escenario } = useEscenario()
	const registry = useOptionalActivityRegistry()
	const [operation, setOperation] = useState<ServiceAction | null>(null)
	const busyRef = useRef(false)
	const [notice, setNotice] = useState('')
	const [error, setError] = useState('')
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
		? styles.serviceDotRestarting
		: running
			? styles.serviceDotRunning
			: styles.serviceDotStopped

	return (
		<div className={styles.windowPanel}>
			<div className={styles.panel}>
				<h3>Despliegue del servicio</h3>
				<p className={styles.small}>
					Al iniciar o reiniciar, el servicio carga los cambios guardados en
					Visual Studio Code. Los borradores sin guardar se conservan.
				</p>
				<div className={styles.serviceCard}>
					<div className={styles.serviceRow}>
						<span
							className={`${styles.serviceDot} ${dotClass}`}
							aria-hidden="true"
						/>
						<strong>Servicio web de AndeanLogix</strong>
						<span className={styles.meta} role="status">
							{statusLabel}
						</span>
					</div>
					{state.savedRevision ? (
						<p role="status" className={styles.notice}>
							Hay cambios guardados pendientes de cargar.
						</p>
					) : null}
					{readOnly ? (
						<p className={styles.small}>Este intento está en solo lectura.</p>
					) : null}
					{notice ? (
						<p role="status" className={styles.notice}>
							{notice}
						</p>
					) : null}
					<div className={styles.actions}>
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
						<p role="alert" className={styles.error}>
							{error}
						</p>
					) : null}
				</div>
			</div>
		</div>
	)
}
