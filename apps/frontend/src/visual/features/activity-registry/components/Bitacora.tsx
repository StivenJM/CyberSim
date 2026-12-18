import type { ActivityEventType } from '@cybersim/scenario-contract'
import { useEffect, useMemo, useRef, useState } from 'react'

import { useEscenario } from '../../../common/contexts'
import { useActivityRegistry } from '../ActivityRegistryProvider'
import styles from '../styles/ActivityRegistry.module.css'

const EVENT_LABELS: Record<ActivityEventType, string> = {
	'attempt.started': 'Inicio del intento',
	'session.started': 'Inicio de sesión de uso',
	'session.resumed': 'Reanudación',
	'session.paused': 'Pausa',
	'session.ended': 'Fin de sesión de uso',
	'attempt.abandoned': 'Intento abandonado',
	'delivery.confirmed': 'Entrega confirmada',
	'technical.incident': 'Incidencia técnica',
	'tab.visibility.changed': 'Visibilidad de la pestaña',
	'window.focus.changed': 'Foco de la ventana',
	'interface.screen.entered': 'Pantalla visitada',
	'interface.zone.entered': 'Zona visitada',
	'interface.desktop.entered': 'Escritorio abierto',
	'interface.desktop.left': 'Escritorio cerrado',
	'interface.control.activated': 'Control activado',
	'entity.selected': 'Objeto seleccionado',
	'resource.selected': 'Recurso seleccionado',
	'entity.context-menu.opened': 'Menú contextual abierto',
	'entity.action.chosen': 'Acción del menú',
	'resource.denied': 'Acceso no permitido',
	'tool.opened': 'Herramienta abierta',
	'tool.closed': 'Herramienta cerrada',
	'tool.activated': 'Cambio de herramienta activa',
	'tool.load.failed': 'Error al cargar herramienta',
	'material.open.requested': 'Apertura de archivo solicitada',
	'material.shown': 'Archivo mostrado',
	'material.show.failed': 'Error al mostrar archivo',
	'material.changed': 'Cambio de archivo',
	'action.requested': 'Acción solicitada',
	'action.result': 'Resultado de la acción',
	'change.applied': 'Cambio aplicado',
	'revision.saved': 'Revisión guardada',
	'revision.applied': 'Revisión aplicada',
	'test.executed': 'Prueba ejecutada',
	'aid.shown': 'Ayuda mostrada',
	'feedback.shown': 'Retroalimentación mostrada',
	'note.saved': 'Nota guardada',
	'note.revised': 'Nota revisada',
	'note.archived': 'Nota archivada',
	'note.restored': 'Nota restaurada',
	'diagnosis.sealed': 'Diagnóstico inicial presentado',
	'diagnosis.amended': 'Diagnóstico ampliado',
	'explanation.recorded': 'Explicación posterior registrada',
}

const TALENTO_ANDINO_EVENT_LABELS: Partial<Record<ActivityEventType, string>> =
	{
		'change.applied': 'Cambios aplicados',
		'revision.saved': 'Cambios guardados',
		'revision.applied': 'Cambios aplicados',
	}

function eventLabelFor(
	type: ActivityEventType,
	talentoAndino: boolean,
): string {
	return talentoAndino
		? (TALENTO_ANDINO_EVENT_LABELS[type] ?? EVENT_LABELS[type])
		: EVENT_LABELS[type]
}

function formatTime(value: string): string {
	const date = new Date(value)
	const now = Date.now()
	const delta = Math.max(0, now - date.getTime())
	const minutes = Math.floor(delta / 60_000)
	const relative =
		minutes < 1
			? 'hace menos de un minuto'
			: minutes < 60
				? `hace ${minutes} min`
				: minutes < 1_440
					? `hace ${Math.floor(minutes / 60)} h`
					: `hace ${Math.floor(minutes / 1_440)} d`
	return `${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · ${relative}`
}

function contentOf(event: {
	payload: Readonly<Record<string, unknown>>
}): string {
	const payload = event.payload
	for (const key of [
		'actionId',
		'toolId',
		'materialId',
		'testId',
		'noteId',
		'diagnosisId',
		'entityId',
		'reason',
		'state',
		'route',
		'zoneId',
		'controlId',
	]) {
		const value = payload[key]
		if (typeof value === 'string' && value) return value
	}
	return ''
}

