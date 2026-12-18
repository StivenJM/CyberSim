import type { AlExecution } from '@cybersim/exercises'

import { useEscenario } from '../../../common/contexts'
import { useAnnotationTarget } from '../../activity-registry/annotationTarget'
import { alBusinessDiffRef, alExecutionRef, alResultRef } from '../activity'
import { AL_OPERATION_LABELS, alIsRestrictionCheck } from '../engine'
import styles from '../styles/AndeanLogix.module.css'

function businessJson(value: AlExecution['outcome']['before']): string {
	return JSON.stringify(value, null, 2)
}

function resultHeadline(execution: AlExecution): string {
	if (execution.outcome.reason === 'technical_error') {
		return 'No se pudo realizar la comprobación.'
	}
	const status = execution.outcome.status
	if (status === 401 || status === 403) return 'El acceso fue denegado.'
	if (alIsRestrictionCheck(execution)) {
		return execution.outcome.reachedService
			? 'El acceso no fue denegado.'
			: 'No se pudo realizar la comprobación.'
	}
	if (status === 200) {
		if (execution.action === 'tracking') return 'Seguimiento disponible.'
		return 'La operación autorizada se completó.'
	}
	return 'No se pudo realizar la comprobación.'
}

function shipmentChanges(execution: AlExecution) {
	const before = execution.outcome.before.shipments
	const after = execution.outcome.after.shipments
	const changes: {
		readonly id: string
		readonly before: string
		readonly after: string
		readonly kind: string
	}[] = []
	for (const shipment of before) {
		const next = after.find((entry) => entry.id === shipment.id)
		if (!next) continue
		if (next.route !== shipment.route) {
			changes.push({
				id: shipment.id,
				before: shipment.route,
				after: next.route,
				kind: 'route',
			})
		}
		if (next.status !== shipment.status) {
			changes.push({
				id: shipment.id,
				before: shipment.status,
				after: next.status,
				kind: 'status',
			})
		}
		if (next.driver !== shipment.driver) {
			changes.push({
				id: shipment.id,
				before: shipment.driver,
				after: next.driver,
				kind: 'driver',
			})
		}
	}
	for (const driver of execution.outcome.before.drivers) {
		const next = execution.outcome.after.drivers.find(
			(entry) => entry.id === driver.id,
		)
		if (next && next.credentialRevision !== driver.credentialRevision) {
			changes.push({
				id: driver.id,
				before: String(driver.credentialRevision),
				after: String(next.credentialRevision),
				kind: 'credential',
			})
		}
	}
	return changes
}

const CHANGE_LABELS: Record<
	string,
	{ readonly before: string; readonly after: string }
> = {
	route: { before: 'Ruta anterior', after: 'Ruta asignada' },
	status: { before: 'Estado anterior', after: 'Estado nuevo' },
	driver: { before: 'Repartidor anterior', after: 'Repartidor asignado' },
	credential: { before: 'Revisión anterior', after: 'Revisión nueva' },
}

export function ExecutionResult({
	execution,
	appliedRevisionId,
	label = 'resultado',
}: {
	readonly execution: AlExecution
	readonly appliedRevisionId: string
	readonly label?: string
}) {
	const { escenario } = useEscenario()
	const executionTarget = useAnnotationTarget(
		escenario
			? [
					alExecutionRef(
						escenario,
						execution.id,
						`Comprobación ${execution.id}`,
					),
				]
			: [],
		`Anotación · comprobación ${execution.id}`,
	)
	const resultTarget = useAnnotationTarget(
		escenario
			? [alResultRef(escenario, execution.id, `Resultado ${execution.id}`)]
			: [],
		`Anotación · resultado ${execution.id}`,
	)
	const diffTarget = useAnnotationTarget(
		escenario ? [alBusinessDiffRef(escenario, execution.id)] : [],
		`Anotación · diferencia ${execution.id}`,
	)
	const stale = execution.revisionId !== appliedRevisionId
	const changes = shipmentChanges(execution)
	const restriction = alIsRestrictionCheck(execution)
	const checked = execution.outcome.reason !== 'technical_error'

	return (
		<article className={styles.resultCard} aria-label={`Resultado ${label}`}>
			{stale ? (
				<p className={styles.resultOtherRevision}>
					Esta comprobación se hizo antes de los últimos cambios.
				</p>
			) : null}
			<header className={styles.resultHeader} {...executionTarget}>
				<strong>{resultHeadline(execution)}</strong>
				<span>
					{restriction
						? `Restricción de una cuenta · ${execution.target}`
						: `${AL_OPERATION_LABELS[execution.action]} · ${execution.target}`}
				</span>
			</header>
			<p className={styles.resultMuted}>
				{restriction
					? 'Comprobación cerrada de autorización sobre datos sintéticos; no ejecuta la operación.'
					: 'Comprobación sobre una copia de los datos; no modifica los envíos del servicio.'}
			</p>
			<div className={styles.resultFacts} {...resultTarget}>
				{changes.length > 0 ? (
					<dl className={styles.resultFacts}>
						{changes.map((change) => (
							<div key={`${change.id}:${change.kind}`}>
								<dt>{change.id}</dt>
								<dd>
									{CHANGE_LABELS[change.kind]?.before ?? 'Antes'}:{' '}
									{change.before} ·{' '}
									{CHANGE_LABELS[change.kind]?.after ?? 'Después'}:{' '}
									{change.after}
								</dd>
							</div>
						))}
					</dl>
				) : checked ? (
					<p className={styles.resultMuted}>El envío conservó su estado.</p>
				) : null}
			</div>
			<details className={styles.resultStates} {...diffTarget}>
				<summary>Datos técnicos</summary>
				<div>
					<span>Estado anterior</span>
					<pre>{businessJson(execution.outcome.before)}</pre>
				</div>
				<div>
					<span>Estado posterior</span>
					<pre>{businessJson(execution.outcome.after)}</pre>
				</div>
				<p className={styles.resultMuted}>
					{execution.outcome.status} · {execution.outcome.reason}
				</p>
			</details>
			{execution.interpretation ? (
				<p className={styles.resultExpectation}>
					<strong>Interpretación guardada</strong> {execution.interpretation}
				</p>
			) : null}
		</article>
	)
}
