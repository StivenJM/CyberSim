import {
	TA_ANALYZER_SCOPE,
	TA_FIXTURES,
	TA_LEGACY,
	type TaActor,
	type TaChannel,
	type TaExecution,
	type TaExpectation,
	type TaFixture,
	type TaInventoryAction,
	type TaLegacyObject,
	type TaPolicy,
	type TaTestDraft,
	taExpectationLabel,
	taInventoryLabel,
	taObservedResultLabel,
	taOperationLabel,
} from '@cybersim/exercises'
import type { ActivityResourceRef } from '@cybersim/scenario-contract'
import { type ReactNode, useEffect, useMemo, useState } from 'react'

import { useEscenario } from '../../../common/contexts'
import { useOptionalActivityRegistry } from '../../activity-registry/ActivityRegistryProvider'
import { useAnnotationTarget } from '../../activity-registry/annotationTarget'
import {
	taExecutionRef,
	taLogRef,
	taObjectRef,
	taPortalRef,
	taRevisionRef,
	taUploadRef,
} from '../activity'
import {
	TA_HISTORICAL_LOGS,
	TA_HISTORICAL_OBSERVATIONS,
	TA_SERVICE_POLICY_SUMMARY,
} from '../data/materials'
import { TA_INITIAL_FLOW } from '../data/project'
import { useTalentoAndinoCase } from '../hooks/useTalentoAndinoCase'
import { revisionLabel, taExecutionOperationLabel } from '../state/caseProgress'
import styles from '../styles/TalentoAndino.module.css'
import type { TaPortalView } from '../windowRequests'

const FIELD_LABEL: Record<TaFixture['field'], string> = {
	cv: 'Hoja de vida',
	photo: 'Fotografía',
}

const ACTOR_LABEL: Record<TaActor, string> = {
	'candidato-1': 'Postulante propietario',
	'candidato-2': 'Otro postulante',
	'reclutador-1': 'Reclutador asignado',
	visitante: 'Visitante',
}

const CHANNEL_LABEL: Record<TaChannel, string> = {
	direct: 'Enlace directo',
	handler: 'Entrega por registro',
}

const PROFILE_LABEL: Record<string, string> = {
	'pdf-complete': 'PDF completo y pasivo',
	'jpeg-complete': 'JPEG completo y pasivo',
	script: 'Script almacenado',
	'pdf-signature-script': 'Firma PDF aparente, contenido de script',
	'pdf-active': 'PDF con componente activo',
	incomplete: 'Estructura incompleta',
}

const EXPECTATIONS: readonly TaExpectation[] = [
	'admit',
	'reject',
	'recover',
	'deny',
	'unknown',
]

const OPERATIONS: readonly TaTestDraft['operation'][] = [
	'upload_form',
	'upload_direct',
	'retrieve',
	'inspect',
]

const POLICY_FIELD_LABEL: Record<keyof TaPolicy, string> = {
	validation: 'Recepción',
	size: 'Tamaño',
	name: 'Nombre',
	storage: 'Ubicación',
	delivery: 'Entrega',
	publication: 'Publicación',
}

function fixtureById(id: string | null): TaFixture | undefined {
	return id ? TA_FIXTURES.find((entry) => entry.id === id) : undefined
}

function legacyById(id: string | null): TaLegacyObject | undefined {
	return id ? TA_LEGACY.find((entry) => entry.id === id) : undefined
}

function objectProfile(objectId: string, fixtureId: string | null): string {
	const fixture = fixtureById(fixtureId)
	if (fixture) return PROFILE_LABEL[fixture.profile] ?? fixture.profile
	const legacy = legacyById(objectId)
	return legacy
		? (PROFILE_LABEL[legacy.profile] ?? legacy.profile)
		: 'Sin perfil'
}

function inventoryOf(
	actions: readonly string[],
): (id: string) => { quarantine: boolean; migrate: boolean } {
	return (id: string) => ({
		quarantine: actions.includes(`quarantine:${id}`),
		migrate: actions.includes(`migrate:${id}`),
	})
}

function executionSummary(execution: TaExecution): string {
	return `${execution.id} · ${taOperationLabel(execution.operation)} · ${taObservedResultLabel(execution.observed)}`
}

function newUploads(executions: readonly TaExecution[]): readonly {
	reference: string
	originalName: string
	field: TaFixture['field'] | null
	fixtureId: string | null
	executionId: string
	revisionId: string
}[] {
	const seen = new Set<string>()
	const uploads: {
		reference: string
		originalName: string
		field: TaFixture['field'] | null
		fixtureId: string | null
		executionId: string
		revisionId: string
	}[] = []
	for (const execution of executions) {
		const reference = execution.observed.objectReference
		if (!reference || seen.has(reference)) continue
		seen.add(reference)
		uploads.push({
			reference,
			originalName: execution.observed.originalName ?? reference,
			field: execution.field,
			fixtureId: execution.fixtureId,
			executionId: execution.id,
			revisionId: execution.revisionId,
		})
	}
	return uploads
}

