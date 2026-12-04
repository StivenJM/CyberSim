import type { ActivityResourceRef } from '@cybersim/scenario-contract'
import { Mail, Paperclip, X } from 'lucide-react'
import type { ReactNode } from 'react'
import { useEffect, useRef, useState } from 'react'

import { useEscenario } from '../../../common/contexts'
import { useOptionalActivityRegistry } from '../../activity-registry/ActivityRegistryProvider'
import { useAnnotationTarget } from '../../activity-registry/annotationTarget'
import styles from '../../andinapay/styles/AndinaPayMail.module.css'

export interface CaseMailAttachment {
	readonly name: string
	readonly reference: string
}

export interface CaseMail {
	readonly id: string
	readonly sender: string
	readonly address: string
	readonly subject: string
	readonly date: string
	readonly preview: string
	readonly paragraphs: readonly string[]
	readonly unread?: boolean
	readonly attachments?: readonly CaseMailAttachment[]
}

export interface CaseMailAction {
	readonly label: string
	readonly onClick: () => void
}

export interface CaseMailWindowProps {
	readonly mailboxTitle: string
	readonly account: string
	readonly mails: readonly CaseMail[]
	readonly incidentMailId: string
	readonly readStorageKey: string
	readonly isIncidentRead: () => boolean
	readonly onIncidentRead: () => void
	readonly mailRef: (mail: CaseMail) => ActivityResourceRef
	readonly attachmentRef: (
		mail: CaseMail,
		attachment: CaseMailAttachment,
	) => ActivityResourceRef
	readonly previewLines: (reference: string) => readonly string[]
	readonly renderExtra?: (mail: CaseMail) => ReactNode
	readonly actions?: (mail: CaseMail) => readonly CaseMailAction[]
}

function readMailIds(storageKey: string): string[] {
	try {
		const stored: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]')
		return Array.isArray(stored)
			? stored.filter((id): id is string => typeof id === 'string')
			: []
	} catch {
		return []
	}
}

const dateFormat = new Intl.DateTimeFormat('es-EC', {
	timeZone: 'America/Guayaquil',
	day: 'numeric',
	month: 'short',
	hour: '2-digit',
	minute: '2-digit',
	hour12: false,
})

const AVATAR_COLORS = [
	'#b4453f',
	'#2f7d5c',
	'#6b4fa1',
	'#a06b1f',
	'#2c6a8f',
	'#8a3f63',
] as const

function avatarColor(sender: string): string {
	let hash = 0
	for (const character of sender) {
		hash = (hash * 31 + character.charCodeAt(0)) % 997
	}
	return AVATAR_COLORS[hash % AVATAR_COLORS.length]
}

function senderInitials(sender: string): string {
	const name = sender.split('·')[0].trim()
	const words = name.split(/\s+/).filter(Boolean)
	const letters = words.slice(0, 2).map((word) => word[0])
	return letters.join('').toUpperCase() || '?'
}

