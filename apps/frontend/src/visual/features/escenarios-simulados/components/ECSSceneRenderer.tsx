import type React from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { useEscenario, useModal } from '../../../common/contexts'
import type { ECSEntityRef } from '../../../common/contexts/EscenarioContext'
import { useScreenTransition } from '../../../common/contexts/ScreenTransitionContext'
import { useOptionalActivityRegistry } from '../../activity-registry/ActivityRegistryProvider'
import {
	deviceRef,
	generalRef,
	sceneEntityRef,
} from '../../activity-registry/core/resources'
import ModalFirewall from '../../simulacion-redes/components/ModalFirewall'
import ModalVPN from '../../simulacion-redes/components/ModalVPN'
import { getModelo } from '../config/modelConfig'
import { useECSSceneContext } from '../context/ECSSceneContext'
import Model3D from './Model3D'

// Tipos de dispositivo a los que la cámara hace zoom de enfoque al seleccionarlos.
const TIPOS_CON_ZOOM_ENFOQUE = new Set(['router', 'switch', 'vpn'])

const soportaZoomEnfoque = (tipo: unknown): boolean =>
	TIPOS_CON_ZOOM_ENFOQUE.has(String(tipo ?? '').toLowerCase())

type SceneEntityLike = {
	readonly objetoConTipo?: ECSEntityRef['objetoConTipo']
	readonly entidadId?: number
	readonly entidadCompleta?: unknown
}

