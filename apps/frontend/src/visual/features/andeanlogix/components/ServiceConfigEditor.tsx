import { type AlConfig, alConfigEqual } from '@cybersim/exercises'
import { useRef, useState } from 'react'

import { useEscenario } from '../../../common/contexts'
import { useOptionalActivityRegistry } from '../../activity-registry/ActivityRegistryProvider'
import { useAnnotationTarget } from '../../activity-registry/annotationTarget'
import { alConfigRef } from '../activity'
import { AL_GUARD_ALTERNATIVES } from '../data/project'
import { useAndeanLogixCase } from '../hooks/useAndeanLogixCase'
import styles from '../styles/AndeanLogix.module.css'

const FIELD_LABELS: Readonly<Record<keyof AlConfig, string>> = {
	guard: 'Control de acceso del panel',
	maintenanceBypass: 'Excepción durante mantenimiento',
	adminIngress: 'Redes con acceso al panel',
	adminService: 'Panel interno',
	publicTracking: 'Seguimiento público',
}

function optionLabel(field: keyof AlConfig, value: string | boolean): string {
	if (field === 'guard') {
		const index = AL_GUARD_ALTERNATIVES.findIndex(
			(entry) => entry.value === value,
		)
		return index >= 0 ? `Opción ${index + 1}` : String(value)
	}
	return String(value)
}

export function ServiceConfigEditor() {
	const snapshot = useAndeanLogixCase()
	const { state, store } = snapshot
	const registry = useOptionalActivityRegistry()
	const { escenario } = useEscenario()
	const applied = state.appliedRevision
	const display = state.draftRevision ?? state.savedRevision ?? applied
	const frozen = state.artifactSubmitted || state.reportSubmitted
	const writable = registry ? registry.canWrite !== false : true
	const disabled = frozen || (registry?.readOnly ?? false) || !writable
	const selectedAlternative =
		AL_GUARD_ALTERNATIVES.find(
			(entry) => entry.value === display.config.guard,
		) ??
		(display.config.guard === 'session_only'
			? {
					title: 'Sesión en las funciones administrativas',
					mechanism:
						'Todas requieren sesión válida. Cualquier rol válido pasa.',
				}
			: AL_GUARD_ALTERNATIVES[0])
	const [busy, setBusy] = useState(false)
	const [error, setError] = useState('')
	const [showDiff, setShowDiff] = useState(false)
	const busyRef = useRef(false)
	const appliedTarget = useAnnotationTarget(
		escenario
			? [alConfigRef(escenario, applied.id, 'Configuración vigente')]
			: [],
		'Anotación · configuración',
	)

	const perform = async (
		action: () => Promise<void>,
		errorText?: string,
	): Promise<void> => {
		if (busyRef.current) return
		busyRef.current = true
		setBusy(true)
		setError('')
		try {
			await action()
		} catch (cause) {
			setError(
				errorText ??
					(cause instanceof Error
						? cause.message
						: 'No se pudo completar la operación.'),
			)
		} finally {
			busyRef.current = false
			setBusy(false)
		}
	}

	const update = (guard: AlConfig['guard']) => {
		if (disabled) return
		const next: AlConfig = { ...display.config, guard }
		if (alConfigEqual(next, display.config)) return
		if (alConfigEqual(next, applied.config) && !state.savedRevision) {
			if (state.draftRevision) {
				void perform(async () => {
					await store.run({ kind: 'discard_draft' })
				}, 'No se pudo preparar el cambio.')
			}
			return
		}
		const label =
			AL_GUARD_ALTERNATIVES.find((entry) => entry.value === next.guard)
				?.title ?? 'Permisos de Operaciones'
		void perform(async () => {
			await store.run({ kind: 'select_draft', config: next, label })
		}, 'No se pudo preparar el cambio.')
	}

	const save = () =>
		perform(async () => {
			await store.run({ kind: 'save_revision' })
			const latest = store.getSnapshot().state.savedRevision
			if (latest && registry && escenario) {
				const ref = alConfigRef(escenario, latest.id, 'Cambios guardados')
				void registry.record('revision.saved', [ref], {
					revisionId: latest.id,
					detail: 'Cambios guardados',
				})
			}
		}, 'No se pudieron guardar los cambios.')

	const discard = () =>
		perform(async () => {
			await store.run({ kind: 'discard_draft' })
		})

	const statusText = state.draftRevision
		? 'Hay cambios sin guardar.'
		: state.savedRevision
			? 'Cambios guardados. Puedes ponerlos en uso desde Despliegue.'
			: null
	const changedFields = (
		Object.keys(FIELD_LABELS) as (keyof AlConfig)[]
	).filter((field) => applied.config[field] !== display.config[field])
	const hasChanges = !alConfigEqual(applied.config, display.config)

	return (
		<section
			className={styles.config}
			aria-label="Permisos para gestionar envíos"
		>
			<h3>Permisos para gestionar envíos</h3>
			<p className={styles.configHint}>
				Revisa qué comprobaciones hace el servicio antes de aceptar una
				operación interna.
			</p>
			<div {...appliedTarget}>
				{statusText ? (
					<p className={styles.configHint} aria-live="polite">
						{statusText}
					</p>
				) : null}
			</div>
			{frozen || registry?.readOnly || !writable ? (
				<p className={styles.notice}>Esta entrega es de solo lectura.</p>
			) : null}
			<fieldset className={styles.alternatives}>
				<legend>Control de acceso del panel</legend>
				<div className={styles.altList}>
					{AL_GUARD_ALTERNATIVES.map((option) => (
						<label
							key={option.value}
							className={styles.alt}
							data-active={display.config.guard === option.value}
							title={option.mechanism}
						>
							<input
								type="radio"
								name="al-guard"
								checked={display.config.guard === option.value}
								disabled={disabled || busy}
								onChange={() => update(option.value)}
							/>
							<span>{option.optionLabel}</span>
						</label>
					))}
				</div>
			</fieldset>
			<p className={styles.configHint}>
				Opción seleccionada: {selectedAlternative.title}.{' '}
				{selectedAlternative.mechanism}
			</p>
			<div className={styles.configActions}>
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
					<button type="button" onClick={() => setShowDiff((value) => !value)}>
						{showDiff ? 'Volver al código' : 'Ver cambios'}
					</button>
				) : null}
			</div>
			{showDiff && hasChanges ? (
				<section
					className={styles.configHint}
					aria-label="Cambios de la configuración"
				>
					<ul className={styles.revisionList}>
						{changedFields.map((field) => (
							<li key={field}>
								<span>{FIELD_LABELS[field]} </span>
								<strong>
									{optionLabel(field, applied.config[field])} →{' '}
									{optionLabel(field, display.config[field])}
								</strong>
							</li>
						))}
					</ul>
				</section>
			) : null}
			{error ? (
				<p role="alert" className={styles.error}>
					{error}
				</p>
			) : null}
		</section>
	)
}
