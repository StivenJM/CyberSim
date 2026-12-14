import {
	AL_OPERATION_TARGET,
	AL_SESSIONS,
	type AlActor,
	type AlExecution,
	runAndeanLogixExecution,
} from '@cybersim/exercises'
import { useEffect, useState } from 'react'

import { useEscenario } from '../../../common/contexts'
import { useOptionalActivityRegistry } from '../../activity-registry/ActivityRegistryProvider'
import { useAnnotationTarget } from '../../activity-registry/annotationTarget'
import {
	alLogLineRef,
	alNetworkRef,
	alPolicyRef,
	alSessionRef,
	alShipmentRef,
	alToolRef,
} from '../activity'
import {
	AL_FIXTURE_MAP,
	AL_HISTORICAL_SHIPMENTS,
	AL_NETWORK_TOPOLOGY,
	AL_POLICY_ROWS,
} from '../data/project'
import {
	AL_ACTOR_LABELS,
	AL_NETWORK_LABELS,
	alResultReason,
	alResultTitle,
} from '../engine'
import { useAndeanLogixCase } from '../hooks/useAndeanLogixCase'
import styles from '../styles/AndeanLogix.module.css'
import type { AlPortalView } from '../windowRequests'
import { ExecutionResult } from './ExecutionResult'
import { ServiceConfigEditor } from './ServiceConfigEditor'

const TABS: readonly { readonly id: AlPortalView; readonly label: string }[] = [
	{ id: 'tracking', label: 'Seguimiento público' },
	{ id: 'panel', label: 'Panel interno' },
	{ id: 'expediente', label: 'Expediente' },
	{ id: 'config', label: 'Configuración del servicio' },
]

function shortId(): string {
	return `EX-${crypto.randomUUID().slice(0, 8).toUpperCase()}`
}

function PolicyRow({ row }: { readonly row: (typeof AL_POLICY_ROWS)[number] }) {
	const { escenario } = useEscenario()
	const target = useAnnotationTarget(
		escenario ? [alPolicyRef(escenario, row.action)] : [],
		`Anotación · política ${row.action}`,
	)
	return (
		<tr {...target}>
			<td>{row.action}</td>
			<td>
				<code>{row.request}</code>
			</td>
			<td>
				<code>{row.body}</code>
			</td>
			<td>{row.role}</td>
			<td>{row.effect}</td>
		</tr>
	)
}

function SessionRow({ actor }: { readonly actor: AlActor }) {
	const { escenario } = useEscenario()
	const record = AL_SESSIONS[actor]
	const target = useAnnotationTarget(
		escenario ? [alSessionRef(escenario, actor)] : [],
		`Anotación · sesión ${actor}`,
	)
	return (
		<tr {...target}>
			<td>{AL_ACTOR_LABELS[actor]}</td>
			<td>
				<code>{record.session ?? 'ausente'}</code>
			</td>
			<td>{record.valid ? 'Válida' : 'No válida'}</td>
			<td>{record.role ?? '—'}</td>
			<td>{record.subject ?? '—'}</td>
			<td>{record.expiresAt ?? '—'}</td>
			<td>{record.note}</td>
		</tr>
	)
}

function LogLine({ line }: { readonly line: string }) {
	const { escenario } = useEscenario()
	const target = useAnnotationTarget(
		escenario ? [alLogLineRef(escenario, line)] : [],
		'Anotación · línea del registro',
	)
	return (
		<li {...target}>
			<code>{line}</code>
		</li>
	)
}

function HistoricalShipment({
	shipment,
}: {
	readonly shipment: (typeof AL_HISTORICAL_SHIPMENTS)[number]
}) {
	const { escenario } = useEscenario()
	const target = useAnnotationTarget(
		escenario ? [alShipmentRef(escenario, shipment.id)] : [],
		`Anotación · envío ${shipment.id}`,
	)
	return (
		<tr {...target}>
			<td>{shipment.id}</td>
			<td>{shipment.status}</td>
			<td>{shipment.route}</td>
			<td>{shipment.driver}</td>
		</tr>
	)
}

