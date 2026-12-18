import {
	ND_DEPENDENCY_CATALOG,
	ND_DEPENDENCY_INITIAL,
	type NdCommit,
	type NdDependency,
	type NdDiff,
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
	ND_FILE_CONTENTS,
	ND_LOCK_PATH,
	ND_LOG_PATH,
	ND_PROJECT_FILES,
	ND_PUBLISH_EAGER,
	ND_PUBLISH_STAGED,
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
		label: 'Comprobar que la sesión fue emitida por el servicio',
	},
	{
		id: 'N2',
		optionLabel: 'Opción 3',
		label:
			'Comprobar que la sesión fue emitida por el servicio y el tipo principal',
	},
	{
		id: 'N3',
		optionLabel: 'Opción 4',
		label: 'Restaurar solo los datos definidos de la sesión',
	},
	{
		id: 'N4',
		optionLabel: 'Opción 5',
		label: 'Resolver una referencia de sesión emitida por el servicio',
	},
	{
		id: 'N6',
		optionLabel: 'Opción 6',
		label: 'Leer la sesión como datos inertes y rechazar tipos con efectos',
	},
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

function codeOf(
	revision: {
		readonly diff: NdDiff
		readonly commit: NdCommit
		readonly dependency: NdDependency
	},
	path: string,
): string {
	if (path === ND_RESTORE_PATH) {
		const publish =
			revision.commit === 'eager' ? ND_PUBLISH_EAGER : ND_PUBLISH_STAGED
		return `${ND_RESTORE_CODE[revision.diff]}\n\n// Cuándo se aplican los cambios al espacio de trabajo\n${publish}`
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
	const [selected, setSelected] = useState<string>(ND_RESTORE_PATH)
	const [showDiff, setShowDiff] = useState(false)
	const [error, setError] = useState('')
	const [busy, setBusy] = useState(false)
	const lastOpened = useRef<string | null>(null)

	const activeDisplay =
		state.draftRevision ?? state.savedRevision ?? state.appliedRevision
	const frozen = state.artifactSubmitted || state.reportSubmitted
	const writable = registry ? registry.canWrite : true
	const canEdit = selected === ND_RESTORE_PATH && !frozen && writable
	const code = codeOf(activeDisplay, selected)
	const lines = useMemo(() => code.split('\n'), [code])
	const isRestore = selected === ND_RESTORE_PATH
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
		setShowDiff(false)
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

	const applyCommand = async (command: Parameters<typeof store.run>[0]) => {
		if (busy) return
		setBusy(true)
		setError('')
		try {
			const revision =
				command.kind === 'save_revision' ? state.draftRevision : null
			await store.run(command)
			if (
				registry &&
				escenario &&
				revision &&
				command.kind === 'save_revision'
			) {
				const ref = ndRevisionRef(escenario, revision.id, 'Cambios guardados')
				void registry.record('revision.saved', [ref], {
					revisionId: revision.id,
					detail: 'Cambios guardados',
				})
			}
		} catch {
			if (command.kind === 'save_revision') {
				setError('No se pudieron guardar los cambios.')
			} else {
				setError('No se pudo completar la operación.')
			}
		} finally {
			setBusy(false)
		}
	}

	const selectProfile = (next: {
		readonly diff: NdDiff
		readonly commit: NdCommit
		readonly dependency: NdDependency
	}) => {
		if (
			next.diff === activeDisplay.diff &&
			next.commit === activeDisplay.commit &&
			next.dependency === activeDisplay.dependency
		)
			return
		if (
			state.draftRevision &&
			!state.savedRevision &&
			next.diff === state.appliedRevision.diff &&
			next.commit === state.appliedRevision.commit &&
			next.dependency === state.appliedRevision.dependency
		) {
			void applyCommand({ kind: 'discard_draft' })
			return
		}
		void applyCommand({ kind: 'select_draft', ...next })
	}

	const selectDiff = (diff: NdDiff) => {
		selectProfile({
			diff,
			commit: activeDisplay.commit,
			dependency: activeDisplay.dependency,
		})
	}

	const selectCommit = (commit: NdCommit) => {
		selectProfile({
			diff: activeDisplay.diff,
			commit,
			dependency: activeDisplay.dependency,
		})
	}

	const selectDependency = (dependency: NdDependency) => {
		selectProfile({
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

	const discard = () => {
		if (!state.draftRevision) {
			setError('No hay un borrador para descartar.')
			return
		}
		void applyCommand({ kind: 'discard_draft' })
	}

	const diffRows = useMemo(
		() =>
			lineDiff(
				codeOf(state.appliedRevision, selected).split('\n'),
				codeOf(activeDisplay, selected).split('\n'),
			),
		[activeDisplay, selected, state.appliedRevision],
	)
	const hasChanges = diffRows.some((row) => row.kind !== 'same')
	const showComparison = canEdit && showDiff && hasChanges
	const statusText = state.draftRevision
		? 'Hay cambios sin guardar.'
		: state.savedRevision
			? 'Cambios guardados. Puedes ponerlos en uso desde Despliegue.'
			: null
	const selectedAlternative =
		ALTERNATIVES.find((entry) => entry.id === activeDisplay.diff) ??
		ALTERNATIVES[0]
	const heading = isRestore ? ND_RESTORE_TITLE : selected.split('/').at(-1)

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
					<section
						className={styles.diff}
						aria-label="Cambios de la configuración"
					>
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
				) : (
					<div {...blockTarget}>
						<CodeLines lines={lines} />
					</div>
				)}
			</CaseVsCodeShell>

			<aside className={styles.sidebar} aria-label="Editor del servicio">
				<div className={styles.statusCard}>
					<h2>{heading}</h2>
					{statusText ? (
						<p className={styles.muted} role="status">
							{statusText}
						</p>
					) : null}
					{state.serviceStatus === 'stopped' ? (
						<p role="status" className={styles.muted}>
							El servicio está detenido. Puedes iniciarlo desde Despliegue.
						</p>
					) : null}
					{frozen || !writable ? (
						<p className={styles.muted}>Esta entrega es de solo lectura.</p>
					) : null}
					{isRestore ? (
						<>
							<section aria-label="Datos que se restauran">
								<h3>Datos que se restauran</h3>
								<p className={styles.muted}>
									Revisa qué datos de la sesión puede recuperar el servicio.
								</p>
								<fieldset className={styles.alternatives}>
									<legend>Opciones de restauración</legend>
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
													disabled={busy || !canEdit}
													onChange={() => selectDiff(alternative.id)}
												/>
												<span>{alternative.optionLabel}</span>
											</label>
										))}
									</div>
								</fieldset>
								<p className={styles.muted}>
									Opción seleccionada: {selectedAlternative.label}.
								</p>
							</section>
							<section aria-label="Cuándo se aplican los cambios">
								<h3>Cuándo se aplican los cambios</h3>
								<p className={styles.muted}>
									Revisa cuándo se actualiza el espacio de trabajo.
								</p>
								<fieldset className={styles.alternatives}>
									<legend>Momento de aplicación</legend>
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
													disabled={busy || !canEdit}
													onChange={() => selectCommit(commit)}
												/>
												<span>{publicationLabel(commit)}</span>
											</label>
										))}
									</div>
								</fieldset>
							</section>
							<details {...dependencyTarget}>
								<summary>Dependencia del servicio</summary>
								<label className={styles.muted} htmlFor="nd-dependency-version">
									Versión de la dependencia
								</label>
								<select
									id="nd-dependency-version"
									value={activeDisplay.dependency}
									disabled={busy || !canEdit}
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
							</details>
						</>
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