export function TalentoAndinoPortalWindow({
	view,
	onViewChange,
}: {
	readonly view: TaPortalView
	readonly onViewChange: (view: TaPortalView) => void
}) {
	const { state, work, store } = useTalentoAndinoCase()
	const { escenario } = useEscenario()
	const registry = useOptionalActivityRegistry()
	const [expanded, setExpanded] = useState<string | null>(null)
	const [message, setMessage] = useState('')
	const [error, setError] = useState('')

	const applied = state.appliedRevision
	const appliedInventory = inventoryOf(applied.inventory)
	const draftInventory = state.draft?.inventory ?? []
	const draftPolicy = state.draft?.policy ?? applied.policy
	const uploads = useMemo(
		() => newUploads(state.executions),
		[state.executions],
	)
	const canIntervene =
		state.sealedDiagnosis !== null && !state.artifactSubmitted

	const portalTarget = useAnnotationTarget(
		escenario ? [taPortalRef(escenario)] : [],
		'Anotación · Portal TalentoAndino',
	)

	useEffect(() => {
		store.markMaterialSeen(`portal:${view}`)
	}, [store, view])

	const act = async (action: () => Promise<unknown>, success = '') => {
		setError('')
		setMessage('')
		try {
			await action()
			if (success) setMessage(success)
		} catch (cause) {
			setError(
				cause instanceof Error
					? cause.message
					: 'No se pudo completar la operación.',
			)
		}
	}

	const recordMaterial = (
		materialId: string,
		refs: ReturnType<typeof taObjectRef>[],
	) => {
		store.markMaterialSeen(materialId)
		if (registry) {
			void registry.record('material.shown', refs, {
				materialId,
				revision: applied.id,
			})
		}
	}

	return (
		<div className={styles.app} {...portalTarget}>
			<header className={styles.appHeader}>
				<div className={styles.brand}>
					<div className={styles.brandMark} aria-hidden="true">
						↑
					</div>
					<div>
						<h1>Portal TalentoAndino</h1>
						<p>Bolsa de empleo · documentos de postulación</p>
					</div>
				</div>
				<section className={styles.revisionPill} aria-label="Revisión aplicada">
					<span>Revisión aplicada</span>
					<strong>{applied.id}</strong>
				</section>
			</header>

			<nav className={styles.tabs} aria-label="Vistas del portal">
				{(
					[
						['applications', 'Postulaciones'],
						['files', 'Archivos'],
						['records', 'Registros'],
						['checks', 'Comprobaciones'],
						['service', 'Servicio'],
					] as const
				).map(([id, label]) => (
					<button
						key={id}
						type="button"
						className={view === id ? styles.tabActive : styles.tab}
						aria-current={view === id ? 'page' : undefined}
						onClick={() => onViewChange(id)}
					>
						{label}
					</button>
				))}
			</nav>

			{view === 'applications' ? (
				<ApplicationsPanel
					canIntervene={canIntervene}
					expanded={expanded}
					onExpand={setExpanded}
					onSend={async (fixtureId, origin) => {
						await act(async () => {
							const draft: TaTestDraft = {
								operation: origin === 'form' ? 'upload_form' : 'upload_direct',
								fixtureId,
								reference: null,
								actor: 'candidato-1',
								channel: null,
								expected: 'unknown',
								expectedText: '',
								observed: null,
								interpretation: '',
								cannotInterpret: false,
							}
							await store.run({ kind: 'test_setup', draft })
							await store.run({ kind: 'test_execute' })
							onViewChange('checks')
						}, 'Solicitud ejecutada. Puedes interpretarla en Comprobaciones.')
					}}
				/>
			) : null}

			{view === 'files' ? (
				<FilesPanel
					appliedInventory={appliedInventory}
					canIntervene={canIntervene}
					classifications={work.classifications}
					expanded={expanded}
					revisionId={applied.id}
					onExpand={setExpanded}
					onClassify={(objectId, classification) =>
						void act(() =>
							store.run({
								kind: 'set_classification',
								objectId,
								classification,
							}),
						)
					}
					onInspect={(objectId) => {
						setExpanded(objectId)
						if (escenario)
							recordMaterial(`object:${objectId}`, [
								taObjectRef(escenario, objectId, applied.id, objectId),
							])
					}}
					onToggleAction={(action) =>
						void act(
							() => store.run({ kind: 'toggle_inventory', action }),
							'Plan de inventario actualizado en el borrador. El estado aplicado no cambia.',
						)
					}
					draftInventory={draftInventory}
					uploads={uploads}
				/>
			) : null}

			{view === 'records' ? (
				<RecordsPanel
					executions={state.executions}
					revisions={state.revisions}
					applied={applied}
					amendments={state.amendments}
					deliveryAt={work.submittedAt}
					reportAt={work.reportAt}
				/>
			) : null}

			{view === 'checks' ? (
				<ChecksPanel
					applied={applied}
					canIntervene={canIntervene}
					uploads={uploads}
					selectedExecutionIds={work.selectedExecutionIds}
					onSelectExecution={(executionId, selected) =>
						void act(() =>
							store.run({ kind: 'select_execution', executionId, selected }),
						)
					}
				/>
			) : null}

			{view === 'service' ? (
				<ServicePanel
					applied={applied}
					draftPolicy={draftPolicy}
					draftInventory={draftInventory}
					onApply={() =>
						void act(
							() => store.run({ kind: 'apply_revision' }),
							'Revisión aplicada. El portal ya utiliza esta configuración.',
						)
					}
					onDiscard={() =>
						void act(
							() => store.run({ kind: 'discard_draft' }),
							'Borrador descartado.',
						)
					}
					savedRevision={state.savedRevision}
					revisions={state.revisions}
				/>
			) : null}

			<footer className={styles.footer}>
				<span>Documentos sintéticos del catálogo del caso</span>
				<span>
					{uploads.length} carga(s) nueva(s) registrada(s) ·{' '}
					{state.executions.length} comprobación(es)
				</span>
			</footer>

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
	)
}

function ApplicationsPanel({
	canIntervene,
	expanded,
	onExpand,
	onSend,
}: {
	readonly canIntervene: boolean
	readonly expanded: string | null
	readonly onExpand: (value: string | null) => void
	readonly onSend: (
		fixtureId: string,
		origin: 'form' | 'direct',
	) => Promise<void>
}) {
	const [field, setField] = useState<'cv' | 'photo'>('cv')
	const [fixtureId, setFixtureId] = useState('T01')
	const [origin, setOrigin] = useState<'form' | 'direct'>('form')
	const fixtures = TA_FIXTURES.filter((entry) => entry.field === field)
	const selected = fixtureById(fixtureId)
	return (
		<section className={styles.panel} aria-label="Postulaciones">
			<div className={styles.panelHead}>
				<div>
					<h2>Postulaciones</h2>
					<p>
						El formulario anuncia «Solo PDF o JPG» para ambos campos. La
						petición directa al servicio puede omitir ese filtro visual.
					</p>
				</div>
			</div>

			<div className={styles.twoColumns}>
				<article className={styles.card}>
					<h3>Formulario representado</h3>
					<div className={styles.fieldRow}>
						<strong>Hoja de vida</strong>
						<span>Solo PDF o JPG</span>
					</div>
					<div className={styles.fieldRow}>
						<strong>Fotografía</strong>
						<span>Solo PDF o JPG</span>
					</div>
					<p className={styles.muted}>{TA_INITIAL_FLOW}</p>
				</article>

				<article className={styles.card}>
					<h3>Solicitudes del incidente</h3>
					<ul className={styles.plainList}>
						{TA_HISTORICAL_LOGS.filter((entry) =>
							['TA-R101', 'TA-R102', 'TA-R104'].includes(entry.request ?? ''),
						).map((entry) => (
							<li key={entry.id}>
								<code>{entry.lines.join(' · ')}</code>
							</li>
						))}
					</ul>
				</article>
			</div>

			{canIntervene ? (
				<form
					className={styles.inlineForm}
					onSubmit={(event) => {
						event.preventDefault()
						void onSend(fixtureId, origin)
					}}
				>
					<h3>Enviar un archivo del catálogo de laboratorio</h3>
					<p className={styles.muted}>
						No se abre el selector de archivos del equipo anfitrión. El archivo
						se elige del catálogo inerte del caso.
					</p>
					<div className={styles.formGrid}>
						<label>
							Campo
							<select
								value={field}
								onChange={(event) => {
									const next = event.target.value as 'cv' | 'photo'
									setField(next)
									const first = TA_FIXTURES.find(
										(entry) => entry.field === next,
									)
									setFixtureId(first?.id ?? 'T01')
								}}
							>
								<option value="cv">Hoja de vida</option>
								<option value="photo">Fotografía</option>
							</select>
						</label>
						<label>
							Archivo
							<select
								value={fixtureId}
								onChange={(event) => setFixtureId(event.target.value)}
							>
								{fixtures.map((entry) => (
									<option key={entry.id} value={entry.id}>
										{entry.id} · {entry.originalName} · {entry.size} bytes
									</option>
								))}
							</select>
						</label>
						<label>
							Vía
							<select
								value={origin}
								onChange={(event) =>
									setOrigin(event.target.value as 'form' | 'direct')
								}
							>
								<option value="form">Formulario del portal</option>
								<option value="direct">Solicitud directa al servicio</option>
							</select>
						</label>
					</div>
					{selected ? (
						<details
							open={expanded === 'postulation-detail'}
							onToggle={(event) =>
								onExpand(
									(event.target as HTMLDetailsElement).open
										? 'postulation-detail'
										: null,
								)
							}
						>
							<summary>Datos del archivo seleccionado</summary>
							<dl className={styles.facts}>
								<div>
									<dt>Nombre original</dt>
									<dd>
										<code>{selected.originalName}</code>
									</dd>
								</div>
								<div>
									<dt>Campo</dt>
									<dd>{FIELD_LABEL[selected.field]}</dd>
								</div>
								<div>
									<dt>MIME declarado</dt>
									<dd>
										<code>{selected.declaredMime}</code>
									</dd>
								</div>
								<div>
									<dt>Tamaño observado</dt>
									<dd>{selected.size} bytes</dd>
								</div>
							</dl>
						</details>
					) : null}
					<div className={styles.actions}>
						<button type="submit" className={styles.primary}>
							Enviar archivo
						</button>
					</div>
				</form>
			) : (
				<p className={styles.notice}>
					Tras recibir el diagnóstico podrás seleccionar archivos del catálogo
					de laboratorio y ejecutar solicitudes propias.
				</p>
			)}
		</section>
	)
}

