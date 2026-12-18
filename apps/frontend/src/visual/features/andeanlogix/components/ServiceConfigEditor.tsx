import { type AlConfig, alConfigEqual } from '@cybersim/exercises'
import { useRef, useState } from 'react'

import { useEscenario } from '../../../common/contexts'
import { useOptionalActivityRegistry } from '../../activity-registry/ActivityRegistryProvider'
import { useAnnotationTarget } from '../../activity-registry/annotationTarget'
import { alConfigRef } from '../activity'
import {
	AL_GUARD_ALTERNATIVES,
	AL_SERVICE_OPTIONS,
	alGuardSnippet,
} from '../data/project'
import { alVersionLabel } from '../engine'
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
	const options = AL_SERVICE_OPTIONS[field] as readonly {
		readonly value: string | boolean
		readonly label: string
	}[]
	return options.find((entry) => entry.value === value)?.label ?? String(value)
}

export function ServiceConfigEditor({
	compact = false,
}: {
	readonly compact?: boolean
}) {
	const snapshot = useAndeanLogixCase()
	const { state, work, store } = snapshot
	const registry = useOptionalActivityRegistry()
	const { escenario } = useEscenario()
	const applied = state.appliedRevision
	const display = state.draftRevision ?? state.savedRevision ?? applied
	const frozen = state.artifactSubmitted || state.reportSubmitted
	const writable = registry ? registry.canWrite !== false : true
	const disabled = frozen || (registry?.readOnly ?? false) || !writable
	const portalVersion = alVersionLabel(applied)
	const displayVersion = alVersionLabel(display)
	const selectedAlternative =
		AL_GUARD_ALTERNATIVES.find(
			(entry) => entry.value === display.config.guard,
		) ?? AL_GUARD_ALTERNATIVES[0]
	const [busy, setBusy] = useState(false)
	const [error, setError] = useState('')
	const [showDiff, setShowDiff] = useState(false)
	const busyRef = useRef(false)
	const appliedTarget = useAnnotationTarget(
		escenario
			? [
					alConfigRef(
						escenario,
						applied.id,
						`Configuración aplicada ${applied.id}`,
					),
				]
			: [],
		`Anotación · configuración aplicada ${applied.id}`,
	)

	const recordEvent = (kind: 'saved' | 'applied') => {
		if (!registry || !escenario) return
		const latest = store.getSnapshot()
		const revision =
			kind === 'saved'
				? latest.state.savedRevision
				: latest.state.appliedRevision
		if (!revision) return
		const ref = alConfigRef(
			escenario,
			revision.id,
			`${alVersionLabel(revision)} · ${revision.label}`,
		)
		if (kind === 'saved') {
			void registry.record('revision.saved', [ref], {
				revisionId: revision.id,
				detail: revision.label,
			})
			return
		}
		void registry.record('revision.applied', [ref], {
			revisionId: revision.id,
			detail: revision.label,
		})
		void registry.record('change.applied', [ref], {
			changeId: revision.id,
			revision: revision.id,
		})
	}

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

	const update = (patch: Partial<AlConfig>) => {
		if (disabled) return
		const next: AlConfig = { ...display.config, ...patch }
		const label =
			AL_GUARD_ALTERNATIVES.find((entry) => entry.value === next.guard)
				?.title ?? 'Configuración del servicio'
		void perform(async () => {
			await store.run({ kind: 'select_draft', config: next, label })
		}, 'No se pudo preparar el cambio.')
	}

	const save = () =>
		perform(async () => {
			await store.run({ kind: 'save_revision' })
			recordEvent('saved')
		}, 'No se pudieron guardar los cambios.')

	const apply = () =>
		perform(async () => {
			await store.run({ kind: 'apply_revision' })
			recordEvent('applied')
		}, `No se pudo aplicar el cambio. El servicio sigue usando ${portalVersion}.`)

	const discard = () =>
		perform(async () => {
			await store.run({ kind: 'discard_draft' })
		})

	const statusText = state.draftRevision
		? 'Hay cambios sin guardar.'
		: state.savedRevision
			? `Cambio guardado. El servicio sigue usando ${portalVersion}.`
			: state.appliedRevision.number >= 1
				? `El servicio ya está usando ${portalVersion}.`
				: null
	const changedFields = (
		Object.keys(FIELD_LABELS) as (keyof AlConfig)[]
	).filter((field) => applied.config[field] !== display.config[field])
	const hasChanges = !alConfigEqual(applied.config, display.config)

	return (
		<section
			className={compact ? styles.configCompact : styles.config}
			aria-label="Configuración del servicio"
		>
			<h3>Configuración del servicio</h3>
			<div {...appliedTarget}>
				<p className={styles.configDraft}>{displayVersion}</p>
				<p className={styles.meta}>Versión en uso: {portalVersion}.</p>
				{statusText ? (
					<p className={styles.configHint} aria-live="polite">
						{statusText}
					</p>
				) : null}
			</div>
			{frozen || registry?.readOnly || !writable ? (
				<p className={styles.notice}>Esta entrega es de solo lectura.</p>
			) : null}
			<label className={styles.field}>
				<span>{FIELD_LABELS.guard}</span>
				<select
					value={display.config.guard}
					disabled={disabled || busy}
					onChange={(event) =>
						update({ guard: event.target.value as AlConfig['guard'] })
					}
				>
					{AL_GUARD_ALTERNATIVES.map((option, index) => (
						<option key={option.value} value={option.value}>
							{option.optionLabel ?? `Opción ${index + 1}`}
						</option>
					))}
				</select>
			</label>
			<section
				className={styles.configHint}
				aria-label="Descripción de la opción seleccionada"
			>
				<p>
					<strong>{selectedAlternative.title}</strong>
				</p>
				<p>{selectedAlternative.mechanism}</p>
				<details>
					<summary>Ver código de la opción</summary>
					<pre>{alGuardSnippet(selectedAlternative.value)}</pre>
				</details>
			</section>
			<label className={styles.field}>
				<span>{FIELD_LABELS.maintenanceBypass}</span>
				<select
					value={String(display.config.maintenanceBypass)}
					disabled={disabled || busy}
					onChange={(event) =>
						update({ maintenanceBypass: event.target.value === 'true' })
					}
				>
					{AL_SERVICE_OPTIONS.maintenanceBypass.map((option) => (
						<option key={String(option.value)} value={String(option.value)}>
							{option.label}
						</option>
					))}
				</select>
			</label>
			<label className={styles.field}>
				<span>{FIELD_LABELS.adminIngress}</span>
				<select
					value={display.config.adminIngress}
					disabled={disabled || busy}
					onChange={(event) =>
						update({
							adminIngress: event.target.value as AlConfig['adminIngress'],
						})
					}
				>
					{AL_SERVICE_OPTIONS.adminIngress.map((option) => (
						<option key={option.value} value={option.value}>
							{option.label}
						</option>
					))}
				</select>
			</label>
			<label className={styles.field}>
				<span>{FIELD_LABELS.adminService}</span>
				<select
					value={String(display.config.adminService)}
					disabled={disabled || busy}
					onChange={(event) =>
						update({ adminService: event.target.value === 'true' })
					}
				>
					{AL_SERVICE_OPTIONS.adminService.map((option) => (
						<option key={String(option.value)} value={String(option.value)}>
							{option.label}
						</option>
					))}
				</select>
			</label>
			<label className={styles.field}>
				<span>{FIELD_LABELS.publicTracking}</span>
				<select
					value={String(display.config.publicTracking)}
					disabled={disabled || busy}
					onChange={(event) =>
						update({ publicTracking: event.target.value === 'true' })
					}
				>
					{AL_SERVICE_OPTIONS.publicTracking.map((option) => (
						<option key={String(option.value)} value={String(option.value)}>
							{option.label}
						</option>
					))}
				</select>
			</label>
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
					disabled={
						disabled ||
						busy ||
						Boolean(state.draftRevision) ||
						!state.savedRevision
					}
					onClick={() => void apply()}
				>
					Aplicar cambios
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
					<p>Preparando: {displayVersion}</p>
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
			{work.keepInitialRevision ? (
				<p className={styles.notice}>Entrego el estado inicial sin cambios.</p>
			) : null}
			{error ? (
				<p role="alert" className={styles.error}>
					{error}
				</p>
			) : null}
		</section>
	)
}
