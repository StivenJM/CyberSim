import {
	TA_FIXTURES,
	TA_LEGACY,
	type TaActor,
	type TaChannel,
	type TaDocumentEvent,
	type TaDocumentState,
	type TaExecution,
	type TaFixture,
	type TaInventoryAction,
	type TaLegacyObject,
	type TaRevision,
} from '@cybersim/exercises'
import type { ActivityResourceRef } from '@cybersim/scenario-contract'
import {
	AlertTriangle,
	FileCode2,
	File as FileIcon,
	FileText,
	Image as ImageIcon,
	MoreHorizontal,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'

import ConfirmDialog from '../../../common/components/ConfirmDialog'
import { useEscenario } from '../../../common/contexts'
import { useOptionalActivityRegistry } from '../../activity-registry/ActivityRegistryProvider'
import { useAnnotationTarget } from '../../activity-registry/annotationTarget'
import {
	taAdministracionRef,
	taExecutionRef,
	taLogRef,
	taObjectRef,
	taUploadRef,
} from '../activity'
import {
	TA_HISTORICAL_LOGS,
	TA_HISTORICAL_LOGS_LEGACY,
} from '../data/materials'
import { useTalentoAndinoCase } from '../hooks/useTalentoAndinoCase'
import {
	taExecutionDocumentState,
	taExecutionHasPendingReceipt,
} from '../state/caseProgress'
import styles from '../styles/TalentoAndino.module.css'
import type { TaAdministracionView } from '../windowRequests'

const TABS: readonly [TaAdministracionView, string][] = [
	['files', 'Archivos'],
	['records', 'Registros'],
]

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

const SCRIPT_FRAGMENT = [
	'xœcbd`àg`b``8    "9O@$cB"|',
	'&ofHî  ËëÜDÊ*,HÜÊ  2pÐdt-Ð¬”YOHVÐÉˆÏÄäƒ¥L?ŒŒQr”$Bä\\4ôñ',
	'$äÖËwÄ(94I  ƒŒ^',
	'endstream',
	'endobj',
	'',
	'32 0 obj',
].join('\n')

type FilePreviewKind = 'cv' | 'photo' | 'script' | 'unavailable'

type FileActionKind = 'isolate' | 'delete'

interface PendingFileAction {
	readonly documentId: string
	readonly name: string
	readonly action: FileActionKind
}

interface StoredFileTreatment {
	readonly isolated: boolean
	readonly migrated: boolean
	readonly deleted: boolean
}

interface StoredFileRow {
	readonly key: string
	readonly documentId: string
	readonly reference: string | null
	readonly name: string
	readonly source: 'legacy' | 'upload'
	readonly field: TaFixture['field'] | null
	readonly fixtureId: string | null
	readonly profile: string | null
	readonly active: boolean
	readonly size: number | null
	readonly owner: string
	readonly origin: string
	readonly executionId: string | null
	readonly revisionId: string | null
	readonly legacy: TaLegacyObject | null
	readonly execution: TaExecution | null
	readonly pendingReview: boolean
}

interface TimelineEntry {
	readonly key: string
	readonly sourceId: string
	readonly order: number
	readonly at: string | null
	readonly timestamp: number | null
	readonly title: string
	readonly detail: string | null
	readonly fileName: string | null
	readonly fileId: string | null
	readonly requestId: string | null
	readonly revision: string
	readonly operation: string
	readonly reference: string | null
	readonly kind:
		| 'historical'
		| 'execution'
		| 'revision'
		| 'amendment'
		| 'delivery'
		| 'report'
		| 'document'
	readonly execution?: TaExecution
	readonly lines?: readonly string[]
	readonly documentEvent?: TaDocumentEvent
	readonly amendmentText?: string
}

function fixtureById(id: string | null): TaFixture | undefined {
	return id ? TA_FIXTURES.find((entry) => entry.id === id) : undefined
}

function filePreviewKind(row: StoredFileRow): FilePreviewKind {
	// The administrative preview represents the synthetic content known to the
	// scenario. A pending review label neither blocks it nor unlocks download.
	switch (row.profile) {
		case 'pdf-complete':
			return 'cv'
		case 'jpeg-complete':
			return 'photo'
		case 'script':
		case 'pdf-signature-script':
			return 'script'
		default:
			return 'unavailable'
	}
}

function rowRefs(
	row: StoredFileRow,
	escenario: ReturnType<typeof useEscenario>['escenario'],
	revisionId: string,
): readonly ActivityResourceRef[] {
	if (!escenario) return []
	return row.source === 'legacy'
		? [
				taObjectRef(
					escenario,
					row.documentId,
					revisionId,
					`${row.documentId} · ${row.name}`,
				),
			]
		: [
				taUploadRef(
					escenario,
					row.documentId,
					`${row.reference ?? row.documentId} · ${row.name}`,
				),
			]
}

function treatmentOf(
	row: StoredFileRow,
	documentState: TaDocumentState,
	applied: Pick<TaRevision, 'reception' | 'inventory'>,
): StoredFileTreatment {
	const legacyFlow = applied.reception === undefined
	const appliedInventory = applied.inventory ?? []
	const isolated =
		documentState.isolated.includes(row.documentId) ||
		(legacyFlow &&
			row.source === 'legacy' &&
			appliedInventory.includes(
				`quarantine:${row.documentId}` as TaInventoryAction,
			))
	const migrated =
		legacyFlow &&
		(documentState.migrated.includes(row.documentId) ||
			(row.source === 'legacy' &&
				appliedInventory.includes(
					`migrate:${row.documentId}` as TaInventoryAction,
				)))
	const deleted = documentState.deleted.includes(row.documentId)
	return { isolated, migrated, deleted }
}

function storedFilesOf(
	state: ReturnType<typeof useTalentoAndinoCase>['state'],
): StoredFileRow[] {
	const deleted = new Set(state.documentState.deleted)
	const rows: StoredFileRow[] = []
	for (const entry of TA_LEGACY) {
		if (deleted.has(entry.id)) continue
		rows.push({
			key: `legacy:${entry.id}`,
			documentId: entry.id,
			reference: entry.id,
			name: entry.name,
			source: 'legacy',
			field: null,
			fixtureId: null,
			profile: entry.profile,
			active: entry.active,
			size: entry.size,
			owner: entry.owner,
			origin: entry.origin,
			executionId: null,
			revisionId: null,
			legacy: entry,
			execution: null,
			pendingReview: false,
		})
	}
	const latestExecutions = new Map<string, TaExecution>()
	for (const execution of state.executions) {
		latestExecutions.set(execution.id, execution)
	}
	for (const execution of latestExecutions.values()) {
		const fileState = taExecutionDocumentState(execution)
		if (!fileState) continue
		if (deleted.has(execution.id)) continue
		const fixture = fixtureById(execution.fixtureId)
		const originalName =
			execution.observed.originalName ??
			fixture?.originalName ??
			execution.observed.objectReference ??
			execution.id
		const pendingReview = fileState === 'pending'
		rows.push({
			key: `upload:${execution.id}`,
			documentId: execution.id,
			reference: pendingReview
				? execution.observed.handle
				: execution.observed.objectReference,
			name: originalName,
			source: 'upload',
			field: execution.observed.field ?? fixture?.field ?? null,
			fixtureId: execution.fixtureId,
			profile: fixture?.profile ?? null,
			active: fixture?.active ?? false,
			size: fixture?.size ?? null,
			owner: execution.actor,
			origin: execution.id,
			executionId: execution.id,
			revisionId: execution.revisionId,
			legacy: null,
			execution,
			pendingReview,
		})
	}
	return rows
}

const EVENT_TYPE_LABEL: Readonly<Record<string, string>> = {
	upload_form: 'Envío por formulario',
	upload_direct: 'Envío directo',
	upload_received: 'Recepción de documento',
	stored: 'Documento guardado',
	content_inspection: 'Revisión de contenido',
	direct_get: 'Acceso directo',
	resource_alarm: 'Alerta de recursos',
	retrieve: 'Descarga de documento',
	inspect: 'Inspección de documento',
	analysis: 'Comprobación durante el análisis',
	isolate_document: 'Aislamiento de archivo',
	delete_document: 'Eliminación de archivo',
	migrate_document: 'Traslado de archivo',
	revision: 'Cambios guardados',
	revision_applied: 'Cambios aplicados',
	amendment: 'Ampliación del diagnóstico',
	delivery: 'Entrega técnica',
	report: 'Informe',
}

const REJECTION_REASON_LABEL: Readonly<Record<string, string>> = {
	rejected_size: 'El archivo supera el tamaño máximo permitido.',
	rejected_type: 'El formato declarado no corresponde al campo.',
	rejected_content: 'El contenido del archivo no cumple las reglas.',
	browser_blocked: 'El navegador no envió el archivo.',
}

const RECORD_DATE_FORMAT = new Intl.DateTimeFormat('es-EC', {
	timeZone: 'America/Guayaquil',
	day: '2-digit',
	month: 'short',
	year: 'numeric',
	hour: '2-digit',
	minute: '2-digit',
	hour12: false,
})

function eventTypeLabel(operation: string): string {
	return EVENT_TYPE_LABEL[operation] ?? 'Evento registrado'
}

function formatRecordDate(at: string | null): string {
	if (!at) return 'Sin fecha'
	const timestamp = timestampOf(at)
	if (timestamp === null) return 'Sin fecha'
	return RECORD_DATE_FORMAT.format(new Date(timestamp))
}

function legacyFileName(id: string | null): string | null {
	if (!id) return null
	return TA_LEGACY.find((entry) => entry.id === id)?.name ?? null
}

function parseLogFields(lines: readonly string[]): Map<string, string> {
	const fields = new Map<string, string>()
	for (const line of lines) {
		const index = line.indexOf('=')
		if (index > 0) fields.set(line.slice(0, index), line.slice(index + 1))
	}
	return fields
}

function historicalCopy(
	operation: string,
	fields: ReadonlyMap<string, string>,
): { readonly title: string; readonly detail: string | null } {
	const event = fields.get('event') ?? operation
	if (event === 'upload_received')
		return { title: 'Documento recibido', detail: null }
	if (event === 'stored') return { title: 'Documento guardado', detail: null }
	if (event === 'content_inspection') {
		const result = fields.get('result')
		return {
			title: 'Contenido revisado',
			detail:
				result === 'matches_declared_type'
					? 'Coincide con el formato declarado'
					: result === 'does_not_match_declared_type'
						? 'El contenido no coincide con el formato declarado'
						: null,
		}
	}
	if (event === 'direct_get')
		return {
			title: 'Acceso directo al archivo',
			detail:
				fields.get('response') === 'UNEXPECTED_PAGE'
					? 'Respuesta inesperada'
					: null,
		}
	if (event === 'resource_alarm')
		return { title: 'Alerta de recursos', detail: null }
	return { title: 'Evento registrado', detail: null }
}

function executionFileName(execution: TaExecution): string | null {
	if (execution.observed.originalName) return execution.observed.originalName
	const fixture = fixtureById(execution.fixtureId)
	if (fixture?.originalName) return fixture.originalName
	return legacyFileName(execution.observed.reference)
}

function executionCopy(execution: TaExecution): {
	readonly title: string
	readonly detail: string | null
	readonly fileId: string | null
	readonly reference: string | null
} {
	const observed = execution.observed
	const reference =
		observed.objectReference ??
		observed.handle ??
		observed.reference ??
		execution.fixtureId ??
		null
	const fileId =
		execution.operation === 'upload_form' ||
		execution.operation === 'upload_direct' ||
		execution.operation === 'analysis'
			? execution.id
			: (observed.reference ?? observed.objectReference ?? execution.fixtureId)
	if (observed.technicalError)
		return {
			title: 'No se pudo procesar el documento',
			detail: observed.detail ?? null,
			fileId,
			reference,
		}
	if (
		taExecutionHasPendingReceipt(execution) ||
		((observed.reason === 'pending_review' ||
			observed.reason === 'requires_review') &&
			observed.admitted === null &&
			observed.rejected === null &&
			Boolean(observed.handle))
	)
		return {
			title: 'Documento recibido',
			detail: 'En revisión',
			fileId,
			reference,
		}
	if (observed.rejected)
		return {
			title: 'Documento rechazado',
			detail: observed.reason
				? (REJECTION_REASON_LABEL[observed.reason] ?? null)
				: null,
			fileId,
			reference,
		}
	if (observed.admitted === true)
		return { title: 'Documento guardado', detail: null, fileId, reference }
	if (execution.operation === 'inspect')
		return { title: 'Inspección de documento', detail: null, fileId, reference }
	if (execution.operation === 'retrieve')
		return {
			title: 'Descarga de documento',
			detail: observed.denied ? 'Acceso denegado' : 'Documento entregado',
			fileId,
			reference,
		}
	return { title: 'Evento registrado', detail: null, fileId, reference }
}

function timestampOf(at: string | null): number | null {
	if (!at) return null
	const parsed = Date.parse(at)
	return Number.isFinite(parsed) ? parsed : null
}

export function TalentoAndinoAdministracionWindow({
	view,
	onViewChange,
}: {
	readonly view: TaAdministracionView
	readonly onViewChange: (view: TaAdministracionView) => void
}) {
	const { state, work, store } = useTalentoAndinoCase()
	const { escenario } = useEscenario()
	const registry = useOptionalActivityRegistry()
	const [message, setMessage] = useState('')
	const [error, setError] = useState('')
	const [busy, setBusy] = useState(false)
	const [pendingAction, setPendingAction] = useState<PendingFileAction | null>(
		null,
	)
	const busyRef = useRef(false)
	const seenMaterials = useRef(new Set<string>())

	const applied = state.appliedRevision
	const frames = useMemo(() => storedFilesOf(state), [state])
	const writable = registry ? registry.canWrite : true
	const frozen = state.artifactSubmitted || state.reportSubmitted
	const canIntervene = writable && !frozen && !registry?.readOnly

	const adminTarget = useAnnotationTarget(
		escenario ? [taAdministracionRef(escenario)] : [],
		'Anotación · Administración TalentoAndino',
	)

	useEffect(() => {
		store.markMaterialSeen(`administracion:${view}`)
	}, [store, view])

	const clearFeedback = () => {
		setMessage('')
		setError('')
	}

	const recordMaterial = (
		materialId: string,
		refs: readonly ActivityResourceRef[],
	) => {
		if (seenMaterials.current.has(materialId)) return
		seenMaterials.current.add(materialId)
		store.markMaterialSeen(materialId)
		if (registry) {
			void registry.record('material.shown', refs, {
				materialId,
				revision: applied.id,
			})
		}
	}

	const applyDocumentAction = async (
		target: PendingFileAction,
	): Promise<boolean> => {
		if (busyRef.current || !canIntervene) return false
		busyRef.current = true
		setBusy(true)
		clearFeedback()
		const failureMessage =
			target.action === 'isolate'
				? 'No se pudo aislar el archivo. Inténtalo de nuevo.'
				: 'No se pudo eliminar el archivo. Inténtalo de nuevo.'
		try {
			await store.run(
				target.action === 'isolate'
					? { kind: 'isolate_document', documentId: target.documentId }
					: { kind: 'delete_document', documentId: target.documentId },
			)
			const latest = store.getSnapshot()
			if (latest.storageError) throw new Error(failureMessage)
			const confirmed =
				target.action === 'isolate'
					? latest.state.documentState.isolated.includes(target.documentId)
					: latest.state.documentState.deleted.includes(target.documentId)
			if (!confirmed) throw new Error(failureMessage)
			if (
				latest.persistence &&
				(latest.persistence.status === 'error' ||
					latest.persistence.status === 'offline')
			)
				throw new Error(failureMessage)
			setMessage(
				target.action === 'isolate' ? 'Archivo aislado.' : 'Archivo eliminado.',
			)
			return true
		} catch {
			setError(failureMessage)
			return false
		} finally {
			busyRef.current = false
			setBusy(false)
		}
	}

	const confirmPendingAction = async () => {
		const target = pendingAction
		if (!target || busyRef.current) return
		setPendingAction(null)
		await applyDocumentAction(target)
	}

	return (
		<div className={styles.app} {...adminTarget}>
			<header className={styles.appHeader}>
				<div className={styles.brand}>
					<div className={styles.brandMark} aria-hidden="true">
						▣
					</div>
					<div>
						<h1>Administración TalentoAndino</h1>
						<p>Documentos y operaciones internas</p>
					</div>
				</div>
			</header>

			<nav className={styles.tabs} aria-label="Vistas de administración">
				{TABS.map(([id, label]) => (
					<button
						key={id}
						type="button"
						className={view === id ? styles.tabActive : styles.tab}
						aria-current={view === id ? 'page' : undefined}
						onClick={() => {
							clearFeedback()
							onViewChange(id)
						}}
					>
						{label}
					</button>
				))}
			</nav>

			{view === 'files' ? (
				<FilesPanel
					applied={applied}
					canIntervene={canIntervene}
					busy={busy}
					documentState={state.documentState}
					onInspect={(materialId, refs) => recordMaterial(materialId, refs)}
					onRequestAction={(row, action) => {
						if (!canIntervene || busyRef.current) return
						setPendingAction({
							documentId: row.documentId,
							name: row.name,
							action,
						})
					}}
					revisionId={applied.id}
					rows={frames}
				/>
			) : null}

			{view === 'records' ? (
				<RecordsPanel
					amendments={state.amendments}
					applied={applied}
					deliveryAt={work.submittedAt}
					documentEvents={state.documentEvents}
					executions={state.executions}
					legacyHistory={applied.reception === undefined}
					reportAt={work.reportAt}
					revisions={state.revisions}
				/>
			) : null}

			{message ? (
				<div className={styles.adminFeedback}>
					<p role="status" className={styles.message}>
						{message}
					</p>
				</div>
			) : null}
			{error ? (
				<p role="alert" className={styles.error}>
					{error}
				</p>
			) : null}

			<ConfirmDialog
				open={Boolean(pendingAction)}
				title={
					pendingAction?.action === 'isolate'
						? 'Aislar archivo'
						: 'Eliminar archivo'
				}
				message={
					pendingAction?.action === 'isolate'
						? `Si aíslas ${pendingAction?.name ?? ''}, dejará de estar disponible para tus compañeros mientras investigas si es malicioso. El archivo y su registro se conservarán.`
						: `Si eliminas ${pendingAction?.name ?? ''}, se quitará permanentemente de la plataforma. El archivo no se podrá recuperar. El registro de la eliminación se conservará.`
				}
				confirmLabel="Aceptar"
				cancelLabel="Cancelar"
				onConfirm={() => void confirmPendingAction()}
				onCancel={() => setPendingAction(null)}
			/>
		</div>
	)
}

function FilesPanel({
	applied,
	revisionId,
	rows,
	documentState,
	canIntervene,
	busy,
	onInspect,
	onRequestAction,
}: {
	readonly applied: Pick<TaRevision, 'reception' | 'inventory'>
	readonly revisionId: string
	readonly rows: readonly StoredFileRow[]
	readonly documentState: TaDocumentState
	readonly canIntervene: boolean
	readonly busy: boolean
	readonly onInspect: (
		materialId: string,
		refs: readonly ActivityResourceRef[],
	) => void
	readonly onRequestAction: (row: StoredFileRow, action: FileActionKind) => void
}) {
	const { escenario } = useEscenario()
	const [selectedId, setSelectedId] = useState<string | null>(null)
	const visibleRows = rows.filter(
		(row) => !treatmentOf(row, documentState, applied).deleted,
	)
	const selectedRow =
		visibleRows.find((row) => row.documentId === selectedId) ?? null
	const previewRefs = selectedRow
		? rowRefs(selectedRow, escenario, revisionId)
		: []
	const previewAnnotation = useAnnotationTarget(
		previewRefs,
		selectedRow ? `Anotación · ${selectedRow.documentId}` : 'Vista previa',
	)

	useEffect(() => {
		if (selectedId && !visibleRows.some((row) => row.documentId === selectedId))
			setSelectedId(null)
	}, [selectedId, visibleRows])

	const selectFile = (row: StoredFileRow) => {
		setSelectedId(row.documentId)
		onInspect(
			`${row.source}:${row.documentId}`,
			rowRefs(row, escenario, revisionId),
		)
	}

	return (
		<section
			className={`${styles.panel} ${styles.filesPanel}`}
			aria-label="Archivos"
		>
			<div className={styles.panelHead}>
				<div>
					<h2>Archivos</h2>
					<p>
						Consulta los documentos almacenados y revisa su procedencia y
						estado.
					</p>
				</div>
			</div>

			<div className={styles.filesLayout}>
				<div className={styles.filesListColumn}>
					<h3>Archivos cargados</h3>
					{visibleRows.length === 0 ? (
						<p className={styles.empty}>Todavía no hay archivos cargados.</p>
					) : (
						<ul className={styles.filesList} aria-label="Archivos cargados">
							{visibleRows.map((row) => (
								<StoredFileCard
									key={row.key}
									busy={busy}
									canIntervene={canIntervene}
									onRequestAction={onRequestAction}
									onSelect={() => selectFile(row)}
									refs={rowRefs(row, escenario, revisionId)}
									row={row}
									selected={selectedId === row.documentId}
									treatment={treatmentOf(row, documentState, applied)}
								/>
							))}
						</ul>
					)}
				</div>

				<section
					className={styles.previewPanel}
					aria-labelledby="ta-file-preview-title"
					{...previewAnnotation}
				>
					<h3 id="ta-file-preview-title">Vista previa</h3>
					<div className={styles.previewBody} aria-live="polite">
						{selectedRow ? (
							<FilePreview row={selectedRow} />
						) : (
							<p className={styles.previewEmpty}>
								Selecciona un archivo para ver su contenido.
							</p>
						)}
					</div>
				</section>
			</div>
		</section>
	)
}

function StoredFileCard({
	row,
	treatment,
	refs,
	selected,
	canIntervene,
	busy,
	onSelect,
	onRequestAction,
}: {
	readonly row: StoredFileRow
	readonly treatment: StoredFileTreatment
	readonly refs: readonly ActivityResourceRef[]
	readonly selected: boolean
	readonly canIntervene: boolean
	readonly busy: boolean
	readonly onSelect: () => void
	readonly onRequestAction: (row: StoredFileRow, action: FileActionKind) => void
}) {
	const annotation = useAnnotationTarget(refs, `Anotación · ${row.documentId}`)
	const kind = filePreviewKind(row)
	return (
		<li className={styles.fileListItem} {...annotation}>
			<div className={styles.fileRow}>
				<button
					type="button"
					className={`${styles.fileSelect} ${
						selected ? styles.fileSelectSelected : ''
					}`}
					aria-pressed={selected}
					onClick={onSelect}
				>
					<span className={styles.fileSelectIcon}>
						<FileTypeIcon kind={kind} />
					</span>
					<span className={styles.fileSelectName}>{row.name}</span>
					{row.pendingReview ? (
						<span className={styles.reviewBadge}>En revisión</span>
					) : null}
					{treatment.isolated ? (
						<span className={styles.done}>Aislado</span>
					) : null}
				</button>
				<FileActionsMenu
					busy={busy}
					canIntervene={canIntervene && !row.pendingReview}
					isolated={treatment.isolated}
					name={row.name}
					onChoose={(action) => onRequestAction(row, action)}
				/>
			</div>
		</li>
	)
}

function FileTypeIcon({ kind }: { readonly kind: FilePreviewKind }) {
	if (kind === 'cv') return <FileText size={17} aria-hidden="true" />
	if (kind === 'photo') return <ImageIcon size={17} aria-hidden="true" />
	if (kind === 'script') return <FileCode2 size={17} aria-hidden="true" />
	return <FileIcon size={17} aria-hidden="true" />
}

function FilePreview({ row }: { readonly row: StoredFileRow }) {
	const kind = filePreviewKind(row)
	return (
		<div className={styles.previewContent}>
			<h4 className={styles.previewFileName}>{row.name}</h4>
			{kind === 'cv' ? (
				<CvPreview />
			) : kind === 'photo' ? (
				<PhotoPreview />
			) : kind === 'script' ? (
				<ScriptPreview />
			) : (
				<p className={styles.previewUnavailable}>
					No hay una vista previa disponible para este archivo.
				</p>
			)}
		</div>
	)
}

function CvPreview() {
	return (
		<article className={styles.cvPreview} aria-label="Hoja de vida">
			<header className={styles.cvHeader}>
				<h5>Ana Torres</h5>
				<p>Asistente de Operaciones</p>
			</header>
			<section className={styles.cvSection}>
				<h6>Experiencia</h6>
				<p>Atención al cliente y gestión documental · 2022–2025</p>
				<p>Apoyo administrativo en procesos de selección · 2020–2022</p>
			</section>
			<section className={styles.cvSection}>
				<h6>Formación</h6>
				<p>Técnico Superior en Administración · Instituto Andino · 2020</p>
				<p>Curso de gestión documental · 2023</p>
			</section>
		</article>
	)
}

function PhotoPreview() {
	return (
		<figure className={styles.photoPreview}>
			<svg
				role="img"
				aria-label="Fotografía de postulación"
				className={styles.photoSample}
				viewBox="0 0 240 180"
			>
				<rect width="240" height="180" rx="12" fill="#e8f0ff" />
				<circle cx="200" cy="34" r="16" fill="#f7c873" />
				<circle cx="120" cy="72" r="28" fill="#2f6fd0" />
				<path d="M64 168c0-31 25-56 56-56s56 25 56 56" fill="#2f6fd0" />
				<path d="M104 118c6 7 13 10 16 10s10-3 16-10" fill="#1d4f9c" />
			</svg>
			<figcaption>Fotografía de postulación</figcaption>
		</figure>
	)
}

function ScriptPreview() {
	return (
		<div className={styles.scriptPreview}>
			<div className={styles.previewAlert} role="alert">
				<AlertTriangle size={20} aria-hidden="true" />
				<div>
					<strong>No se puede previsualizar este archivo.</strong>
					<p>
						El contenido no se puede mostrar como un documento o una imagen.
					</p>
				</div>
			</div>
			<section
				className={styles.fragmentSection}
				aria-label="Fragmento del archivo"
			>
				<h5>Fragmento del archivo</h5>
				<pre className={styles.previewFragment}>{SCRIPT_FRAGMENT}</pre>
			</section>
		</div>
	)
}

function FileActionsMenu({
	name,
	isolated,
	canIntervene,
	busy,
	onChoose,
}: {
	readonly name: string
	readonly isolated: boolean
	readonly canIntervene: boolean
	readonly busy: boolean
	readonly onChoose: (action: FileActionKind) => void
}) {
	const [open, setOpen] = useState(false)
	const buttonRef = useRef<HTMLButtonElement>(null)
	const menuRef = useRef<HTMLDivElement>(null)
	const containerRef = useRef<HTMLDivElement>(null)

	const close = (restoreFocus: boolean) => {
		setOpen(false)
		if (restoreFocus) buttonRef.current?.focus()
	}

	useEffect(() => {
		if (!open) return
		const first = menuRef.current?.querySelector<HTMLButtonElement>(
			'button:not(:disabled)',
		)
		first?.focus()
		const onKey = (event: KeyboardEvent) => {
			if (event.key === 'Escape') {
				event.preventDefault()
				close(true)
			}
		}
		const onPointerDown = (event: MouseEvent) => {
			if (!containerRef.current?.contains(event.target as Node)) setOpen(false)
		}
		document.addEventListener('keydown', onKey)
		document.addEventListener('mousedown', onPointerDown)
		return () => {
			document.removeEventListener('keydown', onKey)
			document.removeEventListener('mousedown', onPointerDown)
		}
	}, [open])

	return (
		<div ref={containerRef} className={styles.fileActions}>
			<button
				ref={buttonRef}
				type="button"
				className={styles.moreButton}
				aria-label={`Acciones para ${name}`}
				aria-haspopup="menu"
				aria-expanded={open}
				disabled={!canIntervene || busy}
				onClick={() => setOpen((value) => !value)}
			>
				<MoreHorizontal size={18} aria-hidden="true" />
			</button>
			{open ? (
				<div
					ref={menuRef}
					className={styles.fileMenu}
					role="menu"
					aria-label={`Acciones para ${name}`}
					onKeyDown={(event) => {
						if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
						event.preventDefault()
						const items = [
							...(menuRef.current?.querySelectorAll<HTMLButtonElement>(
								'button:not(:disabled)',
							) ?? []),
						]
						if (items.length === 0) return
						const index = items.indexOf(
							document.activeElement as HTMLButtonElement,
						)
						const next =
							event.key === 'ArrowDown'
								? (index + 1 + items.length) % items.length
								: (index - 1 + items.length) % items.length
						items[next]?.focus()
					}}
				>
					<button
						type="button"
						role="menuitem"
						className={styles.fileMenuItem}
						disabled={isolated}
						onClick={() => {
							close(true)
							onChoose('isolate')
						}}
					>
						Aislar
					</button>
					<button
						type="button"
						role="menuitem"
						className={styles.fileMenuItem}
						onClick={() => {
							close(true)
							onChoose('delete')
						}}
					>
						Eliminar
					</button>
				</div>
			) : null}
		</div>
	)
}

function RecordsPanel({
	executions,
	revisions,
	applied,
	amendments,
	deliveryAt,
	reportAt,
	documentEvents,
	legacyHistory,
}: {
	readonly executions: readonly TaExecution[]
	readonly legacyHistory: boolean
	readonly revisions: readonly {
		readonly id: string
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
	readonly documentEvents: readonly TaDocumentEvent[]
}) {
	const [fileFilter, setFileFilter] = useState('all')
	const [typeFilter, setTypeFilter] = useState('all')
	const [requestFilter, setRequestFilter] = useState('all')
	const [expandedKey, setExpandedKey] = useState<string | null>(null)
	const panelRef = useRef<HTMLElement>(null)

	useEffect(() => {
		if (panelRef.current) panelRef.current.scrollTop = 0
	}, [])

	const entries = useMemo(() => {
		const collected: TimelineEntry[] = []
		let order = 0
		const push = (entry: Omit<TimelineEntry, 'order' | 'timestamp'>) => {
			collected.push({
				...entry,
				order,
				timestamp: timestampOf(entry.at),
			})
			order += 1
		}
		const historicalLogs = legacyHistory
			? TA_HISTORICAL_LOGS_LEGACY
			: TA_HISTORICAL_LOGS
		for (const entry of historicalLogs) {
			const fields = parseLogFields(entry.lines)
			const objectId = entry.object ?? fields.get('object') ?? null
			const copy = historicalCopy(entry.operation, fields)
			push({
				key: `historical:${entry.id}`,
				sourceId: entry.id,
				at: entry.at,
				title: copy.title,
				detail: copy.detail,
				fileName: fields.get('original_name') ?? legacyFileName(objectId),
				fileId: objectId,
				requestId: entry.request,
				revision: 'historico',
				operation: entry.operation,
				reference: objectId,
				kind: 'historical',
				lines: entry.lines,
			})
		}
		for (const execution of executions) {
			const copy = executionCopy(execution)
			push({
				key: `execution:${execution.id}`,
				sourceId: execution.id,
				at: execution.at,
				title: copy.title,
				detail: copy.detail,
				fileName: executionFileName(execution),
				fileId: copy.fileId,
				requestId: execution.id,
				revision: execution.revisionId,
				operation: execution.operation,
				reference: copy.reference,
				kind: 'execution',
				execution,
			})
		}
		for (const documentEvent of documentEvents) {
			const title =
				documentEvent.action === 'isolate'
					? 'Archivo aislado'
					: documentEvent.action === 'delete'
						? 'Archivo eliminado'
						: 'Archivo trasladado'
			const operation =
				documentEvent.action === 'isolate'
					? 'isolate_document'
					: documentEvent.action === 'delete'
						? 'delete_document'
						: 'migrate_document'
			push({
				key: `document:${documentEvent.id}`,
				sourceId: documentEvent.id,
				at: documentEvent.at,
				title,
				detail: null,
				fileName:
					documentEvent.documentName ||
					legacyFileName(documentEvent.documentId),
				fileId: documentEvent.documentId,
				requestId: documentEvent.id,
				revision: applied.id,
				operation,
				reference: documentEvent.documentId,
				kind: 'document',
				documentEvent,
			})
		}
		for (const revision of revisions) {
			push({
				key: `revision:${revision.id}:saved`,
				sourceId: revision.id,
				at: revision.savedAt,
				title: 'Cambios guardados',
				detail: null,
				fileName: null,
				fileId: null,
				requestId: revision.id,
				revision: revision.id,
				operation: 'revision',
				reference: revision.id,
				kind: 'revision',
			})
			if (revision.appliedAt) {
				push({
					key: `revision:${revision.id}:applied`,
					sourceId: `${revision.id}:applied`,
					at: revision.appliedAt,
					title: 'Cambios aplicados',
					detail: null,
					fileName: null,
					fileId: null,
					requestId: revision.id,
					revision: revision.id,
					operation: 'revision_applied',
					reference: revision.id,
					kind: 'revision',
				})
			}
		}
		for (const amendment of amendments) {
			push({
				key: `amendment:${amendment.id}`,
				sourceId: amendment.id,
				at: amendment.at,
				title: 'Ampliación del diagnóstico',
				detail: null,
				fileName: null,
				fileId: null,
				requestId: amendment.id,
				revision: applied.id,
				operation: 'amendment',
				reference: null,
				kind: 'amendment',
				amendmentText: amendment.text,
			})
		}
		if (deliveryAt)
			push({
				key: 'delivery:technical',
				sourceId: 'delivery:technical',
				at: deliveryAt,
				title: 'Entrega técnica confirmada',
				detail: null,
				fileName: null,
				fileId: null,
				requestId: null,
				revision: applied.id,
				operation: 'delivery',
				reference: applied.id,
				kind: 'delivery',
			})
		if (reportAt)
			push({
				key: 'delivery:report',
				sourceId: 'delivery:report',
				at: reportAt,
				title: 'Informe presentado',
				detail: null,
				fileName: null,
				fileId: null,
				requestId: null,
				revision: applied.id,
				operation: 'report',
				reference: applied.id,
				kind: 'report',
			})
		const seenIds = new Set<string>()
		return collected
			.filter((entry) => {
				if (seenIds.has(entry.sourceId)) return false
				seenIds.add(entry.sourceId)
				return true
			})
			.sort((left, right) => {
				if (left.timestamp === null && right.timestamp === null)
					return left.order - right.order
				if (left.timestamp === null) return 1
				if (right.timestamp === null) return -1
				if (right.timestamp !== left.timestamp)
					return right.timestamp - left.timestamp
				return left.order - right.order
			})
	}, [
		amendments,
		applied.id,
		deliveryAt,
		documentEvents,
		executions,
		legacyHistory,
		reportAt,
		revisions,
	])

	const fileOptions = useMemo(() => {
		const files = new Map<string, string>()
		for (const entry of entries) {
			if (entry.fileId && entry.fileName && !files.has(entry.fileId))
				files.set(entry.fileId, entry.fileName)
		}
		return [...files.entries()].sort(
			([leftId, leftName], [rightId, rightName]) =>
				leftName.localeCompare(rightName, 'es') ||
				leftId.localeCompare(rightId, 'es'),
		)
	}, [entries])
	const requestOptions = useMemo(
		() =>
			[
				...new Set(
					entries
						.map((entry) => entry.requestId)
						.filter((entry): entry is string => Boolean(entry)),
				),
			].sort(),
		[entries],
	)
	const typeOptions = useMemo(
		() =>
			[...new Set(entries.map((entry) => entry.operation))].sort(
				(left, right) =>
					eventTypeLabel(left).localeCompare(eventTypeLabel(right), 'es'),
			),
		[entries],
	)

	const filtered = entries.filter(
		(entry) =>
			(fileFilter === 'all' || entry.fileId === fileFilter) &&
			(typeFilter === 'all' || entry.operation === typeFilter) &&
			(requestFilter === 'all' || entry.requestId === requestFilter),
	)

	return (
		<section
			ref={panelRef}
			className={`${styles.panel} ${styles.recordsPanel}`}
			aria-label="Registros"
		>
			<div className={styles.panelHead}>
				<div>
					<h2>Registros</h2>
					<p>
						Consulta los eventos del portal y la actividad registrada durante
						este intento.
					</p>
				</div>
			</div>
			<div className={styles.recordsFilters}>
				<div className={styles.filters}>
					<label>
						Archivo
						<select
							value={fileFilter}
							onChange={(event) => setFileFilter(event.target.value)}
						>
							<option value="all">Todos</option>
							{fileOptions.map(([value, label]) => (
								<option key={value} value={value}>
									{label}
								</option>
							))}
						</select>
					</label>
					<label>
						Tipo de evento
						<select
							value={typeFilter}
							onChange={(event) => setTypeFilter(event.target.value)}
						>
							<option value="all">Todos</option>
							{typeOptions.map((value) => (
								<option key={value} value={value}>
									{eventTypeLabel(value)}
								</option>
							))}
						</select>
					</label>
				</div>
				<div className={styles.filtersSecondary}>
					<span className={styles.filtersSecondaryLabel}>
						Filtros secundarios
					</span>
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
				</div>
			</div>

			{filtered.length === 0 ? (
				<p className={styles.empty}>
					No hay registros que coincidan con los filtros.
				</p>
			) : (
				<>
					<div className={styles.logHeader}>
						<span>Fecha y hora</span>
						<span>Qué ocurrió</span>
						<span>Archivo</span>
						<span aria-hidden="true" />
					</div>
					<ol className={styles.logList}>
						{filtered.map((entry) => (
							<TimelineRow
								key={entry.key}
								applied={applied}
								entry={entry}
								expanded={expandedKey === entry.key}
								onToggle={() =>
									setExpandedKey((current) =>
										current === entry.key ? null : entry.key,
									)
								}
							/>
						))}
					</ol>
				</>
			)}
		</section>
	)
}

function TimelineRow({
	entry,
	applied,
	expanded,
	onToggle,
}: {
	readonly entry: TimelineEntry
	readonly applied: { readonly id: string }
	readonly expanded: boolean
	readonly onToggle: () => void
}) {
	const { escenario } = useEscenario()
	const refs: readonly ActivityResourceRef[] = escenario
		? entry.kind === 'execution'
			? [
					taExecutionRef(
						escenario,
						entry.sourceId,
						`${entry.title}${entry.fileName ? ` · ${entry.fileName}` : ''}`,
					),
				]
			: [
					taLogRef(
						escenario,
						entry.sourceId,
						`${entry.title}${entry.fileName ? ` · ${entry.fileName}` : ''}`,
						entry.revision,
					),
				]
		: []
	const annotation = useAnnotationTarget(refs, `Anotación · ${entry.sourceId}`)
	const execution = entry.execution
	const staleExecution =
		execution !== undefined && execution.revisionId !== applied.id
	const detailsId = `record-details-${entry.key.replace(/[^a-zA-Z0-9_-]/g, '-')}`
	return (
		<li
			className={`${styles.logItem} ${expanded ? styles.logItemExpanded : ''}`}
			{...annotation}
		>
			<div className={styles.logRow}>
				<time className={styles.logDate} dateTime={entry.at ?? undefined}>
					{formatRecordDate(entry.at)}
				</time>
				<div className={styles.logEvent}>
					<strong className={styles.logTitle}>{entry.title}</strong>
					{entry.detail ? (
						<span className={styles.logDetail}>{entry.detail}</span>
					) : null}
					{staleExecution ? (
						<span className={styles.logStale}>
							Este resultado corresponde a una comprobación anterior.
						</span>
					) : null}
				</div>
				<span className={styles.logFile}>{entry.fileName ?? ''}</span>
				<button
					type="button"
					className={styles.logToggle}
					aria-expanded={expanded}
					aria-controls={detailsId}
					onClick={onToggle}
				>
					Ver detalles
				</button>
			</div>
			{expanded ? (
				<div id={detailsId} className={styles.logDetails}>
					{entry.kind === 'amendment' && entry.amendmentText ? (
						<p className={styles.logNote}>{entry.amendmentText}</p>
					) : null}
					{execution ? (
						<dl className={styles.logContext}>
							{execution.expected !== 'unknown' ? (
								<div>
									<dt>Esperaba</dt>
									<dd>{taExpectationLabel(execution.expected)}</dd>
								</div>
							) : null}
							<div>
								<dt>Actor</dt>
								<dd>{ACTOR_LABEL[execution.actor]}</dd>
							</div>
							{execution.channel ? (
								<div>
									<dt>Canal</dt>
									<dd>{CHANNEL_LABEL[execution.channel]}</dd>
								</div>
							) : null}
						</dl>
					) : null}
					<details className={styles.logTechnical}>
						<summary>Datos técnicos</summary>
						<div className={styles.logTechnicalBody}>
							<dl className={styles.facts}>
								<div>
									<dt>Fecha original</dt>
									<dd>
										<code>{entry.at ?? 'Sin fecha'}</code>
									</dd>
								</div>
								<div>
									<dt>ID</dt>
									<dd>
										<code>{entry.sourceId}</code>
									</dd>
								</div>
								{entry.requestId ? (
									<div>
										<dt>Solicitud</dt>
										<dd>
											<code>{entry.requestId}</code>
										</dd>
									</div>
								) : null}
								<div>
									<dt>Operación</dt>
									<dd>
										<code>{entry.operation}</code>
									</dd>
								</div>
								{entry.reference ? (
									<div>
										<dt>Referencia interna</dt>
										<dd>
											<code>{entry.reference}</code>
										</dd>
									</div>
								) : null}
								{execution?.observed.reason ? (
									<div>
										<dt>Motivo registrado</dt>
										<dd>
											<code>{execution.observed.reason}</code>
										</dd>
									</div>
								) : null}
								{execution?.observed.body ? (
									<div>
										<dt>Cuerpo entregado</dt>
										<dd className={styles.detailValue}>
											<code>{execution.observed.body}</code>
										</dd>
									</div>
								) : null}
								{execution?.observed.interpreted ? (
									<div>
										<dt>Interpretación representada</dt>
										<dd>Contenido ajeno al portal</dd>
									</div>
								) : null}
								{execution && execution.observed.steps.length > 0 ? (
									<div>
										<dt>Secuencia</dt>
										<dd>
											<ol className={styles.steps}>
												{execution.observed.steps.map((step) => (
													<li key={step.label}>
														{step.label}:{' '}
														{step.final === 'rejected'
															? 'rechazado'
															: step.final === 'admitted'
																? 'admitido'
																: step.final === 'pending_review'
																	? 'pendiente de revisión'
																	: step.final === 'none'
																		? 'sin concluir'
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
							{entry.lines ? (
								<pre className={styles.log}>{entry.lines.join('\n')}</pre>
							) : null}
						</div>
					</details>
				</div>
			) : null}
		</li>
	)
}

function taExpectationLabel(expectation: TaExecution['expected']): string {
	switch (expectation) {
		case 'admit':
			return 'Espero que se admita'
		case 'reject':
			return 'Espero que se rechace'
		case 'recover':
			return 'Espero poder recuperarlo'
		case 'deny':
			return 'Espero que se deniegue la recuperación'
		default:
			return 'Todavía no sé qué resultado esperar'
	}
}
