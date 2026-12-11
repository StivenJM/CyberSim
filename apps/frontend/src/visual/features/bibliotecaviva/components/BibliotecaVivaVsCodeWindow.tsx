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
	const [message, setMessage] = useState('')
	const [error, setError] = useState('')
	const lastOpened = useRef<string | null>(null)

	const activeDisplay =
		state.draftRevision ?? state.savedRevision ?? state.appliedRevision
	const isHistorial = selected === HISTORIAL
	const code = isHistorial
		? activeDisplay.code
		: (BV_FILE_CONTENTS[selected] ?? []).join('\n')
	const lines = useMemo(() => code.split('\n'), [code])
	const frozen = state.artifactSubmitted || state.reportSubmitted
	const canEdit = isHistorial && state.sealedDiagnosis !== null && !frozen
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
		setMessage('')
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

	const applyCommand = async (
		command: Parameters<typeof store.run>[0],
		success: string,
	) => {
		setError('')
		setMessage('')
		try {
			await store.run(command)
			setMessage(success)
			if (command.kind === 'apply_revision') {
				setEditing(false)
				setShowDiff(false)
			}
			if (registry && escenario) {
				const revision =
					command.kind === 'apply_revision'
						? state.savedRevision
						: command.kind === 'save_revision'
							? state.draftRevision
							: null
				if (revision) {
					const ref = bvFileRef(
						escenario,
						HISTORIAL,
						revision.id,
						`${HISTORIAL} · ${revision.id}`,
					)
					if (command.kind === 'save_revision') {
						void registry.record('revision.saved', [ref], {
							revisionId: revision.id,
							detail: revision.label,
						})
					}
					if (command.kind === 'apply_revision') {
						void registry.record('revision.applied', [ref], {
							revisionId: revision.id,
							detail: revision.label,
						})
						void registry.record('change.applied', [ref], {
							changeId: revision.id,
							revision: revision.id,
						})
					}
				}
			}
		} catch (cause) {
			setError(
				cause instanceof Error
					? cause.message
					: 'No se pudo completar la operación.',
			)
		}
	}

	const choose = (alternative: (typeof BV_BLOCK_ALTERNATIVES)[number]) => {
		setMessage('')
		setError('')
		const config: BvQueryConfig = {
			constructor: alternative.id as BvConstructor,
		}
		void applyCommand(
			{ kind: 'select_draft', config, code: alternative.code },
			'',
		)
	}

	const save = () =>
		applyCommand(
			{ kind: 'save_revision' },
			'Cambios guardados. El portal continúa usando la revisión aplicada.',
		)

	const apply = async () => {
		if (state.draftRevision) {
			setError('Hay cambios sin guardar.')
			setMessage('')
			return
		}
		if (!state.savedRevision) {
			setError('No hay una revisión guardada para aplicar.')
			setMessage('')
			return
		}
		await applyCommand({ kind: 'apply_revision' }, 'Cambios aplicados.')
	}

	const discard = () => {
		setError('')
		setMessage('')
		void store.run({ kind: 'discard_draft' })
		setEditing(false)
		setShowDiff(false)
		setMessage('Cambios descartados.')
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
				lineCount={showDiff ? diffRows.length : lines.length}
				language={showDiff ? 'Diff' : languageOf(selected)}
				dataTestId="bibliotecaviva-vscode"
				editorAnnotationTarget={fileTarget}
			>
				{showDiff ? (
					<section className={styles.diff} aria-label="Cambios de la consulta">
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

			<aside className={styles.sidebar} aria-label="Estado de historial.py">
				<div className={styles.statusCard}>
					<h2>historial.py</h2>
					<p className={styles.revision}>
						{state.draftRevision
							? `Borrador sin guardar · ${state.draftRevision.id}`
							: state.savedRevision
								? `Revisión guardada ${state.savedRevision.id} · sin aplicar`
								: `Revisión aplicada ${state.appliedRevision.id}`}
					</p>
					<p className={styles.scope}>{BV_EDIT_SCOPE}</p>
					{!state.sealedDiagnosis ? (
						<p className={styles.muted}>
							La edición del bloque de consulta se habilita después de presentar
							el diagnóstico inicial.
						</p>
					) : null}
					{frozen ? (
						<p className={styles.muted}>
							La versión entregada está conservada; el editor queda disponible
							para consulta.
						</p>
					) : null}
					{canEdit ? (
						<div className={styles.actions}>
							<button
								type="button"
								className={styles.primary}
								onClick={() => {
									setEditing((value) => !value)
									setShowDiff(false)
									setError('')
									setMessage('')
								}}
							>
								{editing ? 'Cerrar edición' : 'Editar consulta'}
							</button>
							<button
								type="button"
								className={styles.secondary}
								onClick={() => setShowDiff((value) => !value)}
							>
								Ver cambios
							</button>
						</div>
					) : null}
					{editing && canEdit ? (
						<fieldset className={styles.alternatives}>
							<legend>Bloque de consulta</legend>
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
												activeDisplay.config.constructor === alternative.id
											}
											onChange={() => choose(alternative)}
										/>
										<span>{alternative.label}</span>
									</label>
								))}
							</div>
							{activeDisplay ? (
								<div className={styles.preview}>
									<p className={styles.previewLabel}>Vista previa del bloque</p>
									<pre>{activeDisplay.code}</pre>
								</div>
							) : null}
							<div className={styles.actions}>
								<button
									type="button"
									className={styles.primary}
									onClick={() => void save()}
								>
									Guardar cambios
								</button>
								<button
									type="button"
									className={styles.primary}
									onClick={() => void apply()}
									disabled={
										Boolean(state.draftRevision) || !state.savedRevision
									}
								>
									Aplicar cambios
								</button>
								<button
									type="button"
									className={styles.secondary}
									onClick={() => setShowDiff((value) => !value)}
								>
									Ver cambios
								</button>
								<button
									type="button"
									className={styles.secondary}
									onClick={discard}
									disabled={!state.draftRevision}
								>
									Descartar cambios
								</button>
							</div>
							{state.draftRevision ? (
								<p className={styles.warning}>Hay cambios sin guardar.</p>
							) : null}
						</fieldset>
					) : null}
					{showDiff ? (
						<p className={styles.muted}>
							{hasChanges
								? 'Comparación entre la revisión aplicada y la preparada.'
								: 'No hay cambios respecto de la revisión aplicada.'}
						</p>
					) : null}
					<p className={styles.muted}>
						Revisión aplicada: <strong>{state.appliedRevision.id}</strong>. El
						portal ejecuta esta revisión.
					</p>
					{message ? (
						<p role="status" className={styles.message}>
							{message}
						</p>
					) : null}
					{error ? (
						<p role="alert" className={styles.error}>
							{error}
						</p>
					) : null}
				</div>
			</aside>
		</div>
	)
}
