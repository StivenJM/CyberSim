import {
	BV_BLOCK_ALTERNATIVES,
	type BvConstructor,
	type BvQueryConfig,
} from '@cybersim/exercises'
import { useEffect, useMemo, useRef, useState } from 'react'

import { useEscenario } from '../../../common/contexts'
import { useOptionalActivityRegistry } from '../../activity-registry/ActivityRegistryProvider'
import { useAnnotationTarget } from '../../activity-registry/annotationTarget'
import { CaseVsCodeShell } from '../../case-workbench/components/CaseVsCodeShell'
import { bvBlockRef, bvFileRef } from '../activity'
import {
	BV_EDIT_SCOPE,
	BV_FILE_CONTENTS,
	BV_PROJECT_FILES,
	BV_README_PATH,
	BV_HISTORIAL_PATH as HISTORIAL,
} from '../data/project'
import { useBibliotecaVivaCase } from '../hooks/useBibliotecaVivaCase'
import styles from '../styles/BibliotecaVivaEditor.module.css'
import { lineDiff } from '../utils/diff'

function languageOf(path: string): string {
	if (path.endsWith('.py')) return 'Python'
	if (path.endsWith('.sql')) return 'SQL'
	if (path.endsWith('.md')) return 'Markdown'
	return 'Plain Text'
}

function CodeLines({
	lines,
	startAt = 0,
}: {
	readonly lines: readonly string[]
	readonly startAt?: number
}) {
	return (
		<>
			{lines.map((line, index) => (
				<div
					// biome-ignore lint/suspicious/noArrayIndexKey: las líneas son posicionales.
					key={`line-${startAt + index}`}
					className={styles.codeLine}
				>
					<span className={styles.lineNumber}>{startAt + index + 1}</span>
					<span>{line || '\u00a0'}</span>
				</div>
			))}
		</>
	)
}

