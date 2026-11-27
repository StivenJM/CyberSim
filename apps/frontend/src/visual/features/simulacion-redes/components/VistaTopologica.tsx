import type { NodeProps } from '@xyflow/react'
import {
	Handle,
	Position,
	ReactFlow,
	useEdgesState,
	useNodesState,
} from '@xyflow/react'
import { TipoDispositivo } from '../../../../shared/types/DeviceEnums'
import type { Escenario } from '../../../../shared/types/EscenarioTypes'
import type {
	DeviceFlowNode,
	GroupFlowNode,
	TopologiaNode,
} from '../types/redTypes'
import '@xyflow/react/dist/style.css'
import { useEffect, useState } from 'react'
import { RedComponent } from '../../../../ecs/components'
import type { ECSManager } from '../../../../ecs/core'
import { useEscenario } from '../../../common/contexts'
import {
	type ActivityRegistry,
	useOptionalActivityRegistry,
} from '../../activity-registry/ActivityRegistryProvider'
import {
	deviceRef,
	sceneEntityRef,
} from '../../activity-registry/core/resources'
import { useECSSceneContext } from '../../escenarios-simulados/context/ECSSceneContext'
import {
	useDispositivoRedes,
	useTopologiaData,
	useTopologiaLayout,
} from '../hooks'
import styles from '../styles/VistaTopologica.module.css'
import getIconoNodo from '../utils/getIconoNodo'
import { getColoresRed } from '../utils/obtenerConfiguraciones'
import RedChip from './RedChip'

/**
 * Referencia estable para anotar un elemento de la topología. Las mismas
 * referencias se usan en la escena 3D, de modo que una nota abierta desde
 * Redes continúa la del mismo dispositivo.
 */
function refDeNodo(escenario: Escenario, node: TopologiaNode) {
	const { entidadId, label } = node.data
	if (entidadId === undefined) return null
	if (node.type === 'group') {
		return sceneEntityRef(escenario, entidadId, label)
	}
	return node.data.tipo === TipoDispositivo.WORKSTATION
		? deviceRef(escenario, entidadId, label)
		: sceneEntityRef(escenario, entidadId, label)
}

interface MenuNodo {
	readonly x: number
	readonly y: number
	readonly node: TopologiaNode
}

function abrirAnotacionDeNodo(
	escenario: Escenario | null,
	registry: ActivityRegistry | null,
	node: TopologiaNode,
) {
	if (!escenario || !registry) return
	const ref = refDeNodo(escenario, node)
	if (!ref) return
	void registry.record('entity.action.chosen', [ref], { actionId: 'annotate' })
	void registry.openAnnotation([ref], `Anotación · ${node.data.label}`)
}

function DeviceNode({ data }: NodeProps<DeviceFlowNode>) {
	const coloresRed = getColoresRed()
	const isWorkstation = data.tipo === TipoDispositivo.WORKSTATION
	const isRouter =
		data.tipo === TipoDispositivo.ROUTER || data.tipo === TipoDispositivo.VPN
	const isInternet = data.tipo === 'Internet'
	const redes = data.redes || []

	return (
		<div className={styles.deviceNodeContainer}>
			{/* Handlers para routers */}
			{isRouter && (
				<>
					<Handle
						id="top"
						type="source"
						position={Position.Top}
						className={styles.handleTransparent}
					/>
					<Handle
						id="top-target"
						type="target"
						position={Position.Top}
						className={styles.handleTransparent}
					/>
					<Handle
						id="bottom"
						type="source"
						position={Position.Bottom}
						className={styles.handleTransparent}
					/>
				</>
			)}

			{/* Handlers para dispositivos normales */}
			{!isRouter && !isInternet && (
				<>
					<Handle
						type="target"
						position={isWorkstation ? Position.Bottom : Position.Top}
						className={styles.handleTransparent}
					/>
					<Handle
						type="source"
						position={Position.Bottom}
						className={styles.handleTransparent}
					/>
				</>
			)}

			{/* Handler para Internet */}
			{isInternet && (
				<Handle
					type="target"
					position={Position.Top}
					className={styles.handleTransparent}
				/>
			)}

			<div className={styles.deviceNode}>
				{getIconoNodo(data.tipo)}
				{!isInternet && redes.length > 0 && (
					<div className={styles.networkBadges}>
						{redes.map((red) => (
							<div
								key={red.nombre}
								className={styles.networkBadge}
								style={{ backgroundColor: red.color }}
								title={red.nombre}
							/>
						))}
					</div>
				)}
				{isInternet && (
					<div className={styles.networkBadges}>
						<div
							className={styles.networkBadge}
							style={{ backgroundColor: coloresRed.ROJO }}
							title="Internet"
						/>
					</div>
				)}
			</div>
			<div className={styles.deviceLabel}>{data.label}</div>
		</div>
	)
}

