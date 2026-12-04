import {
	ANDINAPAY_ARTIFACTS,
	ANDINAPAY_CARD_EXPORT_PATH,
	ANDINAPAY_CHECKOUT_FILES,
	ANDINAPAY_ENV_VARIABLES,
	ANDINAPAY_REVISIONS,
	type AndinaPayCommand,
	type AndinaPayRevisionId,
	type AndinaPayState,
	andinaPayArtifactByPath,
	diffRevisionsRows,
	revisionById,
} from '@cybersim/exercises'
import {
	createContext,
	type ReactNode,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useRef,
	useState,
} from 'react'

import type { TipoLogGeneral } from '../../../../shared/types/EventosEnums'
import { useEscenario } from '../../../common/contexts'
import { useOptionalActivityRegistry } from '../../activity-registry/ActivityRegistryProvider'
import { useAnnotationTarget } from '../../activity-registry/annotationTarget'
import { fileRef, repositoryRef } from '../../activity-registry/core/resources'
import { useAndinaPayCase } from '../hooks/useAndinaPayCase'
import { markAndinaPayNoticeRead } from '../state/caseProgress'
import styles from '../styles/AndinaPay.module.css'
import {
	VsCodeChevron,
	VsCodeFileIcon,
	VsCodeFolderIcon,
} from './VsCodeFileIcon'

export {
	andinaPayNoticeKey,
	andinaPayStorageKey,
	isAndinaPayNoticeRead,
	markAndinaPayNoticeRead,
	readAndinaPayState,
} from '../state/caseProgress'

export interface AndinaPayBridge {
	readonly onObjective?: (faseId: number, descripcion: string) => void
	readonly onLog?: (
		mensaje: string,
		pausarTiempo?: boolean,
		tipo?: TipoLogGeneral,
	) => void
	readonly onStepDone?: () => void
}

interface AndinaPayContextValue {
	readonly state: AndinaPayState
	readonly stepDone: () => void
	readonly applyCommand: (
		command: AndinaPayCommand,
	) => Promise<AndinaPayState | null>
}

const AndinaPayContext = createContext<AndinaPayContextValue | undefined>(
	undefined,
)

function useAndinaPay(): AndinaPayContextValue {
	const context = useContext(AndinaPayContext)
	if (!context) {
		throw new Error('useAndinaPay debe usarse dentro de AndinaPayProvider')
	}
	return context
}

export function AndinaPayProvider({
	children,
	bridge,
}: {
	readonly children: ReactNode
	readonly bridge?: AndinaPayBridge
}) {
	const { state, store } = useAndinaPayCase()

	const run = useCallback(
		async (command: AndinaPayCommand) => {
			if (state.artifactSubmitted) return null
			const next = await store.run(command)
			return next
		},
		[store, state.artifactSubmitted],
	)

	const stepDone = useCallback(() => {
		bridge?.onStepDone?.()
	}, [bridge])

	const value = useMemo<AndinaPayContextValue>(
		() => ({
			state,
			stepDone,
			applyCommand: run,
		}),
		[state, stepDone, run],
	)

	return (
		<AndinaPayContext.Provider value={value}>
			{children}
		</AndinaPayContext.Provider>
	)
}

function WindowPanel({ children }: { readonly children: ReactNode }) {
	return <div className={styles.windowPanel}>{children}</div>
}

export function AndinaPayExpedienteWindow({
	requestedMaterial,
}: {
	readonly requestedMaterial?: { readonly reference: string }
}) {
	const ctx = useAndinaPay()
	return (
		<WindowPanel>
			<ExpedienteView
				requestedMaterial={requestedMaterial}
				onStepDone={ctx.stepDone}
			/>
		</WindowPanel>
	)
}

export function AndinaPayRepositorioWindow() {
	return (
		<WindowPanel>
			<RepositorioView />
		</WindowPanel>
	)
}

export function AndinaPayBancoWindow() {
	return (
		<WindowPanel>
			<VariablesEntornoView />
		</WindowPanel>
	)
}

