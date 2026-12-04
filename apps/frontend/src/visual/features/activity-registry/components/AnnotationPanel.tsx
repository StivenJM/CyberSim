import { useEffect, useRef, useState } from 'react'

import { useActivityRegistry } from '../ActivityRegistryProvider'
import styles from '../styles/ActivityRegistry.module.css'

export function AnnotationPanel() {
	const registry = useActivityRegistry()
	const annotation = registry.annotation
	const textareaRef = useRef<HTMLTextAreaElement>(null)
	const [revisionsOpen, setRevisionsOpen] = useState(false)
	const note = annotation?.noteId
		? registry.notes.find((entry) => entry.id === annotation.noteId)
		: null
	const archived = note?.state === 'archived'

	useEffect(() => {
		if (!annotation) return
		textareaRef.current?.focus()
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key === 'Escape') {
				event.stopPropagation()
				registry.closeAnnotation()
			}
		}
		document.addEventListener('keydown', onKeyDown, true)
		return () => document.removeEventListener('keydown', onKeyDown, true)
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [annotation?.scopeKey])

	if (!annotation) return null

	const statusText =
		annotation.message ??
		(annotation.editorState === 'saved'
			? 'Guardado.'
			: annotation.editorState === 'saving'
				? 'Guardando…'
				: annotation.editorState === 'draft'
					? 'Guardado en este navegador. Pendiente de sincronizar.'
					: 'Sin cambios')

	return (
		<>
			<button
				type="button"
				className={styles.backdrop}
				aria-label="Cerrar anotación"
				onClick={registry.closeAnnotation}
			/>
			<aside
				className={styles.panel}
				role="dialog"
				aria-modal="false"
				aria-label="Anotación"
			>
				<header className={styles.panelHeader}>
					<div>
						<p className={styles.meta}>Anotación</p>
						<h2 className={styles.panelTitle}>{annotation.title}</h2>
					</div>
					<button
						type="button"
						className={styles.iconButton}
						onClick={registry.closeAnnotation}
						aria-label="Cerrar anotación"
						title="Cerrar"
					>
						✕
					</button>
				</header>
				<div className={styles.panelBody}>
					<p className={styles.label}>Elemento de esta nota</p>
					<ul className={styles.resourceList}>
						{annotation.refs.map((ref) => (
							<li key={`${ref.resourceKind}:${ref.resourceId}`}>
								<span className={styles.chip}>
									{ref.label}
									{ref.artifactVersion ? ` · ${ref.artifactVersion}` : ''}
								</span>
							</li>
						))}
					</ul>
					<fieldset
						className={styles.noteType}
						disabled={annotation.editorState === 'saving' || archived}
					>
						<legend className={styles.label}>Tipo de nota</legend>
						<div className={styles.noteTypeOptions}>
							<label
								className={`${styles.noteTypeOption} ${styles.noteTypeObservation}`}
								data-active={annotation.noteType === 'observation'}
								data-note-type="observation"
							>
								<input
									type="radio"
									name="annotation-note-type"
									value="observation"
									checked={annotation.noteType === 'observation'}
									onChange={() => registry.updateAnnotationType('observation')}
								/>
								Observaciones
							</label>
							<label
								className={`${styles.noteTypeOption} ${styles.noteTypeAction}`}
								data-active={annotation.noteType === 'action'}
								data-note-type="action"
							>
								<input
									type="radio"
									name="annotation-note-type"
									value="action"
									checked={annotation.noteType === 'action'}
									onChange={() => registry.updateAnnotationType('action')}
								/>
								Acciones
							</label>
						</div>
					</fieldset>
					<label className={styles.label} htmlFor="annotation-text">
						{annotation.noteType === 'action'
							? 'Describe qué propones hacer o qué hiciste, y por qué.'
							: 'Describe qué observas, cómo lo interpretas y qué necesitarías comprobar.'}
					</label>
					<textarea
						id="annotation-text"
						ref={textareaRef}
						className={styles.textarea}
						value={annotation.text}
						onChange={(event) =>
							registry.updateAnnotationText(event.target.value)
						}
						disabled={annotation.editorState === 'saving' || archived}
					/>
					<div className={styles.statusLine}>
						<span
							className={`${styles.dot} ${
								annotation.editorState === 'error' ||
								annotation.editorState === 'conflict'
									? styles.dotError
									: annotation.editorState === 'saving'
										? styles.dotPending
										: annotation.editorState === 'saved'
											? styles.dotSaved
											: ''
							}`}
						/>
						<span>{statusText}</span>
						<span className={styles.meta}>{annotation.text.length}/10000</span>
					</div>
					{annotation.remoteDraft ? (
						<div className={styles.banner}>
							Hay una versión más reciente guardada en otro navegador.
							<button
								type="button"
								className={styles.chipButton}
								onClick={registry.useRemoteDraft}
								style={{ marginLeft: 8 }}
							>
								Usar la versión remota
							</button>
						</div>
					) : null}
					{note && note.revisions.length > 1 ? (
						<section>
							<button
								type="button"
								className={styles.secondaryButton}
								onClick={() => setRevisionsOpen((open) => !open)}
								aria-expanded={revisionsOpen}
							>
								{revisionsOpen ? 'Ocultar' : 'Ver'} revisiones (
								{note.revisions.length})
							</button>
							{revisionsOpen ? (
								<div>
									{[...note.revisions].reverse().map((revision) => (
										<div key={revision.id} className={styles.revision}>
											<p className={styles.meta}>
												<span
													className={styles.noteTypeChip}
													data-note-type={revision.noteType ?? 'observation'}
												>
													{(revision.noteType ?? 'observation') === 'action'
														? 'Acciones'
														: 'Observaciones'}
												</span>{' '}
												Revisión {revision.revision} ·{' '}
												{new Date(revision.createdAtServer).toLocaleString()}
												{revision.previousRevision
													? ` · sustituye a la ${revision.previousRevision}`
													: ''}
											</p>
											<p>{revision.text}</p>
										</div>
									))}
								</div>
							) : null}
						</section>
					) : null}
				</div>
				<footer className={styles.panelFooter}>
					<button
						type="button"
						className={styles.primaryButton}
						onClick={() => void registry.saveAnnotation()}
						disabled={
							!registry.canWrite ||
							archived ||
							annotation.editorState === 'saving' ||
							annotation.text.trim().length === 0 ||
							annotation.text.length > 10_000
						}
					>
						{annotation.noteId ? 'Guardar cambios' : 'Guardar nota'}
					</button>
					{!registry.canWrite ? (
						<span className={styles.meta}>
							El guardado está bloqueado hasta resolver el estado de
							sincronización.
						</span>
					) : null}
				</footer>
			</aside>
		</>
	)
}
