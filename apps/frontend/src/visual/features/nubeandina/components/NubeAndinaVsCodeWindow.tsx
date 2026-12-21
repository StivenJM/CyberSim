import type { NdProfileDiff } from '@cybersim/exercises'
import { useEffect, useMemo, useRef, useState } from 'react'

import { useEscenario } from '../../../common/contexts'
import { useOptionalActivityRegistry } from '../../activity-registry/ActivityRegistryProvider'
import { useAnnotationTarget } from '../../activity-registry/annotationTarget'
import styles from '../../andeanlogix/styles/AndeanLogix.module.css'
import diffStyles from '../../bibliotecaviva/styles/BibliotecaVivaEditor.module.css'
import { lineDiff } from '../../bibliotecaviva/utils/diff'
import { CaseVsCodeShell } from '../../case-workbench/components/CaseVsCodeShell'
import { ndBlockRef, ndFileRef } from '../activity'
import {
	ND_FILE_CONTENTS,
	ND_HISTORICAL_WORK_VIEW_CODE,
	ND_OPTION_CODE,
	ND_PROJECT_FILES,
	ND_WORK_VIEW_PATH,
	ndInitialOption,
} from '../data/project'
import { useNubeAndinaCase } from '../hooks/useNubeAndinaCase'
import { VistaTrabajoEditor } from './VistaTrabajoEditor'

function languageOf(path: string): string {
	if (path.endsWith('.py')) return 'Python'
	if (path.endsWith('.md')) return 'Markdown'
	return 'Plain Text'
}

function optionOf(revision: {
	readonly diff: string
	readonly commit: string
}): NdProfileDiff | null {
	return ndInitialOption(revision.diff, revision.commit)
}

function codeOf(
	revision: { readonly diff: string; readonly commit: string },
	path: string,
): string {
	if (path === ND_WORK_VIEW_PATH) {
		const option = optionOf(revision)
		if (!option) return ND_HISTORICAL_WORK_VIEW_CODE
		return ND_OPTION_CODE[option]
	}
	return (ND_FILE_CONTENTS[path] ?? []).join('\n')
}

export function NubeAndinaVsCodeWindow() {
	const { state } = useNubeAndinaCase()
	const { escenario } = useEscenario()
	const registry = useOptionalActivityRegistry()
	const [selected, setSelected] = useState<string>(ND_WORK_VIEW_PATH)
	const [showDiff, setShowDiff] = useState(false)
	const lastOpened = useRef<string | null>(null)

	const activeDisplay =
		state.draftRevision ?? state.savedRevision ?? state.appliedRevision
	const isWorkView = selected === ND_WORK_VIEW_PATH
	const isMarkdown = selected.endsWith('.md')
	const code = codeOf(activeDisplay, selected)
	const lines = useMemo(() => code.split('\n'), [code])
	const annotationRevision = activeDisplay.id
	const fileTarget = useAnnotationTarget(
		escenario
			? [ndFileRef(escenario, selected, annotationRevision, selected)]
			: [],
		`Anotación · ${selected}`,
	)
	const blockTarget = useAnnotationTarget(
		escenario && isWorkView
			? [
					ndBlockRef(
						escenario,
						ND_WORK_VIEW_PATH,
						'recuperar_vista',
						annotationRevision,
					),
				]
			: [],
		'Anotación · bloque recuperar_vista',
	)

	useEffect(() => {
		setShowDiff(false)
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

	const diffRows = useMemo(
		() =>
			lineDiff(
				codeOf(state.appliedRevision, ND_WORK_VIEW_PATH).split('\n'),
				codeOf(activeDisplay, ND_WORK_VIEW_PATH).split('\n'),
			),
		[activeDisplay, state.appliedRevision],
	)
	const showComparison =
		isWorkView && showDiff && diffRows.some((row) => row.kind !== 'same')
	useEffect(() => {
		if (!diffRows.some((row) => row.kind !== 'same')) setShowDiff(false)
	}, [diffRows])
	const codeLineClass = isMarkdown
		? `${styles.codeLine} ${styles.codeLineWrap}`
		: styles.codeLine

	return (
		<div className={styles.vscodeWindow} data-testid="nubeandina-vscode-window">
			<CaseVsCodeShell
				rootName="NUBEANDINA-API"
				files={[...ND_PROJECT_FILES]}
				selected={selected}
				onSelect={setSelected}
				lineCount={showComparison ? diffRows.length : lines.length}
				language={showComparison ? 'Diff' : languageOf(selected)}
				dataTestId="nubeandina-vscode"
				editorAnnotationTarget={fileTarget}
			>
				{showComparison ? (
					<section className={diffStyles.diff} aria-label="Cambios del código">
						<div className={diffStyles.diffSideLabels}>En uso → Cambios</div>
						{diffRows.map((row) => (
							<div
								key={`${row.kind}-${row.oldLine ?? ''}-${row.newLine ?? ''}`}
								data-diff-kind={row.kind}
								className={`${diffStyles.diffRow} ${row.kind === 'added' ? diffStyles.diffAdded : row.kind === 'removed' ? diffStyles.diffRemoved : ''}`}
							>
								<span className={diffStyles.diffNumber}>
									{row.oldLine ?? ''}
								</span>
								<span className={diffStyles.diffNumber}>
									{row.newLine ?? ''}
								</span>
								<span className={diffStyles.diffSign}>
									{row.kind === 'added'
										? '+'
										: row.kind === 'removed'
											? '−'
											: ' '}
								</span>
								<span className={diffStyles.diffText}>
									{row.text || '\u00a0'}
								</span>
							</div>
						))}
					</section>
				) : (
					<div className={styles.codeBlock} {...blockTarget}>
						{lines.map((line, index) => (
							// biome-ignore lint/suspicious/noArrayIndexKey: las líneas son posicionales.
							<div key={`line-${index}`} className={codeLineClass}>
								<span className={styles.lineNumber}>{index + 1}</span>
								<span>{line || '\u00a0'}</span>
							</div>
						))}
					</div>
				)}
			</CaseVsCodeShell>

			{isWorkView ? (
				<div className={styles.editorAside}>
					{state.serviceStatus === 'stopped' ? (
						<p role="status" className={styles.notice}>
							El servicio está detenido. Puedes iniciarlo desde Despliegue.
						</p>
					) : null}
					<VistaTrabajoEditor
						showDiff={showComparison}
						onToggleDiff={() => setShowDiff((value) => !value)}
					/>
				</div>
			) : null}
		</div>
	)
}
