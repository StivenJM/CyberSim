import { useEffect, useRef, useState } from 'react'

import { useEscenario } from '../../../common/contexts'
import { useOptionalActivityRegistry } from '../../activity-registry/ActivityRegistryProvider'
import { toolRef } from '../../activity-registry/core/resources'
import styles from '../../andinapay/styles/AndinaPay.module.css'
import { useTalentoAndinoCase } from '../hooks/useTalentoAndinoCase'
import {
	controlTalentoAndinoService,
	type TaServiceAction,
} from '../revisionActions'

const SERVICE_ACTIONS: Record<
	TaServiceAction,
	{ readonly label: string; readonly confirmation: string }
> = {
	start_service: { label: 'Iniciar', confirmation: 'Servicio iniciado.' },
	stop_service: { label: 'Detener', confirmation: 'Servicio detenido.' },
	restart_service: { label: 'Reiniciar', confirmation: 'Servicio reiniciado.' },
}

export function TalentoAndinoDespliegueWindow() {
	const { state, store } = useTalentoAndinoCase()
	const { escenario } = useEscenario()
	const registry = useOptionalActivityRegistry()
	const [operation, setOperation] = useState<TaServiceAction | null>(null)
	const busyRef = useRef(false)
	const [notice, setNotice] = useState('')
	const [error, setError] = useState('')
	const savedRevisionId = state.savedRevision?.id ?? null
	const readOnly =
		state.artifactSubmitted ||
		state.reportSubmitted ||
		registry?.canWrite === false ||
		Boolean(registry?.readOnly)
	const running = state.serviceStatus === 'running'
	const restarting = operation === 'restart_service'

	useEffect(() => {
		if (savedRevisionId) setNotice('')
	}, [savedRevisionId])

	const recordResult = (actionId: string, detail: string) => {
		if (!registry || !escenario) return
		void registry.record(
			'action.result',
			[toolRef(escenario, 'talentoandinoDespliegue', 'Despliegue')],
			{ actionId, outcome: 'success', detail },
		)
	}

	const controlService = async (kind: TaServiceAction) => {
		if (busyRef.current || readOnly) return
		busyRef.current = true
		setOperation(kind)
		setNotice('')
		setError('')
		try {
			const { appliedChanged } = await controlTalentoAndinoService(
				{ store, registry, escenario },
				kind,
			)
			const { confirmation } = SERVICE_ACTIONS[kind]
			const nextNotice = appliedChanged
				? 'El servicio ya usa los cambios guardados.'
				: confirmation
			setNotice(nextNotice)
			recordResult(kind, nextNotice)
		} catch {
			setError(
				`No se pudo ${SERVICE_ACTIONS[kind].label.toLowerCase()} el servicio. Puedes volver a intentarlo.`,
			)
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
						<strong>Servicio web de TalentoAndino</strong>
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
