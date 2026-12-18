import {
	type CaseDeliverableKind,
	type CaseNoteRevisionCopy,
	type CaseNoteSelection,
	type CaseTextSelection,
	caseSelectionNotes,
	caseSelectionText,
} from '@cybersim/exercises'
import type { ActivityNoteType } from '@cybersim/scenario-contract'
import { type ReactNode, useEffect, useId } from 'react'
import type { ActivityNote } from '../../activity-registry/ActivityRegistryProvider'
import styles from '../styles/CasePartida.module.css'
import { DiagnosisNotesPanel } from './DiagnosisNotesPanel'

const TYPE_LABEL: Record<ActivityNoteType, string> = {
	observation: 'Observaciones',
	action: 'Acciones',
}

function revisionCopy(note: ActivityNote): CaseNoteRevisionCopy | null {
	const latest = note.revisions.at(-1)
	if (!latest) return null
	return {
		noteId: note.id,
		revision: note.currentRevision,
		noteType: latest.noteType ?? 'observation',
		text: latest.text,
		resourceRefs: latest.resourceRefs,
	}
}

function asTextSelection(
	selection: CaseNoteSelection | null,
	initialText: string,
): CaseTextSelection {
	if (selection && 'notes' in selection) return selection
	if (selection && 'principal' in selection) {
		return {
			notes: [selection.principal, ...selection.supporting],
			additionalText: initialText,
			omitNotes: false,
		}
	}
	return { notes: [], additionalText: initialText, omitNotes: true }
}

