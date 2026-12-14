import {
	ND_DEPENDENCY_CATALOG,
	type NdDiff,
	type NdRevision,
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
	ND_EDIT_SCOPE,
	ND_FILE_CONTENTS,
	ND_LOCK_PATH,
	ND_LOG_PATH,
	ND_PROJECT_FILES,
	ND_PUBLISH_EAGER,
	ND_PUBLISH_PATH,
	ND_PUBLISH_STAGED,
	ND_README_PATH,
	ND_RESTORE_CODE,
	ND_RESTORE_PATH,
} from '../data/project'
import { dependencyLabel, publicationLabel } from '../engine'
import { useNubeAndinaCase } from '../hooks/useNubeAndinaCase'
import styles from '../styles/NubeAndinaEditor.module.css'

const ALTERNATIVES: readonly {
	readonly id: NdDiff
	readonly label: string
}[] = [
	{ id: 'N0', label: 'Mantener el flujo actual' },
	{ id: 'N1', label: 'Comprobar el autenticador al finalizar' },
	{ id: 'N2', label: 'Comprobar el autenticador y el tipo principal' },
	{ id: 'N3', label: 'Restaurar campos de datos definidos' },
	{ id: 'N4', label: 'Resolver una referencia de sesión' },
	{ id: 'N6', label: 'Reconstruir un conjunto delimitado de tipos' },
]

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

