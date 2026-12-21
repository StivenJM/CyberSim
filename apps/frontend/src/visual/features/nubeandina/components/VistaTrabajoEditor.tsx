import type { NdCommit, NdOptionDiff } from '@cybersim/exercises'
import { useRef, useState } from 'react'

import { useEscenario } from '../../../common/contexts'
import { useOptionalActivityRegistry } from '../../activity-registry/ActivityRegistryProvider'
import andeanStyles from '../../andeanlogix/styles/AndeanLogix.module.css'
import { ndRevisionRef } from '../activity'
import { ND_OPTION_VIEWS, ndInitialOption } from '../data/project'
import { useNubeAndinaCase } from '../hooks/useNubeAndinaCase'

function optionLabel(option: NdOptionDiff | null): string {
	if (!option) return 'Revisión anterior'
	return (
		ND_OPTION_VIEWS.find((entry) => entry.id === option)?.optionLabel ?? option
	)
}

function commitFor(option: NdOptionDiff): NdCommit {
	return option === 'O4' ? 'staged' : 'eager'
}

export function VistaTrabajoEditor({
	showDiff,
	onToggleDiff,
}: {
	readonly showDiff: boolean
	readonly onToggleDiff: () => void
}) {
	const snapshot = useNubeAndinaCase()
	const { state, store } = snapshot
	const registry = useOptionalActivityRegistry()
	const { escenario } = useEscenario()
	const display =
		state.draftRevision ?? state.savedRevision ?? state.appliedRevision
	const appliedOption = ndInitialOption(
		state.appliedRevision.diff,
		state.appliedRevision.commit,
	)
	const displayOption = ndInitialOption(display.diff, display.commit)
	const frozen = state.artifactSubmitted || state.reportSubmitted
	const writable = registry ? registry.canWrite !== false : true
	const readOnly = Boolean(registry?.readOnly)
	const disabled = frozen || readOnly || !writable
	const [busy, setBusy] = useState(false)
	const [error, setError] = useState('')
	const busyRef = useRef(false)

	const perform = async (
		action: () => Promise<void>,
		errorText = 'No se pudo completar la operación.',
	): Promise<void> => {
		if (busyRef.current) return
		busyRef.current = true
		setBusy(true)
		setError('')
		try {
			await action()
		} catch {
			setError(errorText)
		} finally {
			busyRef.current = false
			setBusy(false)
		}
	}

	const selectOption = (option: NdOptionDiff) => {
		if (disabled) return
		if (option === displayOption) return
		if (
			!state.savedRevision &&
			state.draftRevision &&
			option === appliedOption
		) {
			void perform(async () => {
				await store.run({ kind: 'discard_draft' })
			}, 'No se pudo preparar el cambio.')
			return
		}
		void perform(async () => {
			await store.run({
				kind: 'select_draft',
				diff: option,
				commit: commitFor(option),
				dependency: display.dependency,
			})
		}, 'No se pudo preparar el cambio.')
	}

	const save = () =>
		perform(async () => {
			const before = store.getSnapshot().state.draftRevision
			await store.run({ kind: 'save_revision' })
			const latest = store.getSnapshot().state.savedRevision
			if (before && latest && registry && escenario) {
				const ref = ndRevisionRef(escenario, latest.id, 'Cambios guardados')
				void registry.record('revision.saved', [ref], {
					revisionId: latest.id,
					detail: 'Cambios guardados',
				})
			}
		}, 'No se pudieron guardar los cambios. Inténtalo de nuevo.')

	const discard = () =>
		perform(async () => {
			await store.run({ kind: 'discard_draft' })
		}, 'No se pudo descartar el borrador.')

	const statusText = state.draftRevision
		? 'Hay cambios sin guardar.'
		: state.savedRevision
			? 'Cambios guardados. Puedes ponerlos en uso desde Despliegue.'
			: null
	const hasChanges = appliedOption !== displayOption && displayOption !== null
	const changedLabels =
		hasChanges && appliedOption && displayOption
			? `${optionLabel(appliedOption)} → ${optionLabel(displayOption)}`
			: null

	return (
		<section className={andeanStyles.config} aria-label="Modificar código">
			<h3>Modificar código</h3>
			<p className={andeanStyles.configHint}>
				Selecciona una opción para actualizar el archivo.
			</p>
			{statusText ? (
				<p className={andeanStyles.configHint} aria-live="polite">
					{statusText}
				</p>
			) : null}
			{frozen || readOnly || !writable ? (
				<p className={andeanStyles.notice}>Esta entrega es de solo lectura.</p>
			) : null}
			<fieldset className={andeanStyles.alternatives}>
				<legend>Opciones de código</legend>
				<div className={andeanStyles.altList}>
					{ND_OPTION_VIEWS.map((option) => (
						<label
							key={option.id}
							className={andeanStyles.alt}
							data-active={displayOption === option.id}
						>
							<input
								type="radio"
								name="nd-option"
								checked={displayOption === option.id}
								disabled={disabled || busy}
								onChange={() => selectOption(option.id)}
							/>
							<span>{option.optionLabel}</span>
						</label>
					))}
				</div>
			</fieldset>
			{displayOption === null ? (
				<p className={andeanStyles.configHint}>
					La revisión en uso no corresponde a una de las opciones actuales.
					Selecciona una opción para preparar un cambio.
				</p>
			) : null}
			<div className={andeanStyles.configActions}>
				<button
					type="button"
					disabled={disabled || busy || !state.draftRevision}
					onClick={() => void save()}
				>
					Guardar cambios
				</button>
				<button
					type="button"
					disabled={disabled || busy || !state.draftRevision}
					onClick={() => void discard()}
				>
					Descartar borrador
				</button>
				{hasChanges ? (
					<button type="button" onClick={onToggleDiff}>
						{showDiff ? 'Volver al código' : 'Ver cambios'}
					</button>
				) : null}
			</div>
			{showDiff && hasChanges && changedLabels ? (
				<section
					className={andeanStyles.configHint}
					aria-label="Cambios de la vista de trabajo"
				>
					<ul className={andeanStyles.revisionList}>
						<li className={andeanStyles.revisionRow}>
							<span>Opción </span>
							<strong>{changedLabels}</strong>
						</li>
					</ul>
				</section>
			) : null}
			{error ? (
				<p role="alert" className={andeanStyles.error}>
					{error}
				</p>
			) : null}
		</section>
	)
}
