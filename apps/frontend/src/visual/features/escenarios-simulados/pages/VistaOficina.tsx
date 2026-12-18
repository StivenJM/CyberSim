import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router'
import MonitorDesktopOverlay from '../../../common/components/MonitorDesktopOverlay'
import { useEscenario } from '../../../common/contexts'
import { useScreenTransition } from '../../../common/contexts/ScreenTransitionContext'
import { scenarioRevisionId } from '../../activity-registry/core/resources'
import {
	clearAlLaunch,
	hasPendingAlLaunch,
	subscribeAlLaunch,
} from '../../andeanlogix/windowRequests'
import { andinaPayStore } from '../../andinapay/state/caseProgress'
import {
	clearBvLaunch,
	hasPendingBvLaunch,
	subscribeBvLaunch,
} from '../../bibliotecaviva/windowRequests'
import {
	clearNdLaunch,
	hasPendingNdLaunch,
	subscribeNdLaunch,
} from '../../nubeandina/windowRequests'
import {
	clearTaLaunch,
	hasPendingTaLaunch,
	subscribeTaLaunch,
} from '../../talentoandino/windowRequests'
import Escena3D from '../components/Escena3D'
import TarjetaEntidadSeleccionada from '../components/TarjetaEntidadSeleccionada'
import TarjetaZonaActual from '../components/TarjetaZonaActual'
import { useECSSceneContext } from '../context/ECSSceneContext'
import { useZonaKeyboardNav } from '../hooks/useZonaKeyboardNav'
import styles from '../styles/VistaOficina.module.css'
import { isScenarioBriefingSeen } from '../utils/briefingGate'

