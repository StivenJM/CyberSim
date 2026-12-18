import { ClipboardList, Mail, Server } from 'lucide-react'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { TipoDispositivo } from '../../../../shared/types/DeviceEnums'
import type { Dispositivo } from '../../../../shared/types/EscenarioTypes'
import PageTransition from '../../../common/components/PageTransition'
import { useEscenario } from '../../../common/contexts'
import AppStoreIcon from '../../../common/icons/AppStoreIcon'
import ConexionIcon from '../../../common/icons/ConexionIcon'
import ConfiguracionIcon from '../../../common/icons/ConfiguracionIcon'
import ConsolaIcon from '../../../common/icons/ConsolaIcon'
//import ComputadoraIcon from "../../../common/icons/ComputadoraIcon";
import EstePCIcon from '../../../common/icons/EstePCIcon'
import FileExplorerIcon from '../../../common/icons/FileExplorerIcon'
import NetScanVizIcon from '../../../common/icons/NetScanVizIcon'
import RedesIcon from '../../../common/icons/RedesIcon'
import ShieldCheckIcon from '../../../common/icons/ShieldCheckIcon'
import VPNAppIcon from '../../../common/icons/VPNAppIcon'
import { useOptionalActivityRegistry } from '../../activity-registry/ActivityRegistryProvider'
import { toolRef } from '../../activity-registry/core/resources'
import { AndeanLogixAdministracionWindow } from '../../andeanlogix/components/AndeanLogixAdministracionWindow'
import { AndeanLogixDespliegueWindow } from '../../andeanlogix/components/AndeanLogixDespliegueWindow'
import { AndeanLogixInspectorWindow } from '../../andeanlogix/components/AndeanLogixInspectorWindow'
import { AndeanLogixMailWindow } from '../../andeanlogix/components/AndeanLogixMailWindow'
import { AndeanLogixPortalWindow } from '../../andeanlogix/components/AndeanLogixPortalWindow'
import { AndeanLogixVsCodeWindow } from '../../andeanlogix/components/AndeanLogixVsCodeWindow'
import { AndeanLogixIcon } from '../../andeanlogix/components/icons/AndeanLogixIcon'
import { InspectorIcon } from '../../andeanlogix/components/icons/InspectorIcon'
import {
	type AlAdministracionView,
	consumeAlWindowRequest,
	subscribeAlWindowRequests,
} from '../../andeanlogix/windowRequests'
import {
	AndinaPayBancoWindow,
	AndinaPayDespliegueWindow,
	AndinaPayExpedienteWindow,
	AndinaPayProvider,
	AndinaPayRepositorioWindow,
} from '../../andinapay/components/AndinaPayCaseWorkspace'
import { AndinaPayMailWindow } from '../../andinapay/components/AndinaPayMailWindow'
import { BibliotecaVivaAppWindow } from '../../bibliotecaviva/components/BibliotecaVivaAppWindow'
import { BibliotecaVivaDespliegueWindow } from '../../bibliotecaviva/components/BibliotecaVivaDespliegueWindow'
import { BibliotecaVivaMailWindow } from '../../bibliotecaviva/components/BibliotecaVivaMailWindow'
import { BibliotecaVivaVsCodeWindow } from '../../bibliotecaviva/components/BibliotecaVivaVsCodeWindow'
import { BibliotecaVivaIcon } from '../../bibliotecaviva/components/icons/BibliotecaVivaIcon'
import {
	type BvPortalView,
	consumeBvWindowRequest,
	subscribeBvWindowRequests,
} from '../../bibliotecaviva/windowRequests'
import { useECSSceneContext } from '../../escenarios-simulados/context/ECSSceneContext'
import { NubeAndinaAdministracionWindow } from '../../nubeandina/components/NubeAndinaAdministracionWindow'
import { NubeAndinaAppWindow } from '../../nubeandina/components/NubeAndinaAppWindow'
import { NubeAndinaDespliegueWindow } from '../../nubeandina/components/NubeAndinaDespliegueWindow'
import { NubeAndinaIcon } from '../../nubeandina/components/NubeAndinaIcon'
import { NubeAndinaMailWindow } from '../../nubeandina/components/NubeAndinaMailWindow'
import { NubeAndinaVsCodeWindow } from '../../nubeandina/components/NubeAndinaVsCodeWindow'
import {
	consumeNdWindowRequest,
	type NdAdministracionView,
	subscribeNdWindowRequests,
} from '../../nubeandina/windowRequests'
import ModalVPNCliente from '../../simulacion-redes/components/ModalVPNCliente'
import { TalentoAndinoAdministracionWindow } from '../../talentoandino/components/TalentoAndinoAdministracionWindow'
import { TalentoAndinoDespliegueWindow } from '../../talentoandino/components/TalentoAndinoDespliegueWindow'
import { TalentoAndinoMailWindow } from '../../talentoandino/components/TalentoAndinoMailWindow'
import { TalentoAndinoPortalWindow } from '../../talentoandino/components/TalentoAndinoPortalWindow'
import { TalentoAndinoVsCodeWindow } from '../../talentoandino/components/TalentoAndinoVsCodeWindow'
import { TA_PC_FILES } from '../../talentoandino/data/pcFiles'
import {
	consumeTaWindowRequest,
	subscribeTaWindowRequests,
	type TaAdministracionView,
} from '../../talentoandino/windowRequests'
import ModalApps from '../components/ModalApps'
import ModalConsola from '../components/ModalConsola'
import ModalEstePC from '../components/ModalEstePC'
import ModalExploradorArchivos from '../components/ModalExploradorArchivos'
import ModalNetScanViz from '../components/ModalNetScanViz'
import ModalPhishMatic from '../components/ModalPhishMatic'
import ModalSocialSearcher from '../components/ModalSocialSearcher'
import ModalVerificacionFirma from '../components/ModalVerificacionFirma'
import PanelConfiguraciones from '../components/PanelConfiguraciones'
import type { SnapZone } from '../components/VentanaOS'
import VentanaOS from '../components/VentanaOS'
import { DispositivoAppsProvider } from '../context/DispositivoAppsContext'
import {
	getOSCategory,
	type OSCategory,
	OSThemeProvider,
} from '../context/OSThemeContext'
import { useAppsDispositivo, useDispositivos } from '../hooks'
//import SistemaOpIcon from "../../../common/icons/SistemaOpIcon";
import styles from '../styles/Dispositivos.module.css'

const talentoAndinoPortalIcon = '/assets/pictures/talentoandino-portal.png'
const talentoAndinoAdministrationIcon =
	'/assets/pictures/talentoandino-administracion.png'

const TALENTO_ANDINO_DESKTOP_THEMES: Readonly<Record<string, string>> = {
	'Servidor Talento': styles.escritorioTalentoServidor,
	'Datos Talento': styles.escritorioTalentoDatos,
	'Respaldo Talento': styles.escritorioTalentoRespaldo,
	'Soporte Talento': styles.escritorioTalentoSoporte,
}

