import {
	type CaseNoteRevisionCopy,
	type CaseNoteSelection,
	caseSelectionNotes,
	caseSelectionText,
} from '@cybersim/exercises'
import type { ActivityNoteType } from '@cybersim/scenario-contract'
import { type ReactNode, useEffect, useId } from 'react'
import type { ActivityNote } from '../../activity-registry/ActivityRegistryProvider'
import styles from '../styles/CasePartida.module.css'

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
	disabled,
	maxChars,
	initialText,
	noteType = 'observation',
	footer,
	variant = 'default',
}: {
	readonly notes: readonly ActivityNote[]
	readonly selection: CaseNoteSelection | null
	readonly onChange: (selection: CaseNoteSelection | null) => void
	readonly disabled: boolean
	readonly maxChars: number
	readonly initialText: string
	readonly noteType?: ActivityNoteType
	readonly footer?: ReactNode
	readonly variant?: 'default' | 'biblioteca' | 'simplified'
}) {
	const headingId = useId()
	const fieldId = useId()
	const product = noteType === 'observation' ? 'diagnóstico' : 'intervención'
	const chip = TYPE_LABEL[noteType]
	const selected = caseSelectionNotes(selection)
	const additionalText = selection
		? 'notes' in selection
			? selection.additionalText
			: ''
		: initialText
	const change = (patch: {
		notes?: readonly CaseNoteRevisionCopy[]
		additionalText?: string
	}) => {
		const notes = patch.notes ?? selected
		const text = patch.additionalText ?? additionalText
		onChange({
			notes,
			additionalText: text,
			omitNotes: notes.length === 0,
		})
	}
	useEffect(() => {
		if (disabled) return
		if (selection === null) {
			onChange({ notes: [], additionalText: initialText, omitNotes: true })
			return
		}
		if (
			'notes' in selection &&
			selection.notes.length === 0 &&
			!selection.omitNotes
		) {
			onChange({ notes: [], additionalText, omitNotes: true })
		}
	}, [disabled, selection, initialText, additionalText, onChange])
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
	const titleFor = (copy: CaseNoteRevisionCopy) =>
		available.find((entry) => entry.copy.noteId === copy.noteId)?.title ??
		'Anotación'
	const text = caseSelectionText(selection)
	const overflow = text.length > maxChars
	if (variant === 'biblioteca' || variant === 'simplified') {
		const editorLabel =
			noteType === 'observation' ? 'Diagnóstico' : 'Decisión de intervención'
		return (
			<div className={styles.deliverablePanel}>
				<div className={styles.field}>
					<label htmlFor={fieldId}>{editorLabel}</label>
					<textarea
						id={fieldId}
						value={additionalText}
						rows={5}
						maxLength={maxChars}
						disabled={disabled}
						onChange={(event) => change({ additionalText: event.target.value })}
					/>
				</div>
				{available.length > 0 ? (
					<fieldset className={styles.notePickList}>
						<legend className={styles.label}>Adjuntar notas</legend>
						{available.map(({ title, copy }) => {
							const checked = selected.some(
								(entry) => entry.noteId === copy.noteId,
							)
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
										disabled={disabled || (!checked && selected.length >= 11)}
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
									<span className={styles.notePickHeader}>
										<span
											className={styles.noteTypeChip}
											data-note-type={noteType}
										>
											{chip}
										</span>
										<span className={styles.notePickTitle}>{title}</span>
									</span>
									<span className={styles.notePickExcerpt}>{copy.text}</span>
								</label>
							)
						})}
					</fieldset>
				) : null}
				{selected.length > 0 ? (
					<section
						className={styles.selectedSummary}
						aria-label="Notas adjuntas"
					>
						<p className={styles.label}>Notas adjuntas</p>
						<ul className={styles.selectedList}>
							{selected.map((copy) => (
								<li key={`${copy.noteId}:${copy.revision}`}>
									<span
										className={styles.noteTypeChip}
										data-note-type={copy.noteType}
									>
										{TYPE_LABEL[copy.noteType]}
									</span>
									<span className={styles.selectedTitle}>{copy.text}</span>
									<button
										type="button"
										className={styles.secondaryButton}
										disabled={disabled}
										onClick={() =>
											change({
												notes: selected.filter(
													(entry) => entry.noteId !== copy.noteId,
												),
											})
										}
									>
										Quitar nota
									</button>
								</li>
							))}
						</ul>
					</section>
				) : null}
				{overflow ? (
					<p role="alert" className={styles.error}>
						La selección y el comentario superan {maxChars} caracteres. Ajusta
						el contenido antes de guardar; no se recorta el texto.
					</p>
				) : null}
				{footer ? (
					<div className={styles.deliverableFooter}>{footer}</div>
				) : null}
			</div>
		)
	}
	return (
		<section
			className={styles.deliverablePanel}
			aria-labelledby={headingId}
			aria-label={`Preparar ${product} desde mis notas`}
		>
			<header className={styles.deliverableHeader}>
				<div>
					<h3 id={headingId}>
						{noteType === 'observation'
							? 'Diagnóstico'
							: 'Notas de la intervención'}
					</h3>
					<p className={styles.deliverableLead}>
						{noteType === 'observation'
							? 'Escribe tu diagnóstico directamente o apóyalo con notas de Observaciones. Puedes cambiarlo mientras trabajas.'
							: 'Selecciona una o varias notas que forman la intervención.'}
					</p>
				</div>
			</header>
			<div className={styles.deliverableGrid}>
				<div className={styles.deliverableMain}>
					{available.length === 0 ? (
						<p className={styles.notice}>
							No tienes notas de {chip}. Crea una desde la bitácora o desde un
							recurso del caso y vuelve aquí.
						</p>
					) : null}
					<fieldset className={styles.notePickList}>
						<legend className={styles.srOnly}>Notas de {chip}</legend>
						{available.map(({ title, copy }) => {
							const checked = selected.some(
								(entry) => entry.noteId === copy.noteId,
							)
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
										disabled={disabled || (!checked && selected.length >= 11)}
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
									<span className={styles.notePickHeader}>
										<span
											className={styles.noteTypeChip}
											data-note-type={noteType}
										>
											{chip}
										</span>
										<span className={styles.notePickTitle}>{title}</span>
									</span>
									<span className={styles.notePickExcerpt}>{copy.text}</span>
								</label>
							)
						})}
					</fieldset>
				</div>
				<aside
					className={styles.deliverableSide}
					aria-label={`Resumen de ${product}`}
				>
					<div className={styles.summaryHeader}>
						<div>
							<p className={styles.summaryTitle}>
								{noteType === 'observation'
									? 'Tu diagnóstico'
									: 'Tu intervención'}
							</p>
							<p className={styles.summaryMeta}>
								{selected.length === 1
									? '1 nota seleccionada'
									: `${selected.length} notas seleccionadas`}
								{additionalText.trim() ? ' · con comentario' : ''}
							</p>
						</div>
						<span
							className={styles.deliverableCount}
							data-overflow={overflow}
							aria-live="polite"
						>
							{text.length} / {maxChars} caracteres
						</span>
					</div>
					<div className={styles.selectedSummary}>
						{selected.length > 0 ? (
							<>
								<ul className={styles.selectedList}>
									{selected.map((copy) => (
										<li key={copy.noteId}>
											<span
												className={styles.noteTypeChip}
												data-note-type={copy.noteType}
											>
												{TYPE_LABEL[copy.noteType]}
											</span>
											<span className={styles.selectedTitle}>
												{titleFor(copy)}
											</span>
										</li>
									))}
								</ul>
								<p className={styles.muted}>
									La entrega incluirá el texto completo de las notas
									seleccionadas.
								</p>
							</>
						) : (
							<p className={styles.summaryEmpty}>
								Aún no has seleccionado notas.
							</p>
						)}
					</div>
					<div className={styles.field}>
						<label htmlFor={fieldId}>
							{noteType === 'observation'
								? 'Diagnóstico'
								: 'Comentario adicional (opcional)'}
						</label>
						<textarea
							id={fieldId}
							value={additionalText}
							rows={4}
							maxLength={maxChars}
							disabled={disabled}
							onChange={(event) =>
								change({ additionalText: event.target.value })
							}
						/>
					</div>
					{selected.length === 0 ? (
						<p className={styles.muted}>
							Puedes presentar el {product} sin notas o añadir un comentario
							opcional.
						</p>
					) : null}
					{overflow ? (
						<p role="alert" className={styles.error}>
							La selección y el comentario superan {maxChars} caracteres. Ajusta
							el contenido antes de presentar; no se recorta el texto.
						</p>
					) : null}
					{footer ? (
						<div className={styles.deliverableFooter}>{footer}</div>
					) : null}
				</aside>
			</div>
		</section>
	)
}
