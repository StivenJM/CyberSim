import type { TaPolicy, TaRevision } from '@cybersim/exercises'
import { useEffect, useMemo, useState } from 'react'

import { useEscenario } from '../../../common/contexts'
import { useOptionalActivityRegistry } from '../../activity-registry/ActivityRegistryProvider'
import { useAnnotationTarget } from '../../activity-registry/annotationTarget'
import { CaseVsCodeShell } from '../../case-workbench/components/CaseVsCodeShell'
import { taBlockRef, taFileRef, taRevisionRef } from '../activity'
import {
	TA_DELIVERY_PATH,
	TA_POLICY_ALTERNATIVES,
	TA_PROJECT_FILES,
	TA_README_PATH,
	TA_RECEPTION_PATH,
	TA_STORAGE_PATH,
	taPolicyFileContents,
	taStaticFileContents,
} from '../data/project'
import { useTalentoAndinoCase } from '../hooks/useTalentoAndinoCase'
import styles from '../styles/TalentoAndino.module.css'

const POLICY_PATHS = new Set([
	TA_RECEPTION_PATH,
	TA_STORAGE_PATH,
	TA_DELIVERY_PATH,
])

const FIELD_OF_PATH: Record<string, readonly (keyof TaPolicy)[]> = {
	[TA_RECEPTION_PATH]: ['validation', 'size', 'publication'],
	[TA_STORAGE_PATH]: ['name', 'storage'],
	[TA_DELIVERY_PATH]: ['delivery'],
}

function CodeLines({ lines }: { readonly lines: readonly string[] }) {
	return (
		<>
			{lines.map((line, index) => (
				<div
					// biome-ignore lint/suspicious/noArrayIndexKey: las líneas son posicionales.
					key={`line-${index}`}
					className={styles.codeLine}
				>
					<span className={styles.lineNumber}>{index + 1}</span>
					<span>{line || '\u00a0'}</span>
				</div>
			))}
		</>
	)
}

function contentFor(
	path: string,
	policy: TaPolicy,
	staticContents: Record<string, string>,
): string {
	if (POLICY_PATHS.has(path)) return taPolicyFileContents(policy)[path] ?? ''
	return staticContents[path] ?? ''
}

