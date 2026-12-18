import { useEffect, useId } from 'react'

import styles from '../styles/ConfirmDialog.module.css'
import Button from './Button'

interface ConfirmDialogProps {
	open: boolean
	title: string
	message: string
	confirmLabel?: string
	cancelLabel?: string
	onConfirm: () => void
	onCancel: () => void
}

export default function ConfirmDialog({
	open,
	title,
	message,
	confirmLabel = 'Eliminar',
	cancelLabel = 'Cancelar',
	onConfirm,
	onCancel,
}: ConfirmDialogProps) {
	const titleId = useId()

	useEffect(() => {
		if (!open) return
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key === 'Escape') {
				event.preventDefault()
				onCancel()
			}
		}
		document.addEventListener('keydown', onKeyDown)
		return () => document.removeEventListener('keydown', onKeyDown)
	}, [onCancel, open])

	if (!open) return null

	return (
		<>
			<div className={styles.overlay} onClick={onCancel} aria-hidden="true" />
			<div
				className={styles.dialog}
				role="alertdialog"
				aria-modal="true"
				aria-labelledby={titleId}
			>
				<h3 id={titleId} className={styles.title}>
					{title}
				</h3>
				<p className={styles.message}>{message}</p>
				<div className={styles.actions}>
					<Button variant="secondary" onClick={onCancel}>
						{cancelLabel}
					</Button>
					<Button variant="danger" onClick={onConfirm}>
						{confirmLabel}
					</Button>
				</div>
			</div>
		</>
	)
}