export function CaseMailWindow({
	mailboxTitle,
	account,
	mails,
	incidentMailId,
	readStorageKey,
	isIncidentRead,
	onIncidentRead,
	mailRef,
	attachmentRef,
	previewLines,
	renderExtra,
	actions,
}: CaseMailWindowProps) {
	const [selected, setSelected] = useState<CaseMail | null>(null)
	const [readIds, setReadIds] = useState(() => readMailIds(readStorageKey))
	const [preview, setPreview] = useState<CaseMailAttachment | null>(null)
	const closePreviewRef = useRef<HTMLButtonElement>(null)
	const registry = useOptionalActivityRegistry()
	const { escenario } = useEscenario()
	const lastShownRef = useRef<string | null>(null)
	const isUnread = (mail: CaseMail) =>
		mail.unread &&
		!readIds.includes(mail.id) &&
		!(mail.id === incidentMailId && isIncidentRead())
	const unreadCount = mails.filter(isUnread).length

	const openMail = (mail: CaseMail) => {
		setSelected(mail)
		if (registry && escenario) {
			void registry.record('material.open.requested', [mailRef(mail)], {
				materialId: mail.id,
			})
		}
		const next = [...new Set([...readIds, mail.id])]
		setReadIds(next)
		try {
			localStorage.setItem(readStorageKey, JSON.stringify(next))
		} catch {
			// Reading stays available when browser storage is unavailable.
		}
		if (mail.id === incidentMailId) {
			onIncidentRead()
		}
	}

	useEffect(() => {
		if (!preview) return
		closePreviewRef.current?.focus()
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key !== 'Escape') return
			event.stopPropagation()
			setPreview(null)
		}
		document.addEventListener('keydown', onKeyDown, true)
		return () => document.removeEventListener('keydown', onKeyDown, true)
	}, [preview])

	const lines = preview ? previewLines(preview.reference) : []
	const mailTarget = useAnnotationTarget(
		selected ? [mailRef(selected)] : [],
		`Anotación · ${selected?.subject ?? ''}`,
	)
	const attachmentTarget = useAnnotationTarget(
		preview && selected ? [attachmentRef(selected, preview)] : [],
		`Anotación · ${preview?.name ?? ''}`,
	)

	useEffect(() => {
		if (!selected || !registry || !escenario) return
		const key = `mail:${selected.id}`
		if (lastShownRef.current === key) return
		lastShownRef.current = key
		void registry.record('material.shown', [mailRef(selected)], {
			materialId: selected.id,
			revision: 'v1',
		})
	}, [escenario, registry, selected])

	const mailActions = selected ? (actions?.(selected) ?? []) : []

	return (
		<div className={styles.mailbox}>
			<header className={styles.toolbar}>
				<Mail size={19} aria-hidden="true" />
				<strong>Correo</strong>
				<span>{mailboxTitle}</span>
			</header>
			<div className={styles.account}>{account}</div>
			<div className={`${styles.layout} ${selected ? styles.messageOpen : ''}`}>
				<nav className={styles.inbox} aria-label="Bandeja de entrada">
					<div className={styles.listHeader}>
						<strong>Bandeja de entrada</strong>
						<span>{unreadCount} sin leer</span>
					</div>
					{mails.map((mail) => (
						<button
							key={mail.id}
							type="button"
							className={`${styles.row} ${isUnread(mail) ? styles.unread : ''}`}
							aria-current={selected?.id === mail.id ? 'true' : undefined}
							aria-label={`${isUnread(mail) ? 'Sin leer. ' : ''}${mail.sender}. ${mail.subject}`}
							onClick={() => openMail(mail)}
						>
							<span
								className={styles.avatar}
								style={{ background: avatarColor(mail.sender) }}
								aria-hidden="true"
							>
								{senderInitials(mail.sender)}
							</span>
							<span className={styles.body}>
								<span className={styles.topline}>
									<span className={styles.sender}>{mail.sender}</span>
									<time dateTime={mail.date}>
										{dateFormat.format(new Date(mail.date))}
									</time>
								</span>
								<span className={styles.subject}>
									<span className={styles.subjectText}>{mail.subject}</span>
									{mail.attachments && (
										<Paperclip size={13} aria-label="Con adjuntos" />
									)}
								</span>
								<span className={styles.preview}>{mail.preview}</span>
							</span>
						</button>
					))}
				</nav>
				{selected ? (
					<article
						className={styles.message}
						aria-label={selected.subject}
						{...mailTarget}
					>
						<button
							type="button"
							className={styles.back}
							onClick={() => setSelected(null)}
						>
							← Volver a la bandeja de entrada
						</button>
						<h1>{selected.subject}</h1>
						<div className={styles.metadata}>
							<strong>{selected.sender}</strong>
							<span>&lt;{selected.address}&gt;</span>
							<span>Para: {account}</span>
							<time dateTime={selected.date}>
								{dateFormat.format(new Date(selected.date))} · Ecuador
							</time>
						</div>
						{selected.paragraphs.map((paragraph) => (
							<p key={paragraph}>{paragraph}</p>
						))}
						{renderExtra?.(selected)}
						{mailActions.length > 0 ? (
							<div className={styles.mailActions}>
								{mailActions.map((action) => (
									<button
										key={action.label}
										type="button"
										className={styles.mailAction}
										onClick={action.onClick}
									>
										{action.label}
									</button>
								))}
							</div>
						) : null}
						{selected.attachments && (
							<div className={styles.attachments}>
								<span>Adjuntos</span>
								{selected.attachments.map((attachment) => (
									<button
										key={attachment.reference}
										type="button"
										onClick={() => setPreview(attachment)}
									>
										<Paperclip size={15} aria-hidden="true" />
										{attachment.name}
									</button>
								))}
							</div>
						)}
					</article>
				) : (
					<div className={styles.empty}>
						<Mail size={32} aria-hidden="true" />
						<p>Selecciona un mensaje para leerlo</p>
						<span>{mails.length} mensajes en la bandeja de entrada</span>
					</div>
				)}
			</div>
			{preview ? (
				<div className={styles.attachmentPreview}>
					<button
						type="button"
						className={styles.attachmentBackdrop}
						aria-label="Cerrar vista previa"
						onClick={() => setPreview(null)}
					/>
					<section
						className={styles.attachmentCard}
						role="dialog"
						aria-modal="true"
						aria-label={`Vista previa de ${preview.name}`}
						{...attachmentTarget}
					>
						<header className={styles.attachmentHeader}>
							<Paperclip size={15} aria-hidden="true" />
							<span>{preview.name}</span>
							<button
								ref={closePreviewRef}
								type="button"
								className={styles.attachmentClose}
								onClick={() => setPreview(null)}
								aria-label="Cerrar vista previa"
								title="Cerrar"
							>
								<X size={26} aria-hidden="true" />
							</button>
						</header>
						<pre className={styles.attachmentBody}>{lines.join('\n')}</pre>
					</section>
				</div>
			) : null}
		</div>
	)
}
