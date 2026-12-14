import type { AlGuard } from '@cybersim/exercises'
import { useEffect, useMemo, useRef, useState } from 'react'

import { useEscenario } from '../../../common/contexts'
import { useOptionalActivityRegistry } from '../../activity-registry/ActivityRegistryProvider'
import { useAnnotationTarget } from '../../activity-registry/annotationTarget'
import { CaseVsCodeShell } from '../../case-workbench/components/CaseVsCodeShell'
import { alBlockRef, alFileRef } from '../activity'
import {
	AL_GUARD_ALTERNATIVES,
	AL_MAINTENANCE_PATH,
	AL_NETWORK_PATH,
	AL_PROJECT_FILES,
	AL_README_PATH,
	AL_ROUTES_PATH,
	alFileLines,
	alGuardSnippet,
} from '../data/project'
import { alRevisionLabel } from '../engine'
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
	const snapshot = useAndeanLogixCase()
	const { state, store } = snapshot
	const [selected, setSelected] = useState<string>(AL_README_PATH)
	const [message, setMessage] = useState('')
	const [error, setError] = useState('')
	const lastOpened = useRef<string | null>(null)
	const activeDisplay =
		state.draftRevision ?? state.savedRevision ?? state.appliedRevision
	const lines = useMemo(
		() => alFileLines(selected, activeDisplay.config),
		[activeDisplay.config, selected],
	)
	const frozen = state.artifactSubmitted || state.reportSubmitted
	const canPrepare = state.sealedDiagnosis !== null && !frozen
	const annotationRevision = activeDisplay.id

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
		setMessage('')
		setError('')
	}, [selected])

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

	const selectGuard = async (guard: AlGuard, label: string) => {
		setError('')
		setMessage('')
		try {
			await store.run({
				kind: 'select_draft',
				config: { ...activeDisplay.config, guard },
				label,
			})
			setMessage('Borrador actualizado. Guarda una revisión para conservarla.')
		} catch (cause) {
			setError(
				cause instanceof Error
					? cause.message
					: 'No se pudo preparar el cambio.',
			)
		}
	}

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
				<p className={styles.configHint}>
					Revisión en pantalla: {alRevisionLabel(activeDisplay)}
					{state.draftRevision ? ' · borrador sin guardar' : ''}
				</p>
				{selected === AL_ROUTES_PATH && canPrepare ? (
					<section aria-label="Preparar cambio">
						<h3>Preparar cambio</h3>
						<p className={styles.configHint}>
							Las alternativas son cerradas. Seleccionar cambia el borrador; no
							aplica ni acredita una corrección.
						</p>
						<div className={styles.alternatives}>
							{AL_GUARD_ALTERNATIVES.map((alternative) => (
								<article key={alternative.value} className={styles.alternative}>
									<h4>{alternative.title}</h4>
									<p>{alternative.mechanism}</p>
									<pre>{alGuardSnippet(alternative.value)}</pre>
									<button
										type="button"
										disabled={activeDisplay.config.guard === alternative.value}
										onClick={() =>
											void selectGuard(alternative.value, alternative.title)
										}
									>
										{activeDisplay.config.guard === alternative.value
											? 'Seleccionada en el borrador'
											: 'Usar esta alternativa'}
									</button>
								</article>
							))}
						</div>
					</section>
				) : null}
				{selected === AL_ROUTES_PATH && !canPrepare ? (
					<p className={styles.notice}>
						Podrás preparar cambios después de presentar tu explicación inicial.
					</p>
				) : null}
				{selected === AL_NETWORK_PATH || selected === AL_MAINTENANCE_PATH ? (
					<ServiceConfigEditor
						beforeDiagnosis={state.sealedDiagnosis === null}
						compact
					/>
				) : null}
				{message ? (
					<p className={styles.feedback} aria-live="polite">
						{message}
					</p>
				) : null}
				{error ? (
					<p role="alert" className={styles.error}>
						{error}
					</p>
				) : null}
			</div>
		</div>
	)
}