function getDesktopThemeClass(
	osCategory: OSCategory,
	tipo?: TipoDispositivo,
	talentoAndino = false,
	deviceName?: string,
): string {
	if (talentoAndino && deviceName) {
		const talentoTheme = TALENTO_ANDINO_DESKTOP_THEMES[deviceName]
		if (talentoTheme) return talentoTheme
	}
	const isServer = tipo === TipoDispositivo.SERVER
	switch (osCategory) {
		case 'windows':
			return isServer
				? styles.escritorioWindowsServer
				: styles.escritorioWindowsWorkstation
		case 'linux':
			return `${styles.escritorioLinux} ${isServer ? styles.escritorioLinuxServer : styles.escritorioLinuxWorkstation}`
		default:
			return isServer ? styles.escritorioOtherServer : ''
	}
}

function getTaskbarThemeClass(osCategory: OSCategory): string {
	switch (osCategory) {
		case 'windows':
			return styles.barraTareasWindows
		case 'linux':
			return styles.barraTareasLinux
		default:
			return ''
	}
}

const TUTORIAL_EXAMPLE_APPS = [
	{ id: 'estePC', label: 'Este PC', icon: <EstePCIcon size={48} /> },
	{ id: 'archivos', label: 'Archivos', icon: <FileExplorerIcon size={48} /> },
	{ id: 'apps', label: 'Apps', icon: <AppStoreIcon size={48} /> },
	{
		id: 'configuracion',
		label: 'Configuracion',
		icon: <ConfiguracionIcon size={48} />,
	},
	{ id: 'vpn', label: 'VPN', icon: <VPNAppIcon size={48} /> },
	{ id: 'consola', label: 'Consola', icon: <ConsolaIcon size={48} /> },
] as const

function SecondaryTalentoDesktopApps() {
	return (
		<>
			{TUTORIAL_EXAMPLE_APPS.map((app) => (
				<div
					key={app.id}
					className={`${styles.iconoApp} ${styles.iconoAppEstatico}`}
					data-example-app={app.id}
					aria-hidden="true"
				>
					<div className={styles.iconoAppImagen}>{app.icon}</div>
					<span className={styles.iconoAppNombre}>{app.label}</span>
				</div>
			))}
		</>
	)
}

type VentanaId =
	| 'estePC'
	| 'archivos'
	| 'apps'
	| 'configuracion'
	| 'firmaChecker'
	| 'vpn'
	| 'netScanViz'
	| 'socialSearcher'
	| 'phishMatic'
	| 'consola'
	| 'andinapayCorreo'
	| 'andinapayExpediente'
	| 'andinapayRepositorio'
	| 'andinapayBanco'
	| 'andinapayDespliegue'
	| 'bibliotecavivaCorreo'
	| 'bibliotecavivaPortal'
	| 'bibliotecavivaVsCode'
	| 'bibliotecavivaDespliegue'
	| 'talentoandinoCorreo'
	| 'talentoandinoPortal'
	| 'talentoandinoAdministracion'
	| 'talentoandinoDespliegue'
	| 'talentoandinoVsCode'
	| 'andeanlogixCorreo'
	| 'andeanlogixPortal'
	| 'andeanlogixAdministracion'
	| 'andeanlogixVsCode'
	| 'andeanlogixInspector'
	| 'andeanlogixDespliegue'
	| 'nubeandinaCorreo'
	| 'nubeandinaPortal'
	| 'nubeandinaAdministracion'
	| 'nubeandinaVsCode'
	| 'nubeandinaDespliegue'

interface VentanaConfig {
	id: VentanaId
	titulo: string
	icono: ReactNode
	contenido: ReactNode
	posicionInicial: { x: number; y: number }
}