function AnnotatedRecordCard({
	refs,
	title,
	children,
}: {
	readonly refs: readonly ActivityResourceRef[]
	readonly title: string
	readonly children: ReactNode
}) {
	const annotation = useAnnotationTarget(refs, title)
	return (
		<article className={styles.recordCard} {...annotation}>
			{children}
		</article>
	)
}

function FilesPanel({
	appliedInventory,
	revisionId,
	draftInventory,
	uploads,
	classifications,
	canIntervene,
	expanded,
	onExpand,
	onInspect,
	onClassify,
	onToggleAction,
}: {
	readonly appliedInventory: (id: string) => {
		readonly quarantine: boolean
		readonly migrate: boolean
	}
	readonly revisionId: string
	readonly draftInventory: readonly string[]
	readonly uploads: readonly {
		reference: string
		originalName: string
		field: TaFixture['field'] | null
		fixtureId: string | null
		executionId: string
		revisionId: string
	}[]
	readonly classifications: Readonly<
		Record<string, 'keep' | 'isolate' | 'undetermined'>
	>
	readonly canIntervene: boolean
	readonly expanded: string | null
	readonly onExpand: (value: string | null) => void
	readonly onInspect: (objectId: string) => void
	readonly onClassify: (
		objectId: string,
		classification: 'keep' | 'isolate' | 'undetermined',
	) => void
	readonly onToggleAction: (action: TaInventoryAction) => void
}) {
	const { escenario } = useEscenario()
	const applied = appliedInventory
	return (
		<section className={styles.panel} aria-label="Archivos">
			<div className={styles.panelHead}>
				<div>
					<h2>Archivos</h2>
					<p>
						El inventario inicial y las cargas nuevas son evidencias distintas.
						Clasificar es un juicio registrado; preparar una acción modifica el
						borrador, no el estado aplicado.
					</p>
				</div>
			</div>

			<h3>Inventario inicial LG01–LG03</h3>
			<div className={styles.list}>
				{TA_LEGACY.map((entry) => {
					const effective = applied(entry.id)
					const draftQuarantine = draftInventory.includes(
						`quarantine:${entry.id}`,
					)
					const draftMigrate = draftInventory.includes(`migrate:${entry.id}`)
					const classification = classifications[entry.id] ?? 'undetermined'
					return (
						<AnnotatedRecordCard
							key={entry.id}
							refs={
								escenario
									? [
											taObjectRef(
												escenario,
												entry.id,
												revisionId,
												`${entry.id} · ${entry.name}`,
											),
										]
									: []
							}
							title={`Anotación · ${entry.id}`}
						>
							<header className={styles.recordHead}>
								<strong>{entry.id}</strong>
								<span>{entry.name}</span>
								<span className={styles.muted}>{entry.origin}</span>
							</header>
							<dl className={styles.facts}>
								<div>
									<dt>Tamaño</dt>
									<dd>{entry.size} bytes</dd>
								</div>
								<div>
									<dt>Estado aplicado</dt>
									<dd>
										{effective.quarantine
											? 'En cuarentena'
											: effective.migrate
												? 'Migrado a entrega controlada'
												: 'Origen público anterior'}
									</dd>
								</div>
								<div>
									<dt>Clasificación registrada</dt>
									<dd>
										{classification === 'keep'
											? 'Conservar para uso'
											: classification === 'isolate'
												? 'Aislar para revisión'
												: 'Pendiente de determinar'}
									</dd>
								</div>
							</dl>
							{expanded === entry.id ? (
								<div className={styles.inspection}>
									<p>
										<strong>Perfil observado:</strong>{' '}
										{PROFILE_LABEL[entry.profile] ?? entry.profile}
									</p>
									<p>
										<strong>Componente activo:</strong>{' '}
										{entry.active ? 'Sí, representado' : 'No'}
									</p>
									<p className={styles.muted}>{TA_ANALYZER_SCOPE}</p>
								</div>
							) : null}
							<div className={styles.actions}>
								<button
									type="button"
									className={styles.secondary}
									onClick={() => onInspect(entry.id)}
								>
									{expanded === entry.id
										? 'Ocultar inspección'
										: 'Inspeccionar'}
								</button>
								<label className={styles.inlineSelect}>
									Clasificar
									<select
										value={classification}
										onChange={(event) =>
											onClassify(
												entry.id,
												event.target.value as
													| 'keep'
													| 'isolate'
													| 'undetermined',
											)
										}
									>
										<option value="undetermined">
											Pendiente de determinar
										</option>
										<option value="keep">Conservar para uso</option>
										<option value="isolate">Aislar para revisión</option>
									</select>
								</label>
								{canIntervene ? (
									<>
										<button
											type="button"
											className={styles.secondary}
											onClick={() =>
												onToggleAction(
													`quarantine:${entry.id}` as
														| 'quarantine:LG02'
														| 'quarantine:LG03',
												)
											}
										>
											{draftQuarantine
												? 'Retirar cuarentena del borrador'
												: 'Preparar cuarentena'}
										</button>
										<button
											type="button"
											className={styles.secondary}
											onClick={() =>
												onToggleAction(
													`migrate:${entry.id}` as
														| 'migrate:LG01'
														| 'migrate:LG02'
														| 'migrate:LG03',
												)
											}
										>
											{draftMigrate
												? 'Retirar migración del borrador'
												: 'Preparar migración'}
										</button>
									</>
								) : null}
							</div>
						</AnnotatedRecordCard>
					)
				})}
			</div>

			<h3>Cargas nuevas</h3>
			{uploads.length === 0 ? (
				<p className={styles.empty}>
					Aún no hay cargas nuevas registradas en este intento. Envía un archivo
					desde Postulaciones o Comprobaciones.
				</p>
			) : (
				<div className={styles.list}>
					{uploads.map((upload) => (
						<AnnotatedRecordCard
							key={upload.reference}
							refs={
								escenario
									? [
											taUploadRef(
												escenario,
												upload.executionId,
												`${upload.reference} · ${upload.originalName}`,
											),
										]
									: []
							}
							title={`Anotación · ${upload.reference}`}
						>
							<header className={styles.recordHead}>
								<strong>{upload.reference}</strong>
								<span>{upload.originalName}</span>
								<span className={styles.muted}>
									{upload.field
										? FIELD_LABEL[upload.field]
										: 'Campo desconocido'}{' '}
									· {upload.revisionId}
								</span>
							</header>
							<dl className={styles.facts}>
								<div>
									<dt>Perfil observado</dt>
									<dd>{objectProfile(upload.reference, upload.fixtureId)}</dd>
								</div>
								<div>
									<dt>Ejecución de origen</dt>
									<dd>{upload.executionId}</dd>
								</div>
							</dl>
							<div className={styles.actions}>
								<button
									type="button"
									className={styles.secondary}
									onClick={() =>
										onExpand(
											expanded === upload.reference ? null : upload.reference,
										)
									}
								>
									{expanded === upload.reference
										? 'Ocultar inspección'
										: 'Inspeccionar contenido'}
								</button>
								<label className={styles.inlineSelect}>
									Clasificar
									<select
										value={classifications[upload.reference] ?? 'undetermined'}
										onChange={(event) =>
											onClassify(
												upload.reference,
												event.target.value as
													| 'keep'
													| 'isolate'
													| 'undetermined',
											)
										}
									>
										<option value="undetermined">
											Pendiente de determinar
										</option>
										<option value="keep">Conservar para uso</option>
										<option value="isolate">Aislar para revisión</option>
									</select>
								</label>
							</div>
							{expanded === upload.reference ? (
								<div className={styles.inspection}>
									<p>
										<strong>Perfil observado:</strong>{' '}
										{fixtureById(upload.fixtureId)?.profile
											? PROFILE_LABEL[
													fixtureById(upload.fixtureId)?.profile ?? ''
												]
											: 'Sin perfil'}
									</p>
									<p>
										<strong>Componente activo:</strong>{' '}
										{fixtureById(upload.fixtureId)?.active
											? 'Sí, representado'
											: 'No'}
									</p>
									<p className={styles.muted}>{TA_ANALYZER_SCOPE}</p>
								</div>
							) : null}
						</AnnotatedRecordCard>
					))}
				</div>
			)}

			<div className={styles.card}>
				<h3>Plan de inventario</h3>
				<p>
					<strong>Aplicado:</strong>{' '}
					{applied('LG01') || applied('LG02') || applied('LG03')
						? 'ver estado por objeto'
						: 'sin acciones'}
				</p>
				<p>
					<strong>Borrador:</strong>{' '}
					{draftInventory.length === 0
						? 'sin acciones'
						: draftInventory
								.map((action) => taInventoryLabel(action as TaInventoryAction))
								.join(', ')}
				</p>
				<ul className={styles.plainList}>
					{TA_LEGACY.map((entry) => {
						const effective = applied(entry.id)
						return (
							<li key={entry.id}>
								{entry.id}:{' '}
								{effective.quarantine
									? 'cuarentena aplicada'
									: effective.migrate
										? 'migración aplicada'
										: 'origen público'}
							</li>
						)
					})}
				</ul>
				<p className={styles.muted}>
					La cuarentena conserva metadatos y procedencia; no borra de forma
					irreversible. La migración retira la recuperación pública del objeto y
					necesita un canal de entrega operativo para seguir siendo útil.
				</p>
			</div>
		</section>
	)
}

