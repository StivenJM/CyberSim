import {
	type CaseDeliverableKind,
	type CaseDeliverableSelection,
	type CaseNoteRevisionCopy,
	type CaseNoteSelection,
	caseSelectionText,
} from '@cybersim/exercises'
import type { ActivityNoteType } from '@cybersim/scenario-contract'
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
	onCreateNote,
	disabled = false,
	maxChars = 5000,
	initialText = '',
}: {
	readonly kind: CaseDeliverableKind
	readonly allowedTypes: readonly ActivityNoteType[]
	readonly notes: readonly ActivityNote[]
	readonly selection: CaseNoteSelection | null
	readonly onChange: (selection: CaseNoteSelection | null) => void
	readonly onCreateNote?: () => void
	readonly disabled?: boolean
	readonly maxChars?: number
	readonly initialText?: string
}) {
	if (kind === 'diagnosis' || kind === 'decision') {
		return (
			<DiagnosisNotesPanel
				notes={notes}
				selection={inputSelection}
				onChange={onChange}
				onCreateNote={onCreateNote}
				disabled={disabled}
				maxChars={maxChars}
				initialText={initialText}
				noteType={kind === 'diagnosis' ? 'observation' : 'action'}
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
	const text = caseSelectionText(selection)
	const overflow = text.length > maxChars
	const principalId = selection?.principal.noteId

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
			aria-label={`Preparar ${kind} desde mis notas`}
		>
			<header className={styles.deliverableHeader}>
				<div>
					<h3>Preparar desde mis notas</h3>
					<p className={styles.muted}>
						Elige una nota principal
						{kind === 'report' ? ' y notas de apoyo' : '; puedes añadir apoyo'}.
						La revisión elegida se conserva al presentar.
					</p>
				</div>
				<span className={styles.deliverableCount} data-overflow={overflow}>
					{text.length}/{maxChars}
				</span>
			</header>

			{available.length === 0 ? (
				<p className={styles.notice}>
					No tienes notas de{' '}
					{allowedTypes.map((type) => TYPE_LABEL[type]).join(' o ')}. Crea una
					desde la bitácora o desde un recurso del caso y vuelve aquí.
				</p>
			) : null}

			<div className={styles.notePickList}>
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
							<span
								className={styles.noteTypeChip}
								data-note-type={copy.noteType}
							>
								{TYPE_LABEL[copy.noteType]}
							</span>
							<span className={styles.notePickTitle}>
								{note.title ?? 'Anotación'} · v{copy.revision}
							</span>
							<span className={styles.notePickExcerpt}>
								{copy.text.slice(0, 180)}
								{copy.text.length > 180 ? '…' : ''}
							</span>
						</label>
					)
				})}
			</div>
			{onCreateNote ? (
				<div className={styles.actions}>
					<button type="button" disabled={disabled} onClick={onCreateNote}>
						Crear una nota
					</button>
				</div>
			) : null}

			{selection ? (
				<>
					<div
						className={styles.deliverablePreview}
						data-note-type={selection.principal.noteType}
					>
						<p className={styles.label}>Versión que se presentará</p>
						<p className={styles.previewText}>{selection.principal.text}</p>
						{selection.supporting.map((copy) => (
							<div key={`${copy.noteId}:${copy.revision}`}>
								<p className={styles.meta}>
									Apoyo · {TYPE_LABEL[copy.noteType]} · v{copy.revision}
								</p>
								<p className={styles.previewText}>{copy.text}</p>
							</div>
						))}
						<p className={styles.meta}>
							{[selection.principal, ...selection.supporting]
								.flatMap((copy) => copy.resourceRefs.map((ref) => ref.label))
								.filter(Boolean)
								.join(' · ') || 'Sin elemento asociado'}
						</p>
					</div>

					{available.length > 1 ? (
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
										<label key={note.id} className={styles.checkbox}>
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
											{note.title ?? 'Anotación'} · v{copy.revision}
										</label>
									)
								})}
						</div>
					) : null}

					<div className={styles.actions}>
						<button
							type="button"
							disabled={disabled}
							onClick={() => onChange(null)}
						>
							Quitar preparación
						</button>
					</div>
					{overflow ? (
						<p role="alert" className={styles.error}>
							La selección supera {maxChars} caracteres. Ajusta las notas antes
							de presentar; no se recorta el texto.
						</p>
					) : null}
				</>
			) : null}
		</section>
	)
}
