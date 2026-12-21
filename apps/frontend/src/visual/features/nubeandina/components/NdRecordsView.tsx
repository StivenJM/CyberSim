import type { NubeAndinaCaseState } from '@cybersim/exercises'
import {
	AlertTriangle,
	CheckCircle2,
	ChevronDown,
	ChevronRight,
	XCircle,
} from 'lucide-react'
import { useMemo, useState } from 'react'

import {
	buildNdRecords,
	filterNdRecords,
	ND_RECORD_RESULT_LABELS,
	ND_RECORD_TYPE_OPTIONS,
	type NdRecord,
	type NdRecordResult,
	type NdRecordTypeFilter,
} from '../state/records'
import styles from '../styles/NubeAndinaDespliegue.module.css'

const RECORD_DATE_FORMAT = new Intl.DateTimeFormat('es-EC', {
	timeZone: 'America/Guayaquil',
	dateStyle: 'medium',
	timeStyle: 'short',
})

export function ndRecordDate(iso: string | null): string {
	if (!iso) return 'Fecha no disponible'
	const parsed = Date.parse(iso)
	if (!Number.isFinite(parsed)) return 'Fecha no disponible'
	try {
		return RECORD_DATE_FORMAT.format(new Date(parsed))
	} catch {
		return 'Fecha no disponible'
	}
}

function ResultIcon({ result }: { readonly result: NdRecordResult }) {
	if (result === 'completed')
		return <CheckCircle2 size={14} aria-hidden="true" />
	if (result === 'rejected') return <XCircle size={14} aria-hidden="true" />
	return <AlertTriangle size={14} aria-hidden="true" />
}

function RecordDetails({ record }: { readonly record: NdRecord }) {
	return (
		<div className={styles.recordDetail}>
			<dl className={styles.detailGrid}>
				<div>
					<dt>Operación</dt>
					<dd>{record.operation}</dd>
				</div>
				<div>
					<dt>Resultado</dt>
					<dd>{ND_RECORD_RESULT_LABELS[record.result]}</dd>
				</div>
				{record.organization ? (
					<div>
						<dt>Organización</dt>
						<dd>{record.organization}</dd>
					</div>
				) : null}
				{record.eventName ? (
					<div>
						<dt>Evento</dt>
						<dd>{record.eventName}</dd>
					</div>
				) : null}
				{record.details.map((item) => (
					<div key={item.label}>
						<dt>{item.label}</dt>
						<dd>{item.value}</dd>
					</div>
				))}
			</dl>

			{record.note ? <p className={styles.muted}>{record.note}</p> : null}

			{record.observedChanges.length > 0 ? (
				<div>
					<p className={styles.muted}>Cambio observado</p>
					<ul className={styles.observedList}>
						{record.observedChanges.map((change) => (
							<li key={change}>{change}</li>
						))}
					</ul>
				</div>
			) : null}

			{record.unchangedNote ? (
				<p className={styles.muted}>{record.unchangedNote}</p>
			) : null}

			{record.beforeAfter.length > 0 ? (
				<section
					className={styles.comparison}
					aria-label="Comparación antes y después"
				>
					<div className={styles.comparisonHeader}>
						<span>Campo</span>
						<span>Antes</span>
						<span>Después</span>
					</div>
					{record.beforeAfter.map((row) => (
						<div key={row.label} className={styles.comparisonRow}>
							<span className={styles.comparisonLabel}>{row.label}</span>
							<span className={styles.comparisonCell}>{row.before}</span>
							<span className={styles.comparisonCell}>{row.after}</span>
						</div>
					))}
				</section>
			) : null}

			{record.technical ? (
				<details className={styles.technical}>
					<summary>Ver detalles técnicos</summary>
					<div className={styles.technicalBody}>
						{record.at ? <p>Fecha registrada (UTC): {record.at}.</p> : null}
						{record.technical.revisionLabel ? (
							<p>Versión del servicio: {record.technical.revisionLabel}.</p>
						) : null}
						{record.technical.reason ? (
							<p>Motivo registrado: {record.technical.reason}.</p>
						) : null}
						{record.technical.trace.length > 0 ? (
							<>
								<p>Pasos observados</p>
								<ol className={styles.traceList}>
									{record.technical.trace.map((step) => (
										<li key={`${step.step}-${step.detail}`}>
											<strong>{step.step}</strong> · {step.detail}
										</li>
									))}
								</ol>
							</>
						) : null}
					</div>
				</details>
			) : null}
		</div>
	)
}

