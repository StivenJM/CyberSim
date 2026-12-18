import {
	ND_DEPENDENCY_CATALOG,
	ND_DEPENDENCY_INITIAL,
	type NdCommit,
	type NdDependency,
	type NdDiff,
	ndRevisionVersionLabel,
} from '@cybersim/exercises'
import { useEffect, useMemo, useRef, useState } from 'react'

import { useEscenario } from '../../../common/contexts'
import { useOptionalActivityRegistry } from '../../activity-registry/ActivityRegistryProvider'
import { useAnnotationTarget } from '../../activity-registry/annotationTarget'
import { lineDiff } from '../../bibliotecaviva/utils/diff'
import { CaseVsCodeShell } from '../../case-workbench/components/CaseVsCodeShell'
import {
	ndBlockRef,
	ndDependencyRef,
	ndFileRef,
	ndRevisionRef,
} from '../activity'
import {
	ND_DEPENDENCY_TITLE,
	ND_EDIT_SCOPE,
	ND_FILE_CONTENTS,
	ND_LOCK_PATH,
	ND_LOG_PATH,
	ND_PROJECT_FILES,
	ND_PUBLICATION_TITLE,
	ND_PUBLISH_EAGER,
	ND_PUBLISH_PATH,
	ND_PUBLISH_STAGED,
	ND_PUBLISH_TITLE,
	ND_README_PATH,
	ND_RESTORE_CODE,
	ND_RESTORE_PATH,
	ND_RESTORE_TITLE,
} from '../data/project'
import { publicationLabel } from '../engine'
import { useNubeAndinaCase } from '../hooks/useNubeAndinaCase'
import styles from '../styles/NubeAndinaEditor.module.css'

const ALTERNATIVES: readonly {
	readonly id: NdDiff
	readonly optionLabel: string
	readonly label: string
}[] = [
	{
		id: 'N0',
		optionLabel: 'Opción 1',
		label: 'Mantener el flujo actual',
	},
	{
		id: 'N1',
		optionLabel: 'Opción 2',
		label: 'Comprobar el autenticador al finalizar',
	},
	{
		id: 'N2',
		optionLabel: 'Opción 3',
		label: 'Comprobar el autenticador y el tipo principal',
	},
	{
		id: 'N3',
		optionLabel: 'Opción 4',
		label: 'Restaurar campos de datos definidos',
	},
	{
		id: 'N4',
		optionLabel: 'Opción 5',
		label: 'Resolver una referencia de sesión',
	},
	{
		id: 'N6',
		optionLabel: 'Opción 6',
		label: 'Reconstruir un conjunto delimitado de tipos',
	},
]

const EDITABLE_FILES: ReadonlySet<string> = new Set([
	ND_RESTORE_PATH,
	ND_PUBLISH_PATH,
	ND_LOCK_PATH,
])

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

function codeOf(
	revision: {
		readonly diff: NdDiff
		readonly commit: NdCommit
		readonly dependency: NdDependency
	},
	path: string,
): string {
	if (path === ND_RESTORE_PATH) return ND_RESTORE_CODE[revision.diff]
	if (path === ND_PUBLISH_PATH) {
		return revision.commit === 'eager' ? ND_PUBLISH_EAGER : ND_PUBLISH_STAGED
	}
	if (path === ND_LOCK_PATH) {
		return (ND_FILE_CONTENTS[ND_LOCK_PATH] ?? [])
			.join('\n')
			.replace(
				'nubesession-lab 1.4.0',
				`nubesession-lab ${revision.dependency}`,
			)
	}
	return (ND_FILE_CONTENTS[path] ?? []).join('\n')
}

function languageOf(path: string): string {
	if (path.endsWith('.ts')) return 'TypeScript'
	if (path.endsWith('.md')) return 'Markdown'
	if (path.endsWith('.lock') || path.endsWith('.log')) return 'Plain Text'
	return 'Plain Text'
}

