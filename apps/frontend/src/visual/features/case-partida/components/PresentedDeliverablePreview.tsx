import {
	type CaseNoteSelection,
	caseSelectionNotes,
	caseSelectionText,
} from '@cybersim/exercises'

import styles from '../styles/CasePartida.module.css'

/**
 * Frozen deliverable preview shared by investigated cases. It keeps the
 * selected note copies and the direct text in the same reading order.
 */
export function PresentedDeliverablePreview({
	label,
	selection,
	fallbackText = '',
	emptyText = 'Presentado sin texto.',
	notesAriaLabel = 'Notas adjuntas',
}: {
	readonly label: string
	readonly selection: CaseNoteSelection | null | undefined
	readonly fallbackText?: string
	readonly emptyText?: string
	readonly notesAriaLabel?: string
}) {
	const normalized = selection ?? null
	const notes = [...caseSelectionNotes(normalized)].sort((a, b) =>
		a.noteType === b.noteType ? 0 : a.noteType === 'observation' ? -1 : 1,
	)
	const lead =
		normalized && 'notes' in normalized ? normalized.additionalText.trim() : ''
	const hasStructuredContent = notes.length > 0 || lead.length > 0
	const plainText = normalized ? caseSelectionText(normalized) : fallbackText
	return (
		<div className={styles.deliverablePreview}>
			<p className={styles.label}>{label}</p>
			{hasStructuredContent ? (
				<>
					{lead ? <p className={styles.previewText}>{lead}</p> : null}
					{notes.length > 0 ? (
						<ul className={styles.presentedNotes} aria-label={notesAriaLabel}>
							{notes.map((note) => (
								<li key={`${note.noteId}:${note.revision}`}>
									<span
										className={styles.noteTypeChip}
										data-note-type={note.noteType}
									>
										{note.noteType === 'observation' ? 'Diagnóstico' : 'Acción'}
									</span>
									<span className={styles.selectedTitle}>{note.text}</span>
								</li>
							))}
						</ul>
					) : null}
				</>
			) : (
				<p className={styles.previewText}>
					{plainText || fallbackText || emptyText}
				</p>
			)}
		</div>
	)
}