// zonas
function GroupNode({ data }: NodeProps<GroupFlowNode>) {
	return (
		<div className={styles.groupNode}>
			<div className={styles.groupLabel}>{data.label}</div>
		</div>
	)
}

const nodeTypes = {
	device: DeviceNode,
	group: GroupNode,
}

export default function VistaTopologicaFlow() {
	const { topologia, ecsManager } = useTopologiaData()
	const { nodes: initialNodes, edges: initialEdges } =
		useTopologiaLayout(topologia)

	const [nodes, setNodes] = useNodesState(initialNodes)
	const [edges, setEdges] = useEdgesState(initialEdges)

	const { escenario } = useEscenario()
	const registry = useOptionalActivityRegistry()

	const [entidadSeleccionada, setEntidadSeleccionada] = useState<number | null>(
		null,
	)
	const [menuNodo, setMenuNodo] = useState<MenuNodo | null>(null)
	const { toggleLogsPanel, closeDevicePanelRef } = useECSSceneContext()

	useEffect(() => {
		setNodes(initialNodes)
		setEdges(initialEdges)
	}, [initialNodes, initialEdges, setNodes, setEdges])

	useEffect(() => {
		closeDevicePanelRef.current = () => setEntidadSeleccionada(null)
		return () => {
			closeDevicePanelRef.current = null
		}
	}, [closeDevicePanelRef])

	const handleNodeClick = (_event: React.MouseEvent, node: TopologiaNode) => {
		setMenuNodo(null)
		if (
			node.type === 'device' &&
			node.data.tipo !== 'Internet' &&
			node.data.entidadId !== undefined
		) {
			toggleLogsPanel(false)
			setEntidadSeleccionada(node.data.entidadId)
		} else {
			setEntidadSeleccionada(null)
		}
	}

	const handleNodeContextMenu = (
		event: React.MouseEvent,
		node: TopologiaNode,
	) => {
		setMenuNodo(null)
		if (!escenario || !registry) return
		if (!refDeNodo(escenario, node)) return
		event.preventDefault()
		setMenuNodo({ x: event.clientX, y: event.clientY, node })
	}

	const handleCerrarPanel = () => {
		setEntidadSeleccionada(null)
	}

	const handleAnotarNodo = () => {
		if (!menuNodo) return
		const { node } = menuNodo
		setMenuNodo(null)
		abrirAnotacionDeNodo(escenario, registry, node)
	}

	return (
		<div className={styles.container}>
			<PanelLateralTopologia
				entidadId={entidadSeleccionada}
				ecsManager={ecsManager}
				onCerrar={handleCerrarPanel}
			/>
			<ReactFlow
				nodes={nodes}
				edges={edges}
				nodeTypes={nodeTypes}
				onNodeClick={handleNodeClick}
				onNodeContextMenu={handleNodeContextMenu}
				onPaneClick={() => setMenuNodo(null)}
				fitView
				fitViewOptions={{ padding: 0.1, maxZoom: 1 }}
				minZoom={0.3}
				maxZoom={2.2}
				nodesDraggable={false}
				nodesConnectable={false}
				elementsSelectable={true}
				preventScrolling={true}
				proOptions={{ hideAttribution: true }}
			></ReactFlow>
			{menuNodo ? (
				<div
					className={styles.menuContextual}
					role="menu"
					style={{ top: menuNodo.y, left: menuNodo.x }}
				>
					<button type="button" role="menuitem" onClick={handleAnotarNodo}>
						Anotar
					</button>
				</div>
			) : null}
		</div>
	)
}

interface PanelLateralTopologiaProps {
	entidadId: number | null
	ecsManager: ECSManager
	onCerrar: () => void
}

