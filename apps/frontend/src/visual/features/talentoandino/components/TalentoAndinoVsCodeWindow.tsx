import {
	type TaPolicy,
	type TaRevision,
	taRevisionLabel,
} from '@cybersim/exercises'
import { useEffect, useMemo, useRef, useState } from 'react'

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
import { lineDiff } from '../utils/diff'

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

const FILE_HEADING: Record<string, string> = {
	[TA_RECEPTION_PATH]: 'Recepción de documentos',
	[TA_STORAGE_PATH]: 'Almacenamiento',
	[TA_DELIVERY_PATH]: 'Descarga de documentos',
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
	const [error, setError] = useState('')
	const [busy, setBusy] = useState(false)
	const busyRef = useRef(false)
	const lastOpened = useRef<string | null>(null)

	const frozen = state.artifactSubmitted || state.reportSubmitted
	const writable = registry ? registry.canWrite : true
	const appliedVersion = taRevisionLabel(state.appliedRevision)
	const activeDisplay: TaRevision = state.draft
		? {
				id: 'borrador',
				number:
					Math.max(
						state.appliedRevision.number,
						...state.revisions.map((entry) => entry.number),
					) + 1,
				policy: state.draft.policy,
				inventory: state.draft.inventory,
				label: 'Borrador sin guardar',
				savedAt: state.draft.updatedAt,
				appliedAt: null,
			}
		: (state.savedRevision ?? state.appliedRevision)
	const staticContents = useMemo(() => taStaticFileContents(), [])
	const content = contentFor(selected, activeDisplay.policy, staticContents)
	const appliedContent = contentFor(
		selected,
		state.appliedRevision.policy,
		staticContents,
	)
	const lines = useMemo(() => content.split('\n'), [content])
	const diffRows = useMemo(
		() => lineDiff(appliedContent.split('\n'), content.split('\n')),
		[appliedContent, content],
	)
	const hasChanges =
		POLICY_PATHS.has(selected) && diffRows.some((row) => row.kind !== 'same')
	const showComparison = POLICY_PATHS.has(selected) && showDiff && hasChanges
	const canEdit =
		!frozen && writable && !registry?.readOnly && POLICY_PATHS.has(selected)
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
		setError('')
	}, [selected])

	useEffect(() => {
		store.markMaterialSeen(selected)
		if (!registry || !escenario) return
		const key = `${selected}:${annotationRevision}`
		if (lastOpened.current === key) return
		lastOpened.current = key
		const ref = taFileRef(escenario, selected, annotationRevision, selected)
		void registry.record('material.open.requested', [ref], {
			materialId: selected,
		})
	}, [annotationRevision, escenario, registry, selected, store])

	const applyCommand = async (command: Parameters<typeof store.run>[0]) => {
		if (busyRef.current || busy) return
		busyRef.current = true
		setBusy(true)
		setError('')
		try {
			await store.run(command)
			const latest = store.getSnapshot()
			if (command.kind === 'apply_revision') {
				setShowDiff(false)
			}
			if (registry && escenario) {
				if (command.kind === 'save_revision') {
					const revision = latest.state.savedRevision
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
					const revision = latest.state.appliedRevision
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
			busyRef.current = false
			setBusy(false)
		}
	}

	const choose = (field: keyof TaPolicy, value: string) => {
		const policy = {
			...activeDisplay.policy,
			[field]: value,
		} as TaPolicy
		void applyCommand({
			kind: 'select_draft',
			policy,
			inventory: [...activeDisplay.inventory],
		})
	}

	const save = () => {
		if (!state.draft) {
			setError('No hay cambios para guardar.')
			return
		}
		void applyCommand({ kind: 'save_revision' })
	}

	const apply = () => {
		if (state.draft) {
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
		if (!state.draft) return
		void applyCommand({ kind: 'discard_draft' })
	}

	const statusText = state.draft
		? 'Hay cambios sin guardar.'
		: state.savedRevision
			? `Cambio guardado. El servicio sigue usando ${appliedVersion}.`
			: state.appliedRevision.appliedAt
				? `El servicio ya está usando ${appliedVersion}.`
				: `Versión en uso: ${appliedVersion}.`

	return (
		<div className={styles.vscodeWindow}>
			<CaseVsCodeShell
				rootName="talentoandino"
				files={TA_PROJECT_FILES}
				selected={selected}
				onSelect={setSelected}
				lineCount={showComparison ? diffRows.length : lines.length}
				language={
					showComparison
						? 'Diff'
						: POLICY_PATHS.has(selected)
							? 'Policy DSL'
							: 'Plain Text'
				}
				dataTestId="talentoandino-vscode"
				editorAnnotationTarget={fileTarget}
			>
				{showComparison ? (
					<pre className={styles.diff}>
						{diffRows
							.map(
								(row) =>
									`${row.kind === 'added' ? '+' : row.kind === 'removed' ? '−' : ' '} ${row.text}`,
							)
							.join('\n')}
					</pre>
				) : (
					<div {...blockTarget}>
						<CodeLines lines={lines} />
					</div>
				)}
			</CaseVsCodeShell>

			<aside
				className={styles.vscodeSidebar}
				aria-label={`Estado de ${selected}`}
			>
				<div className={styles.statusCard}>
					<h2>{FILE_HEADING[selected] ?? selected.split('/').pop()}</h2>
					<p className={styles.revision}>{taRevisionLabel(activeDisplay)}</p>
					<p className={styles.muted}>{statusText}</p>
					<p className={styles.scope}>
						Los archivos .policy representan un DSL declarativo de laboratorio;
						no son una API de un proveedor real.
					</p>
					{frozen || registry?.readOnly ? (
						<p className={styles.muted}>Esta entrega es de solo lectura.</p>
					) : null}

					{POLICY_PATHS.has(selected)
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
														disabled={!canEdit || busy}
														onChange={() => choose(field, alternative.id)}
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
								disabled={busy || !state.draft}
							>
								Guardar cambios
							</button>
							<button
								type="button"
								className={styles.primary}
								onClick={() => void apply()}
								disabled={busy || Boolean(state.draft) || !state.savedRevision}
							>
								Aplicar cambios
							</button>
							{hasChanges ? (
								<button
									type="button"
									className={styles.secondary}
									onClick={() => setShowDiff((value) => !value)}
								>
									{showComparison ? 'Volver al código' : 'Ver cambios'}
								</button>
							) : null}
							<button
								type="button"
								className={styles.secondary}
								onClick={discard}
								disabled={busy || !state.draft}
							>
								Descartar borrador
							</button>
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