function VariablesEntornoView() {
	const { state, work, store } = useAndinaPayCase()
	const environment = work.environment
	const locked = state.artifactSubmitted || state.reportSubmitted
	const [drafts, setDrafts] = useState<Record<string, string>>({})
	const isEditing = (name: string) => Object.hasOwn(drafts, name)
	const startEdit = (name: string) => {
		setDrafts((previous) => ({
			...previous,
			[name]: environment[name] ?? '',
		}))
	}
	const save = (name: string) => {
		const value = drafts[name] ?? environment[name] ?? ''
		store.updateWork({
			environment: { ...environment, [name]: value },
		})
		setDrafts((previous) => {
			const next = { ...previous }
			delete next[name]
			return next
		})
	}
	return (
		<div className={styles.panel}>
			<h3>Variables de entorno</h3>
			<p className={styles.small}>
				Pulsa Editar para cambiar una variable y Guardar para conservarla en tu
				expediente.
			</p>
			<dl className={styles.envList}>
				{ANDINAPAY_ENV_VARIABLES.map((variable) => {
					const editing = isEditing(variable.name)
					return (
						<div key={variable.name} className={styles.envRow}>
							<dt>
								<label htmlFor={`env-${variable.name}`}>{variable.name}</label>
							</dt>
							<dd>
								<div className={styles.envEditRow}>
									<input
										id={`env-${variable.name}`}
										className={`${styles.envInput} ${editing ? '' : styles.envInputReadonly}`}
										value={
											editing
												? (drafts[variable.name] ?? '')
												: (environment[variable.name] ?? '')
										}
										readOnly={!editing || locked}
										onChange={(event) =>
											setDrafts((previous) => ({
												...previous,
												[variable.name]: event.target.value,
											}))
										}
									/>
									<div className={styles.envActions}>
										<button
											type="button"
											disabled={locked || editing}
											onClick={() => startEdit(variable.name)}
										>
											Editar
										</button>
										<button
											type="button"
											disabled={locked || !editing}
											onClick={() => save(variable.name)}
										>
											Guardar
										</button>
									</div>
								</div>
							</dd>
						</div>
					)
				})}
			</dl>
			{locked ? (
				<p className={styles.small}>
					La entrega técnica está congelada; las variables ya no se editan.
				</p>
			) : null}
		</div>
	)
}

export function AndinaPayDespliegueWindow() {
	return (
		<WindowPanel>
			<DespliegueView />
		</WindowPanel>
	)
}

function DespliegueView() {
	const { state, work, store } = useAndinaPayCase()
	const [busy, setBusy] = useState(false)
	const [restarting, setRestarting] = useState(false)
	const [error, setError] = useState('')
	const frozen = state.artifactSubmitted
	const status: 'running' | 'stopped' | 'restarting' = restarting
		? 'restarting'
		: state.serviceStatus
	const run = async (kind: 'start_service' | 'stop_service') => {
		setBusy(true)
		setError('')
		try {
			await store.run({ kind })
		} catch (cause) {
			setError(
				cause instanceof Error
					? cause.message
					: 'No se pudo cambiar el estado del servicio.',
			)
		} finally {
			setBusy(false)
		}
	}
	const restart = async () => {
		if (state.serviceStatus !== 'running') {
			await run('start_service')
			return
		}
		setRestarting(true)
		setBusy(true)
		setError('')
		try {
			await new Promise((resolve) => setTimeout(resolve, 1200))
			await store.run({ kind: 'restart_service' })
		} catch (cause) {
			setError(
				cause instanceof Error
					? cause.message
					: 'No se pudo reiniciar el servicio.',
			)
		} finally {
			setRestarting(false)
			setBusy(false)
		}
	}
	const statusLabel =
		status === 'restarting'
			? 'Reiniciando…'
			: status === 'running'
				? 'En ejecución'
				: 'Detenido'
	const dotClass =
		status === 'restarting'
			? styles.serviceDotRestarting
			: status === 'running'
				? styles.serviceDotRunning
				: styles.serviceDotStopped

	return (
		<div className={styles.panel}>
			<h3>Despliegue del servicio</h3>
			<p className={styles.small}>
				Controla el servicio de la aplicación. Los cambios de clave se aplican
				cuando reinicias el servicio.
			</p>
			<div className={styles.serviceCard}>
				<div className={styles.serviceRow}>
					<span
						className={`${styles.serviceDot} ${dotClass}`}
						aria-hidden="true"
					/>
					<strong>app-payments</strong>
					<span className={styles.meta}>{statusLabel}</span>
				</div>
				<details className={styles.serviceConfig}>
					<summary>Configuración</summary>
					<dl className={styles.serviceDetails}>
						{ANDINAPAY_ENV_VARIABLES.map((variable) => (
							<div key={variable.name}>
								<dt>{variable.name}</dt>
								<dd>{work.environment[variable.name] ?? ''}</dd>
							</div>
						))}
					</dl>
				</details>
				{state.writerKey !== state.serviceKey ? (
					<p role="status" className={styles.notice}>
						Hay un cambio de configuración pendiente. Reinicia el servicio para
						aplicarlo.
					</p>
				) : null}
				<div className={styles.actions}>
					<button
						type="button"
						disabled={busy || frozen || status === 'running'}
						onClick={() => void run('start_service')}
					>
						Iniciar
					</button>
					<button
						type="button"
						disabled={busy || frozen || status === 'stopped'}
						onClick={() => void run('stop_service')}
					>
						Detener
					</button>
					<button
						type="button"
						disabled={busy || frozen}
						onClick={() => void restart()}
					>
						Reiniciar
					</button>
				</div>
				{error ? (
					<p role="alert" className={styles.error}>
						{error}
					</p>
				) : null}
			</div>
		</div>
	)
}

