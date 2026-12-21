import {
	base64,
	documentById,
	type NdDocument,
	type NdExecution,
	type NdSavedSession,
	ndReasonLabel,
	ND_DOCUMENTS as SAMPLES,
} from '@cybersim/exercises'
import { useEffect, useMemo, useRef, useState } from 'react'

import { useEscenario } from '../../../common/contexts'
import { useOptionalActivityRegistry } from '../../activity-registry/ActivityRegistryProvider'
import { useAnnotationTarget } from '../../activity-registry/annotationTarget'
import { ndSampleRef } from '../activity'
import {
	ND_EVENT_AREA_LABELS,
	type NdEventArea,
	ndEventById,
} from '../data/events'
import { executeNdSample, nextExecutionId } from '../engine'
import { useNubeAndinaCase } from '../hooks/useNubeAndinaCase'
import { useNubeAndinaSeeds } from '../hooks/useNubeAndinaSeeds'
import styles from '../styles/NubeAndinaApp.module.css'
import type { NdAdministracionView } from '../windowRequests'
import {
	NdExecutionDetails,
	ndDate,
	ndExecutionObservation,
} from './NdExecutionView'

const TABS: readonly [NdAdministracionView, string][] = [
	['evidencias', 'Evidencias'],
	['registros', 'Registros'],
]

type CheckKind = 'legit' | 'reject' | 'interrupt'

const CHECK_OPTIONS: readonly {
	readonly id: CheckKind
	readonly label: string
	readonly description: string
}[] = [
	{
		id: 'legit',
		label: 'Recuperación de vista de trabajo legítima',
		description:
			'Recupera una vista de trabajo válida sobre una copia y observa qué datos conserva.',
	},
	{
		id: 'reject',
		label: 'Rechazo con el espacio intacto',
		description:
			'Intenta recuperar una vista de trabajo vencida sobre una copia y observa si el espacio queda intacto.',
	},
	{
		id: 'interrupt',
		label: 'Interrupción benigna',
		description:
			'Simula una interrupción durante la recuperación y observa si el espacio permanece intacto.',
	},
]

const EVIDENCE_NAMES: Readonly<Record<string, string>> = {
	S01: 'Vista de trabajo válida',
	S02: 'Vista de trabajo con otra área',
	S03: 'Solicitud con efecto de permisos',
	S04: 'Vista de trabajo que declara cambios al recuperarse',
	S05: 'Vista de trabajo de otra organización',
	S06: 'Vista de trabajo con vigencia anterior',
	S07: 'Vista de trabajo extensa con nota larga',
	S08: 'Copia con autenticador alterado',
	S09: 'Vista de trabajo con autenticador de otro documento',
}

const EVIDENCE_DATE: Readonly<Record<string, string | null>> = {
	S01: null,
	S02: null,
	S03: null,
	S04: '2026-10-20T09:20:00Z',
	S05: null,
	S06: null,
	S07: '2026-10-20T09:25:00Z',
	S08: null,
	S09: null,
}

function evidenceName(id: string): string {
	return EVIDENCE_NAMES[id] ?? id
}

function evidenceRecordDate(id: string): string {
	const at = EVIDENCE_DATE[id]
	return at ? ndDate(at) : 'Sin fecha registrada'
}

function parseSample(sample: NdDocument): Record<string, unknown> | null {
	try {
		const parsed = JSON.parse(sample.json) as unknown
		return parsed && typeof parsed === 'object'
			? (parsed as Record<string, unknown>)
			: null
	} catch {
		return null
	}
}