export function TalentoAndinoVsCodeWindow() {
	const { state, store } = useTalentoAndinoCase()
	const { escenario } = useEscenario()
	const registry = useOptionalActivityRegistry()
	const [selected, setSelected] = useState<string>(TA_README_PATH)
	const [showDiff, setShowDiff] = useState(false)
	const [message, setMessage] = useState('')
	const [error, setError] = useState('')

	const frozen = state.artifactSubmitted || state.reportSubmitted
	const activeDisplay = useMemo<TaRevision>(
		() =>
			state.draft
				? {
						id: 'borrador',
						number: state.appliedRevision.number,
						policy: state.draft.policy,
						inventory: state.draft.inventory,
						label: 'Borrador sin guardar',
						savedAt: state.draft.updatedAt,
						appliedAt: null,
					}
				: (state.savedRevision ?? state.appliedRevision),
		[state.appliedRevision, state.draft, state.savedRevision],
	)
	const staticContents = useMemo(() => taStaticFileContents(), [])
	const content = contentFor(selected, activeDisplay.policy, staticContents)
	const lines = useMemo(() => content.split('\n'), [content])
	const appliedContent = contentFor(
		selected,
		state.appliedRevision.policy,
		staticContents,
	)
	const canEdit =
		state.sealedDiagnosis !== null && !frozen && POLICY_PATHS.has(selected)
	const annotationRevision = activeDisplay.id

	const fileTarget = useAnnotationTarget(
		escenario
			? [taFileRef(escenario, selected, annotationRevision, selected)]
			: [],
		`Anotación · ${selected}`,
	)
	const blockTarget = useAnnotationTarget(
		escenario && canEdit
			? [
					taBlockRef(
						escenario,
						selected,
						FIELD_OF_PATH[selected]?.[0] ?? 'politica',
						annotationRevision,
					),
				]
			: [],
		`Anotación · ${selected}`,
	)

	useEffect(() => {
		setShowDiff(false)
		setMessage('')
		setError('')
	}, [selected])

	useEffect(() => {
		store.markMaterialSeen(selected)
		if (!registry || !escenario) return
		const ref = taFileRef(escenario, selected, annotationRevision, selected)
		void registry.record('material.open.requested', [ref], {
			materialId: selected,
		})
	}, [annotationRevision, escenario, registry, selected, store])

	const run = async (
		command: Parameters<typeof store.run>[0],
		success: string,
	) => {
		setError('')
		setMessage('')
		try {
			await store.run(command)
			setMessage(success)
			if (registry && escenario) {
				if (command.kind === 'save_revision') {
					const revision = store.getSnapshot().state.savedRevision
					if (revision) {
						void registry.record(
							'revision.saved',
							[
								taRevisionRef(
									escenario,
									revision.id,
									`${revision.id} · ${revision.label}`,
								),
							],
							{ revisionId: revision.id, detail: revision.label },
						)
					}
				}
				if (command.kind === 'apply_revision') {
					const revision = store.getSnapshot().state.appliedRevision
					const ref = taRevisionRef(
						escenario,
						revision.id,
						`${revision.id} · ${revision.label}`,
					)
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

	const choose = (field: keyof TaPolicy, value: string) =>
		run(
			{ kind: 'select_policy', field, value },
			'Alternativa añadida al borrador. El portal sigue usando la revisión aplicada.',
		)

	const save = () =>
		run(
			{ kind: 'save_revision' },
			'Revisión guardada. El portal continúa usando la revisión aplicada.',
		)
	const apply = () =>
		run(
			{ kind: 'apply_revision' },
			'Revisión aplicada. Todas las ventanas usan ahora esta configuración.',
		)
	const discard = () => run({ kind: 'discard_draft' }, 'Borrador descartado.')

	return (
		<div className={styles.vscodeWindow}>
			<CaseVsCodeShell
				rootName="talentoandino"
				files={TA_PROJECT_FILES}
				selected={selected}
				onSelect={setSelected}
				lineCount={lines.length}
				language={POLICY_PATHS.has(selected) ? 'Policy DSL' : 'Plain Text'}
				dataTestId="talentoandino-vscode"
				editorAnnotationTarget={fileTarget}
			>
				<div {...blockTarget}>
					<CodeLines lines={lines} />
				</div>
			</CaseVsCodeShell>

			<aside
				className={styles.vscodeSidebar}
				aria-label={`Estado de ${selected}`}
			>
				<div className={styles.statusCard}>
					<h2>{selected.split('/').pop()}</h2>
					<p className={styles.revision}>
						{state.draft
							? 'Borrador sin guardar'
							: state.savedRevision
								? `Revisión guardada ${state.savedRevision.id} · sin aplicar`
								: `Revisión aplicada ${state.appliedRevision.id}`}
					</p>
					<p className={styles.scope}>
						Los archivos .policy representan un DSL declarativo de laboratorio;
						no son una API de un proveedor real.
					</p>
					{!state.sealedDiagnosis ? (
						<p className={styles.muted}>
							Los bloques configurables se habilitan después de presentar el
							diagnóstico inicial.
						</p>
					) : null}
					{frozen ? (
						<p className={styles.muted}>
							La versión entregada está conservada; el editor queda disponible
							para consulta.
						</p>
					) : null}

					{canEdit
						? (FIELD_OF_PATH[selected] ?? []).map((field) => {
								const group = TA_POLICY_ALTERNATIVES.find(
									(entry) => entry.field === field,
								)
								if (!group) return null
								return (
									<fieldset key={field} className={styles.alternatives}>
										<legend>{group.title}</legend>
										<div className={styles.altList}>
											{group.alternatives.map((alternative) => (
												<label
													key={alternative.id}
													className={styles.alt}
													data-active={
														activeDisplay.policy[field] === alternative.id
													}
												>
													<input
														type="radio"
														name={`ta-${field}`}
														checked={
															activeDisplay.policy[field] === alternative.id
														}
														onChange={() => void choose(field, alternative.id)}
													/>
													<span>
														<strong>{alternative.label}</strong>
														<code>{alternative.fragment}</code>
														<small>{alternative.description}</small>
													</span>
												</label>
											))}
										</div>
									</fieldset>
								)
							})
						: null}

					{canEdit ? (
						<div className={styles.actions}>
							<button
								type="button"
								className={styles.primary}
								onClick={() => void save()}
								disabled={!state.draft}
							>
								Guardar cambios
							</button>
							<button
								type="button"
								className={styles.primary}
								onClick={() => void apply()}
								disabled={Boolean(state.draft) || !state.savedRevision}
							>
								Aplicar revisión guardada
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
								onClick={() => void discard()}
								disabled={!state.draft}
							>
								Descartar borrador
							</button>
						</div>
					) : null}

					{showDiff ? (
						<pre className={styles.diff}>
							{lines.length === appliedContent.split('\n').length &&
							lines.every(
								(line, index) => line === appliedContent.split('\n')[index],
							)
								? 'No hay cambios respecto de la revisión aplicada.'
								: `Revisión aplicada:\n${appliedContent}\n\nPreparada:\n${content}`}
						</pre>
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
