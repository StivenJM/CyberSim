import { useEffect, useMemo, useRef, useState } from 'react'

import { useEscenario } from '../../../common/contexts'
import { useOptionalActivityRegistry } from '../../activity-registry/ActivityRegistryProvider'
import { useAnnotationTarget } from '../../activity-registry/annotationTarget'
import { CaseVsCodeShell } from '../../case-workbench/components/CaseVsCodeShell'
import { alBlockRef, alFileRef } from '../activity'
import {
	AL_GUARD_ALTERNATIVES,
	AL_PROJECT_FILES,
	AL_README_PATH,
	AL_ROUTES_PATH,
	alFileLines,
	alGuardSnippet,
} from '../data/project'
import { alVersionLabel } from '../engine'
import { useAndeanLogixCase } from '../hooks/useAndeanLogixCase'
import styles from '../styles/AndeanLogix.module.css'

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
	const lastOpened = useRef<string | null>(null)
	const activeDisplay = state.appliedRevision
	const lines = useMemo(
		() => alFileLines(selected, activeDisplay.config),
		[activeDisplay.config, selected],
	)
	const frozen = state.artifactSubmitted || state.reportSubmitted
	const annotationRevision = activeDisplay.id
	const versionLabel = alVersionLabel(activeDisplay)

	const fileTarget = useAnnotationTarget(
		escenario
			? [alFileRef(escenario, selected, annotationRevision, selected)]
			: [],
		`Anotación · ${selected}`,
	)
	const blockTarget = useAnnotationTarget(
		escenario && selected === AL_ROUTES_PATH
			? [alBlockRef(escenario, AL_ROUTES_PATH, 'authorize', annotationRevision)]
			: [],
		'Anotación · bloque authorize',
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
				files={[...AL_PROJECT_FILES]}
				selected={selected}
				onSelect={setSelected}
				lineCount={lines.length}
				language={languageOf(selected)}
				dataTestId="andeanlogix-vscode"
				editorAnnotationTarget={fileTarget}
			>
				<div className={styles.codeBlock} {...blockTarget}>
					{lines.map((line, index) => (
						// biome-ignore lint/suspicious/noArrayIndexKey: las líneas son posicionales.
						<div key={`line-${index}`} className={styles.codeLine}>
							<span className={styles.lineNumber}>{index + 1}</span>
							<span>{line || '\u00a0'}</span>
						</div>
					))}
				</div>
			</CaseVsCodeShell>

			<div className={styles.editorAside}>
				<p className={styles.meta}>Versión en uso: {versionLabel}.</p>
				<p className={styles.configHint}>
					Los cambios se preparan en Configuración del servicio, dentro del
					portal.
				</p>
				{frozen ? (
					<p className={styles.notice}>Esta entrega es de solo lectura.</p>
				) : null}
				{selected === AL_ROUTES_PATH ? (
					<section aria-label="Alternativas de control de acceso">
						<h3>Alternativas de control de acceso</h3>
						<p className={styles.configHint}>
							Consulta cómo opera cada opción en el código en uso. Las
							alternativas son de lectura en esta vista.
						</p>
						<div className={styles.alternatives}>
							{AL_GUARD_ALTERNATIVES.map((alternative) => (
								<article key={alternative.value} className={styles.alternative}>
									<h4>{alternative.optionLabel}</h4>
									<p>
										<strong>{alternative.title}</strong>
									</p>
									<p>{alternative.mechanism}</p>
									<pre>{alGuardSnippet(alternative.value)}</pre>
								</article>
							))}
						</div>
					</section>
				) : null}
			</div>
		</div>
	)
}