export function DeliverableNotesPanel({
	kind,
	allowedTypes,
	notes,
	selection: inputSelection,
	onChange,
	disabled = false,
	maxChars = 5000,
	initialText = '',
	footer,
	showLead = true,
	variant = 'default',
}: {
	readonly kind: CaseDeliverableKind
	readonly allowedTypes: readonly ActivityNoteType[]
	readonly notes: readonly ActivityNote[]
	readonly selection: CaseNoteSelection | null
	readonly onChange: (selection: CaseNoteSelection | null) => void
	readonly disabled?: boolean
	readonly maxChars?: number
	readonly initialText?: string
	readonly footer?: ReactNode
	readonly showLead?: boolean
	readonly variant?: 'default' | 'biblioteca' | 'simplified'
}) {
	const headingId = useId()
	const fieldId = useId()
	const selection = asTextSelection(inputSelection, initialText)
	const selectedNotes = caseSelectionNotes(selection)
	const text = selection.additionalText
	useEffect(() => {
		if (kind === 'diagnosis' || kind === 'decision') return
		if (disabled) return
		if (inputSelection === null) {
			onChange({
				notes: [],
				additionalText: initialText,
				omitNotes: true,
			})
		}
	}, [disabled, inputSelection, initialText, kind, onChange])
	if (kind === 'diagnosis' || kind === 'decision') {
		return (
			<DiagnosisNotesPanel
				notes={notes}
				selection={inputSelection}
				onChange={onChange}
				disabled={disabled}
				maxChars={maxChars}
				initialText={initialText}
				noteType={kind === 'diagnosis' ? 'observation' : 'action'}
				footer={footer}
				variant={variant}
			/>
		)
	}
	const combined = caseSelectionText(selection)
	const overflow = combined.length > maxChars
	const available = notes
		.filter((note) => note.state === 'active')
		.flatMap((note) => {
			const copy = revisionCopy(note)
			if (!copy || !allowedTypes.includes(copy.noteType)) return []
			return [{ note, copy }]
		})
	const titleFor = (copy: CaseNoteRevisionCopy) =>
		available.find((entry) => entry.copy.noteId === copy.noteId)?.note.title ??
		'Nota seleccionada anteriormente'
	const kindLabel = kind === 'report' ? 'informe' : 'interpretación'
	const sectionTitle = kind === 'report' ? 'Tu informe' : 'Tu interpretación'
	const change = (patch: {
		readonly notes?: readonly CaseNoteRevisionCopy[]
		readonly additionalText?: string
	}) => {
		const nextNotes = patch.notes ?? selectedNotes
		onChange({
			notes: nextNotes,
			additionalText: patch.additionalText ?? text,
			omitNotes: nextNotes.length === 0,
		})
	}
	if (variant === 'biblioteca' || variant === 'simplified') {
		const editorTitle = kind === 'report' ? 'Informe final' : sectionTitle
		return (
			<div className={styles.deliverablePanel}>
				<div className={styles.field}>
					<label htmlFor={fieldId}>{editorTitle}</label>
					<textarea
						id={fieldId}
						value={text}
						rows={7}
						maxLength={maxChars}
						disabled={disabled}
						onChange={(event) => change({ additionalText: event.target.value })}
					/>
				</div>
				{available.length > 0 ? (
					<fieldset className={styles.notePickList}>
						<legend className={styles.label}>Adjuntar notas</legend>
						{available.map(({ note, copy }) => {
							const checked = selectedNotes.some(
								(entry) =>
									entry.noteId === copy.noteId &&
									entry.revision === copy.revision,
							)
							return (
								<label key={copy.noteId} className={styles.notePick}>
									<input
										type="checkbox"
										checked={checked}
										disabled={disabled}
										onChange={(event) =>
											change({
												notes: event.target.checked
													? [
															...selectedNotes.filter(
																(entry) => entry.noteId !== copy.noteId,
															),
															copy,
														]
													: selectedNotes.filter(
															(entry) => entry.noteId !== copy.noteId,
														),
											})
										}
									/>
									<span className={styles.notePickHeader}>
										<span
											className={styles.noteTypeChip}
											data-note-type={copy.noteType}
										>
											{TYPE_LABEL[copy.noteType]}
										</span>
										<span className={styles.notePickTitle}>
											{note.title ?? 'Anotación'}
										</span>
									</span>
									<span className={styles.notePickExcerpt}>{copy.text}</span>
								</label>
							)
						})}
					</fieldset>
				) : null}
				{selectedNotes.length > 0 ? (
					<section
						className={styles.selectedSummary}
						aria-label="Notas adjuntas"
					>
						<p className={styles.label}>Notas adjuntas</p>
						<ul className={styles.selectedList}>
							{selectedNotes.map((copy) => (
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
												notes: selectedNotes.filter(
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
						La explicación y las notas superan {maxChars} caracteres. Ajusta el
						contenido antes de guardar; no se recorta el texto.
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
			aria-label={`${sectionTitle} con notas opcionales`}
		>
			<header className={styles.deliverableHeader}>
				<div>
					<h3 id={headingId}>{sectionTitle}</h3>
					{showLead ? (
						<p className={styles.deliverableLead}>
							Escribe directamente tu {kindLabel}. Puedes adjuntar notas
							opcionales; no necesitas crear una nota principal.
						</p>
					) : null}
				</div>
			</header>
			<div className={styles.deliverableGrid}>
				<div className={styles.deliverableMain}>
					<div className={styles.field}>
						<label htmlFor={fieldId}>
							{kind === 'report'
								? 'Explicación final: qué concluyes, qué hiciste y qué queda pendiente'
								: 'Explicación: qué comprobaste y qué puedes concluir'}
						</label>
						<textarea
							id={fieldId}
							value={text}
							rows={7}
							maxLength={maxChars}
							disabled={disabled}
							onChange={(event) =>
								change({ additionalText: event.target.value })
							}
						/>
					</div>
					{available.length > 0 ? (
						<div className={styles.notePickList}>
							<p className={styles.label}>Adjuntar notas (opcional)</p>
							{available.map(({ note, copy }) => {
								const checked = selectedNotes.some(
									(entry) =>
										entry.noteId === copy.noteId &&
										entry.revision === copy.revision,
								)
								return (
									<label key={note.id} className={styles.notePick}>
										<input
											type="checkbox"
											checked={checked}
											disabled={disabled}
											onChange={(event) =>
												change({
													notes: event.target.checked
														? [
																...selectedNotes.filter(
																	(entry) => entry.noteId !== copy.noteId,
																),
																copy,
															]
														: selectedNotes.filter(
																(entry) => entry.noteId !== copy.noteId,
															),
												})
											}
										/>
										<span className={styles.notePickHeader}>
											<span
												className={styles.noteTypeChip}
												data-note-type={copy.noteType}
											>
												{TYPE_LABEL[copy.noteType]}
											</span>
											<span className={styles.notePickTitle}>
												{note.title ?? 'Anotación'}
											</span>
										</span>
										<span className={styles.notePickExcerpt}>{copy.text}</span>
									</label>
								)
							})}
						</div>
					) : null}
				</div>
				<aside
					className={styles.deliverableSide}
					aria-label={`Resumen del ${kindLabel}`}
				>
					<div className={styles.summaryHeader}>
						<div>
							<p className={styles.summaryTitle}>{sectionTitle}</p>
							<p className={styles.summaryMeta}>
								{selectedNotes.length === 0
									? 'Sin notas adjuntas'
									: selectedNotes.length === 1
										? '1 nota adjunta'
										: `${selectedNotes.length} notas adjuntas`}
								{text.trim() ? ' · texto directo' : ''}
							</p>
						</div>
						<span
							className={styles.deliverableCount}
							data-overflow={overflow}
							aria-live="polite"
						>
							{combined.length} / {maxChars} caracteres
						</span>
					</div>
					<div className={styles.selectedSummary}>
						{selectedNotes.length > 0 ? (
							<ul className={styles.selectedList}>
								{selectedNotes.map((copy) => (
									<li key={`${copy.noteId}:${copy.revision}`}>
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
						) : (
							<p className={styles.summaryEmpty}>
								Puedes presentar tu explicación sin adjuntar notas.
							</p>
						)}
					</div>
					{selectedNotes.length > 0 ? (
						<div className={styles.actions}>
							<button
								type="button"
								className={styles.secondaryButton}
								disabled={disabled}
								onClick={() => change({ notes: [] })}
							>
								Quitar notas adjuntas
							</button>
						</div>
					) : null}
					{overflow ? (
						<p role="alert" className={styles.error}>
							La explicación y las notas superan {maxChars} caracteres. Ajusta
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
