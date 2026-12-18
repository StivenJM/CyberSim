import {
	AL_OPERATION_METHOD,
	AL_OPERATION_TARGET,
	type AlExecution,
	runAndeanLogixExecution,
} from '@cybersim/exercises'
import { useMemo, useState } from 'react'

import { useOptionalActivityRegistry } from '../../activity-registry/ActivityRegistryProvider'
import { AL_OPERATION_LABELS, alIsRestrictionCheck } from '../engine'
import { useAndeanLogixCase } from '../hooks/useAndeanLogixCase'
import styles from '../styles/AndeanLogix.module.css'
import { ExecutionResult } from './ExecutionResult'

type CheckKind = 'tracking' | 'authorized' | 'restriction'

const CHECK_OPTIONS: readonly {
	readonly id: CheckKind
	readonly label: string
	readonly description: string
}[] = [
	{
		id: 'tracking',
		label: 'Seguimiento de un envío',
		description: 'Consulta el seguimiento público de un envío de ejemplo.',
	},
	{
		id: 'authorized',
		label: 'Operación autorizada',
		description:
			'Comprueba una operación legítima con la cuenta de Operaciones.',
	},
	{
		id: 'restriction',
		label: 'Restricción de una cuenta',
		description:
			'Evalúa si el control deniega una operación administrativa a una cuenta sin permiso.',
	},
]

function shortId(): string {
	return `EX-${crypto.randomUUID().slice(0, 8).toUpperCase()}`
}

function resultTitle(execution: AlExecution): string {
	if (execution.outcome.reason === 'technical_error') {
		return 'No se pudo realizar la comprobación.'
	}
	if (execution.outcome.status === 401 || execution.outcome.status === 403) {
		return 'El acceso fue denegado.'
	}
	if (alIsRestrictionCheck(execution)) {
		return execution.outcome.reachedService
			? 'El acceso no fue denegado.'
			: 'No se pudo realizar la comprobación.'
	}
	if (execution.outcome.status === 200) {
		return execution.action === 'tracking'
			? 'Seguimiento disponible.'
			: 'La operación autorizada se completó.'
	}
	return 'No se pudo realizar la comprobación.'
}

