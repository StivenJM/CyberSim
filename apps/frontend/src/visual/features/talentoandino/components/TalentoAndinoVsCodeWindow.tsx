import {
	TA_RECEPTION_INITIAL,
	type TaPolicy,
	type TaReceptionStrategy,
	type TaRevision,
	taReceptionRevisionLabel,
} from '@cybersim/exercises'
import { useEffect, useMemo, useRef, useState } from 'react'

import { useEscenario } from '../../../common/contexts'
import { useOptionalActivityRegistry } from '../../activity-registry/ActivityRegistryProvider'
import { useAnnotationTarget } from '../../activity-registry/annotationTarget'
import { CaseVsCodeShell } from '../../case-workbench/components/CaseVsCodeShell'
import { taBlockRef, taFileRef } from '../activity'
import {
	TA_DELIVERY_PATH,
	TA_LEGACY_PROJECT_FILES,
	TA_PROJECT_FILES,
	TA_README_PATH,
	TA_RECEPTION_OPTIONS,
	TA_RECEPTION_PATH,
	TA_SERVICE_CODE_PATH,
	TA_STORAGE_PATH,
	taLegacyStaticFileContents,
	taPolicyFileContents,
	taServiceCodeLines,
	taStaticFileContents,
} from '../data/project'
import { useTalentoAndinoCase } from '../hooks/useTalentoAndinoCase'
import { saveTalentoAndinoRevision } from '../revisionActions'
import styles from '../styles/TalentoAndino.module.css'
import { lineDiff } from '../utils/diff'

const LEGACY_POLICY_PATHS = new Set([
	TA_RECEPTION_PATH,
	TA_STORAGE_PATH,
	TA_DELIVERY_PATH,
])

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

