import {
	ANDINAPAY_CARD_EXPORT_PATH,
	ANDINAPAY_CHECKOUT_FILES,
	ANDINAPAY_ENV_VARIABLES,
	ANDINAPAY_REVISIONS,
	type AndinaPayCommand,
	type AndinaPayRevisionId,
	type AndinaPayState,
	andinaPayArtifactByPath,
	andinaPayServiceEnvironmentMatches,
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
import { CaseVsCodeShell } from '../../case-workbench/components/CaseVsCodeShell'
import { useAndinaPayCase } from '../hooks/useAndinaPayCase'
import { markAndinaPayNoticeRead } from '../state/caseProgress'
import styles from '../styles/AndinaPay.module.css'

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
			if (state.reportSubmitted) return null
			const next = await store.run(command)
			return next
		},
		[store, state.reportSubmitted],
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

interface VariableFeedback {
	readonly kind: 'success' | 'error'
	readonly text: string
}

function VariablesEntornoView() {
	const { state, work, store } = useAndinaPayCase()
	const environment = work.environment
	const locked = state.reportSubmitted
	const [drafts, setDrafts] = useState<Record<string, string>>({})
	const [feedback, setFeedback] = useState<Record<string, VariableFeedback>>({})
	const [busy, setBusy] = useState(false)
	const isEditing = (name: string) => Object.hasOwn(drafts, name)
	const clearFeedback = (name: string) =>
		setFeedback((previous) => {
			if (!Object.hasOwn(previous, name)) return previous
			const copy = { ...previous }
			delete copy[name]
			return copy
		})
	const startEdit = (name: string) => {
		clearFeedback(name)
		setDrafts((previous) => ({
			...previous,
			[name]: environment[name] ?? '',
		}))
	}
	const save = async (name: string) => {
		const previousValue = environment[name] ?? ''
		const nextValue = drafts[name] ?? previousValue
		const next = {
			...environment,
			[name]: nextValue,
		}
		setBusy(true)
		clearFeedback(name)
		try {
			await store.run({ kind: 'save_environment', environment: next })
			store.updateWork({ environment: next })
			setDrafts((previous) => {
				const copy = { ...previous }
				delete copy[name]
				return copy
			})
			if (nextValue !== previousValue) {
				setFeedback((previous) => ({
					...previous,
					[name]: {
						kind: 'success',
						text: `Guardaste el nuevo valor de ${name}.`,
					},
				}))
			}
		} catch {
			setFeedback((previous) => ({
				...previous,
				[name]: {
					kind: 'error',
					text: `No se pudo guardar ${name}. Inténtalo de nuevo.`,
				},
			}))
		} finally {
			setBusy(false)
		}
	}
	return (
		<div className={styles.panel}>
			<h3>Variables de entorno</h3>
			<p className={styles.small}>
				Pulsa Editar para cambiar una variable y Guardar para conservarla en tu
				expediente. Esta pantalla guarda configuración; el estado de lo que el
				servicio usa en ejecución se consulta en Despliegue y en Comprobación.
			</p>
			<dl className={styles.envList}>
				{ANDINAPAY_ENV_VARIABLES.map((variable) => {
					const editing = isEditing(variable.name)
					const rowFeedback = feedback[variable.name]
					const feedbackId = `env-feedback-${variable.name}`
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
										aria-describedby={rowFeedback ? feedbackId : undefined}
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
											disabled={locked || editing || busy}
											onClick={() => startEdit(variable.name)}
										>
											Editar
										</button>
										<button
											type="button"
											disabled={locked || !editing || busy}
											onClick={() => void save(variable.name)}
										>
											Guardar
										</button>
									</div>
								</div>
								{rowFeedback ? (
									<p
										id={feedbackId}
										role={rowFeedback.kind === 'error' ? 'alert' : 'status'}
										className={`${styles.envFeedback} ${
											rowFeedback.kind === 'error'
												? styles.envFeedbackError
												: styles.envFeedbackSuccess
										}`}
									>
										{rowFeedback.text}
									</p>
								) : null}
							</dd>
						</div>
					)
				})}
			</dl>
			{locked ? (
				<p className={styles.small}>
					El trabajo ya fue presentado; la copia confirmada conserva estas
					variables y ya no se editan.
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
	const { state, store } = useAndinaPayCase()
	const [busy, setBusy] = useState(false)
	const [restarting, setRestarting] = useState(false)
	const [error, setError] = useState('')
	const [operationNotice, setOperationNotice] = useState<string | null>(null)
	const frozen = state.reportSubmitted
	const environmentMatches = andinaPayServiceEnvironmentMatches(state)
	const status: 'running' | 'stopped' | 'restarting' = restarting
		? 'restarting'
		: state.serviceStatus
	useEffect(() => {
		if (state.serviceStatus !== 'running' || environmentMatches === false) {
			setOperationNotice(null)
		}
	}, [state.serviceStatus, environmentMatches])
	const stop = async () => {
		setBusy(true)
		setError('')
		setOperationNotice(null)
		try {
			await store.run({ kind: 'stop_service' })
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
	const start = async () => {
		setBusy(true)
		setError('')
		setOperationNotice(null)
		try {
			await store.run({ kind: 'start_service' })
			setOperationNotice(
				environmentMatches === false
					? 'El servicio ya usa los valores que guardaste.'
					: 'El servicio está en ejecución.',
			)
		} catch {
			setError('No se pudo iniciar el servicio.')
		} finally {
			setBusy(false)
		}
	}
	const restart = async () => {
		if (state.serviceStatus !== 'running') {
			setBusy(true)
			setError('')
			setOperationNotice(null)
			try {
				await store.run({ kind: 'start_service' })
				setOperationNotice(
					environmentMatches === false
						? 'El servicio ya usa los valores que guardaste.'
						: 'El servicio volvió a estar en ejecución.',
				)
			} catch {
				setError('No se pudo reiniciar el servicio.')
			} finally {
				setBusy(false)
			}
			return
		}
		setRestarting(true)
		setBusy(true)
		setError('')
		setOperationNotice(null)
		try {
			await new Promise((resolve) => setTimeout(resolve, 1200))
			await store.run({ kind: 'restart_service' })
			setOperationNotice(
				environmentMatches === false
					? 'El servicio ya usa los valores que guardaste.'
					: 'El servicio volvió a estar en ejecución.',
			)
		} catch {
			setError('No se pudo reiniciar el servicio.')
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
				Controla el servicio de la aplicación. Reiniciar vuelve a cargar en el
				servicio la configuración guardada en Variables de entorno.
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
				{state.serviceEnvironment && (
					<details className={styles.serviceConfig}>
						<summary>
							{status === 'stopped'
								? 'Últimos valores que usó el servicio'
								: 'Variables que usa el servicio'}
						</summary>
						<dl className={styles.serviceDetails}>
							{ANDINAPAY_ENV_VARIABLES.map((variable) => (
								<div key={variable.name}>
									<dt>{variable.name}</dt>
									<dd>{state.serviceEnvironment?.[variable.name] ?? ''}</dd>
								</div>
							))}
						</dl>
					</details>
				)}
				{status === 'running' && environmentMatches === false ? (
					<p role="status" className={styles.notice}>
						El servicio todavía no usa todos los valores que guardaste.
					</p>
				) : null}
				{status === 'running' && environmentMatches === undefined ? (
					<p role="status" className={styles.notice}>
						Todavía no se sabe qué valores está usando el servicio.
					</p>
				) : null}
				{operationNotice ? (
					<p role="status" className={styles.notice}>
						{operationNotice}
					</p>
				) : null}
				<div className={styles.actions}>
					<button
						type="button"
						disabled={busy || frozen || status === 'running'}
						onClick={() => void start()}
					>
						Iniciar
					</button>
					<button
						type="button"
						disabled={busy || frozen || status === 'stopped'}
						onClick={() => void stop()}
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

	const paths = useMemo(() => {
		const current = revisionById('AP-H3')
		return [
			...new Set([
				...(current?.files.map((file) => file.path) ?? []),
				...ANDINAPAY_CHECKOUT_FILES.map((file) => file.path),
			]),
		]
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
		<CaseVsCodeShell
			rootName="API_ANDINAPAY"
			files={paths}
			selected={selected}
			onSelect={setSelected}
			lineCount={lines.length}
			language={language}
			dataTestId="andinapay-vscode"
			editorAnnotationTarget={annotationTarget}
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
		</CaseVsCodeShell>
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
