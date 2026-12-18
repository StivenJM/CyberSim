import {
	AL_OPERATION_TARGET,
	type AlAction,
	type AlActor,
	type AlExecution,
	createAndeanLogixState,
	runAndeanLogixExecution,
} from '@cybersim/exercises'
import { useEffect, useMemo, useRef, useState } from 'react'

import ConfirmDialog from '../../../common/components/ConfirmDialog'
import { useOptionalActivityRegistry } from '../../activity-registry/ActivityRegistryProvider'
import {
	AL_HISTORICAL_SHIPMENTS,
	AL_INCIDENT_LOG_CODE,
	AL_OPERATION_PERMISSION_ROWS,
} from '../data/project'
import { AL_ACTOR_LABELS, AL_OPERATION_LABELS } from '../engine'
import { useAndeanLogixCase } from '../hooks/useAndeanLogixCase'
import styles from '../styles/AndeanLogix.module.css'
import type { AlAdministracionView } from '../windowRequests'

const TABS: readonly [AlAdministracionView, string][] = [
	['envios', 'Envíos'],
	['registros', 'Registros'],
]

const DATE_FORMAT = new Intl.DateTimeFormat('es-EC', {
	timeZone: 'America/Guayaquil',
	day: '2-digit',
	month: 'short',
	year: 'numeric',
	hour: '2-digit',
	minute: '2-digit',
	hour12: false,
})

function formatDate(at: string): string {
	const timestamp = Date.parse(at)
	if (!Number.isFinite(timestamp)) return 'Sin fecha'
	return DATE_FORMAT.format(new Date(timestamp))
}

function shortId(): string {
	return `EX-${crypto.randomUUID().slice(0, 8).toUpperCase()}`
}

function statusLabel(status: string): string {
	if (status === 'cancelled') return 'Cancelado'
	if (status === 'pending') return 'Pendiente'
	if (status === 'in_transit') return 'En tránsito'
	return status
}

interface TimelineRecord {
	readonly key: string
	readonly at: string | null
	readonly title: string
	readonly detail: string | null
	readonly shipment: string | null
	readonly actor: string
	readonly technical: string
	readonly order: number
}

function historicalRecords(): TimelineRecord[] {
	return AL_INCIDENT_LOG_CODE.split('\n')
		.filter(Boolean)
		.map((line, index) => {
			const fields = new Map<string, string>()
			const firstSpace = line.indexOf(' ')
			const at = firstSpace > 0 ? line.slice(0, firstSpace) : null
			for (const token of line.slice(firstSpace + 1).split(' ')) {
				const [key, value] = token.split('=')
				if (key && value !== undefined) fields.set(key, value)
			}
			const action = fields.get('action')
			const event = fields.get('event')
			if (action === 'cancel') {
				return {
					key: `historical:${index}`,
					at,
					title: 'Envío cancelado',
					detail:
						fields.get('session') === 'absent'
							? 'No consta una sesión iniciada para esta operación.'
							: null,
					shipment: fields.get('shipment') ?? null,
					actor: 'Sin sesión registrada',
					technical: line,
					order: index,
				}
			}
			if (event === 'login' && fields.get('result') === 'success') {
				return {
					key: `historical:${index}`,
					at,
					title: 'Inicio de sesión registrado',
					detail: null,
					shipment: null,
					actor: 'Cuenta registrada',
					technical: line,
					order: index,
				}
			}
			return {
				key: `historical:${index}`,
				at,
				title: 'Evento registrado',
				detail: null,
				shipment: fields.get('shipment') ?? null,
				actor: 'Sin sesión registrada',
				technical: line,
				order: index,
			}
		})
}

function executionTitle(execution: AlExecution): string {
	const status = execution.outcome.status
	if (status === 401 || status === 403) return 'Acceso denegado'
	if (status === 200) {
		if (execution.action === 'tracking') return 'Seguimiento consultado'
		if (execution.action === 'cancel') return 'Envío cancelado'
		if (execution.action === 'reassign') return 'Ruta de envío actualizada'
		return 'Acceso restablecido'
	}
	if (status === 422) return 'Solicitud rechazada'
	if (status === 409) return 'Operación sin cambios'
	if (status === 503) return 'Servicio no disponible'
	return 'No se pudo realizar la comprobación'
}