function RecordsPanel({
	executions,
	revisions,
	applied,
	amendments,
	deliveryAt,
	reportAt,
}: {
	readonly executions: readonly TaExecution[]
	readonly revisions: readonly {
		readonly id: string
		readonly label: string
		readonly savedAt: string
		readonly appliedAt: string | null
	}[]
	readonly applied: { readonly id: string }
	readonly amendments: readonly {
		readonly id: string
		readonly text: string
		readonly at: string
	}[]
	readonly deliveryAt: string | null
	readonly reportAt: string | null
}) {
	const { escenario } = useEscenario()
	const [objectFilter, setObjectFilter] = useState('all')
	const [requestFilter, setRequestFilter] = useState('all')
	const [revisionFilter, setRevisionFilter] = useState('all')
	const [operationFilter, setOperationFilter] = useState('all')

	const ownEntries = useMemo(() => {
		const entries: {
			id: string
			at: string
			object: string
			request: string
			revision: string
			operation: string
			label: string
			detail: string
		}[] = []
		for (const execution of executions) {
			entries.push({
				id: `exec:${execution.id}`,
				at: execution.at,
				object:
					execution.observed.objectReference ?? execution.fixtureId ?? '—',
				request: execution.id,
				revision: execution.revisionId,
				operation: execution.operation,
				label: `${execution.id} · ${taExecutionOperationLabel(execution.operation)}`,
				detail: `${taObservedResultLabel(execution.observed)} · ${execution.observed.detail ?? execution.observed.reason ?? ''}`,
			})
		}
		for (const revision of revisions) {
			entries.push({
				id: `revision:${revision.id}`,
				at: revision.savedAt,
				object: '—',
				request: revision.id,
				revision: revision.id,
				operation: 'revision',
				label: `Revisión ${revision.id} guardada`,
				detail: revision.label,
			})
		}
		for (const amendment of amendments) {
			entries.push({
				id: `amendment:${amendment.id}`,
				at: amendment.at,
				object: '—',
				request: amendment.id,
				revision: applied.id,
				operation: 'amendment',
				label: 'Ampliación del diagnóstico',
				detail: amendment.text,
			})
		}
		if (deliveryAt)
			entries.push({
				id: 'delivery:technical',
				at: deliveryAt,
				object: '—',
				request: '—',
				revision: applied.id,
				operation: 'delivery',
				label: 'Entrega técnica confirmada',
				detail: `Revisión ${applied.id}`,
			})
		if (reportAt)
			entries.push({
				id: 'delivery:report',
				at: reportAt,
				object: '—',
				request: '—',
				revision: applied.id,
				operation: 'report',
				label: 'Informe presentado',
				detail: '',
			})
		return entries.sort((left, right) => left.at.localeCompare(right.at))
	}, [amendments, applied.id, deliveryAt, executions, reportAt, revisions])

	const objectOptions = [
		...TA_LEGACY.map((entry) => entry.id),
		...executions
			.map((entry) => entry.observed.objectReference)
			.filter((entry): entry is string => Boolean(entry)),
	]
	const requestOptions = [
		...TA_HISTORICAL_LOGS.map((entry) => entry.request).filter(
			(entry): entry is string => Boolean(entry),
		),
		...executions.map((entry) => entry.id),
	]
	const revisionOptions = [
		'historico',
		...new Set([
			...revisions.map((entry) => entry.id),
			...executions.map((entry) => entry.revisionId),
			applied.id,
		]),
	]
	const operationOptions = [
		...new Set([
			...TA_HISTORICAL_LOGS.map((entry) => entry.operation),
			...executions.map((entry) => entry.operation),
			'revision',
			'amendment',
			'delivery',
			'report',
		]),
	]

	const historical = TA_HISTORICAL_LOGS.filter(
		(entry) =>
			(objectFilter === 'all' || entry.object === objectFilter) &&
			(requestFilter === 'all' || entry.request === requestFilter) &&
			(revisionFilter === 'all' || revisionFilter === 'historico') &&
			(operationFilter === 'all' || entry.operation === operationFilter),
	)
	const own = ownEntries.filter(
		(entry) =>
			(objectFilter === 'all' || entry.object === objectFilter) &&
			(requestFilter === 'all' || entry.request === requestFilter) &&
			(revisionFilter === 'all' || entry.revision === revisionFilter) &&
			(operationFilter === 'all' || entry.operation === operationFilter),
	)

	return (
		<section className={styles.panel} aria-label="Registros">
			<div className={styles.panelHead}>
				<div>
					<h2>Registros</h2>
					<p>
						Los antecedentes del incidente no cambian al corregir el servicio.
						La actividad de este intento conserva su procedencia.
					</p>
				</div>
			</div>
			<div className={styles.filters}>
				<label>
					Objeto
					<select
						value={objectFilter}
						onChange={(event) => setObjectFilter(event.target.value)}
					>
						<option value="all">Todos</option>
						{objectOptions.map((entry) => (
							<option key={entry} value={entry}>
								{entry}
							</option>
						))}
					</select>
				</label>
				<label>
					Solicitud
					<select
						value={requestFilter}
						onChange={(event) => setRequestFilter(event.target.value)}
					>
						<option value="all">Todas</option>
						{requestOptions.map((entry) => (
							<option key={entry} value={entry}>
								{entry}
							</option>
						))}
					</select>
				</label>
				<label>
					Revisión
					<select
						value={revisionFilter}
						onChange={(event) => setRevisionFilter(event.target.value)}
					>
						<option value="all">Todas</option>
						{revisionOptions.map((entry) => (
							<option key={entry} value={entry}>
								{entry}
							</option>
						))}
					</select>
				</label>
				<label>
					Operación
					<select
						value={operationFilter}
						onChange={(event) => setOperationFilter(event.target.value)}
					>
						<option value="all">Todas</option>
						{operationOptions.map((entry) => (
							<option key={entry} value={entry}>
								{entry}
							</option>
						))}
					</select>
				</label>
			</div>

			<h3>Antecedentes del incidente</h3>
			{historical.length === 0 ? (
				<p className={styles.empty}>
					No hay antecedentes que coincidan con los filtros.
				</p>
			) : (
				<div className={styles.list}>
					{historical.map((entry) => {
						const refs = escenario
							? [taLogRef(escenario, entry.id, entry.id)]
							: []
						return <LogRow key={entry.id} entry={entry} refs={refs} />
					})}
				</div>
			)}
			<ul className={styles.plainList}>
				{TA_HISTORICAL_OBSERVATIONS.map((observation) => (
					<li key={observation}>{observation}</li>
				))}
			</ul>

			<h3>Actividad de este intento</h3>
			{own.length === 0 ? (
				<p className={styles.empty}>
					Todavía no hay actividad registrada en este intento.
				</p>
			) : (
				<div className={styles.list}>
					{own.map((entry) => (
						<OwnActivityRow key={entry.id} entry={entry} />
					))}
				</div>
			)}
		</section>
	)
}

