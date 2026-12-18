import { useEffect, useRef } from 'react'

import styles from '../styles/CaseNotifications.module.css'
import type { NotificationRecord } from '../types'
import { NotificationCard } from './CaseNotificationsList'

const AUTO_DISMISS_MS = 8000

function NotificationToastItem({
	record,
	onDismiss,
}: {
	readonly record: NotificationRecord
	readonly onDismiss: (id: string) => void
}) {
	const timerRef = useRef<number | null>(null)

	useEffect(() => {
		timerRef.current = window.setTimeout(() => {
			timerRef.current = null
			onDismiss(record.id)
		}, AUTO_DISMISS_MS)
		return () => {
			if (timerRef.current !== null) {
				window.clearTimeout(timerRef.current)
				timerRef.current = null
			}
		}
	}, [record.id, onDismiss])

	const dismiss = () => {
		if (timerRef.current !== null) {
			window.clearTimeout(timerRef.current)
			timerRef.current = null
		}
		onDismiss(record.id)
	}

	return (
		<div
			className={styles.toastItem}
			role="status"
			aria-live="polite"
			aria-atomic="true"
		>
			<NotificationCard record={record} onDismiss={dismiss} />
		</div>
	)
}

export function CaseNotificationToast({
	records,
	onDismiss,
}: {
	readonly records: readonly NotificationRecord[]
	readonly onDismiss: (id: string) => void
}) {
	if (records.length === 0) return null

	return (
		<section className={styles.toastStack} aria-label="Notificaciones">
			{records.map((record) => (
				<NotificationToastItem
					key={record.id}
					record={record}
					onDismiss={onDismiss}
				/>
			))}
		</section>
	)
}