function codeOf(revision: NdRevision, path: string): string {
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
	const [editing, setEditing] = useState(false)
	const [showDiff, setShowDiff] = useState(false)
	const [message, setMessage] = useState('')
	const [error, setError] = useState('')
	const lastOpened = useRef<string | null>(null)

	const activeDisplay =
		state.draftRevision ?? state.savedRevision ?? state.appliedRevision
	const frozen = state.artifactSubmitted || state.reportSubmitted
	const canEdit = state.sealedDiagnosis !== null && !frozen
	const code = codeOf(activeDisplay, selected)
	const lines = useMemo(() => code.split('\n'), [code])
	const isRestore = selected === ND_RESTORE_PATH
	const isPublish = selected === ND_PUBLISH_PATH
	const isLock = selected === ND_LOCK_PATH
	const annotationRevision = selected === ND_LOG_PATH ? 'R0' : activeDisplay.id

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
		success: string,
	) => {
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
			setMessage(success)
			if (command.kind === 'apply_revision') {
				setEditing(false)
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
			setError(
				cause instanceof Error
					? cause.message
					: 'No se pudo completar la operación.',
			)
		}
	}

	const selectDiff = (diff: NdDiff) => {
		setMessage('')
		setError('')
		void applyCommand(
			{
				kind: 'select_draft',
				diff,
				commit: activeDisplay.commit,
				dependency: activeDisplay.dependency,
			},
			'',
		)
	}

	const selectCommit = (commit: 'eager' | 'staged') => {
		setMessage('')
		setError('')
		void applyCommand(
			{
				kind: 'select_draft',
				diff: activeDisplay.diff,
				commit,
				dependency: activeDisplay.dependency,
			},
			'',
		)
	}

	const updateDependency = () => {
		setMessage('')
		setError('')
		void applyCommand(
			{
				kind: 'select_draft',
				diff: activeDisplay.diff,
				commit: activeDisplay.commit,
				dependency: ND_DEPENDENCY_CATALOG,
			},
			'',
		)
	}

	const save = () =>
		applyCommand(
			{ kind: 'save_revision' },
			'Cambios guardados como revisión. El portal continúa usando la revisión aplicada.',
		)

	const apply = () => {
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
		void applyCommand(
			{ kind: 'apply_revision' },
			'Revisión aplicada al servicio.',
		)
	}

	const discard = () => {
		setError('')
		setMessage('')
		void store.run({ kind: 'discard_draft' })
		setEditing(false)
		setShowDiff(false)
		setMessage('Borrador descartado.')
	}

	const resetInitial = () => {
		setError('')
		setMessage('')
		void applyCommand(
			{ kind: 'reset_revision' },
			'Se preparó una revisión nueva basada en el estado inicial.',
		)
	}

	const diffSource =
		state.draftRevision ?? state.savedRevision ?? state.appliedRevision
	const diffRows = useMemo(
		() =>
			lineDiff(
				codeOf(state.appliedRevision, selected).split('\n'),
				codeOf(diffSource, selected).split('\n'),
			),
		[diffSource, selected, state.appliedRevision],
	)
	const hasChanges = diffRows.some((row) => row.kind !== 'same')
	const blockStart = lines.findIndex((line) =>
		line.startsWith('export async function restoreSession'),
	)
	const beforeBlock = blockStart > 0 ? lines.slice(0, blockStart) : []
	const blockLines = blockStart >= 0 ? lines.slice(blockStart) : lines

	return (
		<div className={styles.window}>
			<CaseVsCodeShell
				rootName="NUBEANDINA"
				files={ND_PROJECT_FILES}
				selected={selected}
				onSelect={setSelected}
				lineCount={showDiff ? diffRows.length : lines.length}
				language={showDiff ? 'Diff' : languageOf(selected)}
				dataTestId="nubeandina-vscode"
				editorAnnotationTarget={fileTarget}
			>
				{showDiff ? (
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
					<h2>{selected.split('/').at(-1)}</h2>
					<p className={styles.revision}>
						{state.draftRevision
							? `Borrador sin guardar · ${state.draftRevision.id}`
							: state.savedRevision
								? `Revisión guardada ${state.savedRevision.id} · sin aplicar`
								: `Revisión aplicada ${state.appliedRevision.id}`}
					</p>
					<p className={styles.scope}>{ND_EDIT_SCOPE}</p>
					{!state.sealedDiagnosis ? (
						<p className={styles.muted}>
							La preparación de cambios se habilita después de presentar el
							diagnóstico inicial.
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
								{editing ? 'Cerrar preparación' : 'Preparar cambio'}
							</button>
							<button
								type="button"
								className={styles.secondary}
								onClick={() => setShowDiff((value) => !value)}
							>
								Ver diferencias
							</button>
						</div>
					) : null}
					{editing && canEdit ? (
						<>
							<fieldset className={styles.alternatives}>
								<legend>Flujo de restauración</legend>
								<div className={styles.altList}>
									{ALTERNATIVES.map((alternative) => (
										<label
											key={alternative.id}
											className={styles.alt}
											data-active={activeDisplay.diff === alternative.id}
										>
											<input
												type="radio"
												name="nd-alternative"
												checked={activeDisplay.diff === alternative.id}
												onChange={() => selectDiff(alternative.id)}
											/>
											<span>
												{alternative.id} · {alternative.label}
											</span>
										</label>
									))}
								</div>
							</fieldset>
							<fieldset className={styles.alternatives}>
								<legend>Publicación de la restauración</legend>
								<div className={styles.altList}>
									{(
										[
											['eager', 'Publicar cada campo al procesarlo'],
											[
												'staged',
												'Preparar el conjunto y publicarlo al terminar',
											],
										] as const
									).map(([id, label]) => (
										<label
											key={id}
											className={styles.alt}
											data-active={activeDisplay.commit === id}
										>
											<input
												type="radio"
												name="nd-commit"
												checked={activeDisplay.commit === id}
												onChange={() => selectCommit(id)}
											/>
											<span>{label}</span>
										</label>
									))}
								</div>
							</fieldset>
							<div {...dependencyTarget}>
								<p className={styles.muted}>
									Dependencia: nubesession-lab{' '}
									{dependencyLabel(activeDisplay.dependency)}
								</p>
								<div className={styles.actions}>
									<button
										type="button"
										className={styles.secondary}
										disabled={
											activeDisplay.dependency === ND_DEPENDENCY_CATALOG
										}
										onClick={updateDependency}
									>
										Preparar actualización a 1.5.0
									</button>
								</div>
							</div>
							<div className={styles.preview}>
								<p className={styles.previewLabel}>Vista previa del flujo</p>
								<pre>{ND_RESTORE_CODE[activeDisplay.diff]}</pre>
							</div>
							{(isPublish || isLock) && (
								<p className={styles.muted}>
									{isPublish
										? 'La modalidad se aplica a la restauración; no despliega la revisión.'
										: 'Actualizar el inventario no corrige automáticamente el restaurador.'}
								</p>
							)}
							<div className={styles.actions}>
								<button
									type="button"
									className={styles.primary}
									onClick={() => void save()}
								>
									Guardar revisión
								</button>
								<button
									type="button"
									className={styles.primary}
									onClick={apply}
									disabled={
										Boolean(state.draftRevision) || !state.savedRevision
									}
								>
									Aplicar revisión
								</button>
								<button
									type="button"
									className={styles.secondary}
									onClick={() => setShowDiff((value) => !value)}
								>
									Ver diferencias
								</button>
								<button
									type="button"
									className={styles.secondary}
									onClick={discard}
									disabled={!state.draftRevision}
								>
									Descartar borrador
								</button>
								<button
									type="button"
									className={styles.secondary}
									onClick={resetInitial}
								>
									Volver al estado inicial
								</button>
							</div>
							{state.draftRevision ? (
								<p className={styles.warning}>Hay cambios sin guardar.</p>
							) : null}
						</>
					) : null}
					{showDiff ? (
						<p className={styles.muted}>
							{hasChanges
								? 'Comparación entre la revisión aplicada y la preparada.'
								: 'No hay cambios respecto de la revisión aplicada.'}
						</p>
					) : null}
					<p className={styles.muted}>
						Revisión aplicada: <strong>{state.appliedRevision.id}</strong> ·{' '}
						{state.appliedRevision.label}. El portal ejecuta esta revisión.
					</p>
					<p className={styles.muted}>
						{publicationLabel(state.appliedRevision.commit)} ·{' '}
						{state.appliedRevision.dependency}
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