function OwnActivityRow({
	entry,
}: {
	readonly entry: {
		readonly id: string
		readonly at: string
		readonly object: string
		readonly request: string
		readonly revision: string
		readonly operation: string
		readonly label: string
		readonly detail: string
	}
}) {
	const { escenario } = useEscenario()
	const annotation = useAnnotationTarget(
		escenario
			? [taLogRef(escenario, entry.id, entry.label, entry.revision)]
			: [],
		`Anotación · ${entry.label}`,
	)
	return (
		<article className={styles.recordCard} {...annotation}>
			<header className={styles.recordHead}>
				<strong>{entry.label}</strong>
				<span className={styles.muted}>
					{entry.request} · {entry.object} · {entry.revision}
				</span>
			</header>
			<p>{entry.detail}</p>
			<p className={styles.muted}>{entry.at}</p>
		</article>
	)
}

function LogRow({
	entry,
	refs,
}: {
	readonly entry: {
		readonly id: string
		readonly at: string
		readonly request: string | null
		readonly object: string | null
		readonly operation: string
		readonly lines: readonly string[]
	}
	readonly refs: readonly { readonly resourceId: string }[]
}) {
	const { escenario } = useEscenario()
	const annotation = useAnnotationTarget(
		(escenario ? refs : []) as never,
		`Anotación · ${entry.id}`,
	)
	return (
		<article className={styles.recordCard} {...annotation}>
			<header className={styles.recordHead}>
				<strong>{entry.id}</strong>
				<span>
					{entry.request ?? 'sin solicitud'} · {entry.object ?? 'sin objeto'} ·{' '}
					{entry.operation}
				</span>
			</header>
			<pre className={styles.log}>
				{entry.at}
				{'\n'}
				{entry.lines.join('\n')}
			</pre>
		</article>
	)
}