function Dispositivos({ embedded = false }: { embedded?: boolean }) {
	const {
		setDispositivoSeleccionado,
		dispositivoSeleccionado,
		entidadSeleccionadaId,
		escenario,
	} = useEscenario()
	const { escenarioController } = useECSSceneContext()
	const { dispositivos } = useDispositivos()
	const appsDispositivo = useAppsDispositivo(entidadSeleccionadaId ?? undefined)
	const appInstalada = (nombre: string) =>
		appsDispositivo.appsInstaladas.some((a) => a.nombre === nombre)
	const [ventanasAbiertas, setVentanasAbiertas] = useState<VentanaId[]>([])
	const [ventanasMinimizadas, setVentanasMinimizadas] = useState<VentanaId[]>(
		[],
	)
	const [iconoSeleccionado, setIconoSeleccionado] = useState<VentanaId | null>(
		null,
	)
	const [ordenZ, setOrdenZ] = useState<VentanaId[]>([])
	const [snapPreviewZone, setSnapPreviewZone] = useState<SnapZone>(null)
	const [bvPortalView, setBvPortalView] = useState<BvPortalView>('loans')
	const [taAdministracionView, setTaAdministracionView] =
		useState<TaAdministracionView>('files')
	const [alAdministracionView, setAlAdministracionView] =
		useState<AlAdministracionView>('envios')
	const [ndAdministracionView, setNdAdministracionView] =
		useState<NdAdministracionView>('evidencias')
	const ultimoClick = useRef<{ id: VentanaId; time: number } | null>(null)
	const registry = useOptionalActivityRegistry()
	const activeToolRef = useRef<VentanaId | null>(null)
	const estadosPorDispositivo = useRef<
		Map<
			number,
			{
				ventanasAbiertas: VentanaId[]
				ventanasMinimizadas: VentanaId[]
				ordenZ: VentanaId[]
				iconoSeleccionado: VentanaId | null
			}
		>
	>(new Map())

	const osCategory = getOSCategory(dispositivoSeleccionado?.sistemaOperativo)

	const ventanasConfig: VentanaConfig[] = [
		{
			id: 'estePC',
			titulo: 'Este PC',
			icono: <EstePCIcon size={14} />,
			contenido: <ModalEstePC />,
			posicionInicial: { x: 50, y: 30 },
		},
		{
			id: 'archivos',
			titulo: 'Explorador de archivos',
			icono: <FileExplorerIcon size={14} />,
			contenido: <ModalExploradorArchivos />,
			posicionInicial: { x: 80, y: 50 },
		},
		{
			id: 'apps',
			titulo: 'Aplicaciones',
			icono: <AppStoreIcon size={14} />,
			contenido: <ModalApps />,
			posicionInicial: { x: 110, y: 70 },
		},
		{
			id: 'configuracion',
			titulo: 'Configuración',
			icono: <ConfiguracionIcon size={14} />,
			contenido: <PanelConfiguraciones />,
			posicionInicial: { x: 140, y: 40 },
		},
		{
			id: 'firmaChecker',
			titulo: 'FirmaChecker',
			icono: <ShieldCheckIcon size={14} />,
			contenido: <ModalVerificacionFirma />,
			posicionInicial: { x: 170, y: 60 },
		},
		{
			id: 'vpn',
			titulo: 'Cliente VPN',
			icono: <VPNAppIcon size={14} />,
			contenido: <ModalVPNCliente />,
			posicionInicial: { x: 200, y: 80 },
		},
		{
			id: 'netScanViz',
			titulo: 'Net-Scan Viz',
			icono: <NetScanVizIcon size={14} />,
			contenido: <ModalNetScanViz />,
			posicionInicial: { x: 60, y: 60 },
		},
		{
			id: 'socialSearcher',
			titulo: 'Social-Searcher',
			icono: <ConexionIcon size={14} />,
			contenido: <ModalSocialSearcher />,
			posicionInicial: { x: 90, y: 40 },
		},
		{
			id: 'phishMatic',
			titulo: 'Phish-Matic',
			icono: <RedesIcon size={14} />,
			contenido: <ModalPhishMatic />,
			posicionInicial: { x: 120, y: 55 },
		},
		{
			id: 'consola',
			titulo: 'Consola',
			icono: <ConsolaIcon size={14} />,
			contenido: <ModalConsola os={osCategory} />,
			posicionInicial: { x: 150, y: 35 },
		},
	]

	const isAndinaPayCase = escenario?.exercise?.caseId === 'cwe-321-andinapay'
	const isBibliotecaVivaCase =
		escenario?.exercise?.caseId === 'cwe-89-bibliotecaviva'
	const isTalentoAndinoCase =
		escenario?.exercise?.caseId === 'cwe-434-talentoandino'
	const isAndeanLogixCase =
		escenario?.exercise?.caseId === 'cwe-306-andeanlogix'
	const isNubeAndinaCase = escenario?.exercise?.caseId === 'cwe-502-nubeandina'
	const isAnalystDevice = dispositivoSeleccionado?.nombre === 'PC Analista'
	const isLibraryPc = dispositivoSeleccionado?.nombre === 'PC de BibliotecaViva'
	const isTalentoPc = dispositivoSeleccionado?.nombre === 'PC de TalentoAndino'
	const isAndeanLogixPc =
		dispositivoSeleccionado?.nombre === 'PC de AndeanLogix'
	const isNubePc = dispositivoSeleccionado?.nombre === 'PC de NubeAndina'

	if (isAndinaPayCase && isAnalystDevice) {
		ventanasConfig.push(
			{
				id: 'andinapayCorreo',
				titulo: 'Correo · AndinaPay',
				icono: <Mail size={14} />,
				contenido: (
					<AndinaPayMailWindow
						onIncidentRead={() => escenarioController?.desbloquearReanudacion()}
					/>
				),
				posicionInicial: { x: 40, y: 25 },
			},
			{
				id: 'andinapayExpediente',
				titulo: 'Visual Studio Code',
				icono: (
					<img
						src="/assets/pictures/vscode-icon.webp"
						alt=""
						width={14}
						height={14}
					/>
				),
				contenido: <AndinaPayExpedienteWindow />,
				posicionInicial: { x: 50, y: 30 },
			},
			{
				id: 'andinapayRepositorio',
				titulo: 'Repositorio',
				icono: (
					<img
						src="/assets/pictures/github-icon.webp"
						alt=""
						width={14}
						height={14}
					/>
				),
				contenido: <AndinaPayRepositorioWindow />,
				posicionInicial: { x: 80, y: 50 },
			},
			{
				id: 'andinapayBanco',
				titulo: 'Variables de entorno',
				icono: <ShieldCheckIcon size={14} />,
				contenido: <AndinaPayBancoWindow />,
				posicionInicial: { x: 110, y: 70 },
			},
			{
				id: 'andinapayDespliegue',
				titulo: 'Despliegue',
				icono: <Server size={14} />,
				contenido: <AndinaPayDespliegueWindow />,
				posicionInicial: { x: 140, y: 90 },
			},
		)
	}

	if (isBibliotecaVivaCase && isLibraryPc) {
		ventanasConfig.push(
			{
				id: 'bibliotecavivaCorreo',
				titulo: 'Correo',
				icono: <Mail size={14} />,
				contenido: <BibliotecaVivaMailWindow />,
				posicionInicial: { x: 40, y: 25 },
			},
			{
				id: 'bibliotecavivaPortal',
				titulo: 'BibliotecaViva',
				icono: <BibliotecaVivaIcon size={14} />,
				contenido: (
					<BibliotecaVivaAppWindow
						view={bvPortalView}
						onViewChange={setBvPortalView}
					/>
				),
				posicionInicial: { x: 50, y: 30 },
			},
			{
				id: 'bibliotecavivaVsCode',
				titulo: 'Visual Studio Code',
				icono: (
					<img
						src="/assets/pictures/vscode-icon.webp"
						alt=""
						width={14}
						height={14}
					/>
				),
				contenido: <BibliotecaVivaVsCodeWindow />,
				posicionInicial: { x: 60, y: 40 },
			},
			{
				id: 'bibliotecavivaDespliegue',
				titulo: 'Despliegue',
				icono: <Server size={14} />,
				contenido: <BibliotecaVivaDespliegueWindow />,
				posicionInicial: { x: 70, y: 50 },
			},
		)
	}

	if (isTalentoAndinoCase && isTalentoPc) {
		const archivosConfig = ventanasConfig.find(
			(entry) => entry.id === 'archivos',
		)
		if (archivosConfig) {
			archivosConfig.contenido = (
				<ModalExploradorArchivos archivos={TA_PC_FILES} />
			)
		}
		ventanasConfig.push(
			{
				id: 'talentoandinoCorreo',
				titulo: 'Correo',
				icono: <Mail size={14} />,
				contenido: <TalentoAndinoMailWindow />,
				posicionInicial: { x: 40, y: 25 },
			},
			{
				id: 'talentoandinoPortal',
				titulo: 'Portal TalentoAndino',
				icono: (
					<img src={talentoAndinoPortalIcon} alt="" width={14} height={14} />
				),
				contenido: <TalentoAndinoPortalWindow />,
				posicionInicial: { x: 50, y: 30 },
			},
			{
				id: 'talentoandinoAdministracion',
				titulo: 'Administración TalentoAndino',
				icono: (
					<img
						src={talentoAndinoAdministrationIcon}
						alt=""
						width={14}
						height={14}
					/>
				),
				contenido: (
					<TalentoAndinoAdministracionWindow
						view={taAdministracionView}
						onViewChange={setTaAdministracionView}
					/>
				),
				posicionInicial: { x: 55, y: 35 },
			},
			{
				id: 'talentoandinoVsCode',
				titulo: 'Visual Studio Code',
				icono: (
					<img
						src="/assets/pictures/vscode-icon.webp"
						alt=""
						width={14}
						height={14}
					/>
				),
				contenido: <TalentoAndinoVsCodeWindow />,
				posicionInicial: { x: 60, y: 40 },
			},
			{
				id: 'talentoandinoDespliegue',
				titulo: 'Despliegue',
				icono: <Server size={14} />,
				contenido: <TalentoAndinoDespliegueWindow />,
				posicionInicial: { x: 70, y: 50 },
			},
		)
	}

	if (isAndeanLogixCase && isAndeanLogixPc) {
		ventanasConfig.push(
			{
				id: 'andeanlogixCorreo',
				titulo: 'Correo',
				icono: <Mail size={14} />,
				contenido: <AndeanLogixMailWindow />,
				posicionInicial: { x: 40, y: 25 },
			},
			{
				id: 'andeanlogixPortal',
				titulo: 'Portal AndeanLogix',
				icono: <AndeanLogixIcon size={14} />,
				contenido: <AndeanLogixPortalWindow />,
				posicionInicial: { x: 50, y: 30 },
			},
			{
				id: 'andeanlogixAdministracion',
				titulo: 'Administración AndeanLogix',
				icono: <ClipboardList size={14} />,
				contenido: (
					<AndeanLogixAdministracionWindow
						view={alAdministracionView}
						onViewChange={setAlAdministracionView}
					/>
				),
				posicionInicial: { x: 55, y: 35 },
			},
			{
				id: 'andeanlogixVsCode',
				titulo: 'Visual Studio Code',
				icono: (
					<img
						src="/assets/pictures/vscode-icon.webp"
						alt=""
						width={14}
						height={14}
					/>
				),
				contenido: <AndeanLogixVsCodeWindow />,
				posicionInicial: { x: 60, y: 40 },
			},
			{
				id: 'andeanlogixInspector',
				titulo: 'Comprobaciones AndeanLogix',
				icono: <InspectorIcon size={14} />,
				contenido: <AndeanLogixInspectorWindow />,
				posicionInicial: { x: 70, y: 50 },
			},
			{
				id: 'andeanlogixDespliegue',
				titulo: 'Despliegue',
				icono: <Server size={14} />,
				contenido: <AndeanLogixDespliegueWindow />,
				posicionInicial: { x: 80, y: 60 },
			},
		)
	}

	if (isNubeAndinaCase && isNubePc) {
		ventanasConfig.push(
			{
				id: 'nubeandinaCorreo',
				titulo: 'Correo',
				icono: <Mail size={14} />,
				contenido: <NubeAndinaMailWindow />,
				posicionInicial: { x: 40, y: 25 },
			},
			{
				id: 'nubeandinaPortal',
				titulo: 'NubeAndina',
				icono: <NubeAndinaIcon size={14} />,
				contenido: <NubeAndinaAppWindow />,
				posicionInicial: { x: 50, y: 30 },
			},
			{
				id: 'nubeandinaAdministracion',
				titulo: 'Administración NubeAndina',
				icono: <ClipboardList size={14} />,
				contenido: (
					<NubeAndinaAdministracionWindow
						view={ndAdministracionView}
						onViewChange={setNdAdministracionView}
					/>
				),
				posicionInicial: { x: 55, y: 35 },
			},
			{
				id: 'nubeandinaVsCode',
				titulo: 'Visual Studio Code',
				icono: (
					<img
						src="/assets/pictures/vscode-icon.webp"
						alt=""
						width={14}
						height={14}
					/>
				),
				contenido: <NubeAndinaVsCodeWindow />,
				posicionInicial: { x: 60, y: 40 },
			},
			{
				id: 'nubeandinaDespliegue',
				titulo: 'Despliegue',
				icono: <Server size={14} />,
				contenido: <NubeAndinaDespliegueWindow />,
				posicionInicial: { x: 70, y: 50 },
			},
		)
	}

	const andinaBridge = isAndinaPayCase
		? {
				onObjective: (faseId: number, descripcion: string) =>
					escenarioController?.completarObjetivoDeCaso(faseId, descripcion),
				onLog: (
					mensaje: string,
					pausarTiempo?: boolean,
					tipo?: Parameters<
						NonNullable<typeof escenarioController>['registrarLogDeCaso']
					>[2],
				) =>
					escenarioController?.registrarLogDeCaso(mensaje, pausarTiempo, tipo),
				onStepDone: () => escenarioController?.desbloquearReanudacion(),
			}
		: undefined

	const enfocarVentana = (id: VentanaId) => {
		setOrdenZ((prev) => [...prev.filter((v) => v !== id), id])
		const config = ventanasConfig.find((entry) => entry.id === id)
		if (
			registry &&
			escenario &&
			config &&
			activeToolRef.current &&
			activeToolRef.current !== id
		) {
			void registry.record(
				'tool.activated',
				[toolRef(escenario, id, config.titulo)],
				{
					toolId: id,
					previousToolId: activeToolRef.current,
				},
			)
		}
		activeToolRef.current = id
	}

	const abrirVentana = (id: VentanaId) => {
		setVentanasMinimizadas((prev) => {
			if (prev.includes(id)) {
				enfocarVentana(id)
				return prev.filter((v) => v !== id)
			}
			return prev
		})
		setVentanasAbiertas((prev) => {
			if (!prev.includes(id)) {
				setOrdenZ((z) => [...z, id])
				const config = ventanasConfig.find((entry) => entry.id === id)
				if (registry && escenario && config) {
					void registry.record(
						'tool.opened',
						[toolRef(escenario, id, config.titulo)],
						{ toolId: id },
					)
				}
				activeToolRef.current = id
				return [...prev, id]
			}
			enfocarVentana(id)
			return prev
		})
	}

	const abrirVentanaRef = useRef(abrirVentana)
	abrirVentanaRef.current = abrirVentana
	useEffect(() => {
		const openPending = () => {
			const request = consumeBvWindowRequest()
			if (!request) return
			if (request.window === 'bibliotecavivaPortal') {
				setBvPortalView(request.view ?? 'loans')
			}
			abrirVentanaRef.current(request.window)
		}
		const unsubscribe = subscribeBvWindowRequests(openPending)
		openPending()
		return unsubscribe
	}, [])
	const isTalentoCaseRef = useRef(isTalentoAndinoCase)
	isTalentoCaseRef.current = isTalentoAndinoCase
	const isTalentoPcRef = useRef(isTalentoPc)
	isTalentoPcRef.current = isTalentoPc
	useEffect(() => {
		const openPending = () => {
			const request = consumeTaWindowRequest()
			if (!request) return
			if (!isTalentoCaseRef.current || !isTalentoPcRef.current) return
			if (request.window === 'talentoandinoAdministracion') {
				setTaAdministracionView(request.view ?? 'files')
			}
			abrirVentanaRef.current(request.window)
		}
		const unsubscribe = subscribeTaWindowRequests(openPending)
		openPending()
		return unsubscribe
	}, [])

	useEffect(() => {
		const openPending = () => {
			const request = consumeAlWindowRequest()
			if (!request) return
			if (request.window === 'andeanlogixAdministracion') {
				setAlAdministracionView(
					request.view === 'registros' ? 'registros' : 'envios',
				)
			}
			abrirVentanaRef.current(request.window)
		}
		const unsubscribe = subscribeAlWindowRequests(openPending)
		openPending()
		return unsubscribe
	}, [])

	useEffect(() => {
		const openPending = () => {
			const request = consumeNdWindowRequest()
			if (!request) return
			if (request.window === 'nubeandinaAdministracion') {
				setNdAdministracionView(
					request.view === 'registros' ? 'registros' : 'evidencias',
				)
			}
			abrirVentanaRef.current(request.window)
		}
		const unsubscribe = subscribeNdWindowRequests(openPending)
		openPending()
		return unsubscribe
	}, [])

	const cerrarVentana = (id: VentanaId) => {
		const config = ventanasConfig.find((entry) => entry.id === id)
		if (registry && escenario && config) {
			void registry.record(
				'tool.closed',
				[toolRef(escenario, id, config.titulo)],
				{ toolId: id },
			)
		}
		if (activeToolRef.current === id) activeToolRef.current = null
		setVentanasAbiertas((prev) => prev.filter((v) => v !== id))
		setVentanasMinimizadas((prev) => prev.filter((v) => v !== id))
		setOrdenZ((prev) => prev.filter((v) => v !== id))
	}

	const minimizarVentana = (id: VentanaId) => {
		setVentanasMinimizadas((prev) => (prev.includes(id) ? prev : [...prev, id]))
	}

	const handleClickIcono = (e: React.MouseEvent, id: VentanaId) => {
		e.stopPropagation()
		const ahora = Date.now()
		if (
			ultimoClick.current &&
			ultimoClick.current.id === id &&
			ahora - ultimoClick.current.time < 400
		) {
			abrirVentana(id)
			ultimoClick.current = null
		} else {
			setIconoSeleccionado(id)
			ultimoClick.current = { id, time: ahora }
		}
	}

	const handleAnnotationCapture = (event: React.MouseEvent<HTMLElement>) => {
		if (!registry?.annotationMode || !escenario) return
		const target = event.target as HTMLElement
		const appElement = target.closest<HTMLElement>('[data-app-id]')
		const windowElement = target.closest<HTMLElement>(
			'[data-annotation-window]',
		)
		const element = appElement ?? windowElement
		if (!element) return
		const control = target.closest(
			'button,a[href],input,select,textarea,[role="button"],[role="tab"],[role="menuitem"]',
		)
		if (control && control !== element && !appElement) return
		const id = (appElement?.dataset.appId ??
			windowElement?.dataset.annotationWindow) as VentanaId | undefined
		const config = ventanasConfig.find((entry) => entry.id === id)
		if (!config) return
		event.preventDefault()
		event.stopPropagation()
		void registry.openAnnotation(
			[toolRef(escenario, config.id, config.titulo)],
			`Anotación · ${config.titulo}`,
		)
	}

	useEffect(() => {
		if (dispositivos.length === 0) return

		const esEntidadValida =
			entidadSeleccionadaId !== null &&
			dispositivos.some((d) => d.entidadId === entidadSeleccionadaId)

		if (!dispositivoSeleccionado || !esEntidadValida) {
			setDispositivoSeleccionado(dispositivos[0])
		}
	}, [
		dispositivos,
		dispositivoSeleccionado,
		entidadSeleccionadaId,
		setDispositivoSeleccionado,
	])

	useEffect(() => {
		if (dispositivoSeleccionado) {
			const dispositivoActualizado = dispositivos.find(
				(d) => d.entidadId === dispositivoSeleccionado.entidadId,
			)
			if (dispositivoActualizado) {
				setDispositivoSeleccionado(dispositivoActualizado)
			}
		}
	}, [dispositivos])

	const cambiarDispositivo = (dispositivo: Dispositivo) => {
		// Save current device state
		if (dispositivoSeleccionado) {
			estadosPorDispositivo.current.set(dispositivoSeleccionado.id, {
				ventanasAbiertas,
				ventanasMinimizadas,
				ordenZ,
				iconoSeleccionado,
			})
		}

		setDispositivoSeleccionado(dispositivo)

		// Restore new device state or start fresh
		const estado = estadosPorDispositivo.current.get(dispositivo.id)
		if (estado) {
			setVentanasAbiertas(estado.ventanasAbiertas)
			setVentanasMinimizadas(estado.ventanasMinimizadas)
			setOrdenZ(estado.ordenZ)
			setIconoSeleccionado(estado.iconoSeleccionado)
		} else {
			setVentanasAbiertas([])
			setVentanasMinimizadas([])
			setOrdenZ([])
			setIconoSeleccionado(null)
		}
		ultimoClick.current = null
	}

	/*const getIconoDispositivo = (tipo: string) => {
        switch (tipo?.toLowerCase()) {
            case "servidor":
                return <SistemaOpIcon size={16} />;
            default:
                return <ComputadoraIcon size={16} />;
        }
    };*/

	const desktopContentBase = (
		<OSThemeProvider os={osCategory}>
			<DispositivoAppsProvider value={appsDispositivo}>
				<div className={styles.contenedor}>
					{!embedded && (
						<div className={styles.tabsDispositivos}>
							{dispositivos.map((dispositivo: Dispositivo) => (
								<button
									key={dispositivo.id}
									className={`${styles.tabDispositivo} ${dispositivoSeleccionado?.id === dispositivo.id ? styles.tabDispositivoActivo : ''}`}
									onClick={() => cambiarDispositivo(dispositivo)}
								>
									{dispositivo.nombre ?? 'Sin nombre'}
								</button>
							))}
						</div>
					)}

					<div
						className={`${styles.escritorio} ${getDesktopThemeClass(osCategory, dispositivoSeleccionado?.tipo, isTalentoAndinoCase, dispositivoSeleccionado?.nombre)}`}
						data-annotation-mode={registry?.annotationMode ? 'true' : undefined}
					>
						{!embedded && (
							<div className={styles.nombreMaquina}>
								{dispositivoSeleccionado?.nombre ?? 'Sin nombre'}
							</div>
						)}
						{/* biome-ignore lint/a11y/noStaticElementInteractions: This pointer surface delegates keyboard interaction to its child controls. */}
						<div
							className={styles.areaEscritorio}
							onClickCapture={handleAnnotationCapture}
							onClick={() => {
								setIconoSeleccionado(null)
							}}
							role="presentation"
						>
							<div
								className={`${styles.iconosEscritorio} ${osCategory === 'linux' ? styles.iconosEscritorioLinux : ''}`}
							>
								{!isBibliotecaVivaCase &&
								!isTalentoAndinoCase &&
								!isAndeanLogixCase &&
								!isNubeAndinaCase ? (
									<>
										<button
											className={`${styles.iconoApp} ${iconoSeleccionado === 'estePC' ? styles.iconoAppSeleccionado : ''}`}
											data-app-id="estePC"
											onClick={(e) => handleClickIcono(e, 'estePC')}
										>
											<div className={styles.iconoAppImagen}>
												<EstePCIcon size={48} />
											</div>
											<span className={styles.iconoAppNombre}>Este PC</span>
										</button>
										<button
											className={`${styles.iconoApp} ${iconoSeleccionado === 'archivos' ? styles.iconoAppSeleccionado : ''}`}
											data-app-id="archivos"
											onClick={(e) => handleClickIcono(e, 'archivos')}
										>
											<div className={styles.iconoAppImagen}>
												<FileExplorerIcon size={48} />
											</div>
											<span className={styles.iconoAppNombre}>Archivos</span>
										</button>
										<button
											className={`${styles.iconoApp} ${iconoSeleccionado === 'apps' ? styles.iconoAppSeleccionado : ''}`}
											data-app-id="apps"
											onClick={(e) => handleClickIcono(e, 'apps')}
										>
											<div className={styles.iconoAppImagen}>
												<AppStoreIcon size={48} />
											</div>
											<span className={styles.iconoAppNombre}>Apps</span>
										</button>
										<button
											className={`${styles.iconoApp} ${iconoSeleccionado === 'configuracion' ? styles.iconoAppSeleccionado : ''}`}
											data-app-id="configuracion"
											onClick={(e) => handleClickIcono(e, 'configuracion')}
										>
											<div className={styles.iconoAppImagen}>
												<ConfiguracionIcon size={48} />
											</div>
											<span className={styles.iconoAppNombre}>
												Configuracion
											</span>
										</button>
										{appInstalada('FirmaChecker') && (
											<button
												className={`${styles.iconoApp} ${iconoSeleccionado === 'firmaChecker' ? styles.iconoAppSeleccionado : ''}`}
												data-app-id="firmaChecker"
												onClick={(e) => handleClickIcono(e, 'firmaChecker')}
											>
												<div
													className={styles.iconoAppImagen}
													style={{ color: '#4DB6AC' }}
												>
													<ShieldCheckIcon size={48} />
												</div>
												<span className={styles.iconoAppNombre}>
													FirmaChecker
												</span>
											</button>
										)}
										<button
											className={`${styles.iconoApp} ${iconoSeleccionado === 'vpn' ? styles.iconoAppSeleccionado : ''}`}
											data-app-id="vpn"
											onClick={(e) => handleClickIcono(e, 'vpn')}
										>
											<div className={styles.iconoAppImagen}>
												<VPNAppIcon size={48} />
											</div>
											<span className={styles.iconoAppNombre}>VPN</span>
										</button>
										{appInstalada('Net-Scan Viz') && (
											<button
												className={`${styles.iconoApp} ${iconoSeleccionado === 'netScanViz' ? styles.iconoAppSeleccionado : ''}`}
												data-app-id="netScanViz"
												onClick={(e) => handleClickIcono(e, 'netScanViz')}
											>
												<div className={styles.iconoAppImagen}>
													<NetScanVizIcon size={48} />
												</div>
												<span className={styles.iconoAppNombre}>
													Net-Scan Viz
												</span>
											</button>
										)}
										{appInstalada('Company Social-Searcher') && (
											<button
												className={`${styles.iconoApp} ${iconoSeleccionado === 'socialSearcher' ? styles.iconoAppSeleccionado : ''}`}
												data-app-id="socialSearcher"
												onClick={(e) => handleClickIcono(e, 'socialSearcher')}
											>
												<div
													className={styles.iconoAppImagen}
													style={{ color: '#42A5F5' }}
												>
													<ConexionIcon size={48} />
												</div>
												<span className={styles.iconoAppNombre}>
													Social-Searcher
												</span>
											</button>
										)}
										{appInstalada('Phish-Matic') && (
											<button
												className={`${styles.iconoApp} ${iconoSeleccionado === 'phishMatic' ? styles.iconoAppSeleccionado : ''}`}
												data-app-id="phishMatic"
												onClick={(e) => handleClickIcono(e, 'phishMatic')}
											>
												<div
													className={styles.iconoAppImagen}
													style={{ color: '#EF5350' }}
												>
													<RedesIcon size={48} />
												</div>
												<span className={styles.iconoAppNombre}>
													Phish-Matic
												</span>
											</button>
										)}
										<button
											className={`${styles.iconoApp} ${iconoSeleccionado === 'consola' ? styles.iconoAppSeleccionado : ''}`}
											data-app-id="consola"
											onClick={(e) => handleClickIcono(e, 'consola')}
										>
											<div className={styles.iconoAppImagen}>
												<ConsolaIcon size={48} />
											</div>
											<span className={styles.iconoAppNombre}>Consola</span>
										</button>
									</>
								) : null}
								{isAndinaPayCase && isAnalystDevice ? (
									<>
										<button
											type="button"
											className={`${styles.iconoApp} ${iconoSeleccionado === 'andinapayCorreo' ? styles.iconoAppSeleccionado : ''}`}
											data-app-id="andinapayCorreo"
											onClick={(e) => handleClickIcono(e, 'andinapayCorreo')}
										>
											<div className={styles.iconoAppImagen}>
												<Mail size={48} color="#c4d0df" />
											</div>
											<span className={styles.iconoAppNombre}>Correo</span>
										</button>
										<button
											className={`${styles.iconoApp} ${iconoSeleccionado === 'andinapayExpediente' ? styles.iconoAppSeleccionado : ''}`}
											data-app-id="andinapayExpediente"
											onClick={(e) =>
												handleClickIcono(e, 'andinapayExpediente')
											}
										>
											<div className={styles.iconoAppImagen}>
												<img
													src="/assets/pictures/vscode-icon.webp"
													alt=""
													width={48}
													height={48}
												/>
											</div>
											<span className={styles.iconoAppNombre}>
												Visual Studio Code
											</span>
										</button>
										<button
											className={`${styles.iconoApp} ${iconoSeleccionado === 'andinapayRepositorio' ? styles.iconoAppSeleccionado : ''}`}
											data-app-id="andinapayRepositorio"
											onClick={(e) =>
												handleClickIcono(e, 'andinapayRepositorio')
											}
										>
											<div className={styles.iconoAppImagen}>
												<img
													src="/assets/pictures/github-icon.webp"
													alt=""
													width={48}
													height={48}
												/>
											</div>
											<span className={styles.iconoAppNombre}>Repositorio</span>
										</button>
										<button
											className={`${styles.iconoApp} ${iconoSeleccionado === 'andinapayBanco' ? styles.iconoAppSeleccionado : ''}`}
											data-app-id="andinapayBanco"
											onClick={(e) => handleClickIcono(e, 'andinapayBanco')}
										>
											<div className={styles.iconoAppImagen}>
												<ShieldCheckIcon size={48} />
											</div>
											<span className={styles.iconoAppNombre}>Variables</span>
										</button>
										<button
											className={`${styles.iconoApp} ${iconoSeleccionado === 'andinapayDespliegue' ? styles.iconoAppSeleccionado : ''}`}
											data-app-id="andinapayDespliegue"
											onClick={(e) =>
												handleClickIcono(e, 'andinapayDespliegue')
											}
										>
											<div className={styles.iconoAppImagen}>
												<Server size={48} color="#c4d0df" />
											</div>
											<span className={styles.iconoAppNombre}>Despliegue</span>
										</button>
									</>
								) : null}
								{isBibliotecaVivaCase && isLibraryPc ? (
									<>
										<button
											type="button"
											className={`${styles.iconoApp} ${iconoSeleccionado === 'bibliotecavivaCorreo' ? styles.iconoAppSeleccionado : ''}`}
											data-app-id="bibliotecavivaCorreo"
											onClick={(e) =>
												handleClickIcono(e, 'bibliotecavivaCorreo')
											}
										>
											<div className={styles.iconoAppImagen}>
												<Mail size={48} color="#c4d0df" />
											</div>
											<span className={styles.iconoAppNombre}>Correo</span>
										</button>
										<button
											type="button"
											className={`${styles.iconoApp} ${iconoSeleccionado === 'bibliotecavivaPortal' ? styles.iconoAppSeleccionado : ''}`}
											data-app-id="bibliotecavivaPortal"
											onClick={(e) =>
												handleClickIcono(e, 'bibliotecavivaPortal')
											}
										>
											<div className={styles.iconoAppImagen}>
												<BibliotecaVivaIcon size={48} />
											</div>
											<span className={styles.iconoAppNombre}>
												BibliotecaViva
											</span>
										</button>
										<button
											type="button"
											className={`${styles.iconoApp} ${iconoSeleccionado === 'bibliotecavivaVsCode' ? styles.iconoAppSeleccionado : ''}`}
											data-app-id="bibliotecavivaVsCode"
											onClick={(e) =>
												handleClickIcono(e, 'bibliotecavivaVsCode')
											}
										>
											<div className={styles.iconoAppImagen}>
												<img
													src="/assets/pictures/vscode-icon.webp"
													alt=""
													width={48}
													height={48}
												/>
											</div>
											<span className={styles.iconoAppNombre}>
												Visual Studio Code
											</span>
										</button>
										<button
											type="button"
											className={`${styles.iconoApp} ${iconoSeleccionado === 'bibliotecavivaDespliegue' ? styles.iconoAppSeleccionado : ''}`}
											data-app-id="bibliotecavivaDespliegue"
											onClick={(e) =>
												handleClickIcono(e, 'bibliotecavivaDespliegue')
											}
										>
											<div className={styles.iconoAppImagen}>
												<Server size={48} color="#c4d0df" />
											</div>
											<span className={styles.iconoAppNombre}>Despliegue</span>
										</button>
									</>
								) : null}
								{isTalentoAndinoCase &&
								dispositivoSeleccionado &&
								!isTalentoPc ? (
									<SecondaryTalentoDesktopApps />
								) : null}
								{isTalentoAndinoCase && isTalentoPc ? (
									<>
										<button
											type="button"
											className={`${styles.iconoApp} ${iconoSeleccionado === 'talentoandinoCorreo' ? styles.iconoAppSeleccionado : ''}`}
											data-app-id="talentoandinoCorreo"
											onClick={(e) =>
												handleClickIcono(e, 'talentoandinoCorreo')
											}
										>
											<div className={styles.iconoAppImagen}>
												<Mail size={48} color="#c4d0df" />
											</div>
											<span className={styles.iconoAppNombre}>Correo</span>
										</button>
										<button
											type="button"
											className={`${styles.iconoApp} ${iconoSeleccionado === 'archivos' ? styles.iconoAppSeleccionado : ''}`}
											data-app-id="archivos"
											aria-label="Mis archivos"
											onClick={(e) => handleClickIcono(e, 'archivos')}
										>
											<div className={styles.iconoAppImagen}>
												<FileExplorerIcon size={48} />
											</div>
											<span className={styles.iconoAppNombre}>
												Mis archivos
											</span>
										</button>
										<button
											type="button"
											className={`${styles.iconoApp} ${iconoSeleccionado === 'talentoandinoPortal' ? styles.iconoAppSeleccionado : ''}`}
											data-app-id="talentoandinoPortal"
											aria-label="Portal TalentoAndino"
											onClick={(e) =>
												handleClickIcono(e, 'talentoandinoPortal')
											}
										>
											<div
												className={`${styles.iconoAppImagen} ${styles.iconoAppImagenPlana}`}
											>
												<img
													src={talentoAndinoPortalIcon}
													alt=""
													width={48}
													height={48}
												/>
											</div>
											<span className={styles.iconoAppNombre}>
												Portal TalentoAndino
											</span>
										</button>
										<button
											type="button"
											className={`${styles.iconoApp} ${iconoSeleccionado === 'talentoandinoAdministracion' ? styles.iconoAppSeleccionado : ''}`}
											data-app-id="talentoandinoAdministracion"
											aria-label="Administración TalentoAndino"
											onClick={(e) =>
												handleClickIcono(e, 'talentoandinoAdministracion')
											}
										>
											<div
												className={`${styles.iconoAppImagen} ${styles.iconoAppImagenPlana}`}
											>
												<img
													src={talentoAndinoAdministrationIcon}
													alt=""
													width={48}
													height={48}
												/>
											</div>
											<span className={styles.iconoAppNombre}>
												Administración TalentoAndino
											</span>
										</button>
										<button
											type="button"
											className={`${styles.iconoApp} ${iconoSeleccionado === 'talentoandinoVsCode' ? styles.iconoAppSeleccionado : ''}`}
											data-app-id="talentoandinoVsCode"
											onClick={(e) =>
												handleClickIcono(e, 'talentoandinoVsCode')
											}
										>
											<div className={styles.iconoAppImagen}>
												<img
													src="/assets/pictures/vscode-icon.webp"
													alt=""
													width={48}
													height={48}
												/>
											</div>
											<span className={styles.iconoAppNombre}>
												Visual Studio Code
											</span>
										</button>
										<button
											type="button"
											className={`${styles.iconoApp} ${iconoSeleccionado === 'talentoandinoDespliegue' ? styles.iconoAppSeleccionado : ''}`}
											data-app-id="talentoandinoDespliegue"
											aria-label="Despliegue"
											onClick={(e) =>
												handleClickIcono(e, 'talentoandinoDespliegue')
											}
										>
											<div className={styles.iconoAppImagen}>
												<Server size={48} color="#c4d0df" />
											</div>
											<span className={styles.iconoAppNombre}>Despliegue</span>
										</button>
									</>
								) : null}
								{isAndeanLogixCase && isAndeanLogixPc ? (
									<>
										<button
											type="button"
											className={`${styles.iconoApp} ${iconoSeleccionado === 'andeanlogixCorreo' ? styles.iconoAppSeleccionado : ''}`}
											data-app-id="andeanlogixCorreo"
											aria-label="Correo"
											onClick={(e) => handleClickIcono(e, 'andeanlogixCorreo')}
										>
											<div className={styles.iconoAppImagen}>
												<Mail size={48} color="#c4d0df" />
											</div>
											<span className={styles.iconoAppNombre}>Correo</span>
										</button>
										<button
											type="button"
											className={`${styles.iconoApp} ${iconoSeleccionado === 'andeanlogixPortal' ? styles.iconoAppSeleccionado : ''}`}
											data-app-id="andeanlogixPortal"
											aria-label="Portal AndeanLogix"
											onClick={(e) => handleClickIcono(e, 'andeanlogixPortal')}
										>
											<div className={styles.iconoAppImagen}>
												<AndeanLogixIcon size={48} />
											</div>
											<span className={styles.iconoAppNombre}>
												Portal AndeanLogix
											</span>
										</button>
										<button
											type="button"
											className={`${styles.iconoApp} ${iconoSeleccionado === 'andeanlogixAdministracion' ? styles.iconoAppSeleccionado : ''}`}
											data-app-id="andeanlogixAdministracion"
											aria-label="Administración AndeanLogix"
											onClick={(e) =>
												handleClickIcono(e, 'andeanlogixAdministracion')
											}
										>
											<div className={styles.iconoAppImagen}>
												<ClipboardList size={48} color="#c4d0df" />
											</div>
											<span className={styles.iconoAppNombre}>
												Administración AndeanLogix
											</span>
										</button>
										<button
											type="button"
											className={`${styles.iconoApp} ${iconoSeleccionado === 'andeanlogixVsCode' ? styles.iconoAppSeleccionado : ''}`}
											data-app-id="andeanlogixVsCode"
											aria-label="Visual Studio Code"
											onClick={(e) => handleClickIcono(e, 'andeanlogixVsCode')}
										>
											<div className={styles.iconoAppImagen}>
												<img
													src="/assets/pictures/vscode-icon.webp"
													alt=""
													width={48}
													height={48}
												/>
											</div>
											<span className={styles.iconoAppNombre}>
												Visual Studio Code
											</span>
										</button>
										<button
											type="button"
											className={`${styles.iconoApp} ${iconoSeleccionado === 'andeanlogixInspector' ? styles.iconoAppSeleccionado : ''}`}
											data-app-id="andeanlogixInspector"
											aria-label="Comprobaciones AndeanLogix"
											onClick={(e) =>
												handleClickIcono(e, 'andeanlogixInspector')
											}
										>
											<div className={styles.iconoAppImagen}>
												<InspectorIcon size={48} />
											</div>
											<span className={styles.iconoAppNombre}>
												Comprobaciones AndeanLogix
											</span>
										</button>
										<button
											type="button"
											className={`${styles.iconoApp} ${iconoSeleccionado === 'andeanlogixDespliegue' ? styles.iconoAppSeleccionado : ''}`}
											data-app-id="andeanlogixDespliegue"
											aria-label="Despliegue"
											onClick={(e) =>
												handleClickIcono(e, 'andeanlogixDespliegue')
											}
										>
											<div className={styles.iconoAppImagen}>
												<Server size={48} color="#c4d0df" />
											</div>
											<span className={styles.iconoAppNombre}>Despliegue</span>
										</button>
									</>
								) : null}
								{isNubeAndinaCase && isNubePc ? (
									<>
										<button
											type="button"
											className={`${styles.iconoApp} ${iconoSeleccionado === 'nubeandinaCorreo' ? styles.iconoAppSeleccionado : ''}`}
											data-app-id="nubeandinaCorreo"
											aria-label="Correo"
											onClick={(e) => handleClickIcono(e, 'nubeandinaCorreo')}
										>
											<div className={styles.iconoAppImagen}>
												<Mail size={48} color="#c4d0df" />
											</div>
											<span className={styles.iconoAppNombre}>Correo</span>
										</button>
										<button
											type="button"
											className={`${styles.iconoApp} ${iconoSeleccionado === 'nubeandinaPortal' ? styles.iconoAppSeleccionado : ''}`}
											data-app-id="nubeandinaPortal"
											aria-label="NubeAndina"
											onClick={(e) => handleClickIcono(e, 'nubeandinaPortal')}
										>
											<div className={styles.iconoAppImagen}>
												<NubeAndinaIcon size={48} />
											</div>
											<span className={styles.iconoAppNombre}>NubeAndina</span>
										</button>
										<button
											type="button"
											className={`${styles.iconoApp} ${iconoSeleccionado === 'nubeandinaAdministracion' ? styles.iconoAppSeleccionado : ''}`}
											data-app-id="nubeandinaAdministracion"
											aria-label="Administración NubeAndina"
											onClick={(e) =>
												handleClickIcono(e, 'nubeandinaAdministracion')
											}
										>
											<div className={styles.iconoAppImagen}>
												<ClipboardList size={48} color="#c4d0df" />
											</div>
											<span className={styles.iconoAppNombre}>
												Administración NubeAndina
											</span>
										</button>
										<button
											type="button"
											className={`${styles.iconoApp} ${iconoSeleccionado === 'nubeandinaVsCode' ? styles.iconoAppSeleccionado : ''}`}
											data-app-id="nubeandinaVsCode"
											aria-label="Visual Studio Code"
											onClick={(e) => handleClickIcono(e, 'nubeandinaVsCode')}
										>
											<div className={styles.iconoAppImagen}>
												<img
													src="/assets/pictures/vscode-icon.webp"
													alt=""
													width={48}
													height={48}
												/>
											</div>
											<span className={styles.iconoAppNombre}>
												Visual Studio Code
											</span>
										</button>
										<button
											type="button"
											className={`${styles.iconoApp} ${iconoSeleccionado === 'nubeandinaDespliegue' ? styles.iconoAppSeleccionado : ''}`}
											data-app-id="nubeandinaDespliegue"
											aria-label="Despliegue"
											onClick={(e) =>
												handleClickIcono(e, 'nubeandinaDespliegue')
											}
										>
											<div className={styles.iconoAppImagen}>
												<Server size={48} color="#c4d0df" />
											</div>
											<span className={styles.iconoAppNombre}>Despliegue</span>
										</button>
									</>
								) : null}
							</div>

							{ventanasAbiertas.map((id) => {
								const config = ventanasConfig.find((v) => v.id === id)
								if (!config) return null
								const minimizada = ventanasMinimizadas.includes(id)
								return (
									<VentanaOS
										key={id}
										titulo={config.titulo}
										icono={config.icono}
										onClose={() => cerrarVentana(id)}
										onMinimize={() => minimizarVentana(id)}
										onFocus={() => enfocarVentana(id)}
										onSnapZoneChange={setSnapPreviewZone}
										initialPosition={config.posicionInicial}
										initialMaximized
										zIndex={10 + ordenZ.indexOf(id)}
										hidden={minimizada}
										annotationTargetId={
											registry?.annotationMode ? id : undefined
										}
									>
										{config.contenido}
									</VentanaOS>
								)
							})}

							{snapPreviewZone && (
								<div
									className={`${styles.snapPreview} ${
										snapPreviewZone === 'left'
											? styles.snapPreviewLeft
											: snapPreviewZone === 'right'
												? styles.snapPreviewRight
												: styles.snapPreviewTop
									}`}
								/>
							)}
						</div>
						<div
							className={`${styles.barraTareas} ${getTaskbarThemeClass(osCategory)}`}
						>
							{osCategory === 'windows' && (
								<button className={styles.botonInicio} title="Inicio">
									<svg
										width="18"
										height="18"
										viewBox="0 0 18 18"
										fill="currentColor"
										aria-hidden="true"
									>
										<rect x="1" y="1" width="7.5" height="7.5" rx="1" />
										<rect x="9.5" y="1" width="7.5" height="7.5" rx="1" />
										<rect x="1" y="9.5" width="7.5" height="7.5" rx="1" />
										<rect x="9.5" y="9.5" width="7.5" height="7.5" rx="1" />
									</svg>
								</button>
							)}
							<div className={styles.appsTareas}>
								{ventanasAbiertas.map((id) => {
									const config = ventanasConfig.find((v) => v.id === id)
									if (!config) return null
									return (
										<button
											key={id}
											className={`${styles.appTarea} ${!ventanasMinimizadas.includes(id) ? styles.appTareaActiva : ''}`}
											onClick={() => abrirVentana(id)}
											title={config.titulo}
										>
											{config.icono}
										</button>
									)
								})}
							</div>
							<div className={styles.bandejaSistema}>
								<div className={styles.reloj}>
									<span>
										{new Date().toLocaleTimeString([], {
											hour: '2-digit',
											minute: '2-digit',
										})}
									</span>
									<span>
										{new Date().toLocaleDateString([], {
											day: '2-digit',
											month: '2-digit',
											year: 'numeric',
										})}
									</span>
								</div>
							</div>
							{osCategory === 'linux' && (
								<button
									className={styles.botonAppsLinux}
									title="Mostrar aplicaciones"
								>
									<svg
										width="20"
										height="20"
										viewBox="0 0 22 22"
										fill="currentColor"
										aria-hidden="true"
									>
										<circle cx="4" cy="4" r="1.8" />
										<circle cx="11" cy="4" r="1.8" />
										<circle cx="18" cy="4" r="1.8" />
										<circle cx="4" cy="11" r="1.8" />
										<circle cx="11" cy="11" r="1.8" />
										<circle cx="18" cy="11" r="1.8" />
										<circle cx="4" cy="18" r="1.8" />
										<circle cx="11" cy="18" r="1.8" />
										<circle cx="18" cy="18" r="1.8" />
									</svg>
								</button>
							)}
						</div>
					</div>
				</div>
			</DispositivoAppsProvider>
		</OSThemeProvider>
	)

	const desktopContent =
		isAndinaPayCase && isAnalystDevice ? (
			<AndinaPayProvider bridge={andinaBridge}>
				{desktopContentBase}
			</AndinaPayProvider>
		) : (
			desktopContentBase
		)

	if (embedded) return desktopContent
	return <PageTransition>{desktopContent}</PageTransition>
}
export default Dispositivos