function staticFields(sample: NdDocument): readonly [string, string][] {
	const data = parseSample(sample)
	if (!data) return []
	const filters =
		data.filters && typeof data.filters === 'object'
			? (data.filters as Record<string, unknown>)
			: undefined
	const preferences =
		data.preferences && typeof data.preferences === 'object'
			? (data.preferences as Record<string, unknown>)
			: undefined
	const extensions = Array.isArray(data.extensions) ? data.extensions : []
	const rows: [string, string][] = []
	if (typeof data.type === 'string') rows.push(['Tipo', data.type])
	if (typeof data.owner === 'string') {
		rows.push([
			'Cuenta de organización',
			data.owner === 'org-8' ? 'Otra organización' : 'Organización principal',
		])
	}
	if (filters?.track !== undefined)
		rows.push([
			'Área',
			typeof filters.track === 'string' &&
			Object.hasOwn(ND_EVENT_AREA_LABELS, filters.track)
				? ND_EVENT_AREA_LABELS[filters.track as NdEventArea]
				: String(filters.track),
		])
	if (filters?.pageSize !== undefined)
		rows.push(['Resultados por página', String(filters.pageSize)])
	if (data.template !== undefined)
		rows.push([
			'Plantilla',
			data.template === 'basic'
				? 'Básica'
				: data.template === 'report'
					? 'Informe'
					: String(data.template),
		])
	if (preferences?.theme !== undefined)
		rows.push([
			'Tema',
			preferences.theme === 'light'
				? 'Claro'
				: preferences.theme === 'dark'
					? 'Oscuro'
					: String(preferences.theme),
		])
	rows.push(['Extensiones', String(extensions.length)])
	return rows
}

function historicalObservation(
	execution: NdExecution | undefined,
): readonly string[] {
	if (!execution) return []
	const observations: string[] = []
	if (execution.effects.includes('role_admin')) {
		observations.push('Cambio de permisos observado')
	}
	if (
		execution.effects.includes('config_dirty') ||
		execution.effects.includes('restart')
	) {
		observations.push('Cambio de preferencias observado')
	}
	if (
		execution.status === 'rejected' ||
		execution.status === 'technical_error'
	) {
		observations.push('Error al recuperar la vista de trabajo')
	}
	if (observations.length === 0 && execution.status === 'ok') {
		observations.push('Vista de trabajo válida recuperada')
	}
	return observations
}

function executionTitle(execution: NdExecution): string {
	if (execution.status === 'technical_error') {
		return 'No se pudo comprobar la restauración'
	}
	if (execution.status === 'rejected') {
		return execution.partial
			? 'Restauración interrumpida'
			: 'Restauración rechazada'
	}
	return 'Vista de trabajo recuperada'
}

function executionEvidenceName(
	execution: NdExecution,
	savedSessions: readonly NdSavedSession[],
): string {
	const saved = savedSessions.find(
		(entry) =>
			entry.id === execution.fixtureId || entry.id === execution.sessionRef,
	)
	if (saved) return saved.sessionName?.trim() || saved.label
	if (execution.fixtureId === 'S01') return 'Vista de trabajo válida'
	if (execution.fixtureId === 'S02') return 'Vista de trabajo con otra área'
	return evidenceName(execution.fixtureId)
}

function sameSpace(execution: NdExecution): boolean {
	return JSON.stringify(execution.before) === JSON.stringify(execution.after)
}

interface TimelineEntry {
	readonly key: string
	readonly at: string | null
	readonly title: string
	readonly name: string
	readonly result: string
	readonly order: number
	readonly execution?: NdExecution
	readonly savedSession?: NdSavedSession
}