const ECSSceneRenderer: React.FC = () => {
	const { setDispositivoSeleccionado, entidadSeleccionadaId, escenario } =
		useEscenario()
	const { processEntities, inspectDevice, clearInspect } = useECSSceneContext()
	const { openModal } = useModal()
	const { startZoom, isZooming, desktopMode } = useScreenTransition()
	const registry = useOptionalActivityRegistry()
	const [menuOpenForEntity, setMenuOpenForEntity] = useState<number | null>(
		null,
	)
	const [clickedEntityId, setClickedEntityId] = useState<number | null>(null)
	const navigate = useNavigate()

	const handleZoomToDevice = useCallback(
		(position: [number, number, number], rotationY: number) => {
			if (isZooming || desktopMode) return
			startZoom(position, rotationY)
		},
		[isZooming, desktopMode, startZoom],
	)

	useEffect(() => {
		setDispositivoSeleccionado(null)
	}, [])

	/*const handleEntityClick = (entity: ECSEntityRef) => {
    if (entity.objetoConTipo?.tipo === "espacio") return;
    setClickedEntityId(entity.entidadId ?? null);
    setDispositivoSeleccionado(entity);
  };*/

	const handleEntityHover = (entity: ECSEntityRef) => {
		if (entity.objetoConTipo?.tipo === 'espacio') return
		if (clickedEntityId === null) {
			setDispositivoSeleccionado(entity)
		}
	}

	const handleEntityHoverEnd = () => {
		if (clickedEntityId === null) {
			setDispositivoSeleccionado(null)
		}
	}

	const processedEntities = processEntities()
	const focusedExercise = useRef(false)
	const isAndinaPayCase = escenario?.exercise?.caseId === 'cwe-321-andinapay'

	// El caso de ejercicio tiene una sola zona y una estación; enfocar la
	// estación al entrar evita que la cámara general deje el equipo detrás del
	// muro del edificio.
	useEffect(() => {
		if (focusedExercise.current || !isAndinaPayCase) return
		const workstation = processedEntities.find(
			(entity) =>
				String(entity.objetoConTipo?.tipo ?? '').toUpperCase() ===
				'WORKSTATION',
		)
		if (!workstation?.position) return
		focusedExercise.current = true
		inspectDevice(workstation.position)
	}, [isAndinaPayCase, processedEntities, inspectDevice])

	const handleBackgroundClick = () => {
		setClickedEntityId(null)
		setDispositivoSeleccionado(null)
		setMenuOpenForEntity(null)
		if (!isAndinaPayCase) clearInspect()
	}

	// Dispositivo en zona no interactiva: solo abre el aviso de "no accesible",
	// sin seleccionarlo ni acercar la cámara (no debe alimentar el panel ni el zoom).
	const handleBlockedClick = (
		entidadId: number | null,
		entity?: ECSEntityRef['objetoConTipo'],
	) => {
		clearInspect()
		setMenuOpenForEntity(entidadId)
		if (registry && escenario) {
			const ref = sceneEntityRef(
				escenario,
				entidadId ?? 0,
				String(entity?.nombre ?? 'Dispositivo'),
			)
			void registry.record('resource.denied', [ref], {
				reason: 'device-not-accessible',
			})
		}
	}

	const handleContextMenu = (
		entity: ECSEntityRef,
		position?: [number, number, number],
	) => {
		if (entity.objetoConTipo?.tipo !== 'espacio') {
			setClickedEntityId(entity.entidadId ?? null)
			setDispositivoSeleccionado(entity)
			setMenuOpenForEntity(entity.entidadId ?? null)
			if (registry && escenario) {
				const ref =
					String(entity.objetoConTipo?.tipo ?? '').toUpperCase() ===
					'WORKSTATION'
						? deviceRef(
								escenario,
								entity.entidadId ?? 0,
								String(entity.objetoConTipo?.nombre ?? 'PC'),
							)
						: sceneEntityRef(
								escenario,
								entity.entidadId ?? 0,
								String(entity.objetoConTipo?.nombre ?? 'Objeto'),
							)
				void registry.record('entity.selected', [ref], {
					entityId: entity.entidadId ?? 0,
				})
				void registry.record('entity.context-menu.opened', [ref], {
					entityId: entity.entidadId ?? 0,
				})
			}

			// Acercar la cámara a los dispositivos que lo soportan (router/switch/vpn).
			if (position && soportaZoomEnfoque(entity.objetoConTipo?.tipo)) {
				inspectDevice(position)
			} else {
				clearInspect()
			}
		}
	}

	const annotateEntity = (entity: SceneEntityLike) => {
		if (!registry || !escenario) return
		const isDevice =
			String(entity.objetoConTipo?.tipo ?? '').toUpperCase() === 'WORKSTATION'
		const ref = isDevice
			? deviceRef(
					escenario,
					entity.entidadId ?? 0,
					String(entity.objetoConTipo?.nombre ?? 'PC'),
				)
			: sceneEntityRef(
					escenario,
					entity.entidadId ?? 0,
					String(entity.objetoConTipo?.nombre ?? 'Objeto'),
				)
		void registry.record('entity.action.chosen', [ref], {
			actionId: 'annotate',
		})
		void registry.openAnnotation(
			[ref],
			`Anotación · ${String(entity.objetoConTipo?.nombre ?? 'Objeto')}`,
		)
	}

	const chooseAction =
		(
			actionId: string,
			entity: SceneEntityLike | undefined,
			action: () => void,
		) =>
		() => {
			if (registry && escenario) {
				const ref = entity
					? String(entity.objetoConTipo?.tipo ?? '').toUpperCase() ===
						'WORKSTATION'
						? deviceRef(
								escenario,
								entity.entidadId ?? 0,
								String(entity.objetoConTipo?.nombre ?? 'PC'),
							)
						: sceneEntityRef(
								escenario,
								entity.entidadId ?? 0,
								String(entity.objetoConTipo?.nombre ?? 'Objeto'),
							)
					: generalRef(escenario)
				void registry.record('entity.action.chosen', [ref], { actionId })
			}
			action()
		}

	const getMenuOptions = (
		rotacionY: number,
		position: [number, number, number],
	) => {
		const selectedEntity = processedEntities.find(
			(e) => e.entidadId === menuOpenForEntity,
		)
		const deviceType = selectedEntity?.objetoConTipo?.tipo?.toUpperCase()
		const annotateOption = selectedEntity
			? {
					label: 'Anotar',
					icon: (
						<svg
							width="16"
							height="16"
							viewBox="0 0 16 16"
							fill="none"
							aria-hidden="true"
						>
							<path
								d="M3 2.5h7.5L13 5v8.5H3V2.5Z"
								stroke="currentColor"
								strokeWidth="1.2"
								strokeLinejoin="round"
							/>
							<path
								d="M5 6h6M5 8.5h6M5 11h3.5"
								stroke="currentColor"
								strokeWidth="1.1"
								strokeLinecap="round"
							/>
						</svg>
					),
					onClick: () => annotateEntity(selectedEntity),
				}
			: null
		const withAnnotate = (
			options: Array<{
				label: string
				icon?: React.ReactNode
				onClick: () => void
				to?: string
			}>,
		) => (annotateOption ? [annotateOption, ...options] : options)

		if (deviceType === 'WORKSTATION') {
			return withAnnotate([
				{
					label: 'Configurar',
					onClick: chooseAction('configure', selectedEntity, () => {
						setMenuOpenForEntity(null)
						handleZoomToDevice(position, rotacionY)
					}),
				},
			])
		} else if (deviceType === 'ROUTER') {
			return withAnnotate([
				{
					label: 'Configurar Firewall',
					onClick: chooseAction('configure-firewall', selectedEntity, () => {
						openModal(<ModalFirewall />, 'Configuración de Firewall')
						setMenuOpenForEntity(null)
					}),
				},
			])
		} else if (deviceType === 'VPN') {
			return withAnnotate([
				{
					label: 'Configurar VPN',
					onClick: chooseAction('configure-vpn', selectedEntity, () => {
						openModal(<ModalVPN />, 'Configuración de VPN Gateway')
						setMenuOpenForEntity(null)
					}),
				},
			])
		} else if (deviceType === 'SWITCH') {
			// El switch solo se selecciona y acerca; sin menú de configuración.
			return withAnnotate([])
		}
		return withAnnotate([
			{
				label: 'Configurar',
				onClick: chooseAction('configure', selectedEntity, () => {
					setMenuOpenForEntity(null)
					handleZoomToDevice(position, rotacionY)
				}),
			},
		])
	}

	return (
		<>
			<mesh
				position={[0, 0, 0]}
				rotation={[-Math.PI / 2, 0, 0]}
				onClick={handleBackgroundClick}
				onContextMenu={(e) => {
					e.stopPropagation()
					handleBackgroundClick()
				}}
			>
				<planeGeometry args={[100, 100]} />
				<meshBasicMaterial visible={false} />
			</mesh>

			{processedEntities.map(
				({
					objetoConTipo,
					position,
					rotacionY,
					entidadId,
					entidadCompleta,
					esInteractiva,
				}) => {
					const modelPath = getModelo(objetoConTipo)
					const isEspacio = objetoConTipo?.tipo === 'espacio'
					const isDecorativo =
						(objetoConTipo as { decorativo?: boolean })?.decorativo === true
					const isInteractive = !isEspacio && !isDecorativo && esInteractiva
					// Dispositivo real en una zona no interactiva: clicable solo para avisar.
					const isBlocked = !isEspacio && !isDecorativo && !esInteractiva

					if (modelPath === '') return null
					return (
						<Model3D
							key={`entity-${entidadId}`}
							modelPath={modelPath}
							name={String(objetoConTipo.nombre ?? '')}
							position={position}
							rotation={[0, rotacionY, 0]}
							scale={1}
							onClick={
								isInteractive
									? () =>
											handleContextMenu(
												{ objetoConTipo, entidadId, entidadCompleta },
												position,
											)
									: isBlocked
										? () => handleBlockedClick(entidadId ?? null, objetoConTipo)
										: undefined
							}
							onRightClick={
								isInteractive
									? () =>
											handleContextMenu(
												{ objetoConTipo, entidadId, entidadCompleta },
												position,
											)
									: isBlocked
										? () => handleBlockedClick(entidadId ?? null, objetoConTipo)
										: undefined
							}
							onHover={
								isInteractive
									? () =>
											handleEntityHover({
												objetoConTipo,
												entidadId,
												entidadCompleta,
											})
									: undefined
							}
							onHoverEnd={isInteractive ? handleEntityHoverEnd : undefined}
							isSelected={isInteractive && entidadSeleccionadaId === entidadId}
							enableHover={isInteractive && !desktopMode}
							blocked={isBlocked}
							blockedMessage="Dispositivo no accesible"
							showMenu={menuOpenForEntity === entidadId}
							menuOptions={
								isInteractive ? getMenuOptions(rotacionY, position) : []
							}
							onMenuClose={() => setMenuOpenForEntity(null)}
							onNavigate={(path) => navigate(path)}
						/>
					)
				},
			)}
		</>
	)
}

export default ECSSceneRenderer
