import type { BvExecution, BvLoanRow } from '@cybersim/exercises'
import { useEffect, useRef, useState } from 'react'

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
	S101: 'Ana',
	S102: 'Bruno',
	S103: 'Cora',
}

const POLICY =
	'Realiza la busqueda de tus prestamos. Con el título vacío, se muestra todo tu historial.'

function studentName(sessionId: string | null): string {
	if (!sessionId) return 'Sin sesión'
	return STUDENTS[sessionId] ?? sessionId
}

function statusLabel(status: BvExecution['status']): string {
	switch (status) {
		case 'ok':
			return 'Completada'
		case 'unauthenticated':
			return 'Sin sesión'
		case 'query_error':
			return 'Error de consulta'
		case 'technical_error':
			return 'Fallo del simulador'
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
						<th scope="col">Título</th>
						<th scope="col">Autor</th>
						<th scope="col">Estudiante</th>
						<th scope="col">Fecha</th>
					</tr>
				</thead>
				<tbody>
					{rows.map((row) => (
						<tr key={row.loan_id}>
							<td>{row.loan_id}</td>
							<td>{row.title}</td>
							<td>{row.author}</td>
							<td>{studentName(row.student_id)}</td>
							<td>{row.loan_date}</td>
						</tr>
					))}
				</tbody>
			</table>
		</div>
	)
}

function ExecutionDetails({ execution }: { readonly execution: BvExecution }) {
	const hasError =
		execution.status === 'query_error' || execution.status === 'technical_error'
	return (
		<dl className={styles.facts}>
			<div>
				<dt>Hora</dt>
				<dd>{formatTime(execution.at)}</dd>
			</div>
			<div>
				<dt>Sesión</dt>
				<dd>{studentName(execution.session)}</dd>
			</div>
			<div>
				<dt>Texto buscado</dt>
				<dd>
					<code>{execution.title || 'Campo vacío'}</code>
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
			<div className={styles.factsWide}>
				<dt>Consulta ejecutada</dt>
				<dd>
					<code className={styles.sql}>
						{execution.sql ?? 'No se ejecutó una consulta'}
					</code>
				</dd>
			</div>
			{hasError && execution.detail ? (
				<div className={styles.factsWide}>
					<dt>Detalle del error</dt>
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
	const title = execution.title.trim()
	return (
		<details className={styles.entry} {...annotationTarget}>
			<summary className={styles.entrySummary}>
				<span className={styles.entryTime}>{formatTime(execution.at)}</span>
				<span className={styles.entrySession}>
					{studentName(execution.session)}
				</span>
				<span className={styles.entryTitle}>
					{title || <span className={styles.reportChip}>Campo vacío</span>}
				</span>
				<span className={styles.entryStatus} data-status={execution.status}>
					{statusLabel(execution.status)}
				</span>
			</summary>
			<div className={styles.entryBody}>
				<ExecutionDetails execution={execution} />
				<div className={styles.entryActions}>
					<button
						type="button"
						className={styles.secondary}
						onClick={() => onUse(execution)}
						disabled={execution.session === null}
					>
						Copiar a Mis préstamos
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
	const [lastResult, setLastResult] = useState<BvExecution | null>(null)
	const inputRef = useRef<HTMLInputElement>(null)
	const applied = state.appliedRevision
	const locked = state.reportSubmitted || state.artifactSubmitted
	const serviceStopped = state.serviceStatus === 'stopped'

	useEffect(() => {
		if (view === 'loans') inputRef.current?.focus()
	}, [view])

	const appTarget = useAnnotationTarget(
		escenario ? [bvApplicationRef(escenario)] : [],
		'Anotación · Portal BibliotecaViva',
	)
	const resultTarget = useAnnotationTarget(
		escenario && lastResult
			? [bvSearchRef(escenario, lastResult.id, `Consulta ${lastResult.id}`)]
			: [],
		`Anotación · ${lastResult?.id ?? ''}`,
	)

	const search = async () => {
		if (busy || locked) return
		const current = store.getSnapshot().state
		if (current.serviceStatus === 'stopped') return
		setBusy(true)
		setError('')
		const searchRevision = current.appliedRevision
		const sessionId = current.sessionId
		const execution = await executeBvSearch({
			id: nextExecutionId(current.executions.length),
			at: new Date().toISOString(),
			config: searchRevision.config,
			title,
			sessionId,
			revisionId: searchRevision.id,
			revisionNumber: searchRevision.number,
			origin: 'student',
		})
		try {
			await store.run({ kind: 'record_execution', execution })
			setLastResult(execution)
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
		} catch {
			setError('No se pudo guardar esta búsqueda en el registro.')
		}
		setBusy(false)
	}

	const useSearch = (execution: BvExecution) => {
		setTitle(execution.title)
		setLastResult(null)
		setError('')
		onViewChange('loans')
	}

	const staleResult =
		lastResult !== null && lastResult.revisionId !== applied.id

	return (
		<div className={styles.app} {...appTarget}>
			<header className={styles.appHeader}>
				<div className={styles.brand}>
					<BibliotecaVivaIcon size={28} />
					<h1>BibliotecaViva</h1>
				</div>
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
					{serviceStopped ? (
						<p role="status" className={styles.notice}>
							El servicio web está detenido. La búsqueda no está disponible.
						</p>
					) : null}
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
							<button
								type="submit"
								className={styles.primary}
								disabled={busy || locked || serviceStopped}
							>
								{busy ? 'Buscando…' : 'Buscar'}
							</button>
						</div>
					</form>
					{error ? (
						<p role="alert" className={styles.error}>
							{error}
						</p>
					) : null}
					{lastResult ? (
						staleResult ? (
							<p className={styles.notice}>
								Este resultado es de una búsqueda anterior al último cambio.
								Vuelve a buscar para ver el resultado actual
							</p>
						) : (
							<div className={styles.results} {...resultTarget}>
								<div className={styles.resultsHead}>
									<h2>Resultados</h2>
								</div>
								{lastResult.status === 'ok' ? (
									lastResult.rows.length ? (
										<LoansTable rows={lastResult.rows} />
									) : (
										<p className={styles.empty}>
											No se encontraron préstamos para esa búsqueda.
										</p>
									)
								) : lastResult.status === 'unauthenticated' ? (
									<p className={styles.notice}>
										Inicia una sesión de prueba para buscar.
									</p>
								) : lastResult.status === 'query_error' ? (
									<p className={styles.notice}>
										El buscador no pudo completar esta consulta. Puedes ver el
										detalle en el Registro de consultas.
									</p>
								) : (
									<p className={styles.notice}>
										No se pudo ejecutar la búsqueda por un fallo del simulador.
									</p>
								)}
							</div>
						)
					) : null}
				</section>
			) : (
				<section className={styles.panel} aria-label="Registro de consultas">
					<div className={styles.registryHeader}>
						<div>
							<h2>Registro de consultas</h2>
							<p>
								Aquí están las búsquedas del aviso y las que hagas en el portal.
							</p>
						</div>
					</div>
					<div className={styles.entries}>
						{!state.seedReady ? (
							<p className={styles.empty}>Cargando las búsquedas del aviso…</p>
						) : state.executions.length === 0 ? (
							<p className={styles.empty}>
								No se pudieron cargar las búsquedas del aviso.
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
		</div>
	)
}
