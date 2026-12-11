import type React from 'react'
import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { EscenarioController } from '../../../ecs/controllers/EscenarioController'
import { scenarioRevisionId } from '../../features/activity-registry/core/resources'
import { andinaPayStore } from '../../features/andinapay/state/caseProgress'
import { markBibliotecaVivaBriefingAcknowledged } from '../../features/bibliotecaviva/state/briefing'
import { bibliotecaVivaStore } from '../../features/bibliotecaviva/state/caseProgress'
import ChatContainer from '../../features/chat/components/ChatContainer'
import { useChatContext } from '../../features/chat/context/ChatContext'
import { useECSSceneContext } from '../../features/escenarios-simulados/context/ECSSceneContext'
import { markScenarioBriefingSeen } from '../../features/escenarios-simulados/utils/briefingGate'
import { markNubeAndinaBriefingAcknowledged } from '../../features/nubeandina/state/briefing'
import { nubeAndinaStore } from '../../features/nubeandina/state/caseProgress'
import { useEscenario } from '../contexts'
import { useScreenTransition } from '../contexts/ScreenTransitionContext'
import DevicesIcon from '../icons/DevicesIcon'
import EstrellaPartidaIcon from '../icons/EstrellaPartidaIcon'
import EstrellasIcon from '../icons/EstrellasIcon'
import OfficeIcon from '../icons/OfficeIcon'
import RedesIcon from '../icons/RedesIcon'
import styles from '../styles/Sidebar.module.css'
import Button from './Button'
import NavigationLink from './Navigation'
import Tooltip from './Tooltip'

