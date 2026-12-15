import {
	type CaseDeliverableKind,
	type CaseDeliverableSelection,
	type CaseNoteRevisionCopy,
	type CaseNoteSelection,
	caseSelectionText,
} from '@cybersim/exercises'
import type { ActivityNoteType } from '@cybersim/scenario-contract'
import { type ReactNode, useId } from 'react'
import type { ActivityNote } from '../../activity-registry/ActivityRegistryProvider'
import styles from '../styles/AndinaPayPartida.module.css'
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
}) {
	const headingId = useId()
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
			/>
		)
	}
	const selection: CaseDeliverableSelection | null =
		inputSelection && 'principal' in inputSelection ? inputSelection : null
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
	const text = caseSelectionText(selection)
	const overflow = text.length > maxChars
	const principalId = selection?.principal.noteId
	const kindLabel = kind === 'report' ? 'informe' : 'interpretación'
	const sectionTitle =
		kind === 'report' ? 'Notas del informe' : 'Notas de la interpretación'

	const choosePrincipal = (copy: CaseNoteRevisionCopy) => {
		const supporting = (selection?.supporting ?? []).filter(
			(entry) => entry.noteId !== copy.noteId,
		)
		onChange({ principal: copy, supporting })
	}
	const toggleSupport = (copy: CaseNoteRevisionCopy, checked: boolean) => {
		if (!selection) return
		const supporting = checked
			? [
					...selection.supporting.filter(
						(entry) => entry.noteId !== copy.noteId,
					),
					copy,
				]
			: selection.supporting.filter((entry) => entry.noteId !== copy.noteId)
		onChange({ ...selection, supporting })
	}

	return (
		<section
			className={styles.deliverablePanel}
			aria-labelledby={headingId}
			aria-label={`Preparar ${kind} desde mis notas`}
		>
			<header className={styles.deliverableHeader}>
				<div>
					<h3 id={headingId}>{sectionTitle}</h3>
					<p className={styles.deliverableLead}>
						Elige una nota principal
						{kind === 'report' ? ' y notas de apoyo' : '; puedes añadir apoyo'}.
						La revisión elegida se conserva al presentar.
					</p>
				</div>
			</header>

			<div className={styles.deliverableGrid}>
				<div className={styles.deliverableMain}>
					{available.length === 0 ? (
						<p className={styles.notice}>
							No tienes notas de{' '}
							{allowedTypes.map((type) => TYPE_LABEL[type]).join(' o ')}. Crea
							una desde la bitácora o desde un recurso del caso y vuelve aquí.
						</p>
					) : null}

					<div
						className={styles.notePickList}
						role="radiogroup"
						aria-label={`Notas para el ${kindLabel}`}
					>
						{available.map(({ note, copy }) => {
							const isPrincipal =
								selection?.principal.noteId === copy.noteId &&
								selection.principal.revision === copy.revision
							return (
								<label
									key={note.id}
									className={styles.notePick}
									data-active={isPrincipal}
									data-note-type={copy.noteType}
								>
									<input
										type="radio"
										name={`principal-${kind}`}
										checked={isPrincipal}
										disabled={disabled}
										onChange={() => choosePrincipal(copy)}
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

					{selection && available.length > 1 ? (
						<div className={styles.supportPicker}>
							<p className={styles.label}>Añadir notas de apoyo</p>
							{available
								.filter(({ copy }) => copy.noteId !== principalId)
								.map(({ note, copy }) => {
									const checked = selection.supporting.some(
										(entry) =>
											entry.noteId === copy.noteId &&
											entry.revision === copy.revision,
									)
									return (
										<label
											key={note.id}
											className={`${styles.checkbox} ${styles.supportOption}`}
										>
											<input
												type="checkbox"
												checked={checked}
												disabled={disabled}
												onChange={(event) =>
													toggleSupport(copy, event.target.checked)
												}
											/>
											<span
												className={styles.noteTypeChip}
												data-note-type={copy.noteType}
											>
												{TYPE_LABEL[copy.noteType]}
											</span>
											<span>{note.title ?? 'Anotación'}</span>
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
							<p className={styles.summaryTitle}>
								{kind === 'report' ? 'Tu informe' : 'Tu interpretación'}
							</p>
							<p className={styles.summaryMeta}>
								{selection
									? selection.supporting.length > 0
										? `${1 + selection.supporting.length} notas seleccionadas`
										: '1 nota seleccionada'
									: 'Sin notas seleccionadas'}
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
						{selection ? (
							<>
								<ul className={styles.selectedList}>
									<li>
										<span
											className={styles.noteTypeChip}
											data-note-type={selection.principal.noteType}
										>
											{TYPE_LABEL[selection.principal.noteType]}
										</span>
										<span className={styles.selectedTitle}>
											{titleFor(selection.principal)}
										</span>
										<span className={styles.selectedRole}>Principal</span>
									</li>
									{selection.supporting.map((copy) => (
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
											<span className={styles.selectedRole}>Apoyo</span>
										</li>
									))}
								</ul>
								<p className={styles.muted}>
									{[selection.principal, ...selection.supporting]
										.flatMap((copy) =>
											copy.resourceRefs.map((ref) => ref.label),
										)
										.filter(Boolean)
										.join(' · ') || 'Sin elemento asociado'}
								</p>
							</>
						) : (
							<p className={styles.summaryEmpty}>
								Elige una nota principal para preparar el {kindLabel}.
							</p>
						)}
					</div>

					{selection ? (
						<div className={styles.actions}>
							<button
								type="button"
								className={styles.secondaryButton}
								disabled={disabled}
								onClick={() => onChange(null)}
							>
								Quitar preparación
							</button>
						</div>
					) : null}

					{overflow ? (
						<p role="alert" className={styles.error}>
							La selección supera {maxChars} caracteres. Ajusta las notas antes
							de presentar; no se recorta el texto.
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