export function AndeanLogixInspectorWindow() {
	const snapshot = useAndeanLogixCase()
	const { state, store } = snapshot
	const registry = useOptionalActivityRegistry()
	const [checkKind, setCheckKind] = useState<CheckKind>('tracking')
	const [selectedId, setSelectedId] = useState<string | null>(null)
	const [error, setError] = useState('')
	const [busy, setBusy] = useState(false)
	const frozen = state.artifactSubmitted || state.reportSubmitted
	const stopped = state.serviceStatus === 'stopped'
	const checks = useMemo(
		() =>
			state.executions
				.filter((entry) => entry.origin === 'student')
				.slice()
				.reverse(),
		[state.executions],
	)
	const selectedExecution = useMemo(() => {
		if (selectedId) {
			return checks.find((entry) => entry.id === selectedId)
		}
		return checks[0]
	}, [checks, selectedId])

	const run = async () => {
		if (busy || frozen || stopped) return
		setBusy(true)
		setError('')
		try {
			const request =
				checkKind === 'tracking'
					? {
							action: 'tracking' as const,
							method: AL_OPERATION_METHOD.tracking,
							network: 'public' as const,
							actor: 'anonymous' as const,
							target: AL_OPERATION_TARGET.tracking,
						}
					: checkKind === 'authorized'
						? {
								action: 'reassign' as const,
								method: AL_OPERATION_METHOD.reassign,
								network: 'ops' as const,
								actor: 'dispatcher' as const,
								target: AL_OPERATION_TARGET.reassign,
								payload: { route: 'R3' },
							}
						: {
								action: 'reassign' as const,
								method: AL_OPERATION_METHOD.reassign,
								network: 'ops' as const,
								actor: 'customer' as const,
								target: AL_OPERATION_TARGET.reassign,
								payload: { route: 'R2' },
							}
			const execution = runAndeanLogixExecution({
				at: new Date().toISOString(),
				id: shortId(),
				origin: 'student',
				revision: state.appliedRevision,
				request,
				maintenance: false,
				precondition: 'clean',
				expectation: '',
				expectationRecordedAfterRun: false,
			})
			await store.run({ kind: 'record_execution', execution })
			setSelectedId(execution.id)
			if (registry) {
				void registry.record('test.executed', [], {
					testId: `andeanlogix:${checkKind}`,
					source: 'student',
					outcome:
						execution.outcome.reason === 'technical_error'
							? 'technical-error'
							: execution.outcome.status === 200
								? 'success'
								: 'failure',
					expectedRevision: execution.revisionNumber,
				})
			}
		} catch {
			setError('No se pudo realizar la comprobación. Inténtalo de nuevo.')
		} finally {
			setBusy(false)
		}
	}

	const currentOption =
		CHECK_OPTIONS.find((entry) => entry.id === checkKind) ?? CHECK_OPTIONS[0]
	const restriction = checkKind === 'restriction'

	return (
		<div className={styles.inspector} data-testid="andeanlogix-inspector">
			<header className={styles.toolHeader}>
				<strong>Comprobaciones AndeanLogix</strong>
				<span>Consulta el resultado de una comprobación del servicio.</span>
			</header>
			<div className={styles.inspectorLayout}>
				<section className={styles.builder} aria-label="Comprobación">
					<h2>Comprobación</h2>
					<label className={styles.field}>
						<span>Qué quieres comprobar</span>
						<select
							value={checkKind}
							onChange={(event) => {
								setCheckKind(event.target.value as CheckKind)
								setError('')
							}}
							disabled={frozen || busy}
						>
							{CHECK_OPTIONS.map((option) => (
								<option key={option.id} value={option.id}>
									{option.label}
								</option>
							))}
						</select>
					</label>
					<p className={styles.configHint}>{currentOption.description}</p>
					{stopped ? (
						<p role="status" className={styles.notice}>
							El servicio está detenido. Puedes iniciarlo desde Despliegue.
						</p>
					) : null}
					<div className={styles.configActions}>
						<button
							type="button"
							className={styles.primary}
							onClick={() => void run()}
							disabled={busy || frozen || stopped}
						>
							{busy ? 'Comprobando…' : 'Comprobar'}
						</button>
					</div>
					{error ? (
						<p role="alert" className={styles.error}>
							{error}
						</p>
					) : null}
				</section>

				<section
					className={styles.resultPane}
					aria-label="Resultado de la comprobación"
				>
					<h2>Resultado</h2>
					{selectedExecution ? (
						<ExecutionResult
							execution={selectedExecution}
							appliedRevisionId={state.appliedRevision.id}
							label={restriction ? 'restricción' : 'resultado'}
						/>
					) : (
						<p className={styles.notice}>
							Todavía no has hecho comprobaciones.
						</p>
					)}
				</section>
			</div>

			{checks.length > 0 ? (
				<section
					className={styles.history}
					aria-label="Historial de comprobaciones"
				>
					<header className={styles.historyHeader}>
						<h2>Historial</h2>
					</header>
					<ul className={styles.historyList}>
						{checks.map((execution) => (
							<li key={execution.id}>
								<button
									type="button"
									className={
										selectedExecution?.id === execution.id
											? styles.historyActive
											: styles.historyItem
									}
									onClick={() => setSelectedId(execution.id)}
								>
									<span>
										{alIsRestrictionCheck(execution)
											? 'Restricción de una cuenta'
											: AL_OPERATION_LABELS[execution.action]}
									</span>
									<span>{resultTitle(execution)}</span>
									<span>{new Date(execution.at).toLocaleString('es-EC')}</span>
									<span>Ver resultado</span>
								</button>
							</li>
						))}
					</ul>
				</section>
			) : null}
		</div>
	)
}