export function Bitacora() {
	const registry = useActivityRegistry()
	const { escenario } = useEscenario()
	const isTalentoAndino =
		escenario?.exercise?.caseId === 'cwe-434-talentoandino'
	const closeRef = useRef<HTMLButtonElement>(null)
	const [tab, setTab] = useState<'notes' | 'activity'>('notes')
	const [query, setQuery] = useState('')
	const [noteFilter, setNoteFilter] = useState<
		'all' | 'observation' | 'action'
	>('all')
	const [amendment, setAmendment] = useState('')
	const [notice, setNotice] = useState<string | null>(null)

	useEffect(() => {
		if (!registry.bitacoraOpen) return
		closeRef.current?.focus()
		void registry.refreshNotes()
		void registry.refreshActivity()
		void registry.refreshDiagnosis()
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key === 'Escape') {
				event.stopPropagation()
				registry.setBitacoraOpen(false)
			}
		}
		document.addEventListener('keydown', onKeyDown, true)
		return () => document.removeEventListener('keydown', onKeyDown, true)
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [registry.bitacoraOpen])

	const visibleNotes = useMemo(() => {
		const normalized = query.trim().toLowerCase()
		return registry.notes
			.filter((note) => note.state === 'active')
			.filter((note) => {
				if (noteFilter === 'all') return true
				return (note.revisions.at(-1)?.noteType ?? 'observation') === noteFilter
			})
			.filter((note) => {
				if (!normalized) return true
				const latest = note.revisions.at(-1)
				return (
					(note.title ?? '').toLowerCase().includes(normalized) ||
					(latest?.text ?? '').toLowerCase().includes(normalized) ||
					(latest?.resourceRefs ?? []).some((ref) =>
						ref.label.toLowerCase().includes(normalized),
					)
				)
			})
			.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
	}, [noteFilter, query, registry.notes])

	const initialDiagnosis = registry.diagnosis.find(
		(entry) => entry.kind === 'initial',
	)
	const laterDiagnosis = registry.diagnosis.filter(
		(entry) => entry.kind !== 'initial',
	)

	if (!registry.bitacoraOpen) return null

	const syncLabel =
		registry.syncState === 'synchronized'
			? 'Todo sincronizado'
			: registry.syncState === 'pending'
				? `${registry.pendingCount} cambios pendientes`
				: registry.syncState === 'offline'
					? 'Sin conexión; los cambios se sincronizarán automáticamente'
					: registry.syncState === 'conflict'
						? 'Sincronizando…'
						: 'Sincronización bloqueada'

	return (
		<>
			<button
				type="button"
				className={styles.backdrop}
				aria-label="Cerrar bitácora"
				onClick={() => registry.setBitacoraOpen(false)}
			/>
			<aside
				className={styles.drawer}
				role="dialog"
				aria-modal="true"
				aria-label="Bitácora"
			>
				<header className={styles.drawerHeader}>
					<div>
						<p className={styles.meta}>Registro del intento</p>
						<h2 className={styles.drawerTitle}>Bitácora</h2>
					</div>
					<button
						ref={closeRef}
						type="button"
						className={styles.iconButton}
						onClick={() => registry.setBitacoraOpen(false)}
						aria-label="Cerrar bitácora"
						title="Cerrar"
					>
						✕
					</button>
				</header>
				<div className={styles.tabs} role="tablist" aria-label="Secciones">
					{[
						['notes', 'Notas'],
						['activity', 'Actividad'],
					].map(([id, label]) => (
						<button
							key={id}
							type="button"
							role="tab"
							aria-selected={tab === id}
							className={styles.tab}
							onClick={() => setTab(id as typeof tab)}
						>
							{label}
						</button>
					))}
				</div>
				<div className={styles.tabBody}>
					{registry.storageWarning ? (
						<p className={`${styles.banner} ${styles.bannerError}`}>
							{registry.storageWarning}
						</p>
					) : null}
					<p className={styles.statusLine}>
						<span
							className={`${styles.dot} ${
								registry.syncState === 'synchronized'
									? ''
									: registry.syncState === 'pending'
										? styles.dotPending
										: styles.dotError
							}`}
						/>
						<span>{syncLabel}</span>
					</p>

					{tab === 'notes' ? (
						<section aria-label="Notas">
							<div className={styles.toolbar}>
								<input
									className={styles.input}
									placeholder="Buscar en tus notas"
									aria-label="Buscar en tus notas"
									value={query}
									onChange={(event) => setQuery(event.target.value)}
								/>
							</div>
							<fieldset className={styles.filterGroup}>
								<legend className={styles.visuallyHidden}>
									Filtrar notas por tipo
								</legend>
								{(
									[
										['all', 'Todas'],
										['observation', 'Observaciones'],
										['action', 'Acciones'],
									] as const
								).map(([value, label]) => (
									<button
										key={value}
										type="button"
										className={styles.filterButton}
										data-active={noteFilter === value}
										data-note-type={value === 'all' ? undefined : value}
										aria-pressed={noteFilter === value}
										onClick={() => setNoteFilter(value)}
									>
										{label}
									</button>
								))}
							</fieldset>
							<button
								type="button"
								className={styles.primaryButton}
								onClick={() => void registry.openGeneralAnnotation()}
								disabled={!registry.canWrite}
								style={{ marginBottom: 12 }}
							>
								Crear nota general
							</button>
							{visibleNotes.length === 0 ? (
								<p className={styles.meta}>
									No hay notas que coincidan con la búsqueda.
								</p>
							) : (
								visibleNotes.map((note) => {
									const latest = note.revisions.at(-1)
									const noteType = latest?.noteType ?? 'observation'
									return (
										<button
											key={note.id}
											type="button"
											className={styles.noteRow}
											onClick={() => registry.openNote(note)}
										>
											<span className={styles.noteTitle}>
												<span>{note.title ?? 'Anotación'}</span>
												<span
													className={styles.noteTypeChip}
													data-note-type={noteType}
												>
													{noteType === 'action' ? 'Acciones' : 'Observaciones'}
												</span>
											</span>
											<p className={styles.excerpt}>{latest?.text ?? ''}</p>
											<span className={styles.meta}>
												{latest?.resourceRefs
													.map((ref) => ref.label)
													.join(' · ') || 'Caso completo'}{' '}
												· {formatTime(note.updatedAt)}
											</span>
										</button>
									)
								})
							)}
						</section>
					) : null}

					{tab === 'activity' ? (
						<section aria-label="Actividad">
							{registry.activity.length === 0 ? (
								<p className={styles.meta}>
									Todavía no hay actuaciones registradas.
								</p>
							) : (
								registry.activity.map((event) => (
									<div key={event.eventId} className={styles.eventRow}>
										<span className={styles.eventTime}>
											{new Date(event.occurredAtClient).toLocaleTimeString([], {
												hour: '2-digit',
												minute: '2-digit',
											})}
										</span>
										<div className={styles.eventBody}>
											<strong>
												{eventLabelFor(event.type, isTalentoAndino)}
											</strong>
											{contentOf(event) ? (
												<span className={styles.meta}>
													{' '}
													· {contentOf(event)}
												</span>
											) : null}
											<p className={styles.meta}>
												{event.resourceRefs
													.map((ref) => ref.label)
													.join(' · ') || 'Intento'}
												{' · '}
												{formatTime(event.occurredAtClient)}
												{event.late ? ' · recibido tarde' : ''}
											</p>
										</div>
									</div>
								))
							)}
							{registry.activityCursor !== null ? (
								<button
									type="button"
									className={styles.secondaryButton}
									onClick={() => void registry.loadMoreActivity()}
									style={{ marginTop: 12 }}
								>
									Cargar más
								</button>
							) : null}
						</section>
					) : null}

					{tab === 'notes' ? (
						<details className={styles.deliverableHistory}>
							<summary>Entregas y explicaciones</summary>
							<div>
								{!initialDiagnosis ? (
									<p className={styles.meta}>
										Este escenario todavía no tiene un diagnóstico presentado.
										Cuando lo presentes, su versión quedará conservada en modo
										lectura.
									</p>
								) : (
									<div>
										<p className={styles.label}>Diagnóstico presentado</p>
										<p className={styles.revision}>
											{initialDiagnosis.text ||
												'Presentado sin notas ni comentario adicional.'}
										</p>
										<p className={styles.meta}>
											{initialDiagnosis.citedRefs
												.map((ref) => ref.label)
												.join(' · ') || 'Sin elemento asociado'}{' '}
											· {formatTime(initialDiagnosis.sealedAtServer)}
										</p>
									</div>
								)}
								{laterDiagnosis.map((entry) => (
									<div key={entry.id} className={styles.revision}>
										<p className={styles.meta}>
											{entry.kind === 'explanation'
												? 'Explicación posterior'
												: 'Ampliación'}{' '}
											· {formatTime(entry.sealedAtServer)}
										</p>
										<p>{entry.text}</p>
									</div>
								))}
								{initialDiagnosis ? (
									<div style={{ marginTop: 16 }}>
										<label className={styles.label} htmlFor="amendment-text">
											Añadir una explicación posterior
										</label>
										<textarea
											id="amendment-text"
											className={styles.textarea}
											value={amendment}
											onChange={(event) => setAmendment(event.target.value)}
										/>
										<button
											type="button"
											className={styles.secondaryButton}
											disabled={!registry.canWrite || !amendment.trim()}
											onClick={() => {
												void registry
													.saveDiagnosis(
														'explanation',
														amendment,
														initialDiagnosis.citedRefs,
													)
													.then((entry) => {
														if (entry) {
															setAmendment('')
															setNotice(
																'Explicación registrada como un nuevo registro.',
															)
														} else {
															setNotice(
																'La explicación quedó pendiente en este navegador.',
															)
														}
													})
											}}
											style={{ marginTop: 8 }}
										>
											Registrar explicación
										</button>
									</div>
								) : null}
								{notice ? <p className={styles.banner}>{notice}</p> : null}
								{registry.delivery ? (
									<div>
										<p className={styles.label}>Entrega</p>
										<p className={styles.meta}>
											Confirmada el{' '}
											{new Date(
												registry.delivery.deliveredAtServer,
											).toLocaleString()}
											{isTalentoAndino
												? ''
												: ` · versión ${registry.delivery.snapshotVersion}`}
										</p>
										<pre className={styles.chip}>
											{registry.delivery.contentHash}
										</pre>
									</div>
								) : null}
							</div>
						</details>
					) : null}
				</div>
			</aside>
		</>
	)
}