export function NubeAndinaAdministracionWindow({
	view,
	onViewChange,
}: {
	readonly view: NdAdministracionView
	readonly onViewChange: (view: NdAdministracionView) => void
}) {
	const { state, store } = useNubeAndinaCase()
	useNubeAndinaSeeds()
	const { escenario } = useEscenario()
	const registry = useOptionalActivityRegistry()
	const [selectedId, setSelectedId] = useState<string | null>(null)
	const [checkKind, setCheckKind] = useState<CheckKind>('legit')
	const [checkError, setCheckError] = useState('')
	const [busy, setBusy] = useState(false)
	const [expandedKey, setExpandedKey] = useState<string | null>(null)
	const [typeFilter, setTypeFilter] = useState('all')
	const [evidenceFilter, setEvidenceFilter] = useState('all')
	const [query, setQuery] = useState('')
	const scrollRef = useRef<HTMLElement>(null)
	const frozen = state.artifactSubmitted || state.reportSubmitted
	const writable = registry ? registry.canWrite : true
	const canAct = writable && !frozen && !registry?.readOnly
	const stopped = state.serviceStatus === 'stopped'
	const sample = selectedId ? documentById(selectedId) : undefined

	const sampleTarget = useAnnotationTarget(
		escenario && sample
			? [ndSampleRef(escenario, sample.id, evidenceName(sample.id))]
			: [],
		`Anotación · ${sample?.id ?? ''}`,
	)

	useEffect(() => {
		if (scrollRef.current) scrollRef.current.scrollTop = 0
	}, [view])

	const selectSample = (document: NdDocument) => {
		setSelectedId(document.id)
		const materialId = `nd:evidence:${document.id}`
		if (!state.materialsSeen.includes(materialId)) {
			void store
				.run({ kind: 'mark_material_seen', materialId })
				.catch(() => undefined)
		}
	}

	const historicalExecution = sample
		? state.executions.find(
				(entry) =>
					entry.origin === 'antecedent' && entry.fixtureId === sample.id,
			)
		: undefined
	const observations = historicalObservation(historicalExecution)

	const studentChecks = useMemo(
		() =>
			state.executions.filter(
				(entry) => entry.origin === 'student' && entry.sessionRef === null,
			),
		[state.executions],
	)
	const lastCheck = studentChecks.at(-1)
	const currentCheck =
		CHECK_OPTIONS.find((entry) => entry.id === checkKind) ?? CHECK_OPTIONS[0]

	const runCheck = async () => {
		if (busy || !canAct || stopped) return
		setBusy(true)
		setCheckError('')
		try {
			const fixtureId =
				checkKind === 'legit' ? 'S01' : checkKind === 'reject' ? 'S06' : 'S02'
			const document = documentById(fixtureId)
			if (!document) throw new Error('No se encontró la evidencia de ejemplo.')
			const current = store.getSnapshot().state
			const execution = await executeNdSample({
				id: nextExecutionId(current.executions),
				at: new Date().toISOString(),
				document,
				revision: current.appliedRevision,
				origin: 'student',
				savedSessions: current.savedSessions,
				...(checkKind === 'interrupt' ? { faultAfterFirstField: true } : {}),
			})
			await store.run({ kind: 'record_execution', execution })
			if (execution.status === 'technical_error') {
				setCheckError(
					'No se pudo realizar la comprobación. Inténtalo de nuevo.',
				)
			}
		} catch {
			setCheckError('No se pudo realizar la comprobación. Inténtalo de nuevo.')
		} finally {
			setBusy(false)
		}
	}

	const timeline = useMemo(() => {
		const entries: TimelineEntry[] = []
		let order = 0
		for (const execution of state.executions) {
			const observation = ndExecutionObservation(execution)
			entries.push({
				key: `execution:${execution.id}`,
				at: execution.at,
				title: executionTitle(execution),
				name: executionEvidenceName(execution, state.savedSessions),
				result: observation ?? ndReasonLabel(execution.reason),
				order: order++,
				execution,
			})
		}
		for (const session of state.savedSessions) {
			entries.push({
				key: `saved:${session.id}`,
				at: session.savedAt,
				title: 'Vista de trabajo guardada',
				name: session.sessionName?.trim() || session.label,
				result: session.eventId ? 'Guardada' : 'Registro anterior',
				order: order++,
				savedSession: session,
			})
		}
		return entries.sort((left, right) => {
			const leftTime = left.at ? Date.parse(left.at) : Number.NaN
			const rightTime = right.at ? Date.parse(right.at) : Number.NaN
			const leftValid = Number.isFinite(leftTime)
			const rightValid = Number.isFinite(rightTime)
			if (!leftValid && !rightValid) return left.order - right.order
			if (!leftValid) return 1
			if (!rightValid) return -1
			if (rightTime !== leftTime) return rightTime - leftTime
			return left.order - right.order
		})
	}, [state.executions, state.savedSessions])

	const typeOptions = useMemo(
		() => [...new Set(timeline.map((entry) => entry.title))].sort(),
		[timeline],
	)
	const evidenceOptions = useMemo(
		() => [...new Set(timeline.map((entry) => entry.name))].sort(),
		[timeline],
	)
	const filteredTimeline = timeline.filter((entry) => {
		if (typeFilter !== 'all' && entry.title !== typeFilter) return false
		if (evidenceFilter !== 'all' && entry.name !== evidenceFilter) return false
		const term = query.trim().toLowerCase()
		if (
			term &&
			!`${entry.title} ${entry.name} ${entry.result}`
				.toLowerCase()
				.includes(term)
		)
			return false
		return true
	})

	return (
		<div className={styles.app} data-testid="nubeandina-administracion">
			<header className={styles.appHeader}>
				<div className={styles.brand}>
					<div>
						<h1>Administración NubeAndina</h1>
						<p>Evidencias y registros del servicio</p>
					</div>
				</div>
			</header>
			<nav className={styles.tabs} aria-label="Vistas de administración">
				{TABS.map(([id, label]) => (
					<button
						key={id}
						type="button"
						className={view === id ? styles.tabActive : styles.tab}
						aria-current={view === id ? 'page' : undefined}
						onClick={() => onViewChange(id)}
					>
						{label}
					</button>
				))}
			</nav>

			{view === 'evidencias' ? (
				<section className={styles.panel} aria-label="Evidencias">
					<h2>Evidencias</h2>
					<div className={styles.split}>
						<div className={styles.entries}>
							<h3>Evidencias recibidas</h3>
							{SAMPLES.map((document) => (
								<button
									key={document.id}
									type="button"
									className={
										selectedId === document.id
											? styles.historyActive
											: styles.historyItem
									}
									onClick={() => selectSample(document)}
								>
									<span>{evidenceName(document.id)}</span>
									<span>{evidenceRecordDate(document.id)}</span>
								</button>
							))}
						</div>
						<div className={styles.card} {...sampleTarget}>
							{sample ? (
								<>
									<h3>Resultado observado</h3>
									<p className={styles.entryTitle}>{evidenceName(sample.id)}</p>
									<p className={styles.muted}>
										{evidenceRecordDate(sample.id)}
									</p>
									{observations.length > 0 ? (
										<ul className={styles.bulletList}>
											{observations.map((observation) => (
												<li key={observation}>{observation}</li>
											))}
										</ul>
									) : null}
									<h4>Vista previa</h4>
									<dl className={styles.meta}>
										{staticFields(sample).map(([label, value]) => (
											<div key={label}>
												<dt>{label}</dt>
												<dd>{value}</dd>
											</div>
										))}
									</dl>
									<details>
										<summary>Datos técnicos</summary>
										<pre className={styles.codeBlock}>
											{JSON.stringify(JSON.parse(sample.json), null, 2)}
										</pre>
										<p className={styles.muted}>Referencia: {sample.handle}</p>
										<p className={styles.muted}>
											Autenticador representado: <code>{sample.tag}</code>
										</p>
										<p className={styles.muted}>
											Evidencia original: <code>{base64(sample.json)}</code>
										</p>
									</details>
								</>
							) : (
								<p className={styles.empty}>
									Selecciona una evidencia para ver qué ocurrió.
								</p>
							)}
						</div>
					</div>

					<div className={styles.card} style={{ marginTop: '0.8rem' }}>
						<h3>Comprobar restauración</h3>
						<p className={styles.policy}>
							La comprobación se realiza sobre una copia de tu espacio.
						</p>
						{stopped ? (
							<p role="status" className={styles.notice}>
								El servicio está detenido. Puedes iniciarlo desde Despliegue.
							</p>
						) : null}
						<label className={styles.field}>
							<span>Qué quieres comprobar</span>
							<select
								value={checkKind}
								onChange={(event) =>
									setCheckKind(event.target.value as CheckKind)
								}
								disabled={busy || !canAct}
							>
								{CHECK_OPTIONS.map((option) => (
									<option key={option.id} value={option.id}>
										{option.label}
									</option>
								))}
							</select>
						</label>
						<p className={styles.muted}>{currentCheck.description}</p>
						<div className={styles.actions}>
							<button
								type="button"
								className={styles.primary}
								disabled={busy || !canAct || stopped}
								onClick={() => void runCheck()}
							>
								{busy ? 'Comprobando…' : 'Comprobar restauración'}
							</button>
						</div>
						{checkError ? (
							<p role="alert" className={styles.error}>
								{checkError}
							</p>
						) : null}
						{lastCheck ? (
							<div style={{ marginTop: '0.7rem' }}>
								<p className={styles.muted}>Comprobación automática</p>
								{lastCheck.status === 'rejected' &&
								lastCheck.reason === 'fault' &&
								!lastCheck.partial &&
								sameSpace(lastCheck) ? (
									<p className={styles.statusOk}>
										El espacio conservó sus datos al interrumpirse la
										comprobación.
									</p>
								) : null}
								<NdExecutionDetails execution={lastCheck} />
							</div>
						) : null}
					</div>
				</section>
			) : null}

			{view === 'registros' ? (
				<section
					ref={scrollRef}
					className={styles.panel}
					aria-label="Registros"
				>
					<h2>Registros</h2>
					<div className={styles.filterRow}>
						<select
							value={typeFilter}
							onChange={(event) => setTypeFilter(event.target.value)}
							aria-label="Tipo de evento"
						>
							<option value="all">Todos los tipos</option>
							{typeOptions.map((type) => (
								<option key={type} value={type}>
									{type}
								</option>
							))}
						</select>
						<select
							value={evidenceFilter}
							onChange={(event) => setEvidenceFilter(event.target.value)}
							aria-label="Evidencia"
						>
							<option value="all">Todas las evidencias</option>
							{evidenceOptions.map((name) => (
								<option key={name} value={name}>
									{name}
								</option>
							))}
						</select>
						<input
							type="search"
							value={query}
							onChange={(event) => setQuery(event.target.value)}
							placeholder="Buscar evento o vista de trabajo"
							aria-label="Buscar evento o vista de trabajo"
						/>
					</div>
					{filteredTimeline.length === 0 ? (
						<p className={styles.empty}>
							Todavía no hay registros para estos filtros.
						</p>
					) : (
						<ol className={styles.entries}>
							{filteredTimeline.map((entry) => (
								<li key={entry.key} className={styles.entry}>
									<div className={styles.entrySummary}>
										<span className={styles.entryTime}>
											{entry.at ? ndDate(entry.at) : 'Sin fecha'}
										</span>
										<span className={styles.entryTitle}>{entry.title}</span>
										<span>{entry.name}</span>
										<span>{entry.result}</span>
										<button
											type="button"
											onClick={() =>
												setExpandedKey((current) =>
													current === entry.key ? null : entry.key,
												)
											}
										>
											Ver detalles
										</button>
									</div>
									{expandedKey === entry.key ? (
										<div className={styles.entryBody}>
											{entry.execution ? (
												<NdExecutionDetails execution={entry.execution} />
											) : null}
											{entry.savedSession ? (
												<div>
													<p>
														<strong>{entry.title}</strong>
													</p>
													<p className={styles.muted}>
														{entry.name} · {ndDate(entry.savedSession.savedAt)}
													</p>
													<p className={styles.muted}>
														{entry.savedSession.eventId
															? `Evento: ${ndEventById(entry.savedSession.eventId)?.name ?? entry.savedSession.eventId}`
															: 'Registro anterior al rediseño; sin evento asociado.'}
													</p>
												</div>
											) : null}
										</div>
									) : null}
								</li>
							))}
						</ol>
					)}
				</section>
			) : null}
		</div>
	)
}