export function NubeAndinaVsCodeWindow() {
	const { state, store } = useNubeAndinaCase()
	const { escenario } = useEscenario()
	const registry = useOptionalActivityRegistry()
	const [selected, setSelected] = useState<string>(ND_README_PATH)
	const [showDiff, setShowDiff] = useState(false)
	const [message, setMessage] = useState('')
	const [error, setError] = useState('')
	const [busy, setBusy] = useState(false)
	const lastOpened = useRef<string | null>(null)

	const activeDisplay =
		state.draftRevision ?? state.savedRevision ?? state.appliedRevision
	const frozen = state.artifactSubmitted || state.reportSubmitted
	const writable = registry ? registry.canWrite : true
	const editableFile = EDITABLE_FILES.has(selected)
	const canEdit = editableFile && !frozen && writable
	const code = codeOf(activeDisplay, selected)
	const lines = useMemo(() => code.split('\n'), [code])
	const isRestore = selected === ND_RESTORE_PATH
	const isPublish = selected === ND_PUBLISH_PATH
	const isLock = selected === ND_LOCK_PATH
	const annotationRevision = selected === ND_LOG_PATH ? 'R0' : activeDisplay.id
	const appliedVersion = ndRevisionVersionLabel(state.appliedRevision)

	const fileTarget = useAnnotationTarget(
		escenario
			? [ndFileRef(escenario, selected, annotationRevision, selected)]
			: [],
		`Anotación · ${selected}`,
	)
	const blockTarget = useAnnotationTarget(
		escenario && isRestore
			? [
					ndBlockRef(
						escenario,
						ND_RESTORE_PATH,
						'restoreSession',
						annotationRevision,
					),
				]
			: [],
		'Anotación · bloque restoreSession',
	)
	const dependencyTarget = useAnnotationTarget(
		escenario ? [ndDependencyRef(escenario, activeDisplay.dependency)] : [],
		`Anotación · nubesession-lab ${activeDisplay.dependency}`,
	)

	useEffect(() => {
		setShowDiff(false)
		setMessage('')
		setError('')
	}, [selected])

	useEffect(() => {
		if (!registry || !escenario) return
		const key = `${selected}:${annotationRevision}`
		if (lastOpened.current === key) return
		lastOpened.current = key
		const ref = ndFileRef(escenario, selected, annotationRevision, selected)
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
		options: { readonly success?: string } = {},
	) => {
		if (busy) return
		setBusy(true)
		setError('')
		setMessage('')
		try {
			const revision =
				command.kind === 'apply_revision'
					? state.savedRevision
					: command.kind === 'save_revision'
						? state.draftRevision
						: null
			await store.run(command)
			if (options.success) setMessage(options.success)
			if (command.kind === 'apply_revision') {
				setShowDiff(false)
			}
			if (registry && escenario && revision) {
				const ref = ndRevisionRef(
					escenario,
					revision.id,
					`${revision.id} · ${revision.label}`,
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
		} catch (cause) {
			if (command.kind === 'save_revision') {
				setError('No se pudieron guardar los cambios.')
			} else if (command.kind === 'apply_revision') {
				setError(
					`No se pudo aplicar el cambio. El servicio sigue usando ${appliedVersion}.`,
				)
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

	const selectDiff = (diff: NdDiff) => {
		void applyCommand({
			kind: 'select_draft',
			diff,
			commit: activeDisplay.commit,
			dependency: activeDisplay.dependency,
		})
	}

	const selectCommit = (commit: NdCommit) => {
		void applyCommand({
			kind: 'select_draft',
			diff: activeDisplay.diff,
			commit,
			dependency: activeDisplay.dependency,
		})
	}

	const selectDependency = (dependency: NdDependency) => {
		void applyCommand({
			kind: 'select_draft',
			diff: activeDisplay.diff,
			commit: activeDisplay.commit,
			dependency,
		})
	}

	const save = () => {
		if (!state.draftRevision) {
			setError('No hay cambios para guardar.')
			return
		}
		void applyCommand({ kind: 'save_revision' })
	}

	const apply = () => {
		if (state.draftRevision) {
			setError('Hay cambios sin guardar.')
			return
		}
		if (!state.savedRevision) {
			setError('No hay una revisión guardada para aplicar.')
			return
		}
		void applyCommand({ kind: 'apply_revision' })
	}

	const discard = () => {
		if (!state.draftRevision) {
			setError('No hay un borrador para descartar.')
			return
		}
		void applyCommand({ kind: 'discard_draft' })
	}

	const diffSource = activeDisplay
	const diffRows = useMemo(
		() =>
			lineDiff(
				codeOf(state.appliedRevision, selected).split('\n'),
				codeOf(diffSource, selected).split('\n'),
			),
		[diffSource, selected, state.appliedRevision],
	)
	const hasChanges = diffRows.some((row) => row.kind !== 'same')
	const showComparison = editableFile && showDiff && hasChanges
	const blockStart = lines.findIndex((line) =>
		line.startsWith('export async function restoreSession'),
	)
	const beforeBlock = blockStart > 0 ? lines.slice(0, blockStart) : []
	const blockLines = blockStart >= 0 ? lines.slice(blockStart) : lines
	const heading = isRestore
		? ND_RESTORE_TITLE
		: isPublish
			? ND_PUBLISH_TITLE
			: selected.split('/').at(-1)
	const statusText = state.draftRevision
		? 'Hay cambios sin guardar.'
		: state.savedRevision
			? `Cambio guardado. El servicio sigue usando ${appliedVersion}.`
			: state.appliedRevision.appliedAt
				? `El servicio ya está usando ${appliedVersion}.`
				: ''

	return (
		<div className={styles.window}>
			<CaseVsCodeShell
				rootName="NUBEANDINA"
				files={ND_PROJECT_FILES}
				selected={selected}
				onSelect={setSelected}
				lineCount={showComparison ? diffRows.length : lines.length}
				language={showComparison ? 'Diff' : languageOf(selected)}
				dataTestId="nubeandina-vscode"
				editorAnnotationTarget={fileTarget}
			>
				{showComparison ? (
					<section className={styles.diff} aria-label="Cambios de la revisión">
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
				) : isRestore ? (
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

			<aside className={styles.sidebar} aria-label="Estado de la revisión">
				<div className={styles.statusCard}>
					<h2>{heading}</h2>
					<p className={styles.revision}>
						{ndRevisionVersionLabel(activeDisplay)}
					</p>
					<p className={styles.scope}>{ND_EDIT_SCOPE}</p>
					<p className={styles.muted}>Versión en uso: {appliedVersion}.</p>
					{statusText ? <p className={styles.muted}>{statusText}</p> : null}
					{frozen || !writable ? (
						<p className={styles.muted}>Esta entrega es de solo lectura.</p>
					) : null}
					{canEdit && isRestore ? (
						<fieldset className={styles.alternatives}>
							<legend>Opciones del restaurador</legend>
							<div className={styles.altList}>
								{ALTERNATIVES.map((alternative) => (
									<label
										key={alternative.id}
										className={styles.alt}
										data-active={activeDisplay.diff === alternative.id}
										title={alternative.label}
									>
										<input
											type="radio"
											name="nd-alternative"
											checked={activeDisplay.diff === alternative.id}
											disabled={busy}
											onChange={() => selectDiff(alternative.id)}
										/>
										<span>{alternative.optionLabel}</span>
									</label>
								))}
							</div>
						</fieldset>
					) : null}
					{canEdit && isPublish ? (
						<fieldset className={styles.alternatives}>
							<legend>{ND_PUBLICATION_TITLE}</legend>
							<div className={styles.altList}>
								{(['eager', 'staged'] as const).map((commit) => (
									<label
										key={commit}
										className={styles.alt}
										data-active={activeDisplay.commit === commit}
									>
										<input
											type="radio"
											name="nd-commit"
											checked={activeDisplay.commit === commit}
											disabled={busy}
											onChange={() => selectCommit(commit)}
										/>
										<span>{publicationLabel(commit)}</span>
									</label>
								))}
							</div>
						</fieldset>
					) : null}
					{isLock ? (
						<div {...dependencyTarget}>
							{canEdit ? (
								<>
									<label
										className={styles.muted}
										htmlFor="nd-dependency-version"
									>
										{ND_DEPENDENCY_TITLE}
									</label>
									<select
										id="nd-dependency-version"
										value={activeDisplay.dependency}
										disabled={busy}
										onChange={(event) =>
											selectDependency(event.target.value as NdDependency)
										}
									>
										<option value={ND_DEPENDENCY_INITIAL}>
											{ND_DEPENDENCY_INITIAL}
										</option>
										<option value={ND_DEPENDENCY_CATALOG}>
											{ND_DEPENDENCY_CATALOG}
										</option>
									</select>
								</>
							) : (
								<p className={styles.muted}>
									{ND_DEPENDENCY_TITLE}: nubesession-lab{' '}
									{activeDisplay.dependency}
								</p>
							)}
						</div>
					) : null}
					{canEdit ? (
						<div className={styles.actions}>
							<button
								type="button"
								className={styles.primary}
								disabled={busy || !state.draftRevision}
								onClick={save}
							>
								Guardar cambios
							</button>
							<button
								type="button"
								className={styles.primary}
								disabled={
									busy || Boolean(state.draftRevision) || !state.savedRevision
								}
								onClick={apply}
							>
								Aplicar cambios
							</button>
							<button
								type="button"
								className={styles.secondary}
								disabled={busy || !state.draftRevision}
								onClick={discard}
							>
								Descartar borrador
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
					) : null}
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
