import { useEffect, useMemo, useRef, useState } from 'react'

import { useEscenario } from '../../../common/contexts'
import { useOptionalActivityRegistry } from '../../activity-registry/ActivityRegistryProvider'
import { useAnnotationTarget } from '../../activity-registry/annotationTarget'
import diffStyles from '../../bibliotecaviva/styles/BibliotecaVivaEditor.module.css'
import { lineDiff } from '../../bibliotecaviva/utils/diff'
import { CaseVsCodeShell } from '../../case-workbench/components/CaseVsCodeShell'
import { alBlockRef, alFileRef } from '../activity'
import {
	AL_PROJECT_FILES,
	AL_README_PATH,
	AL_ROUTES_PATH,
	alFileLines,
} from '../data/project'
import { useAndeanLogixCase } from '../hooks/useAndeanLogixCase'
import styles from '../styles/AndeanLogix.module.css'
import { ServiceConfigEditor } from './ServiceConfigEditor'

function languageOf(path: string): string {
	if (path.endsWith('.ts')) return 'TypeScript'
	if (path.endsWith('.md')) return 'Markdown'
	if (path.endsWith('.json')) return 'JSON'
	return 'Plain Text'
}

export function AndeanLogixVsCodeWindow() {
	const { escenario } = useEscenario()
	const registry = useOptionalActivityRegistry()
	const { state } = useAndeanLogixCase()
	const [selected, setSelected] = useState<string>(AL_README_PATH)
	const [showDiff, setShowDiff] = useState(false)
	const lastOpened = useRef<string | null>(null)
	const activeDisplay =
		state.draftRevision ?? state.savedRevision ?? state.appliedRevision
	const lines = useMemo(
		() => alFileLines(selected, activeDisplay.config),
		[activeDisplay.config, selected],
	)
	const frozen = state.artifactSubmitted || state.reportSubmitted
	const diffRows = useMemo(
		() =>
			lineDiff(
				alFileLines(AL_ROUTES_PATH, state.appliedRevision.config),
				alFileLines(AL_ROUTES_PATH, activeDisplay.config),
			),
		[state.appliedRevision.config, activeDisplay.config],
	)
	const showComparison =
		selected === AL_ROUTES_PATH &&
		showDiff &&
		diffRows.some((row) => row.kind !== 'same')
	useEffect(() => {
		if (!diffRows.some((row) => row.kind !== 'same')) setShowDiff(false)
	}, [diffRows])
	const isReadme = selected === AL_README_PATH
	const codeLineClass = isReadme
		? `${styles.codeLine} ${styles.codeLineWrap}`
		: styles.codeLine
	const showEditorAside =
		state.serviceStatus === 'stopped' ||
		selected === AL_ROUTES_PATH ||
		(frozen && selected !== AL_ROUTES_PATH)
	const annotationRevision = activeDisplay.id
	const fileTarget = useAnnotationTarget(
		escenario
			? [alFileRef(escenario, selected, annotationRevision, selected)]
			: [],
		`Anotación · ${selected}`,
	)
	const blockTarget = useAnnotationTarget(
		escenario && selected === AL_ROUTES_PATH
			? [alBlockRef(escenario, AL_ROUTES_PATH, 'rutas', annotationRevision)]
			: [],
		'Anotación · rutas administrativas',
	)

	useEffect(() => {
		if (!registry || !escenario) return
		const key = `${selected}:${annotationRevision}`
		if (lastOpened.current === key) return
		lastOpened.current = key
		const ref = alFileRef(escenario, selected, annotationRevision, selected)
		void registry.record('material.open.requested', [ref], {
			materialId: selected,
		})
		void registry.record('material.shown', [ref], {
			materialId: selected,
			revision: annotationRevision,
		})
	}, [annotationRevision, escenario, registry, selected])

	return (
		<div className={styles.vscodeWindow}>
			<CaseVsCodeShell
				rootName="ANDEANLOGIX"
				indentSize={16}
				files={[...AL_PROJECT_FILES]}
				selected={selected}
				onSelect={setSelected}
				lineCount={showComparison ? diffRows.length : lines.length}
				language={showComparison ? 'Diff' : languageOf(selected)}
				dataTestId="andeanlogix-vscode"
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

			{showEditorAside ? (
				<div className={styles.editorAside}>
					{state.serviceStatus === 'stopped' ? (
						<p role="status" className={styles.notice}>
							El servicio está detenido. Puedes iniciarlo desde Despliegue.
						</p>
					) : null}
					{frozen && selected !== AL_ROUTES_PATH ? (
						<p className={styles.notice}>Esta entrega es de solo lectura.</p>
					) : null}
					{selected === AL_ROUTES_PATH ? (
						<ServiceConfigEditor
							showDiff={showComparison}
							onToggleDiff={() => setShowDiff((value) => !value)}
						/>
					) : null}
				</div>
			) : null}
		</div>
	)
}
