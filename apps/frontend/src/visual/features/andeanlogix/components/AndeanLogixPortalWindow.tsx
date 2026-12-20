import {
	type AlExecution,
	createAndeanLogixState,
	runAndeanLogixExecution,
} from '@cybersim/exercises'
import { useState } from 'react'

import { useOptionalActivityRegistry } from '../../activity-registry/ActivityRegistryProvider'
import { AL_HISTORICAL_SHIPMENTS } from '../data/project'
import { useAndeanLogixCase } from '../hooks/useAndeanLogixCase'
import styles from '../styles/AndeanLogix.module.css'

function shortId(): string {
	return `EX-${crypto.randomUUID().slice(0, 8).toUpperCase()}`
}

function trackingStatusLabel(reason: string): string {
	const value = reason.startsWith('tracking:')
		? reason.slice('tracking:'.length)
		: ''
	if (value === 'in_transit') return 'En tránsito'
	if (value === 'pending') return 'Pendiente'
	if (value === 'cancelled') return 'Cancelado'
	return 'Sin estado confirmado'
}

export function AndeanLogixPortalWindow() {
	const { state, store } = useAndeanLogixCase()
	const registry = useOptionalActivityRegistry()
	const [shipment, setShipment] = useState('SH-301')
	const [trackingId, setTrackingId] = useState<string | null>(null)
	const [error, setError] = useState('')
	const [busy, setBusy] = useState(false)
	const frozen = state.artifactSubmitted || state.reportSubmitted
	const stopped = state.serviceStatus === 'stopped'
	const trackingExecution: AlExecution | undefined = state.executions.find(
		(entry) => entry.id === trackingId,
	)

	const runTracking = async () => {
		if (busy || frozen || stopped) return
		setError('')
		const number = shipment.trim()
		const knownNumbers = new Set([
			...createAndeanLogixState(state.appliedRevision.config).shipments.map(
				(entry) => entry.id,
			),
			...AL_HISTORICAL_SHIPMENTS.map((entry) => entry.id),
		])
		if (!knownNumbers.has(number)) {
			setTrackingId(null)
			setError(
				'No encontramos ese envío. Revisa el número e inténtalo de nuevo.',
			)
			return
		}
		setBusy(true)
		try {
			const execution = runAndeanLogixExecution({
				at: new Date().toISOString(),
				id: shortId(),
				origin: 'panel',
				revision: state.appliedRevision,
				request: {
					action: 'tracking',
					method: 'GET',
					network: 'public',
					actor: 'anonymous',
					target: number,
				},
				maintenance: false,
				precondition: 'clean',
				expectation: '',
				expectationRecordedAfterRun: false,
			})
			await store.run({ kind: 'record_execution', execution })
			setTrackingId(execution.id)
			if (registry) {
				void registry.record('material.shown', [], {
					materialId: `tracking:${execution.id}`,
					revision: state.appliedRevision.id,
				})
			}
		} catch {
			setError('No pudimos consultar el envío. Inténtalo de nuevo.')
		} finally {
			setBusy(false)
		}
	}

	const trackingOk =
		trackingExecution?.outcome.status === 200 &&
		trackingExecution.outcome.reason.startsWith('tracking:')

	return (
		<div className={styles.portal} data-testid="andeanlogix-portal">
			<header className={styles.toolHeader}>
				<strong>Portal AndeanLogix</strong>
			</header>
			<section className={styles.section} aria-label="Seguimiento de envíos">
				<h2>Seguimiento de envíos</h2>
				<p className={styles.configHint}>Consulta el estado de tu envío.</p>
				{stopped ? (
					<p role="status" className={styles.notice}>
						El servicio está detenido. Puedes iniciarlo desde Despliegue.
					</p>
				) : null}
				<div className={styles.fieldRow}>
					<label className={styles.field}>
						<span>Número de envío</span>
						<input
							value={shipment}
							onChange={(event) => setShipment(event.target.value)}
							placeholder="SH-301"
							disabled={frozen || busy}
						/>
					</label>
					<button
						type="button"
						className={styles.primary}
						onClick={() => void runTracking()}
						disabled={frozen || busy || stopped}
					>
						Consultar seguimiento
					</button>
				</div>
				{trackingExecution && trackingOk ? (
					<dl
						className={styles.resultFacts}
						aria-label="Resultado del seguimiento"
					>
						<dt>Número de envío</dt>
						<dd>{shipment.trim()}</dd>
						<dt>Estado del envío</dt>
						<dd>{trackingStatusLabel(trackingExecution.outcome.reason)}</dd>
					</dl>
				) : null}
				{trackingExecution &&
				trackingExecution.outcome.reason === 'technical_error' ? (
					<p role="alert" className={styles.error}>
						No pudimos consultar el envío. Inténtalo de nuevo.
					</p>
				) : null}
				{error ? (
					<p role="alert" className={styles.error}>
						{error}
					</p>
				) : null}
			</section>
		</div>
	)
}
