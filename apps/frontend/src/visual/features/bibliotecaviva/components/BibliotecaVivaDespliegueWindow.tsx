import { useEffect, useState } from 'react'

import { useEscenario } from '../../../common/contexts'
import { useOptionalActivityRegistry } from '../../activity-registry/ActivityRegistryProvider'
import { toolRef } from '../../activity-registry/core/resources'
import styles from '../../andinapay/styles/AndinaPay.module.css'
import { bvFileRef } from '../activity'
import { BV_HISTORIAL_PATH } from '../data/project'
import { useBibliotecaVivaCase } from '../hooks/useBibliotecaVivaCase'

const SERVICE_ACTIONS = {
	start_service: { label: 'Iniciar', confirmation: 'Servicio iniciado.' },
	stop_service: { label: 'Detener', confirmation: 'Servicio detenido.' },
	restart_service: { label: 'Reiniciar', confirmation: 'Servicio reiniciado.' },
} as const

export function BibliotecaVivaDespliegueWindow() {
	const { state, store } = useBibliotecaVivaCase()
	const { escenario } = useEscenario()
	const registry = useOptionalActivityRegistry()
	const [operation, setOperation] = useState<
		keyof typeof SERVICE_ACTIONS | null
	>(null)
	const [notice, setNotice] = useState('')
	const [error, setError] = useState('')
	const readOnly =
		state.artifactSubmitted ||
		state.reportSubmitted ||
		registry?.canWrite === false
	const running = state.serviceStatus === 'running'
	const restarting = operation === 'restart_service'
	const savedRevisionId = state.savedRevision?.id ?? null

	useEffect(() => {
		if (savedRevisionId) setNotice('')
	}, [savedRevisionId])

	const controlService = async (kind: keyof typeof SERVICE_ACTIONS) => {
		setOperation(kind)
		setNotice('')
		setError('')
		try {
			const next = await store.run({ kind })
			const revision = next.appliedRevision
			const changed = revision.id !== state.appliedRevision.id
			const { confirmation } = SERVICE_ACTIONS[kind]
			setNotice(
				changed ? 'El servicio ya usa los cambios guardados' : confirmation,
			)
			if (!registry || !escenario) return
			void registry.record(
				'action.result',
				[toolRef(escenario, 'bibliotecavivaDespliegue', 'Despliegue')],
				{ actionId: kind, outcome: 'success', detail: confirmation },
			)
			if (changed) {
				const ref = bvFileRef(
					escenario,
					BV_HISTORIAL_PATH,
					revision.id,
					`${BV_HISTORIAL_PATH} · ${revision.id}`,
				)
				void registry.record('revision.applied', [ref], {
					revisionId: revision.id,
					detail: revision.label,
				})
				void registry.record('change.applied', [ref], {
					changeId: revision.id,
					revision: revision.id,
				})
			}
		} catch {
			setError(
				`No se pudo ${SERVICE_ACTIONS[kind].label.toLowerCase()} el servicio. Puedes volver a intentarlo.`,
			)
		} finally {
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
					Visual Studio Code.
				</p>
				<div className={styles.serviceCard}>
					<div className={styles.serviceRow}>
						<span
							className={`${styles.serviceDot} ${dotClass}`}
							aria-hidden="true"
						/>
						<strong>Servicio web de BibliotecaViva</strong>
						<span className={styles.meta} role="status">
							{statusLabel}
						</span>
					</div>
					{state.savedRevision ? (
						<p role="status" className={styles.notice}>
							Hay cambios guardados pendientes de cargar
						</p>
					) : null}
					{readOnly ? <p className={styles.small}>Solo lectura.</p> : null}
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