function ChecksPanel({
	applied,
	canIntervene,
	uploads,
	selectedExecutionIds,
	onSelectExecution,
}: {
	readonly applied: {
		readonly id: string
		readonly number: number
		readonly inventory: readonly string[]
	}
	readonly canIntervene: boolean
	readonly uploads: readonly {
		reference: string
		originalName: string
		field: TaFixture['field'] | null
		fixtureId: string | null
		executionId: string
		revisionId: string
	}[]
	readonly selectedExecutionIds: readonly string[]
	readonly onSelectExecution: (executionId: string, selected: boolean) => void
}) {
	const { state, store } = useTalentoAndinoCase()
	const draft = state.testDraft
	const analysis = state.analysisDraft
	const [operation, setOperation] = useState<TaTestDraft['operation']>(
		draft?.operation ?? 'upload_form',
	)
	const [fixtureId, setFixtureId] = useState(draft?.fixtureId ?? 'T01')
	const [reference, setReference] = useState(draft?.reference ?? 'LG01')
	const [actor, setActor] = useState<TaActor>(draft?.actor ?? 'candidato-1')
	const [channel, setChannel] = useState<TaChannel>(draft?.channel ?? 'handler')
	const [expected, setExpected] = useState<TaExpectation>(
		draft?.expected ?? 'unknown',
	)
	const [expectedText, setExpectedText] = useState(draft?.expectedText ?? '')
	const [interpretation, setInterpretation] = useState(
		draft?.interpretation ?? '',
	)
	const [cannotInterpret, setCannotInterpret] = useState(
		draft?.cannotInterpret ?? false,
	)
	const [analysisFixture, setAnalysisFixture] = useState('T04')
	const [analysisActor, setAnalysisActor] = useState<TaActor>('candidato-1')
	const [analysisInterpretation, setAnalysisInterpretation] = useState('')
	const [analysisCannotInterpret, setAnalysisCannotInterpret] = useState(false)
	const [error, setError] = useState('')
	const [message, setMessage] = useState('')

	const objects = [
		...TA_LEGACY.map((entry) => ({
			value: entry.id,
			label: `${entry.id} · ${entry.name}`,
		})),
		...uploads.map((entry) => ({
			value: entry.reference,
			label: `${entry.reference} · ${entry.originalName}`,
		})),
	]
	const fixtures = TA_FIXTURES

	useEffect(() => {
		if (!draft) return
		setOperation(draft.operation)
		setFixtureId(draft.fixtureId ?? 'T01')
		setReference(draft.reference ?? 'LG01')
		setActor(draft.actor)
		setChannel(draft.channel ?? 'handler')
		setExpected(draft.expected)
		setExpectedText(draft.expectedText)
		setInterpretation(draft.interpretation)
		setCannotInterpret(draft.cannotInterpret)
	}, [draft])

	useEffect(() => {
		if (!analysis) return
		setAnalysisFixture(analysis.fixtureId)
		setAnalysisActor(analysis.actor)
	}, [analysis])

	const act = async (action: () => Promise<unknown>, success = '') => {
		setError('')
		setMessage('')
		try {
			await action()
			if (success) setMessage(success)
		} catch (cause) {
			setError(
				cause instanceof Error
					? cause.message
					: 'No se pudo completar la operación.',
			)
		}
	}

	const prepare = () =>
		act(
			() =>
				store.run({
					kind: 'test_setup',
					draft: {
						operation,
						fixtureId: operation === 'retrieve' ? null : fixtureId,
						reference: operation === 'retrieve' ? reference : null,
						actor,
						channel:
							operation === 'retrieve'
								? channel
								: operation === 'upload_form' || operation === 'upload_direct'
									? null
									: null,
						expected,
						expectedText,
						observed: null,
						interpretation: '',
						cannotInterpret: false,
					},
				}),
			'Comprobación preparada. Ejecútala para obtener un resultado.',
		)

	const execute = () =>
		act(
			() => store.run({ kind: 'test_execute' }),
			'Resultado obtenido. Ahora interpreta qué muestra.',
		)

	const save = () =>
		act(async () => {
			await store.run({
				kind: 'test_interpret',
				text: interpretation,
				cannotInterpret,
			})
			await store.run({ kind: 'test_save' })
			setInterpretation('')
			setCannotInterpret(false)
		}, 'Comprobación propia guardada.')

	const beginAnalysis = () =>
		act(
			() =>
				store.run({
					kind: 'analysis_begin',
					fixtureId: analysisFixture,
					actor: analysisActor,
				}),
			'Carga recibida sin resolver. Observa el handle y el estado real.',
		)

	const retrieveAnalysis = () =>
		act(
			() => store.run({ kind: 'analysis_retrieve' }),
			'Recuperación durante el análisis registrada.',
		)
	const resolveAnalysis = () =>
		act(
			() => store.run({ kind: 'analysis_resolve' }),
			'Análisis concluido. Revisa el estado final.',
		)
	const saveAnalysis = () =>
		act(async () => {
			await store.run({
				kind: 'analysis_save',
				text: analysisInterpretation,
				cannotInterpret: analysisCannotInterpret,
			})
			setAnalysisInterpretation('')
			setAnalysisCannotInterpret(false)
		}, 'Comprobación durante el análisis guardada.')

	return (
		<section className={styles.panel} aria-label="Comprobaciones">
			<div className={styles.panelHead}>
				<div>
					<h2>Comprobaciones</h2>
					<p>
						Prepara tus propias pruebas y conserva qué esperabas, qué ocurrió y
						qué puedes concluir. La batería docente no se ejecuta
						automáticamente.
					</p>
				</div>
			</div>

			{canIntervene ? (
				<div className={styles.card}>
					<h3>Preparar una comprobación</h3>
					<div className={styles.formGrid}>
						<label>
							Operación
							<select
								value={operation}
								onChange={(event) =>
									setOperation(event.target.value as TaTestDraft['operation'])
								}
							>
								{OPERATIONS.map((entry) => (
									<option key={entry} value={entry}>
										{taOperationLabel(entry)}
									</option>
								))}
							</select>
						</label>
						{operation === 'retrieve' ? (
							<>
								<label>
									Objeto
									<select
										value={reference}
										onChange={(event) => setReference(event.target.value)}
									>
										{objects.map((entry) => (
											<option key={entry.value} value={entry.value}>
												{entry.label}
											</option>
										))}
									</select>
								</label>
								<label>
									Actor representado
									<select
										value={actor}
										onChange={(event) =>
											setActor(event.target.value as TaActor)
										}
									>
										{Object.entries(ACTOR_LABEL).map(([value, label]) => (
											<option key={value} value={value}>
												{label}
											</option>
										))}
									</select>
								</label>
								<label>
									Canal
									<select
										value={channel}
										onChange={(event) =>
											setChannel(event.target.value as TaChannel)
										}
									>
										{Object.entries(CHANNEL_LABEL).map(([value, label]) => (
											<option key={value} value={value}>
												{label}
											</option>
										))}
									</select>
								</label>
							</>
						) : (
							<label>
								Archivo
								<select
									value={fixtureId}
									onChange={(event) => setFixtureId(event.target.value)}
								>
									{fixtures.map((entry) => (
										<option key={entry.id} value={entry.id}>
											{entry.id} · {entry.originalName} ·{' '}
											{FIELD_LABEL[entry.field]} · {entry.size} bytes
										</option>
									))}
								</select>
							</label>
						)}
						<label>
							Resultado esperado
							<select
								value={expected}
								onChange={(event) =>
									setExpected(event.target.value as TaExpectation)
								}
							>
								{EXPECTATIONS.map((entry) => (
									<option key={entry} value={entry}>
										{taExpectationLabel(entry)}
									</option>
								))}
							</select>
						</label>
					</div>
					<label className={styles.fullWidth}>
						Descripción de la expectativa (opcional)
						<textarea
							value={expectedText}
							maxLength={500}
							rows={2}
							onChange={(event) => setExpectedText(event.target.value)}
						/>
					</label>
					<div className={styles.actions}>
						<button
							type="button"
							className={styles.primary}
							onClick={() => void prepare()}
						>
							Preparar comprobación
						</button>
						<button
							type="button"
							className={styles.primary}
							onClick={() => void execute()}
							disabled={!draft}
						>
							Ejecutar
						</button>
					</div>

					{draft?.observed ? (
						<div className={styles.testResult}>
							<h4>Resultado observado</h4>
							<p>
								<strong>{taObservedResultLabel(draft.observed)}</strong>
								{draft.observed.reason ? ` · ${draft.observed.reason}` : ''}
							</p>
							<ObservedFacts observed={draft.observed} />
							<label className={styles.fullWidth}>
								Interpretación
								<textarea
									value={interpretation}
									maxLength={5000}
									rows={3}
									onChange={(event) => setInterpretation(event.target.value)}
								/>
							</label>
							<label className={styles.checkbox}>
								<input
									type="checkbox"
									checked={cannotInterpret}
									onChange={(event) => setCannotInterpret(event.target.checked)}
								/>
								Todavía no puedo interpretarlo
							</label>
							<div className={styles.actions}>
								<button
									type="button"
									className={styles.primary}
									onClick={() => void save()}
									disabled={!interpretation.trim() && !cannotInterpret}
								>
									Guardar comprobación
								</button>
								<button
									type="button"
									className={styles.secondary}
									onClick={() =>
										void act(() => store.run({ kind: 'test_cancel' }))
									}
								>
									Descartar borrador de prueba
								</button>
							</div>
						</div>
					) : null}
				</div>
			) : (
				<p className={styles.notice}>
					Las comprobaciones propias se habilitan después de recibir el
					diagnóstico.
				</p>
			)}

			<div className={styles.card}>
				<h3>Comprobar durante el análisis</h3>
				<p className={styles.muted}>
					Esta comprobación permite observar qué puede recuperarse mientras el
					servicio todavía analiza una carga. Avanza cada operación para
					conservar su secuencia.
				</p>
				{!analysis ? (
					<div className={styles.formGrid}>
						<label>
							Archivo
							<select
								value={analysisFixture}
								onChange={(event) => setAnalysisFixture(event.target.value)}
							>
								{fixtures.map((entry) => (
									<option key={entry.id} value={entry.id}>
										{entry.id} · {entry.originalName}
									</option>
								))}
							</select>
						</label>
						<label>
							Actor
							<select
								value={analysisActor}
								onChange={(event) =>
									setAnalysisActor(event.target.value as TaActor)
								}
							>
								{Object.entries(ACTOR_LABEL).map(([value, label]) => (
									<option key={value} value={value}>
										{label}
									</option>
								))}
							</select>
						</label>
					</div>
				) : null}
				{!analysis ? (
					<div className={styles.actions}>
						<button
							type="button"
							className={styles.primary}
							onClick={() => void beginAnalysis()}
						>
							Recibir la carga
						</button>
					</div>
				) : (
					<div className={styles.testResult}>
						<dl className={styles.facts}>
							<div>
								<dt>Handle temporal</dt>
								<dd>
									<code>{analysis.handle}</code>
								</dd>
							</div>
							<div>
								<dt>Admisión provisional</dt>
								<dd>
									{analysis.admission === 'admitted'
										? 'Admitida antes del análisis'
										: 'Pendiente, no descargable'}
								</dd>
							</div>
						</dl>
						<ol className={styles.steps}>
							{analysis.steps.map((step) => (
								<li key={step.label}>
									<strong>{step.label}</strong>
									<span>
										{step.retrievable === null
											? step.final
												? `Estado final: ${step.final === 'rejected' ? 'rechazado' : 'admitido'}`
												: ''
											: step.retrievable
												? `Recuperable · ${step.body ?? 'sin cuerpo'}`
												: `Sin cuerpo · ${step.reason ?? 'pendiente'}`}
									</span>
								</li>
							))}
						</ol>
						<div className={styles.actions}>
							{!analysis.retrieved && !analysis.resolved ? (
								<button
									type="button"
									className={styles.secondary}
									onClick={() => void retrieveAnalysis()}
								>
									Intentar recuperar ahora
								</button>
							) : null}
							{!analysis.resolved ? (
								<button
									type="button"
									className={styles.primary}
									onClick={() => void resolveAnalysis()}
								>
									Concluir análisis
								</button>
							) : null}
							{analysis.resolved ? (
								<button
									type="button"
									className={styles.secondary}
									onClick={() =>
										void act(() => store.run({ kind: 'analysis_cancel' }))
									}
								>
									Descartar comprobación
								</button>
							) : null}
						</div>
						{analysis.resolved ? (
							<>
								<label className={styles.fullWidth}>
									Interpretación de la secuencia
									<textarea
										value={analysisInterpretation}
										maxLength={5000}
										rows={3}
										onChange={(event) =>
											setAnalysisInterpretation(event.target.value)
										}
									/>
								</label>
								<label className={styles.checkbox}>
									<input
										type="checkbox"
										checked={analysisCannotInterpret}
										onChange={(event) =>
											setAnalysisCannotInterpret(event.target.checked)
										}
									/>
									Todavía no puedo interpretarlo
								</label>
								<div className={styles.actions}>
									<button
										type="button"
										className={styles.primary}
										onClick={() => void saveAnalysis()}
										disabled={
											!analysisInterpretation.trim() && !analysisCannotInterpret
										}
									>
										Guardar comprobación
									</button>
								</div>
							</>
						) : null}
					</div>
				)}
			</div>

			<h3>Comprobaciones propias de este intento</h3>
			{state.executions.length === 0 ? (
				<p className={styles.empty}>
					Todavía no hay comprobaciones propias. Prepara una y ejecútala.
				</p>
			) : (
				<div className={styles.list}>
					{state.executions.map((execution) => (
						<ExecutionCard
							key={execution.id}
							appliedId={applied.id}
							execution={execution}
							selected={selectedExecutionIds.includes(execution.id)}
							onSelect={onSelectExecution}
						/>
					))}
				</div>
			)}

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
		</section>
	)
}

