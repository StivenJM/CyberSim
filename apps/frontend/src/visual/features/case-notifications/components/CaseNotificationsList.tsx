import styles from '../styles/CaseNotifications.module.css'
import type { NotificationRecord } from '../types'

function GuidanceIcon() {
	return (
		<svg
			xmlns="http://www.w3.org/2000/svg"
			width="16"
			height="16"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="2"
			strokeLinecap="round"
			strokeLinejoin="round"
			aria-hidden="true"
		>
			<path d="M12 8v5" />
			<circle cx="12" cy="16.5" r=".5" fill="currentColor" />
			<circle cx="12" cy="12" r="9" />
		</svg>
	)
}

function ObservedIcon() {
	return (
		<svg
			xmlns="http://www.w3.org/2000/svg"
			width="16"
			height="16"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="2"
			strokeLinecap="round"
			strokeLinejoin="round"
			aria-hidden="true"
		>
			<path d="m8 12 3 3 5-6" />
			<circle cx="12" cy="12" r="9" />
		</svg>
	)
}

export function NotificationCard({
	record,
	onDismiss,
}: {
	readonly record: NotificationRecord
	readonly onDismiss?: () => void
}) {
	return (
		<article
			className={styles.item}
			data-tone={record.tone}
			aria-label={record.title}
		>
			<div className={styles.itemHeader}>
				<span className={styles.icon} data-tone={record.tone}>
					{record.tone === 'confirmed' ? <ObservedIcon /> : <GuidanceIcon />}
				</span>
				<strong className={styles.itemTitle}>{record.title}</strong>
				{onDismiss ? (
					<button
						type="button"
						className={styles.dismiss}
						onClick={onDismiss}
						aria-label="Cerrar notificación"
						title="Cerrar notificación"
					>
						<svg
							xmlns="http://www.w3.org/2000/svg"
							width="14"
							height="14"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							strokeWidth="2"
							strokeLinecap="round"
							strokeLinejoin="round"
							aria-hidden="true"
						>
							<path d="M18 6 6 18M6 6l12 12" />
						</svg>
					</button>
				) : null}
			</div>
			<p className={styles.itemText}>{record.text}</p>
		</article>
	)
}

export function CaseNotificationsList({
	records,
	sender,
}: {
	readonly records: readonly NotificationRecord[]
	readonly sender?: string | null
}) {
	if (records.length === 0) return null
	return (
		<section className={styles.notifications} aria-label="Mensajes del caso">
			{sender ? <p className={styles.sender}>{sender}</p> : null}
			<ol className={styles.list}>
				{records.map((record) => (
					<li key={record.id} className={styles.listItem}>
						<NotificationCard record={record} />
					</li>
				))}
			</ol>
		</section>
	)
}
