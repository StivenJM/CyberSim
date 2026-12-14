import {
	type CaseNoteRevisionCopy,
	type CaseNoteSelection,
	caseSelectionNotes,
	caseSelectionText,
} from '@cybersim/exercises'
import type { ActivityNoteType } from '@cybersim/scenario-contract'
import type { ActivityNote } from '../../activity-registry/ActivityRegistryProvider'
import styles from '../styles/AndinaPayPartida.module.css'

const TYPE_LABEL: Record<ActivityNoteType, string> = {
	observation: 'Observaciones',
	action: 'Acciones',
}

/**
 * Selección de notas para un producto narrativo. El diagnóstico usa
 * Observaciones; la intervención justificada usa Acciones. En ambos casos se
 * fija la revisión elegida y el comentario adicional es opcional.
 */
export function DiagnosisNotesPanel({
	notes,
	selection,
	onChange,
	onCreateNote,
	disabled,
	maxChars,
	initialText,
	noteType = 'observation',
}: {
	readonly notes: readonly ActivityNote[]
	readonly selection: CaseNoteSelection | null
	readonly onChange: (selection: CaseNoteSelection | null) => void
	readonly onCreateNote?: () => void
	readonly disabled: boolean
	readonly maxChars: number
	readonly initialText: string
	readonly noteType?: ActivityNoteType
}) {
	const product = noteType === 'observation' ? 'diagnóstico' : 'intervención'
	const chip = TYPE_LABEL[noteType]
	const selected = caseSelectionNotes(selection)
	const additionalText = selection
		? 'notes' in selection
			? selection.additionalText
			: ''
		: initialText
	const omitNotes = Boolean(
		selection && 'notes' in selection && selection.omitNotes,
	)
	const change = (patch: {
		notes?: readonly CaseNoteRevisionCopy[]
		additionalText?: string
		omitNotes?: boolean
	}) =>
		onChange({
			notes: selected,
			additionalText,
			omitNotes,
			...patch,
		})
	const available = notes
		.filter((note) => note.state === 'active')
		.flatMap((note) => {
			const latest = note.revisions.at(-1)
			if (!latest || (latest.noteType ?? 'observation') !== noteType) return []
			const copy: CaseNoteRevisionCopy = selected.find(
				(entry) => entry.noteId === note.id,
			) ?? {
				noteId: note.id,
				revision: note.currentRevision,
				noteType,
				text: latest.text,
				resourceRefs: latest.resourceRefs,
			}
			return [{ title: note.title ?? 'Anotación', copy }]
		})
	// Keep selected historical revisions visible even if the note is now archived or reclassified.
	for (const copy of selected) {
		if (!available.some((entry) => entry.copy.noteId === copy.noteId)) {
			available.push({ title: 'Nota seleccionada anteriormente', copy })
		}
	}
	const text = caseSelectionText(selection)
	const overflow = text.length > maxChars
	return (
		<section
			className={styles.deliverablePanel}
			aria-label={`Preparar ${product} desde mis notas`}
		>
			<header className={styles.deliverableHeader}>
				<div>
					<h3>Preparar desde mis notas</h3>
					<p className={styles.muted}>
						Selecciona una o varias notas de {chip}, o indica que no usarás
						ninguna. La revisión elegida se conserva al presentar.
					</p>
				</div>
				<span className={styles.deliverableCount} data-overflow={overflow}>
					{text.length}/{maxChars}
				</span>
			</header>
			{available.length === 0 ? (
				<p className={styles.notice}>
					No tienes notas de {chip}. Puedes crear una nota o indicar que no
					usarás ninguna.
				</p>
			) : null}
			<div className={styles.notePickList}>
				{available.map(({ title, copy }) => {
					const checked = selected.some((entry) => entry.noteId === copy.noteId)
					return (
						<label
							key={copy.noteId}
							className={styles.notePick}
							data-active={checked}
							data-note-type={noteType}
						>
							<input
								type="checkbox"
								checked={checked}
								disabled={
									disabled || omitNotes || (!checked && selected.length >= 11)
								}
								onChange={(event) =>
									change({
										notes: event.target.checked
											? [...selected, copy]
											: selected.filter(
													(entry) => entry.noteId !== copy.noteId,
												),
									})
								}
							/>
							<span className={styles.noteTypeChip} data-note-type={noteType}>
								{chip}
							</span>
							<span className={styles.notePickTitle}>
								{title} · v{copy.revision}
							</span>
							<span className={styles.notePickExcerpt}>
								{copy.text.slice(0, 180)}
							</span>
						</label>
					)
				})}
			</div>
			<label className={styles.checkbox}>
				<input
					type="checkbox"
					checked={omitNotes}
					disabled={disabled}
					onChange={(event) =>
						change({ omitNotes: event.target.checked, notes: [] })
					}
				/>
				No usar ninguna nota en {noteType === 'observation' ? 'este' : 'esta'}{' '}
				{product}
			</label>
			{onCreateNote ? (
				<div className={styles.actions}>
					<button type="button" disabled={disabled} onClick={onCreateNote}>
						Crear una nota
					</button>
				</div>
			) : null}
			<div className={styles.field}>
				<label htmlFor={`${noteType}-additional-text`}>
					Comentario adicional (opcional)
				</label>
				<textarea
					id={`${noteType}-additional-text`}
					value={additionalText}
					rows={4}
					maxLength={maxChars}
					disabled={disabled}
					onChange={(event) => change({ additionalText: event.target.value })}
				/>
			</div>
			{!omitNotes && selected.length === 0 ? (
				<p className={styles.muted}>
					Selecciona al menos una nota o marca que no usarás ninguna. El
					comentario es opcional.
				</p>
			) : null}
			{selection ? (
				<div className={styles.deliverablePreview}>
					<p className={styles.label}>Versión que se presentará</p>
					{selected.map((copy) => (
						<div key={copy.noteId}>
							<p className={styles.meta}>
								{chip} · v{copy.revision}
							</p>
							<p className={styles.previewText}>{copy.text}</p>
						</div>
					))}
					{additionalText.trim() ? (
						<div>
							<p className={styles.meta}>Comentario adicional</p>
							<p className={styles.previewText}>{additionalText}</p>
						</div>
					) : null}
					{omitNotes ? (
						<p className={styles.meta}>
							Has elegido no adjuntar notas.
							{!additionalText.trim()
								? ' Se registrará esta elección sin comentario adicional.'
								: ''}
						</p>
					) : null}
				</div>
			) : null}
			{overflow ? (
				<p role="alert" className={styles.error}>
					La selección y el comentario superan {maxChars} caracteres. Ajusta el
					contenido antes de presentar; no se recorta el texto.
				</p>
			) : null}
		</section>
	)
}
