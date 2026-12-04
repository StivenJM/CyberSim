import {
	type AndinaPayDiagnosisSelection,
	type AndinaPayNoteRevisionCopy,
	type AndinaPayNoteSelection,
	selectionNotes,
	selectionText,
} from '@cybersim/exercises'
import type { ActivityNote } from '../../activity-registry/ActivityRegistryProvider'
import styles from '../styles/AndinaPayPartida.module.css'

export function DiagnosisNotesPanel({
	notes,
	selection,
	onChange,
	onCreateNote,
	disabled,
	maxChars,
	initialText,
}: {
	readonly notes: readonly ActivityNote[]
	readonly selection: AndinaPayNoteSelection | null
	readonly onChange: (selection: AndinaPayNoteSelection | null) => void
	readonly onCreateNote?: () => void
	readonly disabled: boolean
	readonly maxChars: number
	readonly initialText: string
}) {
	const selected = selectionNotes(selection)
	const additionalText = selection
		? 'notes' in selection
			? selection.additionalText
			: ''
		: initialText
	const omitNotes = Boolean(
		selection && 'notes' in selection && selection.omitNotes,
	)
	const change = (patch: Partial<AndinaPayDiagnosisSelection>) =>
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
			if (!latest || (latest.noteType ?? 'observation') !== 'observation')
				return []
			const copy: AndinaPayNoteRevisionCopy = selected.find(
				(entry) => entry.noteId === note.id,
			) ?? {
				noteId: note.id,
				revision: note.currentRevision,
				noteType: 'observation',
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
	const text = selectionText(selection)
	const overflow = text.length > maxChars
	return (
		<section
			className={styles.deliverablePanel}
			aria-label="Preparar diagnóstico desde mis notas"
		>
			<header className={styles.deliverableHeader}>
				<div>
					<h3>Preparar desde mis notas</h3>
					<p className={styles.muted}>
						Selecciona una o varias notas de Observaciones, o indica que no
						usarás ninguna. La revisión elegida se conserva al presentar.
					</p>
				</div>
				<span className={styles.deliverableCount} data-overflow={overflow}>
					{text.length}/{maxChars}
				</span>
			</header>
			{available.length === 0 ? (
				<p className={styles.notice}>
					No tienes notas de Observaciones. Puedes crear una nota o indicar que
					no usarás ninguna.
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
							data-note-type="observation"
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
							<span
								className={styles.noteTypeChip}
								data-note-type="observation"
							>
								Observaciones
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
				No usar ninguna nota en este diagnóstico
			</label>
			{onCreateNote ? (
				<div className={styles.actions}>
					<button type="button" disabled={disabled} onClick={onCreateNote}>
						Crear una nota
					</button>
				</div>
			) : null}
			<div className={styles.field}>
				<label htmlFor="diagnosis-additional-text">
					Comentario adicional (opcional)
				</label>
				<textarea
					id="diagnosis-additional-text"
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
							<p className={styles.meta}>Observaciones · v{copy.revision}</p>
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
