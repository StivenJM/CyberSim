import {
	type NdExecution,
	type NdPublished,
	ndReasonLabel,
} from '@cybersim/exercises'

import styles from '../styles/NubeAndinaApp.module.css'

const dateFormat = new Intl.DateTimeFormat('es-EC', {
	timeZone: 'America/Guayaquil',
	dateStyle: 'medium',
	timeStyle: 'short',
})

export function ndDate(iso: string): string {
	try {
		return dateFormat.format(new Date(iso))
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

function trackLabel(value: unknown): string | null {
	if (typeof value !== 'string' || !value) return null
	if (value === 'security') return 'Seguridad'
	if (value === 'design') return 'Diseño'
	if (value === 'infra') return 'Infraestructura'
	return value
}

function templateLabel(value: unknown): string | null {
	if (typeof value !== 'string' || !value) return null
	if (value === 'basic') return 'Básica'
	if (value === 'report') return 'Informe'
	return value
}

function themeLabel(value: unknown): string | null {
	if (typeof value !== 'string' || !value) return null
	if (value === 'dark') return 'Oscuro'
	if (value === 'light') return 'Claro'
	return value
}

function permissionLabel(role: NdPublished['role']): string {
	return role === 'admin' ? 'Administrador' : 'Organizador'
}

export function ndExecutionResultLabel(status: NdExecution['status']): string {
	if (status === 'ok') return 'Vista de trabajo recuperada'
	if (status === 'rejected') return 'Restauración rechazada'
	return 'No se pudo comprobar la restauración'
}

export function ndExecutionObservation(
	execution: Pick<NdExecution, 'status' | 'effects' | 'partial'>,
): string | null {
	if (execution.effects.includes('role_admin')) {
		return 'Cambio de permisos observado'
	}
	if (
		execution.effects.includes('config_dirty') ||
		execution.effects.includes('restart')
	) {
		return 'Cambio de preferencias observado'
	}
	if (execution.status === 'technical_error') {
		return 'No se pudo comprobar la restauración'
	}
	if (execution.status === 'rejected') {
		return execution.partial
			? 'Restauración interrumpida'
			: 'Restauración rechazada'
	}
	if (execution.status === 'ok') return 'Vista de trabajo recuperada'
	return null
}

export function ndExecutionHeading(execution: NdExecution): string {
	return execution.sessionRef ||
		execution.origin === 'antecedent' ||
		execution.fixtureId.startsWith('SAVED-')
		? 'Resultado de la restauración'
		: 'Resultado de la comprobación'
}

function publishedRows(published: NdPublished) {
	const rows: { readonly label: string; readonly value: string }[] = []
	const track = trackLabel(published.filters?.track)
	if (track) rows.push({ label: 'Área', value: track })
	if (published.filters?.pageSize !== undefined) {
		rows.push({
			label: 'Resultados por página',
			value: String(published.filters.pageSize),
		})
	}
	const template = templateLabel(published.template)
	if (template) rows.push({ label: 'Plantilla', value: template })
	const theme = themeLabel(published.theme)
	if (theme) rows.push({ label: 'Tema', value: theme })
	rows.push({
		label: 'Permisos del espacio',
		value: permissionLabel(published.role),
	})
	return rows
}

export function NdStateGrid({
	published,
	label,
}: {
	readonly published: NdPublished
	readonly label?: string
}) {
	const rows = publishedRows(published)
	return (
		<div>
			{label ? <p className={styles.muted}>{label}</p> : null}
			<div className={styles.stateGrid}>
				{rows.map((row) => (
					<div key={row.label} className={styles.stateCell}>
						<span>{row.label}</span>
						<strong>{row.value}</strong>
					</div>
				))}
			</div>
		</div>
	)
}

function samePublished(left: NdPublished, right: NdPublished): boolean {
	return JSON.stringify(left) === JSON.stringify(right)
}

function NdComparison({
	before,
	after,
}: {
	readonly before?: NdPublished
	readonly after?: NdPublished
}) {
	if (before && after && samePublished(before, after)) {
		return (
			<p className={styles.muted}>El espacio conservó sus datos y permisos.</p>
		)
	}
	return (
		<div className={styles.split} style={{ marginTop: '0.7rem' }}>
			{before ? <NdStateGrid published={before} label="Antes" /> : null}
			{after ? <NdStateGrid published={after} label="Después" /> : null}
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
	const observation = ndExecutionObservation(execution)
	const reason =
		execution.reason && execution.reason !== 'ok'
			? ndReasonLabel(execution.reason)
			: null
	return (
		<div {...annotation}>
			<div className={styles.cardHead}>
				<div>
					<h3>{ndExecutionHeading(execution)}</h3>
					<p>{ndDate(execution.at)}</p>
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
					{execution.status === 'technical_error'
						? 'No se pudo comprobar'
						: execution.status === 'ok'
							? 'Completada'
							: 'Rechazada'}
				</span>
			</div>
			{observation ? (
				<p className={styles.resultObservation}>{observation}</p>
			) : null}
			{reason ? <p className={styles.muted}>{reason}</p> : null}
			<NdComparison before={execution.before} after={execution.after} />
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
			<details className={styles.entryBody}>
				<summary>Datos técnicos</summary>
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
						<dt>Revisión</dt>
						<dd>{execution.revisionId}</dd>
					</div>
					<div>
						<dt>Resultado</dt>
						<dd>
							{execution.status} · {ndReasonLabel(execution.reason)}
						</dd>
					</div>
					<div>
						<dt>Fecha original</dt>
						<dd>{ndUtc(execution.at)}</dd>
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
						<dd>{execution.partial ? 'Sí' : 'No'}</dd>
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
			</details>
		</div>
	)
}

export function NdExecutionRow({
	execution,
	name,
	onSelect,
}: {
	readonly execution: NdExecution
	readonly name?: string
	readonly onSelect?: () => void
}) {
	const observation = ndExecutionObservation(execution)
	return (
		<button
			type="button"
			className={styles.entrySummary}
			style={{ width: '100%', background: 'transparent', border: 0 }}
			onClick={onSelect}
		>
			<span className={styles.entryTime}>{ndDate(execution.at)}</span>
			<span className={styles.entryTitle}>
				{name?.trim() || 'Vista de trabajo'}
			</span>
			<span
				className={
					execution.status === 'ok' ? styles.statusOk : styles.statusRejected
				}
			>
				{observation ?? ndExecutionResultLabel(execution.status)}
			</span>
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