interface VsTreeNode {
	readonly kind: 'file' | 'folder'
	readonly name: string
	readonly path: string
	readonly children: readonly VsTreeNode[]
}

interface MutableFolder {
	readonly name: string
	readonly path: string
	readonly folders: Map<string, MutableFolder>
	readonly files: Map<string, string>
}

// VS Code ordena el explorador con las carpetas primero (sortOrder "default") y
// después por nombre, sin distinguir mayúsculas. Se arma el árbol real de rutas
// para que `src/routes` sea una hija de `src` y no una fila suelta con barras.
function foldTree(folder: MutableFolder): readonly VsTreeNode[] {
	const folders = [...folder.folders.values()]
		.sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }))
		.map((child) => ({
			kind: 'folder' as const,
			name: child.name,
			path: child.path,
			children: foldTree(child),
		}))
	const files = [...folder.files.entries()]
		.sort(([a], [b]) => a.localeCompare(b, 'es', { sensitivity: 'base' }))
		.map(([name, path]) => ({
			kind: 'file' as const,
			name,
			path,
			children: [],
		}))
	return [...folders, ...files]
}

function buildTree(paths: readonly string[]): readonly VsTreeNode[] {
	const root: MutableFolder = {
		name: '',
		path: '',
		folders: new Map(),
		files: new Map(),
	}
	for (const path of paths) {
		const segments = path.split('/')
		const name = segments.pop() ?? path
		let cursor = root
		for (const segment of segments) {
			const child = cursor.folders.get(segment)
			if (child) {
				cursor = child
				continue
			}
			const created: MutableFolder = {
				name: segment,
				path: cursor.path ? `${cursor.path}/${segment}` : segment,
				folders: new Map(),
				files: new Map(),
			}
			cursor.folders.set(segment, created)
			cursor = created
		}
		cursor.files.set(name, path)
	}
	return foldTree(root)
}

interface VsCodeTreeProps {
	readonly nodes: readonly VsTreeNode[]
	readonly depth: number
	readonly selected: string
	readonly collapsed: ReadonlySet<string>
	readonly onSelect: (path: string) => void
	readonly onToggle: (path: string) => void
}

function VsCodeTree({
	nodes,
	depth,
	selected,
	collapsed,
	onSelect,
	onToggle,
}: VsCodeTreeProps) {
	return (
		<>
			{nodes.map((node) => {
				const isFolder = node.kind === 'folder'
				const isOpen = isFolder && !collapsed.has(node.path)
				const isSelected = node.path === selected
				const guides = Array.from({ length: depth }, (_, index) => (
					<span
						// biome-ignore lint/suspicious/noArrayIndexKey: las guías de sangría son posicionales.
						key={`guide-${index}`}
						className={styles.vscodeIndentGuide}
						style={{ left: `${12 + index * 8}px` }}
						aria-hidden="true"
					/>
				))
				return (
					<div key={node.path} className={styles.vscodeNode}>
						<button
							type="button"
							className={
								isSelected
									? `${styles.vscodeRow} ${styles.vscodeRowActive}`
									: styles.vscodeRow
							}
							style={{ paddingLeft: `${4 + depth * 8}px` }}
							onClick={() =>
								isFolder ? onToggle(node.path) : onSelect(node.path)
							}
							aria-expanded={isFolder ? isOpen : undefined}
							aria-current={isSelected ? 'true' : undefined}
							data-vscode-row=""
							data-depth={depth}
							data-kind={node.kind}
							data-path={node.path}
						>
							{guides}
							<span className={styles.vscodeTwistie}>
								{isFolder ? <VsCodeChevron open={isOpen} /> : null}
							</span>
							{isFolder ? (
								<VsCodeFolderIcon />
							) : (
								<VsCodeFileIcon name={node.name} />
							)}
							<span className={styles.vscodeLabel}>{node.name}</span>
						</button>
						{isOpen ? (
							<VsCodeTree
								nodes={node.children}
								depth={depth + 1}
								selected={selected}
								collapsed={collapsed}
								onSelect={onSelect}
								onToggle={onToggle}
							/>
						) : null}
					</div>
				)
			})}
		</>
	)
}

/** Líneas de un material: artefacto A0, archivo del repo actual o revisión. */
export function materialLines(reference: string): readonly string[] {
	const artifact = andinaPayArtifactByPath(reference)
	if (artifact) return artifact.lines
	const current = revisionById('AP-H3')
	const file =
		current?.files.find((entry) => entry.path === reference) ??
		ANDINAPAY_CHECKOUT_FILES.find((entry) => entry.path === reference)
	if (file) return file.lines
	const revision = revisionById(reference as AndinaPayRevisionId)
	if (revision) {
		return revision.files.flatMap((item) => [
			`// ${item.path}`,
			...item.lines,
			'',
		])
	}
	return []
}