function NetworkNode({
	node,
}: {
	readonly node: (typeof AL_NETWORK_TOPOLOGY.nodes)[number]
}) {
	const { escenario } = useEscenario()
	const target = useAnnotationTarget(
		escenario ? [alNetworkRef(escenario, node.id, node.label)] : [],
		`Anotación · red ${node.label}`,
	)
	return (
		<li {...target}>
			<strong>{node.label}</strong>
		</li>
	)
}

function NetworkLink({
	link,
}: {
	readonly link: (typeof AL_NETWORK_TOPOLOGY.links)[number]
}) {
	const { escenario } = useEscenario()
	const target = useAnnotationTarget(
		escenario ? [alNetworkRef(escenario, link.id, link.label)] : [],
		`Anotación · enlace ${link.id}`,
	)
	return <li {...target}>{link.label}</li>
}

export function AndeanLogixPortalWindow({
	view,
	onViewChange,
}: {
	readonly view: AlPortalView
	readonly onViewChange: (view: AlPortalView) => void
}) {
	const snapshot = useAndeanLogixCase()
	const { state, work, store } = snapshot
	const { escenario } = useEscenario()
	const registry = useOptionalActivityRegistry()
	const [shipment, setShipment] = useState('SH-301')
	const [trackingId, setTrackingId] = useState<string | null>(null)
	const [panelLogin, setPanelLogin] = useState<AlActor>('dispatcher')
	const [panelActor, setPanelActor] = useState<AlActor | null>(null)
	const [panelResultId, setPanelResultId] = useState<string | null>(null)
	const [error, setError] = useState('')
	const frozen = state.artifactSubmitted || state.reportSubmitted

	useEffect(() => {
		if (view !== 'expediente' || !escenario || !registry) return
		void registry.record(
			'material.shown',
			[alToolRef(escenario, 'portal', 'Portal AndeanLogix · Expediente')],
			{ materialId: 'expediente', revision: 'v1' },
		)
	}, [view, escenario, registry])

	const trackingExecution: AlExecution | undefined = state.executions.find(
		(entry) => entry.id === trackingId,
	)
	const panelExecution: AlExecution | undefined = state.executions.find(
		(entry) => entry.id === panelResultId,
	)

	const runTracking = async () => {
		setError('')
		try {
			const execution = runAndeanLogixExecution({
				at: new Date().toISOString(),
				id: shortId(),
				origin: 'student',
				revision: state.appliedRevision,
				request: {
					action: 'tracking',
					method: 'GET',
					network: 'public',
					actor: 'anonymous',
					target: shipment,
				},
				maintenance: false,
				precondition: 'clean',
				expectation: '',
				expectationRecordedAfterRun: false,
			})
			await store.run({ kind: 'record_execution', execution })
			setTrackingId(execution.id)
		} catch (cause) {
			setError(
				cause instanceof Error
					? cause.message
					: 'No se pudo ejecutar la consulta.',
			)
		}
	}

	const runPanel = async (action: 'cancel' | 'reassign' | 'reset') => {
		if (!panelActor) return
		setError('')
		try {
			const execution = runAndeanLogixExecution({
				at: new Date().toISOString(),
				id: shortId(),
				origin: 'panel',
				revision: state.appliedRevision,
				request: {
					action,
					method: 'POST',
					network: 'ops',
					actor: panelActor,
					target: AL_OPERATION_TARGET[action],
					payload:
						action === 'reassign'
							? { route: 'R3' }
							: { reason: 'Prueba autorizada' },
				},
				maintenance: false,
				precondition: 'clean',
				expectation: '',
				expectationRecordedAfterRun: false,
			})
			await store.run({ kind: 'record_execution', execution })
			setPanelResultId(execution.id)
		} catch (cause) {
			setError(
				cause instanceof Error
					? cause.message
					: 'No se pudo ejecutar la acción del panel.',
			)
		}
	}

	return (
		<div className={styles.portal} data-testid="andeanlogix-portal">
			<header className={styles.toolHeader}>
				<strong>Portal AndeanLogix</strong>
				<span>andeanlogix.lab.invalid · laboratorio</span>
			</header>
			<nav className={styles.tabs} aria-label="Secciones del portal">
				{TABS.map((tab) => (
					<button
						key={tab.id}
						type="button"
						className={tab.id === view ? styles.tabActive : styles.tab}
						aria-current={tab.id === view ? 'page' : undefined}
						onClick={() => onViewChange(tab.id)}
					>
						{tab.label}
					</button>
				))}
			</nav>

			{view === 'tracking' ? (
				<section className={styles.section} aria-label="Seguimiento público">
					<h2>Seguimiento público · puerto 8080</h2>
					<p className={styles.configHint}>
						La consulta usa una copia independiente de los datos y no muestra
						información administrativa.
					</p>
					<div className={styles.fieldRow}>
						<label className={styles.field}>
							<span>Envío</span>
							<select
								value={shipment}
								onChange={(event) => setShipment(event.target.value)}
							>
								<option value="SH-301">SH-301</option>
							</select>
						</label>
						<button
							type="button"
							className={styles.primary}
							onClick={() => void runTracking()}
							disabled={frozen}
						>
							Consultar seguimiento
						</button>
					</div>
					{trackingExecution ? (
						<>
							<p className={styles.requestLine}>
								{AL_NETWORK_LABELS[trackingExecution.network]} ·{' '}
								{alResultTitle(trackingExecution)} ·{' '}
								{alResultReason(trackingExecution)}
							</p>
							<ExecutionResult
								execution={trackingExecution}
								appliedRevisionId={state.appliedRevision.id}
								label="seguimiento"
							/>
						</>
					) : null}
				</section>
			) : null}

			{view === 'panel' ? (
				<section className={styles.section} aria-label="Panel interno">
					<h2>Panel interno · puerto 9090</h2>
					<div className={styles.loginCard}>
						<label className={styles.field}>
							<span>Cuenta de prueba</span>
							<select
								value={panelLogin}
								onChange={(event) =>
									setPanelLogin(event.target.value as AlActor)
								}
							>
								<option value="customer">Cliente</option>
								<option value="dispatcher">Operaciones</option>
								<option value="support">Soporte</option>
							</select>
						</label>
						<div className={styles.configActions}>
							<button
								type="button"
								className={styles.primary}
								onClick={() => setPanelActor(panelLogin)}
							>
								Iniciar sesión
							</button>
							<button
								type="button"
								onClick={() => {
									setPanelActor(null)
									setPanelResultId(null)
								}}
							>
								Cerrar sesión
							</button>
						</div>
						<p className={styles.configHint}>
							{panelActor
								? `Sesión de laboratorio: ${AL_ACTOR_LABELS[panelActor]}. Rol registrado: ${AL_SESSIONS[panelActor].role ?? '—'}.`
								: 'Sin sesión de panel. La pantalla de acceso no demuestra por sí sola que las rutas estén protegidas.'}
						</p>
					</div>
					<div className={styles.panelActions}>
						{panelActor === 'dispatcher' ? (
							<>
								<button
									type="button"
									onClick={() => void runPanel('cancel')}
									disabled={frozen}
								>
									Cancelar envío SH-301
								</button>
								<button
									type="button"
									onClick={() => void runPanel('reassign')}
									disabled={frozen}
								>
									Reasignar ruta de SH-302
								</button>
							</>
						) : null}
						{panelActor === 'support' ? (
							<button
								type="button"
								onClick={() => void runPanel('reset')}
								disabled={frozen}
							>
								Restablecer credencial de DR-7
							</button>
						) : null}
						{panelActor === 'customer' ? (
							<p className={styles.notice}>
								El rol Cliente no tiene controles administrativos en este panel.
							</p>
						) : null}
						{!panelActor ? (
							<p className={styles.notice}>
								Inicia una sesión de laboratorio para ver los controles que la
								interfaz muestra para ese rol.
							</p>
						) : null}
					</div>
					<p className={styles.configHint}>
						Cada ejecución usa una copia independiente de los datos. Los
						resultados anteriores no modifican la siguiente prueba.
					</p>
					{panelExecution ? (
						<ExecutionResult
							execution={panelExecution}
							appliedRevisionId={state.appliedRevision.id}
							label="panel"
						/>
					) : null}
				</section>
			) : null}

			{view === 'expediente' ? (
				<section className={styles.section} aria-label="Expediente">
					<h2>Expediente</h2>
					<h3>Política de roles</h3>
					<div className={styles.tableScroll}>
						<table className={styles.table}>
							<thead>
								<tr>
									<th>Función</th>
									<th>Método y destino</th>
									<th>Cuerpo válido</th>
									<th>Cuenta autorizada</th>
									<th>Efecto autorizado</th>
								</tr>
							</thead>
							<tbody>
								{AL_POLICY_ROWS.map((row) => (
									<PolicyRow key={row.action} row={row} />
								))}
							</tbody>
						</table>
					</div>
					<h3>Identidades y sesiones</h3>
					<div className={styles.tableScroll}>
						<table className={styles.table}>
							<thead>
								<tr>
									<th>Actor</th>
									<th>Sesión</th>
									<th>Vigencia</th>
									<th>Rol registrado</th>
									<th>Sujeto</th>
									<th>Caduca</th>
									<th>Observación</th>
								</tr>
							</thead>
							<tbody>
								{(Object.keys(AL_SESSIONS) as AlActor[]).map((actor) => (
									<SessionRow key={actor} actor={actor} />
								))}
							</tbody>
						</table>
					</div>
					<p className={styles.configHint}>
						Los identificadores son datos públicos del laboratorio. El rol solo
						tiene autoridad cuando procede del registro de una sesión válida. El
						reloj de seguridad fijo es 2026-03-02T09:00:00Z.
					</p>
					<h3>Registros del incidente</h3>
					<ul className={styles.logList}>
						<LogLine line="2026-03-02T08:10:00Z request=h1 network=public method=POST action=cancel shipment=SH-299 session=absent response=200 state=cancelled" />
						<LogLine line="2026-03-02T08:11:00Z request=h2 network=public method=POST action=cancel shipment=SH-300 session=absent response=200 state=cancelled" />
						<LogLine line="2026-03-02T08:12:00Z request=h3 network=ops event=login subject=d1 result=success" />
					</ul>
					<p className={styles.configHint}>
						Horas locales de Ecuador (UTC−5): 03:10, 03:11 y 03:12. Las líneas
						ISO anteriores están en UTC.
					</p>
					<h3>Envíos históricos</h3>
					<table className={styles.table}>
						<thead>
							<tr>
								<th>Envío</th>
								<th>Estado</th>
								<th>Ruta</th>
								<th>Repartidor</th>
							</tr>
						</thead>
						<tbody>
							{AL_HISTORICAL_SHIPMENTS.map((shipment) => (
								<HistoricalShipment key={shipment.id} shipment={shipment} />
							))}
						</tbody>
					</table>
					<h3>Instrucciones de operación del laboratorio</h3>
					<p>
						El seguimiento público usa el puerto 8080. El panel administrativo
						usa el puerto 9090. La red de procedencia se elige en el Inspector.
						Las pruebas usan copias independientes de los datos.
					</p>
					<h3>Topología lógica</h3>
					<ul className={styles.networkList}>
						{AL_NETWORK_TOPOLOGY.nodes.map((node) => (
							<NetworkNode key={node.id} node={node} />
						))}
					</ul>
					<ul className={styles.networkLinks}>
						{AL_NETWORK_TOPOLOGY.links.map((link) => (
							<NetworkLink key={link.id} link={link} />
						))}
					</ul>
					<h3>Equivalencias de fixtures</h3>
					<table className={styles.table}>
						<thead>
							<tr>
								<th>Fixture canónico</th>
								<th>Vista del proyecto</th>
								<th>Contenido</th>
							</tr>
						</thead>
						<tbody>
							{AL_FIXTURE_MAP.map(([fixture, path, purpose]) => (
								<tr key={fixture}>
									<td>
										<code>{fixture}</code>
									</td>
									<td>
										<code>{path}</code>
									</td>
									<td>{purpose}</td>
								</tr>
							))}
						</tbody>
					</table>
				</section>
			) : null}

			{view === 'config' ? (
				<section
					className={styles.section}
					aria-label="Configuración del servicio"
				>
					<ServiceConfigEditor
						beforeDiagnosis={state.sealedDiagnosis === null}
					/>
				</section>
			) : null}

			{error ? (
				<p role="alert" className={styles.error}>
					{error}
				</p>
			) : null}
			{work.keepInitialRevision ? (
				<p className={styles.notice}>Entrego el estado inicial sin cambios.</p>
			) : null}
		</div>
	)
}