function executionRecords(
	executions: readonly AlExecution[],
): TimelineRecord[] {
	const base = historicalRecords().length
	return executions.map((execution, index) => ({
		key: `execution:${execution.id}`,
		at: execution.at,
		title: executionTitle(execution),
		detail:
			execution.action === 'tracking'
				? `Consulta pública de ${execution.target}`
				: AL_OPERATION_LABELS[execution.action],
		shipment: execution.action === 'reset' ? null : execution.target,
		actor: AL_ACTOR_LABELS[execution.actor],
		technical: JSON.stringify(
			{
				id: execution.id,
				at: execution.at,
				action: execution.action,
				status: execution.outcome.status,
				reason: execution.outcome.reason,
				reachedService: execution.outcome.reachedService,
				identityChecked: execution.outcome.identityChecked,
				changedFields: execution.outcome.changedFields,
			},
			null,
			2,
		),
		order: base + index,
	}))
}

export function AndeanLogixAdministracionWindow({
	view,
	onViewChange,
}: {
	readonly view: AlAdministracionView
	readonly onViewChange: (view: AlAdministracionView) => void
}) {
	const snapshot = useAndeanLogixCase()
	const { state, store } = snapshot
	const registry = useOptionalActivityRegistry()
	const [account, setAccount] = useState<AlActor>('dispatcher')
	const [session, setSession] = useState<AlActor | null>(null)
	const [result, setResult] = useState<{
		readonly ok: boolean
		readonly text: string
	} | null>(null)
	const [error, setError] = useState('')
	const [busy, setBusy] = useState(false)
	const [pendingCancel, setPendingCancel] = useState(false)
	const [pendingReset, setPendingReset] = useState(false)
	const [expandedKey, setExpandedKey] = useState<string | null>(null)
	const busyRef = useRef(false)
	const frozen = state.artifactSubmitted || state.reportSubmitted
	const writable = registry ? registry.canWrite : true
	const canAct = writable && !frozen && !registry?.readOnly
	const stopped = state.serviceStatus === 'stopped'

	useEffect(() => {
		const materialId = `al:admin:${view}`
		if (state.materialsSeen.includes(materialId)) return
		void store
			.run({ kind: 'mark_material_seen', materialId })
			.catch(() => undefined)
	}, [state.materialsSeen, store, view])

	const shipments = useMemo(
		() => createAndeanLogixState(state.appliedRevision.config).shipments,
		[state.appliedRevision.config],
	)

	const runOperation = async (
		action: Exclude<AlAction, 'tracking'>,
		origin: 'panel',
	) => {
		if (!session || busyRef.current || !canAct || stopped) return
		busyRef.current = true
		setBusy(true)
		setError('')
		setResult(null)
		try {
			const execution = runAndeanLogixExecution({
				at: new Date().toISOString(),
				id: shortId(),
				origin,
				revision: state.appliedRevision,
				request: {
					action,
					method: 'POST',
					network: 'ops',
					actor: session,
					target: AL_OPERATION_TARGET[action],
					payload:
						action === 'reassign'
							? { route: 'R3' }
							: { reason: 'Operación autorizada' },
				},
				maintenance: false,
				precondition: 'clean',
				expectation: '',
				expectationRecordedAfterRun: false,
			})
			await store.run({ kind: 'record_execution', execution })
			if (execution.outcome.status === 200) {
				if (action === 'reassign') {
					setResult({
						ok: true,
						text: execution.outcome.changedFields.some((field) =>
							field.includes('route'),
						)
							? 'Repartidor actualizado.'
							: 'El envío conservó su estado.',
					})
				} else if (action === 'cancel') {
					setResult({ ok: true, text: 'El envío fue cancelado.' })
				} else {
					setResult({ ok: true, text: 'Acceso restablecido.' })
				}
			} else {
				setError(
					execution.outcome.status === 401 || execution.outcome.status === 403
						? 'El acceso fue denegado.'
						: 'No se pudo completar la operación. Inténtalo de nuevo.',
				)
			}
		} catch {
			setError('No se pudo completar la operación. Inténtalo de nuevo.')
		} finally {
			busyRef.current = false
			setBusy(false)
		}
	}

	const timeline = useMemo(
		() =>
			[...historicalRecords(), ...executionRecords(state.executions)].sort(
				(left, right) => {
					const leftTime = left.at ? Date.parse(left.at) : Number.NaN
					const rightTime = right.at ? Date.parse(right.at) : Number.NaN
					const leftValid = Number.isFinite(leftTime)
					const rightValid = Number.isFinite(rightTime)
					if (!leftValid && !rightValid) return left.order - right.order
					if (!leftValid) return 1
					if (!rightValid) return -1
					if (rightTime !== leftTime) return rightTime - leftTime
					return left.order - right.order
				},
			),
		[state.executions],
	)

	return (
		<div className={styles.admin} data-testid="andeanlogix-administracion">
			<header className={styles.toolHeader}>
				<h1>Administración AndeanLogix</h1>
				<span>Envíos y registros del servicio</span>
			</header>
			<nav className={styles.tabs} aria-label="Vistas de administración">
				{TABS.map(([id, label]) => (
					<button
						key={id}
						type="button"
						className={view === id ? styles.tabActive : styles.tab}
						aria-current={view === id ? 'page' : undefined}
						onClick={() => {
							setError('')
							setResult(null)
							onViewChange(id)
						}}
					>
						{label}
					</button>
				))}
			</nav>

			{view === 'envios' ? (
				<section className={styles.section} aria-label="Envíos">
					<h2>Envíos</h2>
					{stopped ? (
						<p role="status" className={styles.notice}>
							El servicio está detenido. Puedes iniciarlo desde Despliegue.
						</p>
					) : null}
					<div className={styles.loginCard}>
						<label className={styles.field}>
							<span>Cuenta de trabajo</span>
							<select
								value={account}
								onChange={(event) => setAccount(event.target.value as AlActor)}
								disabled={busy}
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
								disabled={busy}
								onClick={() => {
									setSession(account)
									setResult(null)
									setError('')
								}}
							>
								Iniciar sesión
							</button>
							<button
								type="button"
								disabled={busy}
								onClick={() => {
									setSession(null)
									setResult(null)
									setError('')
								}}
							>
								Cerrar sesión
							</button>
						</div>
						<p className={styles.configHint}>
							{session
								? `Sesión iniciada como ${AL_ACTOR_LABELS[session]}.`
								: 'Inicia sesión para gestionar envíos.'}
						</p>
						{session === 'customer' ? (
							<p className={styles.notice}>
								Esta cuenta puede consultar envíos, pero no puede gestionarlos.
							</p>
						) : null}
					</div>

					<div className={styles.tableScroll}>
						<table className={styles.table}>
							<thead>
								<tr>
									<th>Envío</th>
									<th>Estado</th>
									<th>Ruta</th>
									<th>Repartidor</th>
									<th>Acciones</th>
								</tr>
							</thead>
							<tbody>
								{shipments.map((shipment) => (
									<tr key={shipment.id}>
										<td>{shipment.id}</td>
										<td>{statusLabel(shipment.status)}</td>
										<td>{shipment.route}</td>
										<td>{shipment.driver}</td>
										<td>
											{session === 'dispatcher' ? (
												<div className={styles.configActions}>
													{shipment.id === 'SH-302' ? (
														<button
															type="button"
															disabled={busy || !canAct || stopped}
															onClick={() =>
																void runOperation('reassign', 'panel')
															}
														>
															Cambiar ruta
														</button>
													) : null}
													{shipment.id === 'SH-301' ? (
														<button
															type="button"
															disabled={busy || !canAct || stopped}
															onClick={() => setPendingCancel(true)}
														>
															{AL_OPERATION_LABELS.cancel}
														</button>
													) : null}
												</div>
											) : null}
											{session === 'support' && shipment.id === 'SH-301' ? (
												<button
													type="button"
													disabled={busy || !canAct || stopped}
													onClick={() => setPendingReset(true)}
												>
													{AL_OPERATION_LABELS.reset}
												</button>
											) : null}
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
					{result ? (
						<p role="status" className={styles.message}>
							{result.text}
						</p>
					) : null}
					{error ? (
						<p role="alert" className={styles.error}>
							{error}
						</p>
					) : null}

					<details className={styles.configHint}>
						<summary>Permisos de Operaciones</summary>
						<p>
							Iniciar sesión identifica a la persona. El servicio comprueba qué
							operaciones tiene permitidas.
						</p>
						<table className={styles.table}>
							<thead>
								<tr>
									<th>Operación</th>
									<th>Quién puede realizarla</th>
								</tr>
							</thead>
							<tbody>
								{AL_OPERATION_PERMISSION_ROWS.map((row) => (
									<tr key={row.operation}>
										<td>{row.operation}</td>
										<td>{row.role}</td>
									</tr>
								))}
							</tbody>
						</table>
					</details>

					<h3>Envíos del incidente</h3>
					<div className={styles.tableScroll}>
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
									<tr key={shipment.id}>
										<td>{shipment.id}</td>
										<td>{statusLabel(shipment.status)}</td>
										<td>{shipment.route}</td>
										<td>{shipment.driver}</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
				</section>
			) : null}

			{view === 'registros' ? (
				<section
					className={styles.section}
					aria-label="Registros"
					ref={(node) => {
						if (node) node.scrollTop = 0
					}}
				>
					<h2>Registros</h2>
					<div className={styles.logHeader}>
						<span>Fecha y hora</span>
						<span>Qué ocurrió</span>
						<span>Envío</span>
						<span aria-hidden="true" />
					</div>
					<ol className={styles.timelineList}>
						{timeline.map((entry) => (
							<TimelineRow
								key={entry.key}
								entry={entry}
								expanded={expandedKey === entry.key}
								onToggle={() =>
									setExpandedKey((current) =>
										current === entry.key ? null : entry.key,
									)
								}
							/>
						))}
					</ol>
				</section>
			) : null}

			<ConfirmDialog
				open={pendingCancel}
				title="Cancelar envío"
				message="Si cancelas el envío SH-301, su estado cambiará a cancelado. La operación quedará registrada."
				confirmLabel="Aceptar"
				cancelLabel="Cancelar"
				onCancel={() => setPendingCancel(false)}
				onConfirm={() => {
					setPendingCancel(false)
					void runOperation('cancel', 'panel')
				}}
			/>
			<ConfirmDialog
				open={pendingReset}
				title="Restablecer acceso"
				message="Si restableces el acceso del repartidor DR-7, su revisión de credencial aumentará. La operación quedará registrada."
				confirmLabel="Aceptar"
				cancelLabel="Cancelar"
				onCancel={() => setPendingReset(false)}
				onConfirm={() => {
					setPendingReset(false)
					void runOperation('reset', 'panel')
				}}
			/>
		</div>
	)
}

function TimelineRow({
	entry,
	expanded,
	onToggle,
}: {
	readonly entry: TimelineRecord
	readonly expanded: boolean
	readonly onToggle: () => void
}) {
	return (
		<li className={styles.logItem}>
			<div className={styles.logRow}>
				<time className={styles.logDate}>
					{entry.at ? formatDate(entry.at) : 'Sin fecha'}
				</time>
				<div className={styles.logEvent}>
					<strong>{entry.title}</strong>
					{entry.detail ? <span>{entry.detail}</span> : null}
				</div>
				<span>{entry.shipment ?? ''}</span>
				<button type="button" aria-expanded={expanded} onClick={onToggle}>
					Ver detalles
				</button>
			</div>
			{expanded ? (
				<div className={styles.logDetails}>
					<p className={styles.muted}>{entry.actor}</p>
					<details>
						<summary>Datos técnicos</summary>
						<pre>{entry.technical}</pre>
					</details>
				</div>
			) : null}
		</li>
	)
}
