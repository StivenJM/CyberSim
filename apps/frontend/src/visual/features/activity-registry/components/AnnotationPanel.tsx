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
	const candidates = [
		...new Map(
			registry.activity
				.flatMap((event) => event.resourceRefs)
				.filter(
					(ref) =>
						!annotation?.refs.some(
							(entry) =>
								entry.resourceId === ref.resourceId &&
								entry.artifactVersion === ref.artifactVersion,
						),
				)
				.map((ref) => [
					`${ref.resourceKind}:${ref.resourceId}:${ref.artifactVersion ?? ''}`,
					ref,
				]),
		).values(),
	]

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
					<p className={styles.label}>Recurso</p>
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
					<label className={styles.label} htmlFor="annotation-text">
						Describe qué observas, cómo lo interpretas y qué necesitarías
						comprobar.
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
					{candidates.length > 0 ? (
						<>
							<label className={styles.label} htmlFor="annotation-reference">
								Vincular otro material o prueba ya accesible
							</label>
							<select
								id="annotation-reference"
								className={styles.select}
								value=""
								onChange={(event) => {
									const found = candidates.find(
										(ref) =>
											`${ref.resourceKind}:${ref.resourceId}:${ref.artifactVersion ?? ''}` ===
											event.target.value,
									)
									if (found) registry.addAnnotationReference(found)
								}}
								disabled={archived}
							>
								<option value="">Selecciona una referencia…</option>
								{candidates.map((ref) => (
									<option
										key={`${ref.resourceKind}:${ref.resourceId}:${ref.artifactVersion ?? ''}`}
										value={`${ref.resourceKind}:${ref.resourceId}:${ref.artifactVersion ?? ''}`}
									>
										{ref.label}
										{ref.artifactVersion ? ` · ${ref.artifactVersion}` : ''}
									</option>
								))}
							</select>
						</>
					) : null}
					<div className={styles.statusLine}>
						<span
							className={`${styles.dot} ${
								annotation.editorState === 'error' ||
								annotation.editorState === 'conflict'
									? styles.dotError
									: annotation.editorState === 'saving'
										? styles.dotPending
										: ''
							}`}
						/>
						<span>{statusText}</span>
						<span className={styles.meta}>
							{annotation.text.length}/10000 · {annotation.refs.length}/30
							referencias
						</span>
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
							annotation.text.length > 10_000 ||
							annotation.refs.length > 30
						}
					>
						{annotation.noteId ? 'Guardar cambios' : 'Guardar nota'}
					</button>
					{annotation.noteId && archived ? (
						<button
							type="button"
							className={styles.secondaryButton}
							onClick={() => {
								if (note) void registry.restoreNote(note)
							}}
							disabled={!registry.canWrite}
						>
							Restaurar nota
						</button>
					) : null}
					{annotation.noteId && !archived ? (
						<button
							type="button"
							className={styles.dangerButton}
							onClick={() => void registry.archiveAnnotation()}
							disabled={!registry.canWrite}
						>
							Archivar
						</button>
					) : null}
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