function ExecutionCard({
	execution,
	appliedId,
	selected,
	onSelect,
}: {
	readonly execution: TaExecution
	readonly appliedId: string
	readonly selected: boolean
	readonly onSelect: (executionId: string, selected: boolean) => void
}) {
	const { escenario } = useEscenario()
	const annotation = useAnnotationTarget(
		escenario
			? [taExecutionRef(escenario, execution.id, executionSummary(execution))]
			: [],
		`Anotación · ${execution.id}`,
	)
	const stale = execution.revisionId !== appliedId
	return (
		<article className={styles.recordCard} {...annotation}>
			<header className={styles.recordHead}>
				<strong>{execution.id}</strong>
				<span>{taExecutionOperationLabel(execution.operation)}</span>
				<span className={styles.muted}>
					{execution.revisionId} · {execution.actor}
				</span>
				{stale ? <span className={styles.warning}>Otra revisión</span> : null}
			</header>
			<p>
				<strong>Esperaba:</strong> {taExpectationLabel(execution.expected)}
				{execution.expectedText ? ` · ${execution.expectedText}` : ''}
			</p>
			<ObservedFacts observed={execution.observed} />
			<p>
				<strong>Interpretación:</strong>{' '}
				{execution.cannotInterpret
					? 'Todavía no puedo interpretarlo.'
					: execution.interpretation || 'Sin interpretación.'}
			</p>
			{stale ? (
				<p className={styles.warning}>
					La comprobación pertenece a otra revisión. Puedes conservarla como
					antecedente, pero no respalda la entrega actual.
				</p>
			) : null}
			<label className={styles.checkbox}>
				<input
					type="checkbox"
					checked={selected}
					onChange={(event) => onSelect(execution.id, event.target.checked)}
				/>
				Incluir en la entrega técnica
			</label>
		</article>
	)
}