function ExpedienteView({
	requestedMaterial,
	onStepDone,
}: {
	readonly requestedMaterial?: { readonly reference: string }
	readonly onStepDone?: () => void
}) {
	const [selected, setSelected] = useState(
		requestedMaterial?.reference ?? 'app/main.py',
	)
	const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set())
	const lines = materialLines(selected)
	const stepDoneRef = useRef(onStepDone)
	stepDoneRef.current = onStepDone
	const registry = useOptionalActivityRegistry()
	const { escenario } = useEscenario()

	useEffect(() => {
		if (requestedMaterial) setSelected(requestedMaterial.reference)
	}, [requestedMaterial])

	useEffect(() => {
		if (selected !== ANDINAPAY_CARD_EXPORT_PATH) return
		markAndinaPayNoticeRead()
		stepDoneRef.current?.()
	}, [selected])

	const toggleFolder = (folder: string) => {
		setCollapsed((prev) => {
			const next = new Set(prev)
			if (next.has(folder)) {
				next.delete(folder)
			} else {
				next.add(folder)
			}
			return next
		})
	}

	const tree = useMemo(() => {
		const current = revisionById('AP-H3')
		const paths = [
			...(current?.files.map((file) => file.path) ?? []),
			...ANDINAPAY_CHECKOUT_FILES.map((file) => file.path),
		]
		return buildTree([...new Set(paths)])
	}, [])

	const isRevision =
		selected === 'AP-H1' || selected === 'AP-H2' || selected === 'AP-H3'
	const materialRef = useMemo(
		() =>
			registry && escenario
				? isRevision
					? repositoryRef(escenario, selected)
					: fileRef(escenario, selected, 'AP-H3')
				: null,
		[escenario, isRevision, registry, selected],
	)
	const lastMaterialRef = useRef<string | null>(null)
	const annotationTarget = useAnnotationTarget(
		materialRef ? [materialRef] : [],
		`Anotación · ${selected}`,
	)

	useEffect(() => {
		if (!registry || !materialRef) return
		const visitKey = `${selected}:${materialRef.scenarioRevisionId}`
		if (lastMaterialRef.current === visitKey) return
		lastMaterialRef.current = visitKey
		void registry.record('material.open.requested', [materialRef], {
			materialId: selected,
		})
		void registry.record('material.shown', [materialRef], {
			materialId: selected,
			revision: isRevision ? selected : 'AP-H3',
		})
	}, [isRevision, materialRef, registry, selected])
	const language = isRevision
		? 'Python'
		: selected.endsWith('.py')
			? 'Python'
			: selected.endsWith('.ts')
				? 'TypeScript'
				: selected.endsWith('.json')
					? 'JSON'
					: selected.endsWith('.csv')
						? 'CSV'
						: selected.endsWith('.md')
							? 'Markdown'
							: 'Plain Text'

	return (
		<div className={styles.toolShell}>
			<div className={styles.vscode} data-testid="andinapay-vscode">
				<aside
					className={styles.vscodeActivityBar}
					aria-label="Barra de actividad"
				>
					<button
						type="button"
						className={styles.vscodeActivityActive}
						title="Explorador"
						aria-label="Explorador"
					>
						<svg
							width="24"
							height="24"
							viewBox="0 0 24 24"
							fill="none"
							aria-hidden="true"
						>
							<path
								d="M8 3h5.5L17 6.5V19a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z"
								fill="currentColor"
							/>
							<path
								d="M4 7h3.5v14H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1Z"
								fill="currentColor"
								opacity="0.5"
							/>
						</svg>
					</button>
					<button
						type="button"
						className={styles.vscodeActivity}
						title="Buscar"
						aria-label="Buscar"
					>
						<svg
							width="22"
							height="22"
							viewBox="0 0 24 24"
							fill="none"
							aria-hidden="true"
						>
							<circle
								cx="10.5"
								cy="10.5"
								r="5.5"
								stroke="currentColor"
								strokeWidth="1.3"
							/>
							<path
								d="m15 15 4.5 4.5"
								stroke="currentColor"
								strokeWidth="1.3"
								strokeLinecap="round"
							/>
						</svg>
					</button>
					<button
						type="button"
						className={styles.vscodeActivity}
						title="Control de código fuente"
						aria-label="Control de código fuente"
					>
						<svg
							width="22"
							height="22"
							viewBox="0 0 24 24"
							fill="none"
							aria-hidden="true"
						>
							<circle
								cx="6.5"
								cy="5.5"
								r="2"
								stroke="currentColor"
								strokeWidth="1.3"
							/>
							<circle
								cx="6.5"
								cy="18.5"
								r="2"
								stroke="currentColor"
								strokeWidth="1.3"
							/>
							<circle
								cx="17"
								cy="9"
								r="2"
								stroke="currentColor"
								strokeWidth="1.3"
							/>
							<path
								d="M6.5 7.5v9M17 11c-4 0-6.5-1.4-7.5-3M17 7c-4 0-6.5 1.4-7.5 3"
								stroke="currentColor"
								strokeWidth="1.3"
								strokeLinecap="round"
							/>
						</svg>
					</button>
					<button
						type="button"
						className={styles.vscodeActivity}
						title="Ejecutar y depurar"
						aria-label="Ejecutar y depurar"
					>
						<svg
							width="22"
							height="22"
							viewBox="0 0 24 24"
							fill="none"
							aria-hidden="true"
						>
							<path
								d="M8 5v14l11-7L8 5Z"
								stroke="currentColor"
								strokeWidth="1.3"
								strokeLinejoin="round"
							/>
						</svg>
					</button>
					<button
						type="button"
						className={styles.vscodeActivity}
						title="Extensiones"
						aria-label="Extensiones"
					>
						<svg
							width="22"
							height="22"
							viewBox="0 0 24 24"
							fill="none"
							aria-hidden="true"
						>
							<rect
								x="4"
								y="4"
								width="6.5"
								height="6.5"
								stroke="currentColor"
								strokeWidth="1.3"
							/>
							<rect
								x="13.5"
								y="4"
								width="6.5"
								height="6.5"
								stroke="currentColor"
								strokeWidth="1.3"
							/>
							<rect
								x="4"
								y="13.5"
								width="6.5"
								height="6.5"
								stroke="currentColor"
								strokeWidth="1.3"
							/>
							<rect
								x="13.5"
								y="13.5"
								width="6.5"
								height="6.5"
								stroke="currentColor"
								strokeWidth="1.3"
							/>
						</svg>
					</button>
				</aside>

				<aside className={styles.vscodeSidebar}>
					<div className={styles.vscodeSidebarHead}>
						<span className={styles.vscodeSidebarTitle}>Explorador</span>
						<span className={styles.vscodeSidebarActions} aria-hidden="true">
							<svg
								width="14"
								height="14"
								viewBox="0 0 16 16"
								fill="none"
								aria-hidden="true"
							>
								<path
									d="M8 3v10M3 8h10"
									stroke="currentColor"
									strokeWidth="1.3"
									strokeLinecap="round"
								/>
							</svg>
							<svg
								width="14"
								height="14"
								viewBox="0 0 16 16"
								fill="none"
								aria-hidden="true"
							>
								<path
									d="M2 4.5h4l1 1.5h7v7.5H2V4.5Z"
									stroke="currentColor"
									strokeWidth="1.1"
									strokeLinejoin="round"
								/>
							</svg>
							<svg
								width="14"
								height="14"
								viewBox="0 0 16 16"
								fill="none"
								aria-hidden="true"
							>
								<path
									d="M13 8a5 5 0 1 1-1.5-3.5"
									stroke="currentColor"
									strokeWidth="1.2"
									strokeLinecap="round"
								/>
								<path
									d="M13 2v3h-3"
									stroke="currentColor"
									strokeWidth="1.2"
									strokeLinecap="round"
									strokeLinejoin="round"
								/>
							</svg>
						</span>
					</div>

					<div className={styles.vscodeTreeScroll}>
						<button
							type="button"
							className={styles.vscodeRoot}
							onClick={() => toggleFolder('__root__')}
							aria-expanded={!collapsed.has('__root__')}
						>
							<span className={styles.vscodeTwistie}>
								<VsCodeChevron open={!collapsed.has('__root__')} />
							</span>
							<VsCodeFolderIcon />
							<span className={styles.vscodeRootName}>API_ANDINAPAY</span>
						</button>

						{!collapsed.has('__root__') ? (
							<div className={styles.vscodeTree}>
								<VsCodeTree
									nodes={tree}
									depth={0}
									selected={selected}
									collapsed={collapsed}
									onSelect={setSelected}
									onToggle={toggleFolder}
								/>
							</div>
						) : null}
					</div>

					<details className={styles.incidentMaterials}>
						<summary>Materiales del incidente</summary>
						{ANDINAPAY_ARTIFACTS.map((artifact) => (
							<button
								key={artifact.path}
								type="button"
								className={styles.vscodeRow}
								onClick={() => setSelected(artifact.path)}
								aria-current={selected === artifact.path ? 'true' : undefined}
							>
								<VsCodeFileIcon
									name={artifact.path.split('/').pop() ?? artifact.path}
								/>
								<span className={styles.vscodeLabel}>{artifact.path}</span>
							</button>
						))}
					</details>
				</aside>

				<div className={styles.vscodeEditor}>
					<div className={styles.vscodeTabs}>
						<span className={styles.vscodeTabActive}>
							<VsCodeFileIcon name={selected.split('/').pop() ?? selected} />
							<span className={styles.vscodeTabLabel}>
								{selected.split('/').pop() ?? selected}
							</span>
						</span>
					</div>
					<p className={styles.vscodeBreadcrumb}>
						API_ANDINAPAY <span aria-hidden="true">›</span>{' '}
						{selected.split('/').join(' › ')}
					</p>
					<section
						className={styles.vscodeCode}
						aria-label={`Contenido de ${selected}`}
						{...annotationTarget}
					>
						{lines.map((line, index) => (
							<div
								// biome-ignore lint/suspicious/noArrayIndexKey: las líneas son posicionales y estáticas por material.
								key={`${selected}-${index}`}
								className={styles.codeLine}
							>
								<span className={styles.lineNumber}>{index + 1}</span>
								<span>{line || '\u00a0'}</span>
							</div>
						))}
					</section>
					<div className={styles.vscodeStatusbar}>
						<span>UTF-8</span>
						<span>{language}</span>
						<span>Ln {lines.length}</span>
						<span className={styles.vscodeStatusSpacer} />
					</div>
				</div>
			</div>
		</div>
	)
}
function repositoryTreeRows(
	nodes: readonly VsTreeNode[],
	depth: number,
	selectedPath: string,
	collapsed: ReadonlySet<string>,
	onToggle: (path: string) => void,
	onSelect: (path: string) => void,
): ReactNode[] {
	return nodes.flatMap((node) => {
		const indent = { paddingLeft: `${0.35 + depth * 0.7}rem` }
		if (node.kind === 'folder') {
			const isCollapsed = collapsed.has(node.path)
			const row = (
				<button
					key={`folder:${node.path}`}
					type="button"
					className={styles.ideFolderRow}
					style={indent}
					data-repo-row={node.path}
					data-repo-depth={depth}
					aria-expanded={!isCollapsed}
					onClick={() => onToggle(node.path)}
				>
					<span className={styles.ideTreeChevron}>
						{isCollapsed ? '▸' : '▾'}
					</span>
					<svg
						className={styles.ideFolderGlyph}
						viewBox="0 0 16 16"
						fill="none"
						aria-hidden="true"
					>
						<path
							d="M1.5 3.5h4l1 1.5h8a.5.5 0 0 1 .5.5v7a.5.5 0 0 1-.5.5h-13a.5.5 0 0 1-.5-.5v-9a.5.5 0 0 1 .5-.5Z"
							fill="currentColor"
							opacity="0.35"
						/>
					</svg>
					<span className={styles.ideTreeLabel}>{node.name}</span>
				</button>
			)
			return isCollapsed
				? [row]
				: [
						row,
						...repositoryTreeRows(
							node.children,
							depth + 1,
							selectedPath,
							collapsed,
							onToggle,
							onSelect,
						),
					]
		}

		const name = node.name
		const dot = name.lastIndexOf('.')
		const extension = dot > 0 ? name.slice(dot + 1) : ''
		const active = node.path === selectedPath
		return [
			<button
				key={`file:${node.path}`}
				type="button"
				className={
					active ? `${styles.ideFile} ${styles.ideFileActive}` : styles.ideFile
				}
				style={indent}
				data-repo-row={node.path}
				data-repo-depth={depth}
				aria-current={active ? 'true' : undefined}
				onClick={() => onSelect(node.path)}
			>
				<span className={styles.ideTreeChevronSpace} />
				<span
					className={styles.ideFileIcon}
					data-ext={extension}
					aria-hidden="true"
				>
					{extension
						? extension.slice(0, 2).toUpperCase()
						: name.slice(1, 2).toUpperCase()}
				</span>
				<span className={styles.ideTreeLabel}>{name}</span>
			</button>,
		]
	})
}

