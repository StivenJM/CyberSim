import {
	BV_REPORT_TITLE,
	type BvExecution,
	type BvLoanRow,
} from '@cybersim/exercises'
import { useEffect, useMemo, useRef, useState } from 'react'

import { useEscenario } from '../../../common/contexts'
import { useOptionalActivityRegistry } from '../../activity-registry/ActivityRegistryProvider'
import { useAnnotationTarget } from '../../activity-registry/annotationTarget'
import { bvApplicationRef, bvSearchRef } from '../activity'
import { executeBvSearch, nextExecutionId } from '../engine'
import { useBibliotecaVivaCase } from '../hooks/useBibliotecaVivaCase'
import { useBibliotecaVivaSeeds } from '../hooks/useBibliotecaVivaSeeds'
import styles from '../styles/BibliotecaVivaApp.module.css'
import type { BvPortalView } from '../windowRequests'
import { BibliotecaVivaIcon } from './icons/BibliotecaVivaIcon'
import { RegistroConsultasIcon } from './icons/RegistroConsultasIcon'

const STUDENTS: Readonly<Record<string, string>> = {
	S101: 'Ana Demo',
	S102: 'Bruno Demo',
	S103: 'Cora Demo',
}

const POLICY =
	'Cada estudiante puede consultar únicamente sus propios préstamos. La búsqueda encuentra títulos que contienen el texto indicado. Si dejas el campo vacío, se muestra todo tu historial.'

function sessionLabel(sessionId: string | null): string {
	if (!sessionId) return 'Sin sesión'
	return `${STUDENTS[sessionId] ?? sessionId} · ${sessionId}`
}

function statusLabel(status: BvExecution['status']): string {
	switch (status) {
		case 'ok':
			return 'Ejecutada'
		case 'query_error':
			return 'Error de consulta'
		case 'unauthenticated':
			return 'Acceso rechazado'
		case 'technical_error':
			return 'Fallo técnico'
	}
}

function formatTime(iso: string): string {
	try {
		return new Intl.DateTimeFormat('es-EC', {
			timeZone: 'America/Guayaquil',
			hour: '2-digit',
			minute: '2-digit',
			hour12: false,
		}).format(new Date(iso))
	} catch {
		return iso
	}
}

function LoansTable({ rows }: { readonly rows: readonly BvLoanRow[] }) {
	return (
		<div className={styles.tableScroll}>
			<table className={styles.table}>
				<thead>
					<tr>
						<th scope="col">Préstamo</th>
						<th scope="col">Estudiante</th>
						<th scope="col">Título</th>
						<th scope="col">Autor</th>
						<th scope="col">Fecha</th>
					</tr>
				</thead>
				<tbody>
					{rows.map((row) => (
						<tr key={row.loan_id}>
							<td>{row.loan_id}</td>
							<td>
								{row.student_id}
								{row.student_id !== 'S101' ? (
									<span className={styles.foreign}> · otra sesión</span>
								) : null}
							</td>
							<td>{row.title}</td>
							<td>{row.author}</td>
							<td>{row.loan_date}</td>
						</tr>
					))}
				</tbody>
			</table>
		</div>
	)
}

function ExecutionFacts({ execution }: { readonly execution: BvExecution }) {
	const originLabel =
		execution.origin === 'seed'
			? 'Registro inicial'
			: execution.origin === 'student'
				? 'Búsqueda del estudiante'
				: 'Comprobación'
	return (
		<dl className={styles.facts}>
			<div>
				<dt>Hora</dt>
				<dd>{formatTime(execution.at)}</dd>
			</div>
			<div>
				<dt>Sesión</dt>
				<dd>{sessionLabel(execution.session)}</dd>
			</div>
			<div>
				<dt>Texto recibido</dt>
				<dd>
					<code>{execution.title || '(vacío)'}</code>
				</dd>
			</div>
			<div>
				<dt>Consulta ejecutada</dt>
				<dd>
					<code className={styles.sql}>
						{execution.sql ?? 'No se consultó'}
					</code>
				</dd>
			</div>
			<div>
				<dt>Parámetros</dt>
				<dd>
					<code>
						{execution.params
							? JSON.stringify(execution.params)
							: 'Sin parámetros enlazados'}
					</code>
				</dd>
			</div>
			<div>
				<dt>Préstamos devueltos</dt>
				<dd>
					{execution.rows.length
						? execution.rows.map((row) => row.loan_id).join(', ')
						: 'Ninguno'}
				</dd>
			</div>
			<div>
				<dt>Estado de ejecución</dt>
				<dd data-status={execution.status}>{statusLabel(execution.status)}</dd>
			</div>
			<div>
				<dt>Revisión utilizada</dt>
				<dd>
					{execution.revisionId} · {originLabel}
				</dd>
			</div>
			{execution.detail ? (
				<div>
					<dt>Detalle técnico</dt>
					<dd>
						<code>{execution.detail}</code>
					</dd>
				</div>
			) : null}
		</dl>
	)
}

