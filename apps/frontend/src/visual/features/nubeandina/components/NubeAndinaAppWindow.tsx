import { ND_LEGACY_VIEW_FORMAT_MESSAGE } from '@cybersim/exercises'
import {
	ArrowLeft,
	CalendarDays,
	ChevronLeft,
	ChevronRight,
	MapPin,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useEscenario } from '../../../common/contexts'
import { useOptionalActivityRegistry } from '../../activity-registry/ActivityRegistryProvider'
import { useAnnotationTarget } from '../../activity-registry/annotationTarget'
import { ndApplicationRef } from '../activity'
import {
	ND_EVENT_AREA_LABELS,
	ND_EVENT_PAGE_SIZES,
	ND_EVENT_STATUS_LABELS,
	ND_EVENTS,
	type NdEvent,
	type NdEventArea,
	ndActivityPage,
	ndEventActivityStatusLabel,
	ndEventById,
	ndLatestEventSession,
} from '../data/events'
import {
	executeNdSavedSession,
	issueNdSavedSession,
	ndSavedFormatForRevision,
	nextExecutionId,
} from '../engine'
import { useNubeAndinaCase } from '../hooks/useNubeAndinaCase'
import { useNubeAndinaSeeds } from '../hooks/useNubeAndinaSeeds'
import styles from '../styles/NubeAndinaApp.module.css'
import { NubeAndinaIcon } from './NubeAndinaIcon'

const RECOVERY_SUCCESS = 'Continuaste donde dejaste tu trabajo.'
const RECOVERY_FAILED =
	'No se pudo recuperar tu vista de trabajo. Inténtalo de nuevo.'
const SAVE_FAILED =
	'No se pudo guardar tu vista de trabajo. Inténtalo de nuevo.'
const SERVICE_STOPPED =
	'El servicio está detenido. Puedes iniciarlo desde Despliegue.'
const READ_ONLY = 'Esta entrega es de solo lectura.'

type WorkspaceStatus = 'idle' | 'loading' | 'ready' | 'error'
type SaveStatus = 'idle' | 'saving' | 'saved' | 'error'

interface EventWorkspace {
	readonly eventId: string
	readonly track: NdEventArea
	readonly pageSize: number
	readonly template: 'basic' | 'report'
	readonly theme: 'light' | 'dark'
}

const AREAS: readonly NdEventArea[] = ['security', 'design', 'infra']

function isArea(value: unknown): value is NdEventArea {
	return value === 'security' || value === 'design' || value === 'infra'
}

function isPageSize(value: unknown): value is number {
	return (
		typeof value === 'number' &&
		Number.isInteger(value) &&
		value >= 1 &&
		value <= 50
	)
}

