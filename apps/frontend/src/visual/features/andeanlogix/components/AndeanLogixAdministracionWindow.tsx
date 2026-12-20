import {
	AL_OPERATION_TARGET,
	type AlAction,
	type AlActor,
	createAndeanLogixState,
	runAndeanLogixExecution,
} from '@cybersim/exercises'
import { useEffect, useMemo, useRef, useState } from 'react'

import ConfirmDialog from '../../../common/components/ConfirmDialog'
import { useOptionalActivityRegistry } from '../../activity-registry/ActivityRegistryProvider'
import { AL_OPERATION_PERMISSION_ROWS } from '../data/project'
import { AL_ACTOR_LABELS, AL_OPERATION_LABELS } from '../engine'
import { useAndeanLogixCase } from '../hooks/useAndeanLogixCase'
import styles from '../styles/AndeanLogix.module.css'
import type { AlAdministracionView } from '../windowRequests'

type AdminAccount = Extract<AlActor, 'dispatcher' | 'support'>

function shortId(): string {
	return `EX-${crypto.randomUUID().slice(0, 8).toUpperCase()}`
}

function statusLabel(status: string): string {
	if (status === 'cancelled') return 'Cancelado'
	if (status === 'pending') return 'Pendiente'
	if (status === 'in_transit') return 'En tránsito'
	return status
}

export function AndeanLogixAdministracionWindow(
	props: {
		readonly view?: AlAdministracionView
		readonly onViewChange?: (view: AlAdministracionView) => void
	} = {},
) {
	void props
	const snapshot = useAndeanLogixCase()
	const { state, store } = snapshot
	const registry = useOptionalActivityRegistry()
	const [session, setSession] = useState<AdminAccount | null>(null)
	const [result, setResult] = useState<{
		readonly ok: boolean
		readonly text: string
	} | null>(null)
	const [error, setError] = useState('')
	const [busy, setBusy] = useState(false)
	const [pendingCancel, setPendingCancel] = useState(false)
	const [pendingReset, setPendingReset] = useState(false)
	const busyRef = useRef(false)
	const sessionEpochRef = useRef(0)
	const attemptKey = snapshot.persistence
		? `${snapshot.persistence.activityAttemptId ?? ''}:${snapshot.persistence.attemptId ?? ''}`
		: 'local'
	const attemptRef = useRef(attemptKey)
	const frozen = state.artifactSubmitted || state.reportSubmitted
	const writable = registry ? registry.canWrite : true
	const canAct = writable && !frozen && !registry?.readOnly
	const stopped = state.serviceStatus === 'stopped'

	useEffect(() => {
		if (attemptRef.current === attemptKey) return
		attemptRef.current = attemptKey
		sessionEpochRef.current += 1
		setSession(null)
		setResult(null)
		setError('')
		setPendingCancel(false)
		setPendingReset(false)
		busyRef.current = false
		setBusy(false)
	}, [attemptKey])

	useEffect(() => {
		if (!session) return
		const materialId = 'al:admin:envios'
		if (state.materialsSeen.includes(materialId)) return
		void store
			.run({ kind: 'mark_material_seen', materialId })
			.catch(() => undefined)
	}, [session, state.materialsSeen, store])

	const shipments = useMemo(
		() => createAndeanLogixState(state.appliedRevision.config).shipments,
		[state.appliedRevision.config],
	)

	const clearTransientPanelState = () => {
		setResult(null)
		setError('')
		setPendingCancel(false)
		setPendingReset(false)
	}

	const login = (account: AdminAccount) => {
		sessionEpochRef.current += 1
		clearTransientPanelState()
		setSession(account)
	}

	const logout = () => {
		sessionEpochRef.current += 1
		clearTransientPanelState()
		setSession(null)
		busyRef.current = false
		setBusy(false)
	}

	const runOperation = async (action: Exclude<AlAction, 'tracking'>) => {
		const actor = session
		if (!actor || busyRef.current || !canAct || stopped) return
		const epoch = sessionEpochRef.current
		busyRef.current = true
		setBusy(true)
		setError('')
		setResult(null)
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
					actor,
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
			if (epoch !== sessionEpochRef.current) return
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
			if (epoch === sessionEpochRef.current)
				setError('No se pudo completar la operación. Inténtalo de nuevo.')
		} finally {
			if (epoch === sessionEpochRef.current) {
				busyRef.current = false
				setBusy(false)
			}
		}
	}

	if (!session) {
		return (
			<div className={styles.admin} data-testid="andeanlogix-administracion">
				<div className={styles.accessScreen}>
					<div className={styles.accessCard}>
						<h1>Administración AndeanLogix</h1>
						<p>Inicia sesión con tu cuenta de trabajo para gestionar envíos.</p>
						<button
							type="button"
							className={styles.primary}
							onClick={() => login('dispatcher')}
						>
							Entrar con mi cuenta de trabajo
						</button>
						<button type="button" onClick={() => login('support')}>
							Entrar con cuenta de Soporte
						</button>
					</div>
				</div>
			</div>
		)
	}

	return (
		<div className={styles.admin} data-testid="andeanlogix-administracion">
			<header className={styles.toolHeader}>
				<h1>Administración AndeanLogix</h1>
				<div className={styles.accountBox}>
					<span>Sesión iniciada como {AL_ACTOR_LABELS[session]}.</span>
					<button type="button" onClick={logout}>
						Cerrar sesión
					</button>
				</div>
			</header>

			<section className={styles.section} aria-label="Envíos">
				<h2>Envíos</h2>
				{stopped ? (
					<p role="status" className={styles.notice}>
						El servicio está detenido. Puedes iniciarlo desde Despliegue.
					</p>
				) : null}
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
														onClick={() => void runOperation('reassign')}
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
					<summary>Política de acceso</summary>
					<p>Lo que la empresa espera de cada cuenta.</p>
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
			</section>

			<ConfirmDialog
				open={pendingCancel}
				title="Cancelar envío"
				message="Si cancelas el envío SH-301, su estado cambiará a cancelado. La operación quedará registrada."
				confirmLabel="Aceptar"
				cancelLabel="Cancelar"
				onCancel={() => setPendingCancel(false)}
				onConfirm={() => {
					setPendingCancel(false)
					void runOperation('cancel')
				}}
			/>
			<ConfirmDialog
				open={pendingReset}
				title="Restablecer acceso"
				message={`Si restableces el acceso del repartidor ${AL_OPERATION_TARGET.reset}, su revisión de credencial aumentará. La operación quedará registrada.`}
				confirmLabel="Aceptar"
				cancelLabel="Cancelar"
				onCancel={() => setPendingReset(false)}
				onConfirm={() => {
					setPendingReset(false)
					void runOperation('reset')
				}}
			/>
		</div>
	)
}
