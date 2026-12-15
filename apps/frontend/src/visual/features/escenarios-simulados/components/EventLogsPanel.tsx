import type React from 'react'
import { useEffect } from 'react'
import type { LogCategory } from '../../../../shared/types/LogCategory'
import { useEscenario } from '../../../common/contexts'
import { useOptionalActivityRegistry } from '../../activity-registry/ActivityRegistryProvider'
import { CaseNotificationsList } from '../../case-notifications/components/CaseNotificationsList'
import { CaseNotificationToast } from '../../case-notifications/components/CaseNotificationToast'
import { caseNotificationScope } from '../../case-notifications/scope'
import { useCaseNotifications } from '../../case-notifications/useCaseNotifications'
import { useECSSceneContext } from '../context/ECSSceneContext'
import styles from '../styles/EventLogsPanel.module.css'
import {
	obtenerColorCategoria,
	obtenerIconoCategoria,
} from '../utils/getCategoryDetails'

const LogItem = (log: {
	numero: string
	content: string
	category: string
}) => (
	<article
		className={styles.logItem}
		style={{
			borderLeft: `2px solid ${obtenerColorCategoria(log.category as LogCategory)}`,
		}}
	>
		<div
			className={styles.logItemTime}
			style={{ color: obtenerColorCategoria(log.category as LogCategory) }}
		>
			{obtenerIconoCategoria(log.category as LogCategory)}
			<time>{log.numero}</time>
		</div>
		<p>{log.content}</p>
	</article>
)

const EventLogsPanel: React.FC = () => {
	const { logs, hasNewLog, logsPanelOpen, toggleLogsPanel } =
		useECSSceneContext()
	const { escenario } = useEscenario()
	const registry = useOptionalActivityRegistry()
	const caseId = escenario?.exercise?.caseId
	const notifications = useCaseNotifications(caseId)
	const isCasePanel = caseNotificationScope(caseId) !== null
	const notificationSender =
		caseId === 'cwe-434-talentoandino'
			? 'Diego Salazar · Coordinación técnica'
			: null
	const panelLabel = isCasePanel
		? 'Mensajes del caso'
		: 'Panel de registros de eventos'
	const openLabel = isCasePanel
		? 'Abrir mensajes del caso'
		: 'Abrir panel de registros'
	const closeLabel = isCasePanel
		? 'Cerrar mensajes del caso'
		: 'Cerrar panel de registros'

	const markNotificationsSeen = notifications.markSeen
	const unseenNotifications = notifications.unseenCount
	const refreshActivity = registry?.refreshActivity
	useEffect(() => {
		if (logsPanelOpen && unseenNotifications > 0) markNotificationsSeen()
	}, [logsPanelOpen, unseenNotifications, markNotificationsSeen])
	useEffect(() => {
		if (!logsPanelOpen || !isCasePanel || !refreshActivity) return
		void refreshActivity().catch(() => undefined)
	}, [logsPanelOpen, isCasePanel, refreshActivity])

	const handleToggle = () => {
		const open = !logsPanelOpen
		toggleLogsPanel(open)
		if (open) notifications.markSeen()
	}
	const hasNewMessage = hasNewLog || notifications.unseenCount > 0

	return (
		<>
			<aside
				className={`${styles.logsPanel} ${!logsPanelOpen ? styles.hidden : ''}`}
				aria-label={panelLabel}
				aria-hidden={!logsPanelOpen}
				data-tour="logs-panel"
			>
				<header className={styles.logsHeader}>
					<h2 className={styles.logsTitle}>
						{isCasePanel ? 'Mensajes' : 'Logs'}
					</h2>
					<button
						className={styles.toggleButton}
						onClick={handleToggle}
						aria-label={closeLabel}
						type="button"
					>
						<svg
							xmlns="http://www.w3.org/2000/svg"
							width="20"
							height="20"
							viewBox="0 0 24 24"
							aria-hidden="true"
						>
							<path
								fill="none"
								stroke="currentColor"
								strokeLinecap="round"
								strokeLinejoin="round"
								strokeWidth="1"
								d="M8 9h1m4 0h3m-8 4h5M8 4h10a3 3 0 0 1 3 3v8c0 .577-.163 1.116-.445 1.573M18 18h-5l-5 3v-3H6a3 3 0 0 1-3-3V7c0-1.085.576-2.036 1.439-2.562M3 3l18 18"
							/>
						</svg>
					</button>
				</header>
				<section className={styles.logsContent}>
					{isCasePanel ? (
						<>
							<CaseNotificationsList
								records={notifications.visibleRecords}
								sender={notificationSender}
							/>
							{notifications.visibleRecords.length === 0 ? (
								<p className={styles.emptyStateSubtext}>
									{registry?.attemptId
										? 'Aún no hay mensajes del caso.'
										: 'Preparando los mensajes del caso…'}
								</p>
							) : null}
						</>
					) : logs.length === 0 ? (
						<div className={styles.emptyState}>
							<svg
								xmlns="http://www.w3.org/2000/svg"
								width="48"
								height="48"
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								strokeWidth="1.5"
								strokeLinecap="round"
								strokeLinejoin="round"
								aria-hidden="true"
							>
								<path d="M8 9h8m-8 4h6m1 5h-2l-5 3v-3H6a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3" />
							</svg>
							<p className={styles.emptyStateText}>
								No hay eventos registrados
							</p>
							<span className={styles.emptyStateSubtext}>
								Los eventos aparecerán aquí cuando ocurran
							</span>
						</div>
					) : (
						logs.map(
							(
								log,
								index: number, // biome-ignore lint/suspicious/noArrayIndexKey: These stateless log rows retain their arrival order.
							) => <LogItem key={index} {...log} />,
						)
					)}
				</section>
			</aside>

			<CaseNotificationToast
				record={notifications.announcements[0] ?? null}
				onDismiss={notifications.dismissAnnouncement}
			/>

			{!logsPanelOpen && (
				<button
					className={styles.toggleButtonCollapsed}
					onClick={handleToggle}
					aria-label={openLabel}
					type="button"
					data-tour="logs-open"
				>
					<svg
						xmlns="http://www.w3.org/2000/svg"
						width="20"
						height="20"
						viewBox="0 0 24 24"
						aria-hidden="true"
					>
						<path
							fill="none"
							stroke="currentColor"
							strokeLinecap="round"
							strokeLinejoin="round"
							strokeWidth="1"
							d="M8 9h8m-8 4h6m1 5h-2l-5 3v-3H6a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v5.5M19 16v3m0 3v.01"
						/>
					</svg>
					{hasNewMessage && <span className={styles.newLogIndicator} />}
				</button>
			)}
		</>
	)
}

export default EventLogsPanel