const Sidebar: React.FC = () => {
	const { avanzar, haySiguiente, processEntities } = useECSSceneContext()
	const { isChatOpen, toggleChat } = useChatContext()
	const {
		startZoom,
		isZooming,
		desktopMode,
		requestZoomToDevice,
		exitDesktopMode,
	} = useScreenTransition()
	const { entidadSeleccionadaId, escenario } = useEscenario()
	const location = useLocation()
	const navigate = useNavigate()
	const [showExitConfirm, setShowExitConfirm] = useState(false)

	// Navigating with the dock also leaves the case briefing. Record it so the
	// office does not redirect back to Partida on the way in.
	const acknowledgeBriefing = () => {
		if (!escenario) return
		const key = scenarioRevisionId(escenario)
		markScenarioBriefingSeen(key)
		const caseId = escenario.exercise?.caseId
		if (caseId === 'cwe-321-andinapay') {
			andinaPayStore().updateWork({ briefingAcknowledged: true })
		} else if (caseId === 'cwe-89-bibliotecaviva') {
			markBibliotecaVivaBriefingAcknowledged()
			bibliotecaVivaStore(key).updateWork({ briefingAcknowledged: true })
		} else if (caseId === 'cwe-502-nubeandina') {
			markNubeAndinaBriefingAcknowledged()
			nubeAndinaStore(key).updateWork({ briefingAcknowledged: true })
		}
	}

	const handleDispositivosClick = () => {
		if (isZooming || desktopMode) return

		const entities = processEntities()
		let target: {
			position: [number, number, number]
			rotationY: number
		} | null = null

		// Try selected entity (if it's a workstation accesible)
		if (entidadSeleccionadaId != null) {
			const selected = entities.find(
				(e) =>
					e.entidadId === entidadSeleccionadaId &&
					e.objetoConTipo.tipo?.toUpperCase() === 'WORKSTATION' &&
					e.esInteractiva,
			)
			if (selected) {
				target = { position: selected.position, rotationY: selected.rotacionY }
			}
		}

		// Fallback: first interactive workstation in current zone. Las zonas no
		// interactivas no dan acceso a sus dispositivos desde este botón.
		if (!target) {
			const firstWorkstation = entities.find(
				(e) =>
					e.objetoConTipo.tipo?.toUpperCase() === 'WORKSTATION' &&
					e.esInteractiva,
			)
			if (firstWorkstation) {
				target = {
					position: firstWorkstation.position,
					rotationY: firstWorkstation.rotacionY,
				}
			}
		}

		if (!target) return

		acknowledgeBriefing()

		if (location.pathname === '/') {
			startZoom(target.position, target.rotationY)
		} else {
			requestZoomToDevice(target.position, target.rotationY)
			navigate('/')
		}
	}

	const handleExitClick = () => {
		setShowExitConfirm(true)
	}

	const handleConfirmExit = () => {
		setShowExitConfirm(false)
		EscenarioController.reset()
		navigate('/seleccion-niveles')
	}

	const handleCancelExit = () => {
		setShowExitConfirm(false)
	}

	return (
		<>
			{showExitConfirm && (
				<>
					{/* biome-ignore lint/a11y/noStaticElementInteractions: This pointer surface delegates keyboard interaction to its child controls. */}
					<div
						className={styles.exitOverlay}
						onClick={handleCancelExit}
						role="presentation"
					/>
					<div className={styles.exitDialog}>
						<p className={styles.exitDialogText}>
							¿Estás seguro de que deseas salir? Todo el progreso del escenario
							actual se perderá y tendrás que comenzar de nuevo.
						</p>
						<div className={styles.exitDialogActions}>
							<Button variant="secondary" onClick={handleCancelExit}>
								Cancelar
							</Button>
							<Button variant="danger" onClick={handleConfirmExit}>
								Salir del escenario
							</Button>
						</div>
					</div>
				</>
			)}
			<div className={styles.dockWrapper}>
				<nav className={styles.dock} data-tour="dock">
					<div className={styles.navSection}>
						{desktopMode && !isZooming ? (
							<Tooltip text="Oficina" position="right">
								<button
									className={styles.dockItem}
									onClick={exitDesktopMode}
									aria-label="Oficina"
								>
									<OfficeIcon size={20} />
								</button>
							</Tooltip>
						) : (
							<NavigationLink
								icon={<OfficeIcon size={20} />}
								label="Oficina"
								to="/"
								onClick={acknowledgeBriefing}
								forceInactive={desktopMode || isZooming}
								data-tour="dock-oficina"
								tooltipPosition="right"
							/>
						)}
						<Tooltip text="Dispositivos" position="right">
							<button
								className={`${styles.dockItem} ${desktopMode || isZooming ? styles.active : ''}`}
								onClick={handleDispositivosClick}
								data-tour="dock-dispositivos"
								aria-label="Dispositivos"
							>
								<DevicesIcon size={20} />
							</button>
						</Tooltip>
						<NavigationLink
							icon={<RedesIcon size={20} />}
							label="Redes"
							to="/redes"
							data-tour="dock-redes"
							tooltipPosition="right"
						/>
						<NavigationLink
							icon={<EstrellaPartidaIcon size={20} />}
							label="Partida"
							to="/fases-partida"
							data-tour="dock-partida"
							tooltipPosition="right"
						/>
					</div>

					<div className={styles.spacer} />

					<div className={styles.controlsSection}>
						<Tooltip text="Siguiente" position="right">
							<button
								className={styles.controlBtn}
								disabled={!haySiguiente}
								onClick={avanzar}
								data-tour="dock-siguiente"
								aria-label="Siguiente paso"
							>
								<svg
									xmlns="http://www.w3.org/2000/svg"
									width="20"
									height="20"
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									strokeWidth="2"
									strokeLinecap="round"
									strokeLinejoin="round"
									aria-hidden="true"
								>
									<path d="m9 18 6-6-6-6" />
								</svg>
							</button>
						</Tooltip>

						<div className={styles.chatWrapper}>
							<Tooltip text="Chatbot" position="right">
								<button
									className={`${styles.chatBtn} ${isChatOpen ? styles.chatActive : ''}`}
									onClick={() => toggleChat()}
									aria-label={isChatOpen ? 'Cerrar chat' : 'Abrir chat'}
									data-chat-toggle="true"
								>
									<EstrellasIcon size={20} />
								</button>
							</Tooltip>
							<ChatContainer isOpen={isChatOpen} />
						</div>
					</div>
				</nav>
				<div className={styles.exitWrapper}>
					<Tooltip text="Salir" position="right">
						<button
							className={styles.exitBtn}
							onClick={handleExitClick}
							aria-label="Salir"
						>
							<svg
								width="18"
								height="18"
								viewBox="0 0 24 24"
								fill="none"
								aria-hidden="true"
							>
								<path
									d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"
									stroke="currentColor"
									strokeWidth="2"
									strokeLinecap="round"
									strokeLinejoin="round"
								/>
								<polyline
									points="16 17 21 12 16 7"
									stroke="currentColor"
									strokeWidth="2"
									strokeLinecap="round"
									strokeLinejoin="round"
								/>
								<line
									x1="21"
									y1="12"
									x2="9"
									y2="12"
									stroke="currentColor"
									strokeWidth="2"
									strokeLinecap="round"
									strokeLinejoin="round"
								/>
							</svg>
						</button>
					</Tooltip>
				</div>
			</div>
		</>
	)
}

export default Sidebar