function fallbackPolicy(): TaPolicy {
	return {
		validation: 'V0',
		size: 'L0',
		name: 'N0',
		storage: 'S0',
		delivery: 'D0',
		publication: 'P0',
	}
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

	const legacySnapshot =
		state.appliedRevision.reception === undefined &&
		state.appliedRevision.policy !== undefined
	const files = legacySnapshot ? TA_LEGACY_PROJECT_FILES : TA_PROJECT_FILES
	const frozen = state.artifactSubmitted || state.reportSubmitted
	const writable = registry ? registry.canWrite : true
	const activeDisplay: TaRevision = state.draft
		? state.draft.reception !== undefined
			? {
					id: 'borrador',
					number:
						Math.max(
							state.appliedRevision.number,
							...state.revisions.map((entry) => entry.number),
						) + 1,
					reception: state.draft.reception,
					label: taReceptionRevisionLabel(state.draft.reception),
					savedAt: state.draft.updatedAt,
					appliedAt: null,
				}
			: {
					id: 'borrador',
					number:
						Math.max(
							state.appliedRevision.number,
							...state.revisions.map((entry) => entry.number),
						) + 1,
					policy: state.draft.policy ?? fallbackPolicy(),
					inventory: state.draft.inventory ?? [],
					label: 'Borrador sin guardar',
					savedAt: state.draft.updatedAt,
					appliedAt: null,
				}
		: (state.savedRevision ?? state.appliedRevision)
	const staticContents = useMemo(() => taStaticFileContents(), [])
	const legacyStaticContents = useMemo(() => taLegacyStaticFileContents(), [])

	const contentFor = (path: string, revision: TaRevision): string => {
		if (legacySnapshot) {
			if (LEGACY_POLICY_PATHS.has(path))
				return (
					taPolicyFileContents(revision.policy ?? fallbackPolicy())[path] ?? ''
				)
			return legacyStaticContents[path] ?? ''
		}
		if (path === TA_SERVICE_CODE_PATH)
			return taServiceCodeLines(
				revision.reception ?? TA_RECEPTION_INITIAL,
			).join('\n')
		return staticContents[path] ?? ''
	}

	const content = contentFor(selected, activeDisplay)
	const appliedContent = contentFor(selected, state.appliedRevision)
	const lines = useMemo(() => content.split('\n'), [content])
	const diffRows = useMemo(
		() => lineDiff(appliedContent.split('\n'), content.split('\n')),
		[appliedContent, content],
	)
	const hasChanges = diffRows.some((row) => row.kind !== 'same')
	const showComparison = showDiff && hasChanges
	const canEdit =
		!legacySnapshot &&
		!frozen &&
		writable &&
		!registry?.readOnly &&
		selected === TA_SERVICE_CODE_PATH
	const annotationRevision = activeDisplay.id

	useEffect(() => {
		if (!files.includes(selected)) setSelected(TA_README_PATH)
	}, [files, selected])

	const fileTarget = useAnnotationTarget(
		escenario
			? [taFileRef(escenario, selected, annotationRevision, selected)]
			: [],
		`Anotación · ${selected}`,
	)
	const blockTarget = useAnnotationTarget(
		escenario && selected === TA_SERVICE_CODE_PATH
			? [taBlockRef(escenario, selected, 'reception', annotationRevision)]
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
			if (command.kind === 'save_revision') {
				await saveTalentoAndinoRevision({ store, registry, escenario })
			} else {
				await store.run(command)
				if (command.kind === 'select_reception') setShowDiff(true)
			}
		} catch (cause) {
			if (command.kind === 'save_revision') {
				setError('No se pudieron guardar los cambios.')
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

	const chooseReception = (reception: TaReceptionStrategy) => {
		if (!canEdit) return
		void applyCommand({ kind: 'select_reception', reception })
	}

	const save = () => {
		if (!state.draft) {
			setError('No hay cambios para guardar.')
			return
		}
		void applyCommand({ kind: 'save_revision' })
	}

	const discard = () => {
		if (!state.draft) return
		void applyCommand({ kind: 'discard_draft' })
	}

	const statusMessage = state.draft
		? 'Hay cambios sin guardar.'
		: state.savedRevision
			? state.serviceStatus === 'stopped'
				? 'Cambios guardados. Inicia el servicio desde Despliegue para aplicarlos.'
				: 'Cambios guardados. Reinicia el servicio desde Despliegue para aplicarlos.'
			: null
	const heading =
		selected === TA_SERVICE_CODE_PATH && !legacySnapshot
			? 'Recepción de documentos'
			: (selected.split('/').pop() ?? selected)

	return (
		<div className={styles.vscodeWindow}>
			<CaseVsCodeShell
				rootName="talentoandino"
				files={files}
				selected={selected}
				onSelect={setSelected}
				lineCount={showComparison ? diffRows.length : lines.length}
				language={
					showComparison
						? 'Diff'
						: selected.endsWith('.py')
							? 'Python'
							: selected.endsWith('.md')
								? 'Markdown'
								: selected.endsWith('.html')
									? 'HTML'
									: 'Plain Text'
				}
				dataTestId="talentoandino-vscode"
				editorAnnotationTarget={fileTarget}
			>
				{showComparison ? (
					<section className={styles.diff} aria-label="Cambios de recepción">
						<div className={styles.diffSideLabels}>
							<span className={styles.previewLabel}>Antes</span>
							<span className={styles.previewLabel}>Después</span>
						</div>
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

			<aside
				className={styles.vscodeSidebar}
				aria-label={`Estado de ${selected}`}
			>
				<div className={styles.statusCard}>
					<h2>{heading}</h2>
					{statusMessage ? (
						<p role="status" className={styles.muted}>
							{statusMessage}
						</p>
					) : null}
					{legacySnapshot ? (
						<p className={styles.scope}>
							Expediente histórico: se muestra la representación original de sus
							archivos.
						</p>
					) : null}
					{frozen || registry?.readOnly ? (
						<p className={styles.muted}>Esta entrega es de solo lectura.</p>
					) : null}

					{selected === TA_SERVICE_CODE_PATH && !legacySnapshot ? (
						<fieldset className={styles.alternatives}>
							<legend>Opciones de recepción</legend>
							<div className={styles.altList}>
								{TA_RECEPTION_OPTIONS.map((option) => (
									<label
										key={option.id}
										className={styles.alt}
										data-active={activeDisplay.reception === option.id}
									>
										<input
											type="radio"
											name="ta-reception"
											checked={activeDisplay.reception === option.id}
											disabled={!canEdit || busy}
											onChange={() => chooseReception(option.id)}
										/>
										<span>{option.label}</span>
									</label>
								))}
							</div>
						</fieldset>
					) : null}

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