function VistaOficina() {
	const { dispositivoSeleccionado, setDispositivoSeleccionado, escenario } =
		useEscenario()
	const navigate = useNavigate()
	const briefingKey = escenario ? scenarioRevisionId(escenario) : null
	const briefingSeen =
		briefingKey !== null && isScenarioBriefingSeen(briefingKey)
	const needsBriefing =
		!briefingSeen &&
		escenario?.exercise?.caseId === 'cwe-321-andinapay' &&
		!andinaPayStore().getSnapshot().work.briefingAcknowledged
	useEffect(() => {
		if (needsBriefing) navigate('/fases-partida', { replace: true })
	}, [needsBriefing, navigate])
	const {
		desktopMode,
		pendingZoom,
		consumePendingZoom,
		startZoom,
		exitDesktopMode,
		requestZoomToDevice,
	} = useScreenTransition()
	const { zonaActual, siguienteZona, anteriorZona, processEntities } =
		useECSSceneContext()
	const zonaAnteriorRef = useRef(zonaActual)

	// ArrowLeft / ArrowRight navegan entre zonas; deshabilitado dentro del overlay de monitor.
	useZonaKeyboardNav({
		onPrev: anteriorZona,
		onNext: siguienteZona,
		enabled: !desktopMode,
	})

	useEffect(() => {
		setDispositivoSeleccionado(null)
	}, [])

	useEffect(() => {
		if (zonaAnteriorRef.current !== zonaActual && desktopMode) {
			exitDesktopMode()
		}
		zonaAnteriorRef.current = zonaActual
	}, [zonaActual, desktopMode, exitDesktopMode])

	// Handle pending zoom from Sidebar navigation
	useEffect(() => {
		if (pendingZoom) {
			startZoom(pendingZoom.position, pendingZoom.rotationY)
			consumePendingZoom()
		}
	}, [pendingZoom, startZoom, consumePendingZoom])

	const processEntitiesRef = useRef(processEntities)
	processEntitiesRef.current = processEntities
	useEffect(() => {
		const launch = () => {
			if (!hasPendingBvLaunch()) return
			if (escenario?.exercise?.caseId !== 'cwe-89-bibliotecaviva') return
			const target = processEntitiesRef
				.current()
				.find(
					(entity) =>
						entity.objetoConTipo?.tipo?.toUpperCase() === 'WORKSTATION' &&
						entity.objetoConTipo?.nombre === 'PC de BibliotecaViva' &&
						entity.esInteractiva,
				)
			if (!target) return
			setDispositivoSeleccionado({
				objetoConTipo: target.objetoConTipo,
				entidadId: target.entidadId,
				entidadCompleta: target.entidadCompleta,
			})
			requestZoomToDevice(target.position, target.rotacionY)
			clearBvLaunch()
		}
		const unsubscribe = subscribeBvLaunch(launch)
		const timer = window.setTimeout(launch, 250)
		return () => {
			unsubscribe()
			window.clearTimeout(timer)
		}
	}, [escenario, requestZoomToDevice, setDispositivoSeleccionado])

	useEffect(() => {
		const isTalentoLaunch =
			escenario?.exercise?.caseId === 'cwe-434-talentoandino'
		const isAndeanLogixLaunch =
			escenario?.exercise?.caseId === 'cwe-306-andeanlogix'
		const isNubeAndinaLaunch =
			escenario?.exercise?.caseId === 'cwe-502-nubeandina'
		const launch = () => {
			if (isTalentoLaunch && hasPendingTaLaunch()) {
				const target = processEntitiesRef
					.current()
					.find(
						(entity) =>
							entity.objetoConTipo?.tipo?.toUpperCase() === 'WORKSTATION' &&
							entity.objetoConTipo?.nombre === 'PC de TalentoAndino' &&
							entity.esInteractiva,
					)
				if (!target) return
				setDispositivoSeleccionado({
					objetoConTipo: target.objetoConTipo,
					entidadId: target.entidadId,
					entidadCompleta: target.entidadCompleta,
				})
				requestZoomToDevice(target.position, target.rotacionY)
				clearTaLaunch()
			}
			if (isAndeanLogixLaunch && hasPendingAlLaunch()) {
				const target = processEntitiesRef
					.current()
					.find(
						(entity) =>
							entity.objetoConTipo?.tipo?.toUpperCase() === 'WORKSTATION' &&
							entity.objetoConTipo?.nombre === 'PC de AndeanLogix' &&
							entity.esInteractiva,
					)
				if (!target) return
				setDispositivoSeleccionado({
					objetoConTipo: target.objetoConTipo,
					entidadId: target.entidadId,
					entidadCompleta: target.entidadCompleta,
				})
				requestZoomToDevice(target.position, target.rotacionY)
				clearAlLaunch()
			}
			if (isNubeAndinaLaunch && hasPendingNdLaunch()) {
				const target = processEntitiesRef
					.current()
					.find(
						(entity) =>
							entity.objetoConTipo?.tipo?.toUpperCase() === 'WORKSTATION' &&
							entity.objetoConTipo?.nombre === 'PC de NubeAndina' &&
							entity.esInteractiva,
					)
				if (!target) return
				setDispositivoSeleccionado({
					objetoConTipo: target.objetoConTipo,
					entidadId: target.entidadId,
					entidadCompleta: target.entidadCompleta,
				})
				requestZoomToDevice(target.position, target.rotacionY)
				clearNdLaunch()
			}
		}
		const unsubscribe = isTalentoLaunch
			? subscribeTaLaunch(launch)
			: isAndeanLogixLaunch
				? subscribeAlLaunch(launch)
				: isNubeAndinaLaunch
					? subscribeNdLaunch(launch)
					: () => {}
		const timer = window.setTimeout(launch, 250)
		return () => {
			unsubscribe()
			window.clearTimeout(timer)
		}
	}, [escenario, requestZoomToDevice, setDispositivoSeleccionado])

	if (needsBriefing) return null
	return (
		<div className={styles.contenedor}>
			<Escena3D />
			{!desktopMode && (
				<TarjetaEntidadSeleccionada visible={!!dispositivoSeleccionado} />
			)}
			{!desktopMode && <TarjetaZonaActual visible={true} />}
			<MonitorDesktopOverlay machineName={dispositivoSeleccionado?.nombre} />
		</div>
	)
}

export default VistaOficina
