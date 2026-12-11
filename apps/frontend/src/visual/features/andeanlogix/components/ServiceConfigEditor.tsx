import type { AlConfig, AlRevision } from '@cybersim/exercises'

import { useEscenario } from '../../../common/contexts'
import { useOptionalActivityRegistry } from '../../activity-registry/ActivityRegistryProvider'
import { useAnnotationTarget } from '../../activity-registry/annotationTarget'
import { alConfigRef } from '../activity'
import { AL_GUARD_ALTERNATIVES, AL_SERVICE_OPTIONS } from '../data/project'
import { alRevisionLabel } from '../engine'
import { useAndeanLogixCase } from '../hooks/useAndeanLogixCase'
import styles from '../styles/AndeanLogix.module.css'

const FIELD_LABELS: Readonly<Record<keyof AlConfig, string>> = {
	guard: 'Control de acceso',
	maintenanceBypass: 'Excepción de acceso durante mantenimiento',
	adminIngress: 'Acceso al puerto administrativo 9090',
	adminService: 'Servicio administrativo',
	publicTracking: 'Seguimiento público 8080',
}

function valueLabel(field: keyof AlConfig, value: string | boolean): string {
	if (field === 'guard') {
		return (
			AL_GUARD_ALTERNATIVES.find((entry) => entry.value === value)?.title ??
			String(value)
		)
	}
	const options = AL_SERVICE_OPTIONS[field] as readonly {
		readonly value: string | boolean
		readonly label: string
	}[]
	return options.find((entry) => entry.value === value)?.label ?? String(value)
}

function RevisionRow({
	revision,
	applied,
	annotation,
}: {
	readonly revision: AlRevision
	readonly applied: boolean
	readonly annotation: boolean
}) {
	const { escenario } = useEscenario()
	const target = useAnnotationTarget(
		escenario && annotation
			? [alConfigRef(escenario, revision.id, `Configuración ${revision.id}`)]
			: [],
		`Anotación · configuración ${revision.id}`,
	)
	return (
		<li className={styles.revisionRow} {...target}>
			<span>{alRevisionLabel(revision)}</span>
			{applied ? <strong>En uso</strong> : null}
			<small>{revision.config.guard}</small>
		</li>
	)
}

export function ServiceConfigEditor({
	beforeDiagnosis,
	compact = false,
}: {
	readonly beforeDiagnosis: boolean
	readonly compact?: boolean
}) {
	const snapshot = useAndeanLogixCase()
	const { state, work, store } = snapshot
	const registry = useOptionalActivityRegistry()
	const { escenario } = useEscenario()
	const applied = state.appliedRevision
	const display = state.draftRevision ?? state.savedRevision ?? applied
	const frozen = state.artifactSubmitted || state.reportSubmitted
	const disabled = frozen || (registry?.readOnly ?? false)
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

	const update = async (patch: Partial<AlConfig>) => {
		const next: AlConfig = { ...display.config, ...patch }
		const label = `${valueLabel('guard', next.guard)}`
		await store.run({ kind: 'select_draft', config: next, label })
	}

	const perform = async (action: () => Promise<unknown>) => {
		try {
			await action()
		} catch {
			// The store keeps the previous revision and reports the state below.
		}
	}

	return (
		<section
			className={compact ? styles.configCompact : styles.config}
			aria-label="Configuración del servicio"
		>
			<h3>Configuración del servicio</h3>
			<dl className={styles.configReadback} {...appliedTarget}>
				<dt>Revisión aplicada</dt>
				<dd>{alRevisionLabel(applied)}</dd>
			</dl>
			{beforeDiagnosis ? (
				<>
					<p className={styles.notice}>
						Podrás preparar cambios después de presentar tu explicación inicial.
					</p>
					<dl className={styles.configReadback}>
						{(Object.keys(FIELD_LABELS) as (keyof AlConfig)[]).map((field) => (
							<div key={field}>
								<dt>{FIELD_LABELS[field]}</dt>
								<dd>{valueLabel(field, applied.config[field])}</dd>
							</div>
						))}
					</dl>
				</>
			) : (
				<>
					{state.draftRevision ? (
						<p className={styles.configDraft}>
							Borrador sin guardar · {state.draftRevision.id}
						</p>
					) : state.savedRevision ? (
						<p className={styles.configDraft}>
							{state.savedRevision.id} guardada sin aplicar
						</p>
					) : null}
					<label className={styles.field}>
						<span>{FIELD_LABELS.guard}</span>
						<select
							value={display.config.guard}
							disabled={disabled}
							onChange={(event) =>
								void update({
									guard: event.target.value as AlConfig['guard'],
								})
							}
						>
							{AL_GUARD_ALTERNATIVES.map((option) => (
								<option key={option.value} value={option.value}>
									{option.title}
								</option>
							))}
						</select>
					</label>
					<label className={styles.field}>
						<span>{FIELD_LABELS.maintenanceBypass}</span>
						<select
							value={String(display.config.maintenanceBypass)}
							disabled={disabled}
							onChange={(event) =>
								void update({
									maintenanceBypass: event.target.value === 'true',
								})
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
							disabled={disabled}
							onChange={(event) =>
								void update({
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
							disabled={disabled}
							onChange={(event) =>
								void update({ adminService: event.target.value === 'true' })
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
							disabled={disabled}
							onChange={(event) =>
								void update({ publicTracking: event.target.value === 'true' })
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
							disabled={disabled || !state.draftRevision}
							onClick={() =>
								void perform(() => store.run({ kind: 'save_revision' }))
							}
						>
							Guardar revisión
						</button>
						<button
							type="button"
							disabled={
								disabled || !state.savedRevision || Boolean(state.draftRevision)
							}
							onClick={() =>
								void perform(() => store.run({ kind: 'apply_revision' }))
							}
						>
							Aplicar revisión
						</button>
						<button
							type="button"
							disabled={disabled || !state.draftRevision}
							onClick={() => {
								if (
									state.draftRevision &&
									!window.confirm(
										'Se perderán los cambios no guardados. ¿Continuar?',
									)
								)
									return
								void perform(() => store.run({ kind: 'discard_draft' }))
							}}
						>
							Descartar borrador
						</button>
						<button
							type="button"
							disabled={disabled || state.appliedRevision.id === 'R0'}
							onClick={() =>
								void perform(() => store.run({ kind: 'keep_initial_revision' }))
							}
						>
							Conservar revisión inicial
						</button>
					</div>
					<p className={styles.configHint}>
						Seleccionar cambia el borrador. Guardar conserva una revisión;
						aplicar hace que el panel y el Inspector usen esa versión.
					</p>
					{state.revisions.length > 0 ? (
						<>
							<h4>Revisiones guardadas</h4>
							<ul className={styles.revisionList}>
								<RevisionRow revision={applied} applied annotation />
								{state.revisions
									.filter((revision) => revision.id !== applied.id)
									.map((revision) => (
										<RevisionRow
											key={revision.id}
											revision={revision}
											applied={false}
											annotation
										/>
									))}
							</ul>
						</>
					) : null}
				</>
			)}
			{work.keepInitialRevision ? (
				<p className={styles.notice}>Entrego el estado inicial sin cambios.</p>
			) : null}
		</section>
	)
}