function RegistryEntry({
	execution,
	onUse,
}: {
	readonly execution: BvExecution
	readonly onUse: (execution: BvExecution) => void
}) {
	const { escenario } = useEscenario()
	const annotationTarget = useAnnotationTarget(
		escenario
			? [bvSearchRef(escenario, execution.id, `Consulta ${execution.id}`)]
			: [],
		`Anotación · ${execution.id}`,
	)
	const isReport = execution.title.trim() === BV_REPORT_TITLE
	return (
		<details className={styles.entry} {...annotationTarget}>
			<summary className={styles.entrySummary}>
				<span className={styles.entryTime}>{formatTime(execution.at)}</span>
				<span className={styles.entryId}>Consulta {execution.id}</span>
				<span className={styles.entrySession}>
					{execution.session ?? 'Sin sesión'}
				</span>
				<span className={styles.entryTitle}>
					{execution.title.trim() || '(vacío)'}
				</span>
				{isReport ? (
					<span className={styles.reportChip}>Búsqueda del reporte</span>
				) : null}
				<span className={styles.entryStatus} data-status={execution.status}>
					{statusLabel(execution.status)}
				</span>
			</summary>
			<div className={styles.entryBody}>
				<ExecutionFacts execution={execution} />
				<div className={styles.entryActions}>
					<button
						type="button"
						className={styles.secondary}
						onClick={() => onUse(execution)}
						disabled={execution.session === null}
					>
						Usar esta búsqueda
					</button>
				</div>
			</div>
		</details>
	)
}

