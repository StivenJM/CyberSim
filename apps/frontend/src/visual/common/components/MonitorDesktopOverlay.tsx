import { AnimatePresence, motion } from 'framer-motion'
import { useEffect } from 'react'
import { useOptionalActivityRegistry } from '../../features/activity-registry/ActivityRegistryProvider'
import Dispositivos from '../../features/hardening-de-dispositivos/pages/Dispositivos'
import { useEscenario } from '../contexts/EscenarioContext'
import { useScreenTransition } from '../contexts/ScreenTransitionContext'

import styles from '../styles/MonitorDesktopOverlay.module.css'

/**
 * Renders the desktop content (Dispositivos) positioned exactly over the
 * 3D monitor screen area. Appears after camera zoom completes.
 * Press Escape or click the back button to exit desktop mode.
 */
const MonitorDesktopOverlay: React.FC<{ machineName?: string }> = ({
	machineName,
}) => {
	const { desktopMode, monitorRect, exitDesktopMode } = useScreenTransition()
	const registry = useOptionalActivityRegistry()
	const { dispositivoSeleccionado } = useEscenario()
	const record = registry?.record
	const deviceId = dispositivoSeleccionado?.id
	const deviceLabel =
		dispositivoSeleccionado?.nombre ?? machineName ?? 'Escritorio'

	useEffect(() => {
		if (!desktopMode || !record) return
		const payload = {
			...(deviceId === undefined ? {} : { deviceId }),
			detail: deviceLabel,
		}
		void record('interface.desktop.entered', [], payload)
		return () => {
			void record('interface.desktop.left', [], payload)
		}
	}, [desktopMode, record, deviceId, deviceLabel])

	// Escape key to exit desktop mode
	useEffect(() => {
		if (!desktopMode) return
		const handleKeyDown = (e: KeyboardEvent) => {
			if (e.key === 'Escape') {
				exitDesktopMode()
			}
		}
		window.addEventListener('keydown', handleKeyDown)
		return () => window.removeEventListener('keydown', handleKeyDown)
	}, [desktopMode, exitDesktopMode])

	return (
		<AnimatePresence>
			{desktopMode && monitorRect && (
				<motion.div
					key="monitor-desktop"
					className={styles.overlay}
					initial={{ opacity: 0 }}
					animate={{ opacity: 1 }}
					exit={{ opacity: 0 }}
					transition={{ duration: 0.1, ease: 'easeOut' }}
				>
					{machineName ? (
						<div className={styles.machineLabel} title={machineName}>
							{machineName}
						</div>
					) : null}
					<button
						className={styles.closeButton}
						onClick={exitDesktopMode}
						title="Volver a la oficina (Esc)"
					>
						<svg
							width="14"
							height="14"
							viewBox="0 0 24 24"
							fill="none"
							aria-hidden="true"
						>
							<path
								d="M19 12H5M5 12L12 19M5 12L12 5"
								stroke="currentColor"
								strokeWidth="2.5"
								strokeLinecap="round"
								strokeLinejoin="round"
							/>
						</svg>
						Salir
					</button>
					<div className={styles.desktopContainer}>
						<Dispositivos embedded />
					</div>
				</motion.div>
			)}
		</AnimatePresence>
	)
}

export default MonitorDesktopOverlay