export function BibliotecaVivaVsCodeWindow() {
	const { state, store } = useBibliotecaVivaCase()
	const { escenario } = useEscenario()
	const registry = useOptionalActivityRegistry()
	const [selected, setSelected] = useState<string>(BV_README_PATH)
	const [editing, setEditing] = useState(false)
	const [showDiff, setShowDiff] = useState(false)
	const [error, setError] = useState('')
	const [busy, setBusy] = useState(false)
	const lastOpened = useRef<string | null>(null)

	const activeDisplay =
		state.draftRevision ?? state.savedRevision ?? state.appliedRevision
	const isHistorial = selected === HISTORIAL
	const code = isHistorial
		? activeDisplay.code
		: (BV_FILE_CONTENTS[selected] ?? []).join('\n')
	const lines = useMemo(() => code.split('\n'), [code])
	const frozen = state.artifactSubmitted || state.reportSubmitted
	const writable = registry ? registry.canWrite : true
	const canEdit = isHistorial && !frozen && writable
	const annotationRevision = activeDisplay.id

	const fileTarget = useAnnotationTarget(
		escenario
			? [bvFileRef(escenario, selected, annotationRevision, selected)]
			: [],
		`Anotación · ${selected}`,
	)
	const blockTarget = useAnnotationTarget(
		escenario && isHistorial
			? [
					bvBlockRef(
						escenario,
						HISTORIAL,
						'buscar_prestamos',
						annotationRevision,
					),
				]
			: [],
		'Anotación · bloque buscar_prestamos',
	)

	useEffect(() => {
		setEditing(false)
		setShowDiff(false)
		setError('')
	}, [selected])

	useEffect(() => {
		if (!registry || !escenario) return
		const key = `${selected}:${annotationRevision}`
		if (lastOpened.current === key) return
		lastOpened.current = key
		const ref = bvFileRef(escenario, selected, annotationRevision, selected)
		void registry.record('material.open.requested', [ref], {
			materialId: selected,
		})
		void registry.record('material.shown', [ref], {
			materialId: selected,
			revision: annotationRevision,
		})
	}, [annotationRevision, escenario, registry, selected])

	const runEditorCommand = async (command: Parameters<typeof store.run>[0]) => {
		if (busy) return
		setBusy(true)
		setError('')
		try {
			await store.run(command)
			if (command.kind === 'save_revision' && registry && escenario) {
				const revision = state.draftRevision
				if (revision) {
					const ref = bvFileRef(
						escenario,
						HISTORIAL,
						revision.id,
						`${HISTORIAL} · ${revision.id}`,
					)
					void registry.record('revision.saved', [ref], {
						revisionId: revision.id,
						detail: revision.label,
					})
				}
			}
		} catch (cause) {
			if (command.kind === 'save_revision') {
				setError('No se pudieron guardar los cambios.')
			} else {
				setError(
					cause instanceof Error
						? cause.message
						: 'No se pudo completar la operación.',
				)
			}
		} finally {
			setBusy(false)
		}
	}

	const choose = (alternative: (typeof BV_BLOCK_ALTERNATIVES)[number]) => {
		setError('')
		const config: BvQueryConfig = {
			constructor: alternative.id as BvConstructor,
		}
		void runEditorCommand({
			kind: 'select_draft',
			config,
			code: alternative.code,
		})
	}

	const save = () => {
		if (!state.draftRevision) {
			setError('No hay cambios para guardar.')
			return
		}
		void runEditorCommand({ kind: 'save_revision' })
	}

	const discard = () => {
		if (!state.draftRevision) {
			setError('No hay un borrador para descartar.')
			return
		}
		setError('')
		void runEditorCommand({ kind: 'discard_draft' })
	}

	const diffSource =
		state.draftRevision ?? state.savedRevision ?? state.appliedRevision
	const diffRows = useMemo(
		() =>
			lineDiff(
				state.appliedRevision.code.split('\n'),
				diffSource.code.split('\n'),
			),
		[diffSource.code, state.appliedRevision.code],
	)
	const hasChanges = diffRows.some((row) => row.kind !== 'same')
	const showComparison = isHistorial && showDiff && hasChanges

	const blockStart = lines.findIndex((line) =>
		line.startsWith('def buscar_prestamos'),
	)
	const beforeBlock = blockStart > 0 ? lines.slice(0, blockStart) : []
	const blockLines = blockStart >= 0 ? lines.slice(blockStart) : lines

	return (
		<div className={styles.window}>
			<CaseVsCodeShell
				rootName="BIBLIOTECAVIVA"
				files={BV_PROJECT_FILES}
				selected={selected}
				onSelect={setSelected}
				lineCount={showComparison ? diffRows.length : lines.length}
				language={showComparison ? 'Diff' : languageOf(selected)}
				dataTestId="bibliotecaviva-vscode"
				editorAnnotationTarget={fileTarget}
			>
				{showComparison ? (
					<section className={styles.diff} aria-label="Cambios de la consulta">
						<div className={styles.diffSideLabels}>
							<span className={styles.previewLabel}>Antes</span>
							<span className={styles.previewLabel}>Después</span>
						</div>
						{diffRows.map((row, index) => (
							<div
								// biome-ignore lint/suspicious/noArrayIndexKey: las filas del diff son posicionales.
								key={`diff-${index}`}
								className={
									row.kind === 'added'
										? `${styles.diffRow} ${styles.diffAdded}`
										: row.kind === 'removed'
											? `${styles.diffRow} ${styles.diffRemoved}`
											: styles.diffRow
								}
								data-diff-kind={row.kind}
							>
								<span className={styles.diffNumber}>{row.oldLine ?? ''}</span>
								<span className={styles.diffNumber}>{row.newLine ?? ''}</span>
								<span className={styles.diffSign}>
									{row.kind === 'added'
										? '+'
										: row.kind === 'removed'
											? '−'
											: ' '}
								</span>
								<span className={styles.diffText}>{row.text || '\u00a0'}</span>
							</div>
						))}
					</section>
				) : isHistorial ? (
					<>
						<CodeLines lines={beforeBlock} />
						<div {...blockTarget}>
							<CodeLines
								lines={blockLines}
								startAt={blockStart > 0 ? blockStart : 0}
							/>
						</div>
					</>
				) : (
					<CodeLines lines={lines} />
				)}
			</CaseVsCodeShell>

			{isHistorial ? (
				<aside className={styles.sidebar} aria-label="Estado de historial.py">
					<div className={styles.statusCard}>
						<h2>historial.py</h2>
						<p className={styles.scope}>{BV_EDIT_SCOPE}</p>
						{state.draftRevision ? (
							<p className={styles.muted}>Hay cambios sin guardar</p>
						) : null}
						{state.savedRevision ? (
							<p className={styles.muted}>Cambios guardados</p>
						) : null}
						{frozen ? (
							<p className={styles.muted}>Esta entrega es de solo lectura.</p>
						) : !writable ? (
							<p className={styles.muted}>Este intento está en solo lectura.</p>
						) : null}
						{canEdit ? (
							<>
								<div className={styles.actions}>
									<button
										type="button"
										className={styles.primary}
										disabled={busy}
										onClick={() => {
											setEditing((value) => !value)
											setShowDiff(false)
											setError('')
										}}
									>
										{editing ? 'Cerrar edición' : 'Editar archivo'}
									</button>
									{hasChanges ? (
										<button
											type="button"
											className={styles.secondary}
											disabled={busy}
											onClick={() => setShowDiff((value) => !value)}
										>
											{showComparison ? 'Volver al código' : 'Ver cambios'}
										</button>
									) : null}
								</div>
								{editing ? (
									<fieldset className={styles.alternatives}>
										<legend>Opciones de consulta</legend>
										<div className={styles.altList}>
											{BV_BLOCK_ALTERNATIVES.map((alternative) => (
												<label
													key={alternative.id}
													className={styles.alt}
													data-active={
														activeDisplay.config.constructor === alternative.id
													}
												>
													<input
														type="radio"
														name="bv-alternative"
														checked={
															activeDisplay.config.constructor ===
															alternative.id
														}
														disabled={busy}
														onChange={() => choose(alternative)}
													/>
													<span>{alternative.optionLabel}</span>
												</label>
											))}
										</div>
									</fieldset>
								) : null}
								<div className={styles.actions}>
									<button
										type="button"
										className={styles.primary}
										disabled={busy || !state.draftRevision}
										onClick={() => void save()}
									>
										Guardar cambios
									</button>
									<button
										type="button"
										className={styles.secondary}
										disabled={busy || !state.draftRevision}
										onClick={discard}
									>
										Descartar borrador
									</button>
								</div>
							</>
						) : null}
						{error ? (
							<p role="alert" className={styles.error}>
								{error}
							</p>
						) : null}
					</div>
				</aside>
			) : null}
		</div>
	)
}