export function NdRecordsView({
	state,
}: {
	readonly state: NubeAndinaCaseState
}) {
	const [query, setQuery] = useState('')
	const [typeFilter, setTypeFilter] = useState<NdRecordTypeFilter>('all')
	const [expandedKey, setExpandedKey] = useState<string | null>(null)
	const [retryTick, setRetryTick] = useState(0)
	const built = useMemo(() => {
		try {
			return { records: buildNdRecords(state), failed: false }
		} catch {
			return { records: [] as NdRecord[], failed: true }
		}
	}, [state, retryTick])
	const hasActiveFilters = query.trim() !== '' || typeFilter !== 'all'
	const filtered = useMemo(
		() =>
			built.failed
				? []
				: filterNdRecords(built.records, { query, type: typeFilter }),
		[built.failed, built.records, query, typeFilter],
	)
	const clearFilters = () => {
		setQuery('')
		setTypeFilter('all')
	}

	return (
		<section
			className={styles.page}
			aria-labelledby="nd-records-title"
			data-testid="nubeandina-registros"
		>
			<div className={styles.sectionHeading}>
				<h2 id="nd-records-title">Registros del servicio</h2>
				<p>Consulta la actividad y los eventos recientes de NubeAndina.</p>
			</div>

			{built.failed ? (
				<div className={styles.errorPanel} role="alert">
					<p>No se pudieron cargar los registros. Inténtalo de nuevo.</p>
					<button
						type="button"
						className={styles.actionButton}
						onClick={() => setRetryTick((current) => current + 1)}
					>
						Reintentar
					</button>
				</div>
			) : (
				<div className={styles.recordsSurface}>
					<div className={styles.filters}>
						<label className={`${styles.field} ${styles.searchField}`}>
							<span>Buscar en registros</span>
							<input
								type="search"
								value={query}
								placeholder="Buscar por evento o detalle"
								onChange={(event) => setQuery(event.target.value)}
							/>
						</label>
						<label className={`${styles.field} ${styles.typeField}`}>
							<span>Tipo de evento</span>
							<select
								value={typeFilter}
								onChange={(event) =>
									setTypeFilter(event.target.value as NdRecordTypeFilter)
								}
							>
								{ND_RECORD_TYPE_OPTIONS.map((option) => (
									<option key={option.value} value={option.value}>
										{option.label}
									</option>
								))}
							</select>
						</label>
						{hasActiveFilters ? (
							<button
								type="button"
								className={styles.clearButton}
								onClick={clearFilters}
							>
								Limpiar filtros
							</button>
						) : null}
					</div>

					{built.records.length === 0 ? (
						<p className={styles.empty}>
							Todavía no hay registros del servicio.
						</p>
					) : filtered.length === 0 ? (
						<p className={styles.empty}>
							No se encontraron registros con esos filtros.
						</p>
					) : (
						<>
							<div className={styles.recordColumns} aria-hidden="true">
								<span>Fecha y hora</span>
								<span>Evento</span>
								<span>Resultado</span>
								<span />
							</div>
							<ul className={styles.recordList}>
								{filtered.map((record) => {
									const expanded = expandedKey === record.key
									const detailId = `nd-record-detail-${record.order}`
									return (
										<li
											key={record.key}
											className={styles.recordItem}
											data-expanded={expanded ? 'true' : undefined}
										>
											<button
												type="button"
												className={styles.recordRow}
												aria-expanded={expanded}
												aria-controls={detailId}
												onClick={() =>
													setExpandedKey((current) =>
														current === record.key ? null : record.key,
													)
												}
											>
												<time
													className={styles.recordDate}
													dateTime={record.at ?? undefined}
												>
													{ndRecordDate(record.at)}
												</time>
												<span className={styles.recordTitle}>
													{record.title}
												</span>
												<span
													className={styles.resultBadge}
													data-result={record.result}
												>
													<ResultIcon result={record.result} />
													{ND_RECORD_RESULT_LABELS[record.result]}
												</span>
												<span className={styles.recordToggle}>
													{expanded ? 'Ocultar detalle' : 'Ver detalle'}
													{expanded ? (
														<ChevronDown size={14} aria-hidden="true" />
													) : (
														<ChevronRight size={14} aria-hidden="true" />
													)}
												</span>
											</button>
											{expanded ? (
												<div id={detailId}>
													<RecordDetails record={record} />
												</div>
											) : null}
										</li>
									)
								})}
							</ul>
						</>
					)}
				</div>
			)}
		</section>
	)
}
