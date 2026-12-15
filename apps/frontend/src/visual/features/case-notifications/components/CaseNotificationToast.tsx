import { useEffect } from 'react'

import styles from '../styles/CaseNotifications.module.css'
import type { NotificationRecord } from '../types'
import { NotificationCard } from './CaseNotificationsList'

const AUTO_DISMISS_MS = 8000

export function CaseNotificationToast({
	record,
	onDismiss,
}: {
	readonly record: NotificationRecord | null
	readonly onDismiss: (id: string) => void
}) {
	const activeId = record?.id ?? null

	useEffect(() => {
		if (!activeId) return
		const timer = window.setTimeout(() => onDismiss(activeId), AUTO_DISMISS_MS)
		return () => window.clearTimeout(timer)
	}, [activeId, onDismiss])

	if (!record) return null

	return (
		<div
			className={styles.toast}
			role="status"
			aria-live="polite"
			aria-atomic="true"
		>
			<NotificationCard record={record} />
		</div>
	)
}