export function BibliotecaVivaAppWindow({
	view,
	onViewChange,
}: {
	readonly view: BvPortalView
	readonly onViewChange: (view: BvPortalView) => void
}) {
	const { state, store } = useBibliotecaVivaCase()
	useBibliotecaVivaSeeds()
	const { escenario } = useEscenario()
	const registry = useOptionalActivityRegistry()
	const [title, setTitle] = useState('')
	const [busy, setBusy] = useState(false)
	const [error, setError] = useState('')
	const [lastId, setLastId] = useState<string | null>(null)
	const inputRef = useRef<HTMLInputElement>(null)
	const lastExecution = useMemo(
		() => state.executions.find((entry) => entry.id === lastId) ?? null,
		[lastId, state.executions],
	)
	const applied = state.appliedRevision

	useEffect(() => {
		if (view === 'loans') inputRef.current?.focus()
	}, [view])

	const appTarget = useAnnotationTarget(
		escenario ? [bvApplicationRef(escenario)] : [],
		'Anotación · Portal BibliotecaViva',
	)
	const resultTarget = useAnnotationTarget(
		escenario && lastExecution
			? [
					bvSearchRef(
						escenario,
						lastExecution.id,
						`Consulta ${lastExecution.id}`,
					),
				]
			: [],
		`Anotación · ${lastExecution?.id ?? ''}`,
	)

	const search = async () => {
		if (busy) return
		setBusy(true)
		setError('')
		const execution = await executeBvSearch({
			id: nextExecutionId(state.executions.length),
			at: new Date().toISOString(),
			config: applied.config,
			title,
			sessionId: state.sessionId,
			revisionId: applied.id,
			revisionNumber: applied.number,
			origin: 'student',
		})
		try {
			await store.run({ kind: 'record_execution', execution })
			setLastId(execution.id)
		} catch (cause) {
			setError(
				cause instanceof Error
					? cause.message
					: 'No se pudo registrar la búsqueda.',
			)
		}
		if (registry) {
			const refs = escenario
				? [bvSearchRef(escenario, execution.id, `Consulta ${execution.id}`)]
				: []
			void registry.record('test.executed', refs, {
				testId: `search:${execution.id}`,
				source: 'student',
				outcome:
					execution.status === 'ok'
						? 'success'
						: execution.status === 'query_error'
							? 'failure'
							: 'technical-error',
				fixtureId: 'bibliotecaviva-simple-fixtures-1',
				expectedRevision: execution.revisionNumber,
				detail: `${execution.id}: ${execution.status}/${execution.rows.length}`,
			})
			if (execution.status === 'technical_error') {
				void registry.record('technical.incident', refs, {
					code: 'SQLITE_WORKER',
					detail: execution.detail ?? 'Fallo del laboratorio SQLite.',
				})
			}
		}
		setBusy(false)
	}

	const useSearch = (execution: BvExecution) => {
		setTitle(execution.title)
		setLastId(null)
		setError('')
		onViewChange('loans')
	}

	const session = sessionLabel(state.sessionId)

	return (
		<div className={styles.app} {...appTarget}>
			<header className={styles.appHeader}>
				<div className={styles.brand}>
					<BibliotecaVivaIcon size={28} />
					<div>
						<h1>BibliotecaViva</h1>
						<p>Historial de préstamos</p>
					</div>
				</div>
				<section className={styles.session} aria-label="Sesión actual">
					<span className={styles.sessionLabel}>Sesión</span>
					<strong>{session}</strong>
				</section>
			</header>

			<nav className={styles.tabs} aria-label="Vistas de BibliotecaViva">
				<button
					type="button"
					className={view === 'loans' ? styles.tabActive : styles.tab}
					aria-current={view === 'loans' ? 'page' : undefined}
					onClick={() => onViewChange('loans')}
				>
					<BibliotecaVivaIcon size={16} />
					Mis préstamos
				</button>
				<button
					type="button"
					className={view === 'registry' ? styles.tabActive : styles.tab}
					aria-current={view === 'registry' ? 'page' : undefined}
					onClick={() => onViewChange('registry')}
				>
					<RegistroConsultasIcon size={16} />
					Registro de consultas
				</button>
			</nav>

			{view === 'loans' ? (
				<section className={styles.panel} aria-label="Mis préstamos">
					<p className={styles.policy}>{POLICY}</p>
					<form
						className={styles.searchForm}
						onSubmit={(event) => {
							event.preventDefault()
							void search()
						}}
					>
						<label htmlFor="bv-title">Título</label>
						<div className={styles.searchRow}>
							<input
								ref={inputRef}
								id="bv-title"
								type="text"
								value={title}
								placeholder="Escribe parte del título"
								onChange={(event) => setTitle(event.target.value)}
								autoComplete="off"
							/>
							<button type="submit" className={styles.primary} disabled={busy}>
								{busy ? 'Buscando…' : 'Buscar'}
							</button>
						</div>
					</form>
					<p className={styles.revisionLine}>
						Revisión aplicada: <strong>{applied.id}</strong>
						{applied.number === 0
							? ' · versión observada al iniciar'
							: ` · ${applied.label}`}
					</p>
					{error ? (
						<p role="alert" className={styles.error}>
							{error}
						</p>
					) : null}
					{lastExecution ? (
						<div className={styles.results} {...resultTarget}>
							<div className={styles.resultsHead}>
								<h2>Resultados</h2>
								<span data-status={lastExecution.status}>
									{statusLabel(lastExecution.status)}
								</span>
							</div>
							{lastExecution.status === 'ok' ? (
								lastExecution.rows.length ? (
									<LoansTable rows={lastExecution.rows} />
								) : (
									<p className={styles.empty}>
										No se encontraron préstamos para esa búsqueda.
									</p>
								)
							) : (
								<p className={styles.notice}>
									La consulta no devolvió préstamos. Revisa la consulta
									ejecutada y su estado.
								</p>
							)}
							<ExecutionFacts execution={lastExecution} />
						</div>
					) : (
						<p className={styles.idle}>
							Escribe un título y pulsa Buscar para consultar el historial.
						</p>
					)}
				</section>
			) : (
				<section className={styles.panel} aria-label="Registro de consultas">
					<div className={styles.registryHeader}>
						<div>
							<h2>Registro de consultas</h2>
							<p>
								Consultas relacionadas con el reporte y ejecuciones posteriores
								del buscador.
							</p>
						</div>
						<label className={styles.sessionControl}>
							Sesión de prueba
							<select
								value={state.sessionId ?? 'none'}
								onChange={(event) =>
									void store.run({
										kind: 'set_session',
										sessionId:
											event.target.value === 'none' ? null : event.target.value,
									})
								}
							>
								<option value="S101">S101 · Ana Demo</option>
								<option value="S102">S102 · Bruno Demo</option>
								<option value="none">Sin sesión</option>
							</select>
						</label>
					</div>
					<p className={styles.registryHint}>
						Los registros iniciales se conservan sin cambios. Las nuevas
						búsquedas se agregan como ejecuciones posteriores.
					</p>
					<div className={styles.entries}>
						{state.seedReady && state.executions.length === 0 ? (
							<p className={styles.empty}>
								No se pudieron cargar los registros iniciales.
							</p>
						) : null}
						{state.executions.map((execution) => (
							<RegistryEntry
								key={execution.id}
								execution={execution}
								onUse={useSearch}
							/>
						))}
					</div>
				</section>
			)}
			<footer className={styles.footer}>
				<span>Datos sintéticos del laboratorio</span>
				<span>{state.executions.length} ejecuciones registradas</span>
			</footer>
		</div>
	)
}
