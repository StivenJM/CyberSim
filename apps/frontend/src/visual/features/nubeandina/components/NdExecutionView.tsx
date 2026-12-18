import {
	type NdExecution,
	type NdPublished,
	ndReasonLabel,
} from '@cybersim/exercises'

import styles from '../styles/NubeAndinaApp.module.css'

const dateFormat = new Intl.DateTimeFormat('es-EC', {
	timeZone: 'America/Guayaquil',
	dateStyle: 'medium',
	timeStyle: 'medium',
})

export function ndDate(iso: string): string {
	try {
		return `${dateFormat.format(new Date(iso))} (Ecuador)`
	} catch {
		return iso
	}
}

export function ndUtc(iso: string): string {
	try {
		return `${new Date(iso).toISOString().replace('.000Z', 'Z')} UTC`
	} catch {
		return iso
	}
}

function value(value: unknown): string {
	if (value === null || value === undefined) return '—'
	if (typeof value === 'object') return JSON.stringify(value)
	return String(value)
}

export function ndExecutionResultLabel(status: NdExecution['status']): string {
	if (status === 'ok') return 'Sesión retomada'
	if (status === 'rejected') return 'La sesión fue rechazada.'
	return 'No se pudo retomar la sesión por un fallo del simulador.'
}

export function NdStateGrid({
	published,
	label,
}: {
	readonly published: NdPublished
	readonly label: string
}) {
	return (
		<div>
			<p className={styles.muted}>{label}</p>
			<div className={styles.stateGrid}>
				<div className={styles.stateCell}>
					<span>Propietario</span>
					<strong>{value(published.sessionOwner)}</strong>
				</div>
				<div className={styles.stateCell}>
					<span>Rol efectivo</span>
					<strong>{published.role}</strong>
				</div>
				<div className={styles.stateCell}>
					<span>Filtros</span>
					<strong>{value(published.filters)}</strong>
				</div>
				<div className={styles.stateCell}>
					<span>Plantilla</span>
					<strong>{value(published.template)}</strong>
				</div>
				<div className={styles.stateCell}>
					<span>Tema</span>
					<strong>{value(published.theme)}</strong>
				</div>
				<div className={styles.stateCell}>
					<span>Reinicios simulados</span>
					<strong>{published.restarts}</strong>
				</div>
				<div className={styles.stateCell}>
					<span>Configuración</span>
					<strong>
						{published.configDirty ? 'modificada' : 'sin cambios'}
					</strong>
				</div>
			</div>
		</div>
	)
}

export function NdExecutionDetails({
	execution,
	annotation,
}: {
	readonly execution: NdExecution
	readonly annotation?: Record<string, string>
}) {
	const statusLabel = ndExecutionResultLabel(execution.status)
	return (
		<div {...annotation}>
			<div className={styles.cardHead}>
				<div>
					<h3>Ejecución {execution.id}</h3>
					<p>
						{execution.fixtureId} · revisión {execution.revisionId} ·{' '}
						{execution.origin === 'antecedent'
							? 'antecedente'
							: execution.origin === 'student'
								? 'prueba del estudiante'
								: 'verificador'}
					</p>
				</div>
				<span
					className={
						execution.status === 'ok'
							? styles.statusOk
							: execution.status === 'rejected'
								? styles.statusRejected
								: styles.badge
					}
				>
					{statusLabel}
				</span>
			</div>
			<dl className={styles.facts}>
				<div>
					<dt>ID de ejecución</dt>
					<dd>{execution.id}</dd>
				</div>
				<div>
					<dt>Protocolo</dt>
					<dd>
						{execution.protocol === 'handle'
							? 'referencia de sesión'
							: 'objeto con payload y tag'}
					</dd>
				</div>
				<div>
					<dt>Revisión aplicada</dt>
					<dd>{execution.revisionId}</dd>
				</div>
				<div>
					<dt>Resultado</dt>
					<dd>
						{execution.status} · {ndReasonLabel(execution.reason)}
					</dd>
				</div>
				<div>
					<dt>Fecha técnica</dt>
					<dd>{ndUtc(execution.at)}</dd>
				</div>
				<div>
					<dt>Equivalencia Ecuador</dt>
					<dd>{ndDate(execution.at)}</dd>
				</div>
				<div>
					<dt>Efectos simulados</dt>
					<dd>
						{execution.effects.length
							? execution.effects.join(', ')
							: 'Ninguno'}
					</dd>
				</div>
				<div>
					<dt>Hooks invocados</dt>
					<dd>{execution.hooksInvoked}</dd>
				</div>
				<div>
					<dt>Publicación parcial</dt>
					<dd>{execution.partial ? 'Sí, se publicaron cambios' : 'No'}</dd>
				</div>
				<div>
					<dt>Entrada exacta</dt>
					<dd>
						<code>{execution.input}</code>
						{execution.tag ? (
							<>
								<br />
								<code>{execution.tag}</code>
							</>
						) : null}
					</dd>
				</div>
			</dl>
			<p className={styles.muted}>Secuencia de pasos observados</p>
			<ol className={styles.traceList}>
				{execution.trace.map((step, index) => (
					// biome-ignore lint/suspicious/noArrayIndexKey: los pasos de la traza son posicionales.
					<li key={`${execution.id}-${index}-${step.step}`}>
						<strong>{step.step}</strong> · {step.detail}
					</li>
				))}
			</ol>
			{execution.expected.trim() ? (
				<p className={styles.muted}>
					Resultado esperado declarado: {execution.expected}
				</p>
			) : null}
			{execution.interpretation.trim() ? (
				<p className={styles.muted}>
					Interpretación conservada: {execution.interpretation}
				</p>
			) : null}
			<div className={styles.split} style={{ marginTop: '0.7rem' }}>
				<NdStateGrid published={execution.before} label="Estado anterior" />
				<NdStateGrid published={execution.after} label="Estado posterior" />
			</div>
		</div>
	)
}

export function NdExecutionRow({
	execution,
	onSelect,
}: {
	readonly execution: NdExecution
	readonly onSelect?: () => void
}) {
	return (
		<button
			type="button"
			className={styles.entrySummary}
			style={{ width: '100%', background: 'transparent', border: 0 }}
			onClick={onSelect}
		>
			<span className={styles.entryTime}>{ndDate(execution.at)}</span>
			<span className={styles.entryId}>{execution.id}</span>
			<span className={styles.entryTitle}>{execution.fixtureId}</span>
			<span
				className={
					execution.status === 'ok' ? styles.statusOk : styles.statusRejected
				}
			>
				{ndExecutionResultLabel(execution.status)}
			</span>
			<span className={styles.badge}>revisión {execution.revisionId}</span>
		</button>
	)
}

export function NdExecutionDisclosure({
	execution,
	annotation,
}: {
	readonly execution: NdExecution
	readonly annotation?: Record<string, string>
}) {
	return (
		<details className={styles.entry} {...annotation}>
			<summary className={styles.entrySummary}>Ver detalles</summary>
			<div className={styles.entryBody}>
				<NdExecutionDetails execution={execution} />
			</div>
		</details>
	)
}
