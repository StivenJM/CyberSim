import { ChevronRight, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useLocation } from 'react-router'
import styles from '../styles/PreparationStatus.module.css'

type Status = { state: string; components?: Record<string, string> }

// El cierre vive en el módulo: sobrevive a navegar entre pantallas dentro de la
// SPA, y solo un recargo real (F5) lo reinicia.
let prepStatusDismissed = false

export function RoutePreparationStatus() {
	const { pathname } = useLocation()
	return pathname === '/seleccion-niveles' ? <PreparationStatus /> : null
}

export default function PreparationStatus() {
	const [status, setStatus] = useState<Status | null>(null)
	const [dismissed, setDismissed] = useState(prepStatusDismissed)
	const [expanded, setExpanded] = useState(false)
	useEffect(() => {
		const poll = () =>
			fetch('/api/health/status')
				.then((r) => r.json())
				.then(setStatus)
				.catch(() => setStatus({ state: 'sin_conexion' }))
		void poll()
		const timer = setInterval(() => void poll(), 10000)
		return () => clearInterval(timer)
	}, [])
	const estado =
		typeof status?.state === 'string' ? status.state : 'sin comprobar'
	if (!import.meta.env.DEV || !status || estado === 'listo' || dismissed) {
		return null
	}
	const labels: Record<string, string> = {
		database: 'Base de datos',
		coordinator: 'Coordinación de IA',
		qdrant: 'Conocimiento',
		piper: 'Voz',
		openai: 'OpenAI',
		smtp: 'Correo',
		workflows: 'Workflows',
		drive: 'Google Drive',
		verification: 'Verificación',
		disk: 'Disco',
	}
	const states: Record<string, string> = {
		requiere_configuracion: 'requiere configuración',
		pendiente_validacion: 'pendiente de validación',
		requires_configuration: 'requiere configuración',
		sync_pending: 'sincronización pendiente',
		pending: 'pendiente',
		pending_index: 'pendiente de indexación',
		unavailable: 'no disponible',
		update_pending: 'actualización pendiente',
		configured: 'configurado',
		ready: 'disponible',
		uncertain: 'requiere reconciliación',
		paused: 'en mantenimiento',
		unknown: 'sin comprobar',
		low: 'poco espacio',
		sin_conexion: 'sin conexión con el servidor',
	}
	const stateLabel = (value: string) =>
		states[value] ?? value.replaceAll('_', ' ')
	const needsConfiguration = Object.entries(status.components ?? {})
		.filter(([, value]) => value === 'requires_configuration')
		.map(([key]) => labels[key] || key)
	const summaryState = stateLabel(estado)
	const configuredSummary =
		estado === 'requiere_configuracion' && needsConfiguration.length > 0
			? `falta configurar ${
					needsConfiguration.length <= 3
						? needsConfiguration.join(', ')
						: `${needsConfiguration.slice(0, 3).join(', ')} y ${needsConfiguration.length - 3} más`
				}`
			: summaryState
	return (
		<div
			className={styles.chip}
			role="status"
			aria-live="polite"
			aria-atomic="true"
		>
			<div className={styles.summary}>
				<button
					type="button"
					className={styles.toggle}
					aria-expanded={expanded}
					aria-controls="preparation-status-panel"
					onClick={() => setExpanded((value) => !value)}
				>
					<ChevronRight
						size={13}
						strokeWidth={2.5}
						className={
							expanded ? `${styles.caret} ${styles.caretOpen}` : styles.caret
						}
						aria-hidden="true"
					/>
					<span className={styles.summaryLabel}>
						Entorno de desarrollo: {configuredSummary}
					</span>
				</button>
				<button
					type="button"
					className={styles.close}
					aria-label="Cerrar aviso de desarrollo"
					onClick={() => {
						prepStatusDismissed = true
						setDismissed(true)
					}}
				>
					<X size={16} strokeWidth={2.5} aria-hidden="true" />
				</button>
			</div>
			{expanded ? (
				<div id="preparation-status-panel" className={styles.panel}>
					<ul className={styles.list}>
						{Object.entries(status.components || {}).map(([key, value]) => (
							<li key={key}>
								<span>{labels[key] || key}</span>
								<span className={styles.state}>{stateLabel(value)}</span>
							</li>
						))}
					</ul>
					<span className={styles.hint}>
						Revisa la guía de desarrollo local para completar los servicios
						pendientes.
					</span>
				</div>
			) : null}
		</div>
	)
}