export function NubeAndinaAppWindow() {
	const { state, store } = useNubeAndinaCase()
	useNubeAndinaSeeds()
	const { escenario } = useEscenario()
	const registry = useOptionalActivityRegistry()
	const writable = registry ? registry.canWrite : true
	const frozen = state.artifactSubmitted || state.reportSubmitted
	const locked = !writable || frozen
	const stopped = state.serviceStatus === 'stopped'
	const canInteract = !locked && !stopped

	const [activeEventId, setActiveEventId] = useState<string | null>(null)
	const [workspace, setWorkspace] = useState<EventWorkspace | null>(null)
	const [workspaceStatus, setWorkspaceStatus] =
		useState<WorkspaceStatus>('idle')
	const [restoreError, setRestoreError] = useState('')
	const [recoveryNotice, setRecoveryNotice] = useState('')
	const [page, setPage] = useState(1)
	const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle')
	const [saveError, setSaveError] = useState('')
	const [leaving, setLeaving] = useState(false)

	const openTokenRef = useRef(0)
	const saveSeqRef = useRef(0)
	const saveChainRef = useRef<Promise<void>>(Promise.resolve())
	const mountedRef = useRef(true)

	useEffect(() => {
		mountedRef.current = true
		return () => {
			mountedRef.current = false
			openTokenRef.current += 1
		}
	}, [])

	const appTarget = useAnnotationTarget(
		escenario ? [ndApplicationRef(escenario, 'NubeAndina')] : [],
		'Anotación · NubeAndina',
	)

	const activeEvent = ndEventById(activeEventId)

	const openEvent = async (event: NdEvent) => {
		if (!canInteract) return
		const token = openTokenRef.current + 1
		openTokenRef.current = token
		setActiveEventId(event.id)
		setWorkspace(null)
		setWorkspaceStatus('loading')
		setRestoreError('')
		setRecoveryNotice('')
		setSaveError('')
		setSaveStatus('idle')
		setPage(1)
		try {
			await saveChainRef.current.catch(() => undefined)
			const before = store.getSnapshot().state
			if (before.serviceStatus === 'stopped') {
				if (mountedRef.current && openTokenRef.current === token) {
					setWorkspaceStatus('error')
					setRestoreError(SERVICE_STOPPED)
				}
				return
			}
			let session = ndLatestEventSession(before.savedSessions, event.id)
			const hadSavedView = Boolean(session)
			if (!session) {
				session = await issueNdSavedSession({
					form: {
						sessionName: event.name,
						track: event.initialView.track,
						pageSize: event.initialView.pageSize,
						template: event.initialView.template,
						theme: event.initialView.theme,
					},
					savedSessions: before.savedSessions,
					at: new Date().toISOString(),
					eventId: event.id,
					format: ndSavedFormatForRevision(before.appliedRevision),
				})
				if (openTokenRef.current !== token) return
				await store.run({ kind: 'add_saved_session', session })
				if (openTokenRef.current !== token) return
			}
			const current = store.getSnapshot().state
			const latest =
				ndLatestEventSession(current.savedSessions, event.id) ?? session
			const execution = await executeNdSavedSession({
				id: nextExecutionId(current.executions),
				at: new Date().toISOString(),
				session: latest,
				revision: current.appliedRevision,
				savedSessions: current.savedSessions,
			})
			await store.run({ kind: 'record_execution', execution })
			if (!mountedRef.current || openTokenRef.current !== token) return
			if (execution.reason === 'legacy_format') {
				setWorkspace({
					eventId: event.id,
					track: event.initialView.track,
					pageSize: event.initialView.pageSize,
					template: event.initialView.template,
					theme: event.initialView.theme,
				})
				setWorkspaceStatus('ready')
				setRecoveryNotice(ND_LEGACY_VIEW_FORMAT_MESSAGE)
				return
			}
			if (execution.status !== 'ok') {
				setWorkspace(null)
				setWorkspaceStatus('error')
				setRestoreError(RECOVERY_FAILED)
				return
			}
			const track = execution.after.filters?.track
			const pageSize = execution.after.filters?.pageSize
			if (!isArea(track) || !isPageSize(pageSize)) {
				setWorkspace(null)
				setWorkspaceStatus('error')
				setRestoreError(RECOVERY_FAILED)
				return
			}
			setWorkspace({
				eventId: event.id,
				track,
				pageSize,
				template: execution.after.template === 'report' ? 'report' : 'basic',
				theme: execution.after.theme === 'light' ? 'light' : 'dark',
			})
			setWorkspaceStatus('ready')
			setRecoveryNotice(hadSavedView ? RECOVERY_SUCCESS : '')
		} catch {
			if (!mountedRef.current || openTokenRef.current !== token) return
			setWorkspace(null)
			setWorkspaceStatus('error')
			setRestoreError(RECOVERY_FAILED)
		}
	}

	const persistView = (target: EventWorkspace, event: NdEvent) => {
		const seq = saveSeqRef.current + 1
		saveSeqRef.current = seq
		setSaveStatus('saving')
		setSaveError('')
		const task = saveChainRef.current
			.catch(() => undefined)
			.then(async () => {
				if (saveSeqRef.current !== seq) return
				try {
					const current = store.getSnapshot().state
					if (current.serviceStatus === 'stopped') {
						throw new Error('service_stopped')
					}
					const session = await issueNdSavedSession({
						form: {
							sessionName: event.name,
							track: target.track,
							pageSize: target.pageSize,
							template: target.template,
							theme: target.theme,
						},
						savedSessions: current.savedSessions,
						at: new Date().toISOString(),
						eventId: event.id,
						format: ndSavedFormatForRevision(current.appliedRevision),
					})
					if (saveSeqRef.current !== seq) return
					await store.run({ kind: 'add_saved_session', session })
					if (!mountedRef.current || saveSeqRef.current !== seq) return
					setSaveStatus('saved')
					setSaveError('')
				} catch {
					if (!mountedRef.current || saveSeqRef.current !== seq) return
					setSaveStatus('error')
					setSaveError(SAVE_FAILED)
				}
			})
		saveChainRef.current = task
	}

	const updateView = (
		patch: Partial<Pick<EventWorkspace, 'track' | 'pageSize'>>,
	) => {
		if (!workspace || !activeEvent || !canInteract) return
		const next: EventWorkspace = { ...workspace, ...patch }
		setWorkspace(next)
		setPage(1)
		persistView(next, activeEvent)
	}

	const retrySave = () => {
		if (!workspace || !activeEvent || !canInteract) return
		persistView(workspace, activeEvent)
	}

	const backToEvents = async () => {
		if (leaving) return
		openTokenRef.current += 1
		setLeaving(true)
		try {
			await saveChainRef.current.catch(() => undefined)
		} finally {
			if (mountedRef.current) {
				setLeaving(false)
				setActiveEventId(null)
				setWorkspace(null)
				setWorkspaceStatus('idle')
				setRestoreError('')
				setRecoveryNotice('')
				setSaveError('')
				setSaveStatus('idle')
				setPage(1)
			}
		}
	}

	const activityPage =
		activeEvent && workspace
			? ndActivityPage(activeEvent, workspace.track, workspace.pageSize, page)
			: null
	const pageSizeOptions =
		workspace &&
		!(ND_EVENT_PAGE_SIZES as readonly number[]).includes(workspace.pageSize)
			? [...ND_EVENT_PAGE_SIZES, workspace.pageSize].sort(
					(left, right) => left - right,
				)
			: ND_EVENT_PAGE_SIZES

	const brand = (
		<header className={styles.appHeader}>
			<div className={styles.brand}>
				<NubeAndinaIcon size={30} />
				<div>
					<h1>NubeAndina</h1>
					<p>Gestión de eventos</p>
				</div>
			</div>
		</header>
	)

	if (!activeEvent) {
		return (
			<div
				className={styles.app}
				data-testid="nubeandina-portal"
				{...appTarget}
			>
				{brand}
				<main className={styles.portalMain}>
					<div className={styles.pageIntro}>
						<h2>Mis eventos</h2>
						<p>Consulta tus eventos y continúa organizando sus actividades.</p>
					</div>
					{stopped ? (
						<p role="status" className={styles.notice}>
							{SERVICE_STOPPED}
						</p>
					) : null}
					{locked ? <p className={styles.notice}>{READ_ONLY}</p> : null}
					<ul className={styles.eventList} aria-label="Tus eventos">
						{ND_EVENTS.map((event) => {
							const headingId = `nd-event-${event.id}`
							return (
								<li key={event.id} className={styles.eventRow}>
									<div className={styles.eventDate} aria-hidden="true">
										<span>{event.day}</span>
										<small>{event.month}</small>
									</div>
									<div className={styles.eventMain}>
										<div className={styles.eventHeading}>
											<h3 id={headingId}>{event.name}</h3>
											{event.code ? (
												<span className={styles.muted}>{event.code}</span>
											) : null}
											<span
												className={styles.statusBadge}
												data-status={event.status}
											>
												{ND_EVENT_STATUS_LABELS[event.status]}
											</span>
										</div>
										<p className={styles.eventMeta}>
											<CalendarDays size={14} aria-hidden="true" />
											<time dateTime={event.dateIso}>{event.dateLabel}</time>
											<span aria-hidden="true">·</span>
											<MapPin size={14} aria-hidden="true" />
											<span>{event.location}</span>
										</p>
										<p className={styles.eventSummary}>{event.summary}</p>
									</div>
									<div className={styles.eventAction}>
										<button
											type="button"
											className={styles.primary}
											disabled={!canInteract || leaving}
											aria-describedby={headingId}
											onClick={() => void openEvent(event)}
										>
											Abrir evento
										</button>
									</div>
								</li>
							)
						})}
					</ul>
				</main>
			</div>
		)
	}

	return (
		<div className={styles.app} data-testid="nubeandina-portal" {...appTarget}>
			{brand}
			<main className={styles.portalMain}>
				<div className={styles.workspaceBar}>
					<button
						type="button"
						className={styles.backButton}
						disabled={leaving}
						onClick={() => void backToEvents()}
					>
						<ArrowLeft size={16} aria-hidden="true" />
						{leaving ? 'Volviendo…' : 'Volver a Mis eventos'}
					</button>
				</div>

				<article className={styles.workspace} aria-labelledby="nd-event-title">
					<header className={styles.eventWorkspaceHeader}>
						<div className={styles.eventHeading}>
							<span
								className={styles.statusBadge}
								data-status={activeEvent.status}
							>
								{ND_EVENT_STATUS_LABELS[activeEvent.status]}
							</span>
							<h2 id="nd-event-title">{activeEvent.name}</h2>
						</div>
						<p className={styles.eventDescription}>{activeEvent.summary}</p>
						<dl className={styles.eventFacts}>
							{activeEvent.code ? (
								<div>
									<dt>Código</dt>
									<dd>{activeEvent.code}</dd>
								</div>
							) : null}
							<div>
								<dt>Fecha</dt>
								<dd>
									<time dateTime={activeEvent.dateIso}>
										{activeEvent.dateLabel}
									</time>
								</dd>
							</div>
							<div>
								<dt>Estado</dt>
								<dd>{ND_EVENT_STATUS_LABELS[activeEvent.status]}</dd>
							</div>
							<div>
								<dt>Lugar</dt>
								<dd>{activeEvent.location}</dd>
							</div>
						</dl>
					</header>

					{stopped ? (
						<p role="status" className={styles.notice}>
							{SERVICE_STOPPED}
						</p>
					) : null}
					{locked ? <p className={styles.notice}>{READ_ONLY}</p> : null}

					{workspaceStatus === 'loading' ? (
						<section
							className={styles.workspaceLoading}
							aria-label="Actividades del evento"
						>
							<p role="status" className={styles.muted}>
								Recuperando tu vista de trabajo…
							</p>
							<div className={styles.skeletonList} aria-hidden="true">
								{['skeleton-1', 'skeleton-2', 'skeleton-3'].map((key) => (
									<div key={key} className={styles.skeletonRow}>
										<span />
										<span />
									</div>
								))}
							</div>
						</section>
					) : null}

					{workspaceStatus === 'error' ? (
						<section className={styles.workspaceError} role="alert">
							<p>{restoreError || RECOVERY_FAILED}</p>
							<button
								type="button"
								className={styles.secondary}
								disabled={!canInteract}
								onClick={() => void openEvent(activeEvent)}
							>
								Reintentar
							</button>
						</section>
					) : null}

					{workspaceStatus === 'ready' && workspace && activityPage ? (
						<>
							{recoveryNotice ? (
								<p role="status" className={styles.recoveryNotice}>
									{recoveryNotice}
								</p>
							) : null}
							<section
								className={styles.workspacePanel}
								aria-labelledby="nd-activities-title"
							>
								<div className={styles.activitiesHeader}>
									<div>
										<h3 id="nd-activities-title">Actividades del evento</h3>
										<p className={styles.muted}>
											Consulta el programa y ajusta cómo lo ves.
										</p>
									</div>
								</div>

								<div className={styles.viewControls}>
									<label className={styles.field}>
										<span>Área</span>
										<select
											value={workspace.track}
											disabled={!canInteract}
											onChange={(event) =>
												updateView({
													track: event.target.value as NdEventArea,
												})
											}
										>
											{AREAS.map((area) => (
												<option key={area} value={area}>
													{ND_EVENT_AREA_LABELS[area]}
												</option>
											))}
										</select>
									</label>
									<label className={styles.field}>
										<span>Resultados por página</span>
										<select
											value={workspace.pageSize}
											disabled={!canInteract}
											onChange={(event) =>
												updateView({
													pageSize: Number(event.target.value),
												})
											}
										>
											{pageSizeOptions.map((size) => (
												<option key={size} value={size}>
													{size}
												</option>
											))}
										</select>
									</label>
									<p
										role="status"
										aria-live="polite"
										className={styles.viewStatus}
									>
										{saveStatus === 'saving'
											? 'Guardando tu vista…'
											: saveStatus === 'saved'
												? 'Vista de trabajo guardada.'
												: ''}
									</p>
								</div>
								{saveError ? (
									<div role="alert" className={styles.errorRow}>
										<p className={styles.error}>{saveError}</p>
										<button
											type="button"
											className={styles.secondary}
											disabled={!canInteract}
											onClick={retrySave}
										>
											Reintentar
										</button>
									</div>
								) : null}

								<div className={styles.activitiesSummary}>
									<p role="status" aria-live="polite">
										Mostrando {activityPage.from}–{activityPage.to} de{' '}
										{activityPage.total} actividades
									</p>
									{activityPage.totalPages > 1 ? (
										<span>
											Página {activityPage.page} de {activityPage.totalPages}
										</span>
									) : null}
								</div>

								{activityPage.items.length === 0 ? (
									<p className={styles.empty}>
										No hay actividades para esta área.
									</p>
								) : (
									<ul className={styles.activityList}>
										{activityPage.items.map((activity) => (
											<li key={activity.id} className={styles.activityRow}>
												<span className={styles.activityTime}>
													{activity.time}
												</span>
												<div className={styles.activityMain}>
													<strong>{activity.title}</strong>
													<span>{activity.location}</span>
												</div>
												<span className={styles.areaBadge}>
													{ND_EVENT_AREA_LABELS[activity.area]}
												</span>
												<span
													className={styles.activityStatus}
													data-status={activity.status}
												>
													{ndEventActivityStatusLabel(activity.status)}
												</span>
											</li>
										))}
									</ul>
								)}

								<div className={styles.pagination}>
									<button
										type="button"
										className={styles.secondary}
										disabled={activityPage.page <= 1}
										onClick={() =>
											setPage((current) => Math.max(1, current - 1))
										}
									>
										<ChevronLeft size={16} aria-hidden="true" />
										Anterior
									</button>
									<button
										type="button"
										className={styles.secondary}
										disabled={activityPage.page >= activityPage.totalPages}
										onClick={() =>
											setPage((current) =>
												Math.min(activityPage.totalPages, current + 1),
											)
										}
									>
										Siguiente
										<ChevronRight size={16} aria-hidden="true" />
									</button>
								</div>
							</section>
						</>
					) : null}
				</article>
			</main>
		</div>
	)
}