function PanelLateralTopologia({
	entidadId,
	ecsManager,
	onCerrar,
}: PanelLateralTopologiaProps) {
	const { dispositivo, toggleRed, esZonaInteractiva } = useDispositivoRedes(
		entidadId,
		ecsManager,
	)
	const { redController } = useECSSceneContext()
	const { escenario } = useEscenario()
	const registry = useOptionalActivityRegistry()
	const [isOpen, setIsOpen] = useState(false)
	const [lastDispositivo, setLastDispositivo] = useState(dispositivo)

	useEffect(() => {
		const shouldBeOpen = entidadId !== null && dispositivo !== null
		setIsOpen(shouldBeOpen)

		if (dispositivo) {
			setLastDispositivo(dispositivo)
		}
	}, [entidadId, dispositivo])

	const displayDispositivo = dispositivo || lastDispositivo

	const displayRedes = entidadId
		? redController.obtenerRedesDisponibles(entidadId).map((redEntidadId) => {
				const redContainer = ecsManager.getComponentes(redEntidadId)
				const redComp = redContainer?.get(RedComponent)
				const redesActivasSet = new Set(dispositivo?.redes || [])

				return {
					entidadId: redEntidadId,
					nombre: redComp?.nombre || 'Red',
					color: redComp?.color || '#ccc',
					estaActiva: redesActivasSet.has(redEntidadId),
				}
			})
		: []
	return (
		<aside
			className={`${styles.panelLateral} ${!isOpen ? styles.hidden : ''}`}
			aria-label="Panel de dispositivo"
			aria-hidden={!isOpen}
		>
			{displayDispositivo && (
				<>
					<button
						className={styles.botonCerrarPanel}
						onClick={onCerrar}
						aria-label="Cerrar panel"
						type="button"
					>
						<svg
							width="20"
							height="20"
							viewBox="0 0 20 20"
							fill="none"
							xmlns="http://www.w3.org/2000/svg"
							aria-hidden="true"
						>
							<path
								d="M15.8334 5.34175L14.6584 4.16675L10.0001 8.82508L5.34175 4.16675L4.16675 5.34175L8.82508 10.0001L4.16675 14.6584L5.34175 15.8334L10.0001 11.1751L14.6584 15.8334L15.8334 14.6584L11.1751 10.0001L15.8334 5.34175Z"
								fill="currentColor"
							/>
						</svg>
					</button>
					<div className={styles.dispositivoInfoHeader}>
						<h3>{displayDispositivo.nombre}</h3>
					</div>
					<p className={styles.tipoDispo}>{displayDispositivo.tipo}</p>
					{registry && escenario && entidadId !== null ? (
						<button
							type="button"
							className={styles.botonAnotar}
							disabled={!registry.canWrite}
							onClick={() => {
								const ref =
									displayDispositivo.tipo === TipoDispositivo.WORKSTATION
										? deviceRef(escenario, entidadId, displayDispositivo.nombre)
										: sceneEntityRef(
												escenario,
												entidadId,
												displayDispositivo.nombre,
											)
								void registry.record('entity.action.chosen', [ref], {
									actionId: 'annotate',
								})
								void registry.openAnnotation(
									[ref],
									`Anotación · ${displayDispositivo.nombre}`,
								)
							}}
						>
							Anotar
						</button>
					) : null}
					<p>{esZonaInteractiva ? 'Conectar redes' : 'Redes (solo lectura)'}</p>
					<div className={styles.redChipContainer}>
						{displayRedes.map((red) => (
							<div
								key={red.nombre}
								className={`${styles.redChipWrapper} ${red.estaActiva ? styles.selected : ''} ${!esZonaInteractiva ? styles.disabled : ''}`}
								onClick={() =>
									isOpen && esZonaInteractiva && toggleRed(red.entidadId)
								}
								role="button"
								aria-pressed={red.estaActiva}
								tabIndex={0}
								onKeyDown={(event) => {
									if (
										event.target === event.currentTarget &&
										(event.key === 'Enter' || event.key === ' ')
									) {
										event.preventDefault()
										event.currentTarget.click()
									}
								}}
							>
								<RedChip
									nombre={red.nombre}
									color={red.color}
									activado={red.estaActiva}
								/>
							</div>
						))}
					</div>
				</>
			)}
		</aside>
	)
}