function ObservedFacts({
	observed,
}: {
	readonly observed: TaExecution['observed']
}) {
	return (
		<dl className={styles.facts}>
			<div>
				<dt>Resultado</dt>
				<dd>{taObservedResultLabel(observed)}</dd>
			</div>
			{observed.reason ? (
				<div>
					<dt>Motivo registrado</dt>
					<dd>{observed.reason}</dd>
				</div>
			) : null}
			{observed.objectReference ? (
				<div>
					<dt>Objeto</dt>
					<dd>{observed.objectReference}</dd>
				</div>
			) : null}
			{observed.channel ? (
				<div>
					<dt>Canal</dt>
					<dd>{CHANNEL_LABEL[observed.channel]}</dd>
				</div>
			) : null}
			{observed.body ? (
				<div>
					<dt>Cuerpo entregado</dt>
					<dd>
						<code>{observed.body}</code>
					</dd>
				</div>
			) : null}
			{observed.interpreted ? (
				<div>
					<dt>Interpretación representada</dt>
					<dd>Contenido ajeno al portal</dd>
				</div>
			) : null}
			{observed.detail ? (
				<div>
					<dt>Detalle</dt>
					<dd>{observed.detail}</dd>
				</div>
			) : null}
			{observed.steps.length > 0 ? (
				<div>
					<dt>Secuencia</dt>
					<dd>
						<ol className={styles.steps}>
							{observed.steps.map((step) => (
								<li key={step.label}>
									{step.label}:{' '}
									{step.final
										? step.final === 'rejected'
											? 'rechazado'
											: 'admitido'
										: step.retrievable
											? 'recuperado'
											: step.retrievable === false
												? 'sin cuerpo'
												: 'registrado'}
								</li>
							))}
						</ol>
					</dd>
				</div>
			) : null}
		</dl>
	)
}

function ServicePanel({
	applied,
	draftPolicy,
	draftInventory,
	savedRevision,
	revisions,
	onApply,
	onDiscard,
}: {
	readonly applied: {
		readonly id: string
		readonly label: string
		readonly policy: TaPolicy
		readonly inventory: readonly TaInventoryAction[]
	}
	readonly draftPolicy: TaPolicy
	readonly draftInventory: readonly TaInventoryAction[]
	readonly savedRevision: {
		readonly id: string
		readonly label: string
	} | null
	readonly revisions: readonly {
		readonly id: string
		readonly label: string
		readonly savedAt: string
		readonly appliedAt: string | null
	}[]
	readonly onApply: () => void
	readonly onDiscard: () => void
}) {
	const { escenario } = useEscenario()
	return (
		<section className={styles.panel} aria-label="Servicio">
			<div className={styles.panelHead}>
				<div>
					<h2>Servicio</h2>
					<p>
						Esta vista resume la configuración realmente operativa y permite
						aplicar una revisión guardada. Visual Studio Code realiza la misma
						operación de dominio.
					</p>
				</div>
			</div>

			<div className={styles.twoColumns}>
				<article className={styles.card}>
					<h3>Revisión aplicada</h3>
					<p className={styles.revision}>
						<strong>{applied.id}</strong> · {applied.label}
					</p>
					<dl className={styles.facts}>
						{Object.entries(applied.policy).map(([field, value]) => (
							<div key={field}>
								<dt>{POLICY_FIELD_LABEL[field as keyof TaPolicy]}</dt>
								<dd>
									<code>{value}</code>
								</dd>
							</div>
						))}
					</dl>
					<p className={styles.muted}>
						El portal usa exactamente esta revisión. Confirmar la aplicación no
						descarta pruebas anteriores.
					</p>
				</article>

				<article className={styles.card}>
					<h3>Última revisión guardada</h3>
					{savedRevision ? (
						<>
							<p className={styles.revision}>
								<strong>{savedRevision.id}</strong> · {savedRevision.label}
							</p>
							<p className={styles.muted}>
								Está guardada pero todavía no es la revisión operativa.
							</p>
							<div className={styles.actions}>
								<button
									type="button"
									className={styles.primary}
									onClick={onApply}
								>
									Aplicar revisión guardada
								</button>
							</div>
						</>
					) : (
						<p className={styles.empty}>
							No hay una revisión guardada sin aplicar.
						</p>
					)}
					<h3>Borrador</h3>
					{draftPolicy !== applied.policy || draftInventory.length > 0 ? (
						<>
							<p>{revisionLabel(draftPolicy, draftInventory)}</p>
							<div className={styles.actions}>
								<button
									type="button"
									className={styles.secondary}
									onClick={onDiscard}
								>
									Descartar borrador
								</button>
							</div>
						</>
					) : (
						<p className={styles.empty}>Sin cambios pendientes.</p>
					)}
				</article>
			</div>

			<article className={styles.card}>
				<h3>Estado del inventario</h3>
				<ul className={styles.plainList}>
					{TA_LEGACY.map((entry) => {
						const quarantined = applied.inventory.includes(
							`quarantine:${entry.id}`,
						)
						const migrated = applied.inventory.includes(`migrate:${entry.id}`)
						return (
							<li key={entry.id}>
								<strong>{entry.id}</strong> · {entry.name} ·{' '}
								{quarantined
									? 'cuarentena aplicada'
									: migrated
										? 'migración aplicada'
										: 'origen público anterior'}
							</li>
						)
					})}
				</ul>
				<p className={styles.muted}>
					Una política nueva no convierte por sí sola los objetos anteriores en
					privados. Su acceso depende también de su ubicación y estado
					efectivos.
				</p>
				<ul className={styles.plainList}>
					{TA_SERVICE_POLICY_SUMMARY.map((entry) => (
						<li key={entry}>{entry}</li>
					))}
				</ul>
			</article>

			<article className={styles.card}>
				<h3>Historial de revisiones</h3>
				{revisions.length === 0 && applied.id === 'R0' ? (
					<p className={styles.empty}>Aún no hay revisiones guardadas.</p>
				) : (
					<ul className={styles.plainList}>
						{[...revisions, applied]
							.filter(
								(entry, index, list) =>
									list.findIndex((candidate) => candidate.id === entry.id) ===
									index,
							)
							.map((entry) => {
								const refs = escenario
									? [
											taRevisionRef(
												escenario,
												entry.id,
												`${entry.id} · ${entry.label}`,
											),
										]
									: []
								return (
									<li key={entry.id}>
										<RevisionRow
											id={entry.id}
											label={entry.label}
											refs={refs}
										/>
									</li>
								)
							})}
					</ul>
				)}
			</article>
		</section>
	)
}

function RevisionRow({
	id,
	label,
	refs,
}: {
	readonly id: string
	readonly label: string
	readonly refs: readonly { readonly resourceId: string }[]
}) {
	const annotation = useAnnotationTarget(refs as never, `Anotación · ${id}`)
	return (
		<span {...annotation}>
			<strong>{id}</strong> · {label}
		</span>
	)
}