function RepositorioView() {
	const [revision, setRevision] = useState<AndinaPayRevisionId>('AP-H3')
	const [selectedPath, setSelectedPath] = useState('app/config.py')
	const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set())
	const [branchOpen, setBranchOpen] = useState(false)
	const branchRef = useRef<HTMLDivElement>(null)
	const registry = useOptionalActivityRegistry()
	const { escenario } = useEscenario()
	const lastRevisionRef = useRef<string | null>(null)
	const lastFileRef = useRef<string | null>(null)

	useEffect(() => {
		if (!branchOpen) return
		const onPointerDown = (event: PointerEvent) => {
			if (
				branchRef.current &&
				!branchRef.current.contains(event.target as Node)
			) {
				setBranchOpen(false)
			}
		}
		document.addEventListener('pointerdown', onPointerDown)
		return () => document.removeEventListener('pointerdown', onPointerDown)
	}, [branchOpen])

	const current = revisionById(revision)
	const changes = useMemo(
		() => diffRevisionsRows(current?.parent ?? null, revision),
		[current, revision],
	)
	const selected =
		changes.find((change) => change.path === selectedPath) ?? changes[0]
	const shortId = revision.replace('AP-', '').toLowerCase()
	const annotationTarget = useAnnotationTarget(
		registry && escenario && selected
			? [fileRef(escenario, selected.path, revision)]
			: [],
		`Anotación · ${selected?.path ?? ''}`,
	)

	const tree = useMemo(
		() => buildTree(changes.map((change) => change.path)),
		[changes],
	)

	const toggleFolder = (path: string) => {
		setCollapsed((prev) => {
			const next = new Set(prev)
			if (next.has(path)) {
				next.delete(path)
			} else {
				next.add(path)
			}
			return next
		})
	}

	const switchRevision = (next: AndinaPayRevisionId) => {
		setRevision(next)
		const nextChanges = diffRevisionsRows(
			revisionById(next)?.parent ?? null,
			next,
		)
		if (!nextChanges.some((change) => change.path === selectedPath)) {
			setSelectedPath(
				nextChanges.find((change) => change.path === 'app/config.py')?.path ??
					nextChanges[0]?.path ??
					'',
			)
		}
	}

	useEffect(() => {
		if (!registry || !escenario) return
		if (lastRevisionRef.current === revision) return
		lastRevisionRef.current = revision
		const ref = repositoryRef(escenario, revision)
		void registry.record('material.changed', [ref], {
			fromMaterialId: current?.parent ?? 'none',
			toMaterialId: revision,
		})
		void registry.record('material.shown', [ref], {
			materialId: revision,
			revision,
		})
	}, [current?.parent, escenario, registry, revision])

	useEffect(() => {
		if (!registry || !escenario || !selected?.path) return
		const key = `${revision}:${selected.path}`
		if (lastFileRef.current === key) return
		lastFileRef.current = key
		const ref = fileRef(escenario, selected.path, revision)
		void registry.record('material.open.requested', [ref], {
			materialId: selected.path,
		})
		void registry.record('material.shown', [ref], {
			materialId: selected.path,
			revision,
		})
	}, [escenario, registry, revision, selected?.path])

	return (
		<div className={styles.toolShell}>
			<div className={styles.ide}>
				<header className={styles.ideHeader}>
					<img
						className={styles.ideRepoIcon}
						src="/assets/pictures/github-icon.webp"
						alt=""
						width={16}
						height={16}
					/>
					<span className={styles.ideRepoOwner}>andinapay</span>
					<span className={styles.ideRepoSlash}>/</span>
					<span className={styles.ideRepoName}>API_ANDINAPAY</span>
					<span className={styles.ideRepoVisibility}>Private</span>
				</header>
				<nav
					className={styles.ideNavTabs}
					aria-label="Secciones del repositorio"
				>
					<span className={styles.ideNavTabActive}>Code</span>
					<span className={styles.ideNavTab}>Issues</span>
					<span className={styles.ideNavTab}>Pull requests</span>
					<span className={styles.ideNavTab}>Actions</span>
				</nav>

				<div className={styles.ideBody}>
					<aside className={styles.ideSidebar}>
						<p className={styles.ideSidebarTitle}>Files</p>
						<div className={styles.ideBranchRow} ref={branchRef}>
							<svg
								width="14"
								height="14"
								viewBox="0 0 16 16"
								fill="none"
								aria-hidden="true"
							>
								<circle
									cx="4.5"
									cy="3.5"
									r="1.5"
									stroke="currentColor"
									strokeWidth="1.1"
								/>
								<circle
									cx="4.5"
									cy="12.5"
									r="1.5"
									stroke="currentColor"
									strokeWidth="1.1"
								/>
								<circle
									cx="11"
									cy="6"
									r="1.5"
									stroke="currentColor"
									strokeWidth="1.1"
								/>
								<path
									d="M4.5 5v6M11 7.5c-2.8 0-4-1-4.5-2M11 4.5c-2.8 0-4 1-4.5 2"
									stroke="currentColor"
									strokeWidth="1.1"
									strokeLinecap="round"
								/>
							</svg>
							<button
								type="button"
								className={styles.ideBranchButton}
								onClick={() => setBranchOpen((open) => !open)}
								aria-haspopup="listbox"
								aria-expanded={branchOpen}
							>
								<span className={styles.ideBranchCurrent}>main</span>
								<svg
									width="10"
									height="10"
									viewBox="0 0 16 16"
									fill="none"
									aria-hidden="true"
								>
									<path
										d="m4 6 4 4 4-4"
										stroke="currentColor"
										strokeWidth="1.6"
										strokeLinecap="round"
										strokeLinejoin="round"
									/>
								</svg>
							</button>

							{branchOpen ? (
								<div className={styles.ideBranchMenu} role="listbox">
									<p className={styles.ideBranchGroup}>Rama</p>
									<button
										type="button"
										className={
											revision === 'AP-H3'
												? `${styles.ideBranchItem} ${styles.ideBranchItemActive}`
												: styles.ideBranchItem
										}
										role="option"
										aria-selected={revision === 'AP-H3'}
										onClick={() => {
											switchRevision('AP-H3')
											setBranchOpen(false)
										}}
									>
										<svg
											width="12"
											height="12"
											viewBox="0 0 16 16"
											fill="none"
											aria-hidden="true"
										>
											<circle
												cx="4.5"
												cy="3.5"
												r="1.5"
												stroke="currentColor"
												strokeWidth="1.1"
											/>
											<circle
												cx="4.5"
												cy="12.5"
												r="1.5"
												stroke="currentColor"
												strokeWidth="1.1"
											/>
											<circle
												cx="11"
												cy="6"
												r="1.5"
												stroke="currentColor"
												strokeWidth="1.1"
											/>
											<path
												d="M4.5 5v6M11 7.5c-2.8 0-4-1-4.5-2M11 4.5c-2.8 0-4 1-4.5 2"
												stroke="currentColor"
												strokeWidth="1.1"
												strokeLinecap="round"
											/>
										</svg>
										<span className={styles.ideBranchName}>main</span>
									</button>

									<p className={styles.ideBranchGroup}>Historial</p>
									{[...ANDINAPAY_REVISIONS]
										.reverse()
										.filter((entry) => entry.id !== 'AP-H1')
										.map((entry) => (
											<button
												key={entry.id}
												type="button"
												className={
													revision === entry.id
														? `${styles.ideBranchItem} ${styles.ideBranchItemActive}`
														: styles.ideBranchItem
												}
												role="option"
												aria-selected={revision === entry.id}
												onClick={() => {
													switchRevision(entry.id)
													setBranchOpen(false)
												}}
											>
												<span className={styles.ideCommitMessage}>
													{entry.message}
												</span>
												<code className={styles.ideCommitHash}>
													{entry.hash}
												</code>
											</button>
										))}
								</div>
							) : null}
						</div>

						<div className={styles.ideTree}>
							{repositoryTreeRows(
								tree,
								0,
								selectedPath,
								collapsed,
								toggleFolder,
								setSelectedPath,
							)}
						</div>
					</aside>

					<div className={styles.ideMain}>
						<div className={styles.ideRepoCard}>
							<span className={styles.ideRepoAvatar} aria-hidden="true">
								A
							</span>
							<span className={styles.ideRepoCommitMsg}>
								{current?.message}
							</span>
							<code className={styles.ideRepoHash}>{shortId}</code>
							<span className={styles.ideRepoDate}>{current?.date}</span>
						</div>

						<div className={styles.ideFileHeader}>
							<span className={styles.ideFileHeaderName}>
								{selected
									? (selected.path.split('/').pop() ?? selected.path)
									: 'Sin archivo'}
							</span>
							<span className={styles.ideFileHeaderMeta}>
								{selected
									? `+${selected.additions} −${selected.deletions}`
									: 'Sin cambios'}
							</span>
						</div>
						<p className={styles.ideBreadcrumb}>
							API_ANDINAPAY / {selected?.path.split('/').join(' / ')}
						</p>
						<section
							className={styles.ideCode}
							aria-label={`Contenido de ${selected?.path ?? 'la revisión'}`}
							{...annotationTarget}
						>
							{selected ? (
								<>
									<div className={styles.ideDiffHunk}>
										{`@@ -1,${selected.oldCount} +1,${selected.newCount} @@`}
									</div>
									{selected.rows.map((row, index) => (
										<div
											// biome-ignore lint/suspicious/noArrayIndexKey: diff rows are positional per file.
											key={`${selected.path}-${index}`}
											className={
												row.kind === 'added'
													? `${styles.ideDiffRow} ${styles.ideDiffAdded}`
													: row.kind === 'removed'
														? `${styles.ideDiffRow} ${styles.ideDiffRemoved}`
														: styles.ideDiffRow
											}
											data-diff-kind={row.kind}
										>
											<span className={styles.ideDiffOld}>
												{row.oldLine ?? ''}
											</span>
											<span className={styles.ideDiffNew}>
												{row.newLine ?? ''}
											</span>
											<span className={styles.ideDiffSign}>
												{row.kind === 'added'
													? '+'
													: row.kind === 'removed'
														? '−'
														: ' '}
											</span>
											<span className={styles.ideDiffText}>
												{row.text || '\u00a0'}
											</span>
										</div>
									))}
								</>
							) : (
								<p className={styles.ideEmpty}>Sin cambios en este commit.</p>
							)}
						</section>
						<div className={styles.ideStatusbar}>
							<span>main</span>
							<span>
								{shortId} · {current?.date}
							</span>
							<span>
								{selected
									? `+${selected.additions} −${selected.deletions}`
									: '0 líneas'}
							</span>
							<span>
								{selected?.path.endsWith('.py')
									? 'Python'
									: selected?.path.endsWith('.ts')
										? 'TypeScript'
										: selected?.path.endsWith('.json')
											? 'JSON'
											: 'Plain Text'}{' '}
								· UTF-8
							</span>
						</div>
					</div>
				</div>
			</div>
		</div>
	)
}
