import styles from '../styles/CaseNotifications.module.css'
import type { NotificationRecord } from '../types'

function statusLabel(record: NotificationRecord): string {
	if (record.status === 'pending') return 'Pendiente'
	return record.tone === 'confirmed' ? 'Confirmado' : 'Atendido'
}

function formatMoment(iso: string): string {
	try {
		return new Intl.DateTimeFormat('es-EC', {
			dateStyle: 'short',
			timeStyle: 'short',
			timeZone: 'America/Guayaquil',
		}).format(new Date(iso))
	} catch {
		return iso
	}
}

export function CaseNotificationsList({
	records,
}: {
	readonly records: readonly NotificationRecord[]
}) {
	if (records.length === 0) return null
	const pending = records.filter((record) => record.status === 'pending').length
	return (
		<section className={styles.notifications} aria-label="Avisos del caso">
			<header className={styles.header}>
				<h3 className={styles.title}>Avisos del caso</h3>
				<p className={styles.summary}>
					{pending === 0
						? 'Sin pendientes'
						: `${pending} ${pending === 1 ? 'pendiente' : 'pendientes'}`}
					{' · '}
					{records.length} en el historial
				</p>
			</header>
			<ol className={styles.list}>
				{records.map((record) => (
					<li key={record.id} className={styles.listItem}>
						<article
							className={styles.item}
							data-tone={record.tone}
							data-status={record.status}
							aria-label={record.title}
						>
							<div className={styles.itemHeader}>
								<strong className={styles.itemTitle}>{record.title}</strong>
								<span
									className={styles.statusChip}
									data-tone={record.tone}
									data-status={record.status}
								>
									{statusLabel(record)}
								</span>
							</div>
							<p className={styles.itemText}>{record.text}</p>
							{record.occurredAt || record.revision ? (
								<p className={styles.meta}>
									{record.occurredAt ? (
										<time dateTime={record.occurredAt}>
											{formatMoment(record.occurredAt)}
										</time>
									) : null}
									{record.occurredAt && record.revision ? ' · ' : null}
									{record.revision}
								</p>
							) : null}
						</article>
					</li>
				))}
			</ol>
		</section>
	)
}
