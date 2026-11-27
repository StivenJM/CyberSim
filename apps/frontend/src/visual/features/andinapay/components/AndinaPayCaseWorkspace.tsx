import {
	ANDINAPAY_ARTIFACTS,
	ANDINAPAY_CHECKOUT_FILES,
	ANDINAPAY_ENVELOPES,
	ANDINAPAY_KEYS,
	ANDINAPAY_REVISIONS,
	type AndinaPayCommand,
	type AndinaPayKeyId,
	type AndinaPayRevisionId,
	type AndinaPayState,
	applyAndinaPay,
	createAndinaPayState,
	decryptEnvelope,
	diffRevisionsRows,
	revisionById,
	verifyAndinaPay,
} from '@cybersim/exercises'
import type { ActivityResourceRef } from '@cybersim/scenario-contract'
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
import {
	fileRef,
	generalRef,
	repositoryRef,
	testRunRef,
} from '../../activity-registry/core/resources'
import {
	type AndinaPayAttempt,
	useAndinaPayAttempt,
} from '../hooks/useAndinaPayAttempt'
import styles from '../styles/AndinaPay.module.css'
import {
	VsCodeChevron,
	VsCodeFileIcon,
	VsCodeFolderIcon,
} from './VsCodeFileIcon'

interface StoredExercise {
	readonly state: AndinaPayState
}

function currentStudentKey(): string {
	try {
		const user = JSON.parse(localStorage.getItem('user') ?? 'null') as {
			id_estudiante?: number
		} | null
		return String(user?.id_estudiante ?? 'anon')
	} catch {
		return 'anon'
	}
}

export function andinaPayStorageKey(): string {
	return `cybersim:andinapay:${currentStudentKey()}:case`
}

export function andinaPayFase1Key(): string {
	return `cybersim:andinapay:${currentStudentKey()}:fase1`
}

export function andinaPayNoticeKey(): string {
	return `cybersim:andinapay:${currentStudentKey()}:notice`
}

export function markAndinaPayNoticeRead(): void {
	try {
		localStorage.setItem(andinaPayNoticeKey(), '1')
	} catch {
		// Storage unavailable: the case stays playable without the hint.
	}
}

export function isAndinaPayNoticeRead(): boolean {
	try {
		return localStorage.getItem(andinaPayNoticeKey()) === '1'
	} catch {
		return false
	}
}

export function readAndinaPayState(): AndinaPayState | null {
	return loadStored()?.state ?? null
}

function loadStored(): StoredExercise | null {
	try {
		const raw = localStorage.getItem(andinaPayStorageKey())
		if (!raw) return null
		const parsed = JSON.parse(raw) as Partial<StoredExercise>
		if (
			!parsed.state ||
			typeof parsed.state !== 'object' ||
			!('headRevision' in parsed.state) ||
			!('index' in parsed.state)
		) {
			return null
		}
		return {
			state: parsed.state,
		}
	} catch {
		return null
	}
}

function envelopeLabel(envelope: (typeof ANDINAPAY_ENVELOPES)[number]): string {
	return `${envelope.recordId}/${envelope.keyId}/v${envelope.version}`
}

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
	readonly recordEvidence: (reference: string) => Promise<void>
	readonly completeFase1: () => void
	readonly stepDone: () => void
	readonly applyCommand: (
		command: AndinaPayCommand,
	) => Promise<AndinaPayState | null>
	readonly attempt: AndinaPayAttempt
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
	const initial = useRef<StoredExercise | null>(null)
	if (initial.current === null) initial.current = loadStored()

	const [state, setState] = useState<AndinaPayState>(
		() => initial.current?.state ?? createAndinaPayState(),
	)
	const fase1Completada = useRef(false)
	const attempt = useAndinaPayAttempt()
	const activity = useOptionalActivityRegistry()
	const linkedLedgerRef = useRef<string | null>(null)

	useEffect(() => {
		if (!attempt.attemptId || !activity?.attemptId) return
		const key = `${activity.attemptId}:${attempt.attemptId}`
		if (linkedLedgerRef.current === key) return
		linkedLedgerRef.current = key
		void activity.linkLedgerAttempt(attempt.attemptId)
	}, [activity, attempt.attemptId])

	useEffect(() => {
		const stored: StoredExercise = { state }
		localStorage.setItem(andinaPayStorageKey(), JSON.stringify(stored))
	}, [state])

	const apply = useCallback(
		async (
			current: AndinaPayState,
			command: AndinaPayCommand,
		): Promise<AndinaPayState | null> => {
			const outcome = await applyAndinaPay(current, command)
			return outcome.ok ? outcome.state : null
		},
		[],
	)

	const commit = useCallback(
		async (next: AndinaPayState) => {
			setState(next)
			await attempt.saveRevision(next)
		},
		[attempt],
	)

	const run = useCallback(
		async (command: AndinaPayCommand) => {
			const next = await apply(state, command)
			if (next) await commit(next)
			return next
		},
		[apply, state, commit],
	)

	const recordEvidence = useCallback(
		async (reference: string) => {
			await run({ kind: 'record_evidence', reference })
		},
		[run],
	)

	const stepDone = useCallback(() => {
		bridge?.onStepDone?.()
	}, [bridge])

	const completeFase1 = useCallback(() => {
		if (fase1Completada.current) return
		fase1Completada.current = true
		localStorage.setItem(andinaPayFase1Key(), '1')
		bridge?.onObjective?.(
			1,
			'Leer el aviso y adjuntar la versión H1 al expediente',
		)
		bridge?.onStepDone?.()
	}, [bridge])

	const value = useMemo<AndinaPayContextValue>(
		() => ({
			state,
			recordEvidence,
			completeFase1,
			stepDone,
			applyCommand: run,
			attempt,
		}),
		[state, recordEvidence, completeFase1, stepDone, run, attempt],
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
				state={ctx.state}
				onEvidence={(reference) => void ctx.recordEvidence(reference)}
				onLocateKey={ctx.completeFase1}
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
	const ctx = useAndinaPay()
	return (
		<WindowPanel>
			<BancoView
				onEvidence={(reference) => void ctx.recordEvidence(reference)}
			/>
		</WindowPanel>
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
	const artifact = ANDINAPAY_ARTIFACTS.find((entry) => entry.path === reference)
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
	state,
	onEvidence,
	onLocateKey,
	onStepDone,
}: {
	readonly requestedMaterial?: { readonly reference: string }
	readonly state: AndinaPayState
	readonly onEvidence: (reference: string) => void
	readonly onLocateKey?: () => void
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
		if (selected !== 'incident/notice.txt') return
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
	const cited = state.evidence.includes(selected)
	const canAttach =
		ANDINAPAY_ARTIFACTS.some((artifact) => artifact.path === selected) ||
		isRevision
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

	const attach = () => {
		if (registry && materialRef) {
			const correlationId = `attach-${selected}-${Date.now()}`
			void registry.record(
				'action.requested',
				[materialRef],
				{
					actionId: 'attach-evidence',
				},
				{ correlationId },
			)
			void registry.record(
				'action.result',
				[materialRef],
				{
					actionId: 'attach-evidence',
					outcome: 'success',
				},
				{ correlationId },
			)
		}
		onEvidence(selected)
		if (selected === 'AP-H1') onLocateKey?.()
	}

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
						<button
							type="button"
							className={styles.vscodeAttach}
							onClick={() => {
								if (registry && materialRef) {
									void registry.openAnnotation(
										[materialRef],
										`Anotación · ${selected}`,
									)
								}
							}}
							disabled={!registry?.canWrite}
						>
							Anotar
						</button>
						<button
							type="button"
							className={styles.vscodeAttach}
							disabled={cited || !canAttach}
							onClick={attach}
						>
							{cited
								? 'Adjuntado al expediente'
								: !canAttach
									? 'Solo lectura'
									: selected === 'AP-H1'
										? 'Adjuntar H1 al expediente'
										: 'Adjuntar al expediente'}
						</button>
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
							{registry && escenario && selected ? (
								<button
									type="button"
									className={styles.vscodeAttach}
									onClick={() => {
										void registry.openAnnotation(
											[fileRef(escenario, selected.path, revision)],
											`Anotación · ${selected.path}`,
										)
									}}
									disabled={!registry.canWrite}
								>
									Anotar
								</button>
							) : null}
						</div>
						<p className={styles.ideBreadcrumb}>
							API_ANDINAPAY / {selected?.path.split('/').join(' / ')}
						</p>
						<section
							className={styles.ideCode}
							aria-label={`Contenido de ${selected?.path ?? 'la revisión'}`}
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

function BancoView({
	onEvidence,
}: {
	readonly onEvidence: (reference: string) => void
}) {
	const [index, setIndex] = useState(0)
	const [keyId, setKeyId] = useState<AndinaPayKeyId>('legacy-demo')
	const [result, setResult] = useState<{ ok: boolean; text: string } | null>(
		null,
	)
	const envelope = ANDINAPAY_ENVELOPES[index]
	const registry = useOptionalActivityRegistry()
	const { escenario } = useEscenario()

	const decrypt = async () => {
		const correlationId = `decrypt-${envelope.recordId}-${keyId}-${Date.now()}`
		if (registry && escenario) {
			void registry.record(
				'action.requested',
				[testRunRef(escenario, envelopeLabel(envelope), keyId)],
				{ actionId: 'decrypt-envelope' },
				{ correlationId },
			)
		}
		const decision = await decryptEnvelope(envelope, ANDINAPAY_KEYS[keyId])
		setResult(
			decision.ok
				? { ok: true, text: decision.plaintext }
				: { ok: false, text: decision.code },
		)
		if (registry && escenario) {
			const ref = testRunRef(escenario, envelopeLabel(envelope), keyId)
			void registry.record(
				'test.executed',
				[ref],
				{
					testId: envelopeLabel(envelope),
					source: 'student',
					outcome: decision.ok ? 'pass' : 'fail',
					fixtureId: keyId,
					detail: decision.ok ? 'plaintext-shown' : decision.code,
				},
				{ correlationId, outcome: decision.ok ? 'success' : 'failure' },
			)
			void registry.record(
				'action.result',
				[ref],
				{
					actionId: 'decrypt-envelope',
					outcome: decision.ok ? 'success' : 'failure',
				},
				{ correlationId, outcome: decision.ok ? 'success' : 'failure' },
			)
		}
	}

	return (
		<div className={styles.panel}>
			<p className={styles.panelLead}>
				AES-256-GCM real sobre los siete envelopes públicos. Selecciona un
				envelope y una clave candidata; la autenticación se verifica antes de
				entregar cualquier texto.
			</p>
			<div className={styles.fieldGrid}>
				<label className={styles.label} htmlFor="bench-envelope">
					Envelope
					<select
						id="bench-envelope"
						className={styles.select}
						value={index}
						onChange={(event) => {
							setIndex(Number(event.target.value))
							setResult(null)
						}}
					>
						{ANDINAPAY_ENVELOPES.map((entry, position) => (
							<option key={envelopeLabel(entry)} value={position}>
								{envelopeLabel(entry)}
							</option>
						))}
					</select>
				</label>
				<label className={styles.label} htmlFor="bench-key">
					Clave candidata
					<select
						id="bench-key"
						className={styles.select}
						value={keyId}
						onChange={(event) => {
							setKeyId(event.target.value as AndinaPayKeyId)
							setResult(null)
						}}
					>
						{Object.keys(ANDINAPAY_KEYS).map((key) => (
							<option key={key} value={key}>
								{key}
							</option>
						))}
					</select>
				</label>
			</div>
			<div className={styles.statusGrid} style={{ marginTop: '1rem' }}>
				<div className={styles.statusCard}>
					<strong>IV</strong>
					<code>{envelope.ivHex}</code>
				</div>
				<div className={styles.statusCard}>
					<strong>AAD</strong>
					<code>{envelope.aadUtf8}</code>
				</div>
				<div className={styles.statusCard}>
					<strong>Tag</strong>
					<code>{envelope.tagHex}</code>
				</div>
			</div>
			<pre className={styles.codeBlock}>{envelope.ciphertextHex}</pre>
			<div className={styles.actions}>
				<button
					type="button"
					className={styles.button}
					onClick={() => void decrypt()}
				>
					Descifrar
				</button>
				<button
					type="button"
					className={styles.button}
					onClick={() => onEvidence(envelopeLabel(envelope))}
				>
					Añadir referencia
				</button>
			</div>
			{result ? (
				<div className={styles.statusCard}>
					<strong>{result.ok ? 'Plaintext' : 'Resultado'}</strong>
					<pre className={styles.codeBlock} style={{ marginTop: '0.5rem' }}>
						{result.text}
					</pre>
					{registry && escenario ? (
						<button
							type="button"
							className={styles.button}
							onClick={() => {
								void registry.openAnnotation(
									[testRunRef(escenario, envelopeLabel(envelope), keyId)],
									`Anotación · prueba ${envelope.recordId}`,
								)
							}}
							disabled={!registry.canWrite}
						>
							Anotar sobre el resultado
						</button>
					) : null}
				</div>
			) : null}
			<p className={styles.small}>
				Los registros R01 y R02 se leen con K1; R03 usa KI. La clave K2 no se
				muestra en el repositorio ni en los logs del modelo.
			</p>
		</div>
	)
}

function evidenceRefs(
	scenario: Parameters<typeof fileRef>[0],
	evidence: readonly string[],
): ActivityResourceRef[] {
	return evidence.map((entry) => {
		if (entry.startsWith('AP-H')) return repositoryRef(scenario, entry)
		const test = /^(R\d+)\/([^/]+)\/v\d+$/.exec(entry)
		if (test) return testRunRef(scenario, test[1], test[2])
		return fileRef(scenario, entry, 'AP-H3')
	})
}

/**
 * Cierre del caso: diagn�stico sellado, pruebas elegidas por el estudiante,
 * explicaci�n posterior y entrega coordinada con el ledger y el registro.
 */
export function AndinaPayCierreWindow() {
	const ctx = useAndinaPay()
	const registry = useOptionalActivityRegistry()
	const { escenario } = useEscenario()
	const [diagnosisText, setDiagnosisText] = useState(
		ctx.state.sealedDiagnosis ?? '',
	)
	const [confirming, setConfirming] = useState(false)
	const [reportText, setReportText] = useState('')
	const [report, setReport] = useState<Awaited<
		ReturnType<typeof verifyAndinaPay>
	> | null>(null)
	const [message, setMessage] = useState<string | null>(null)
	const [busy, setBusy] = useState(false)
	const [delivery, setDelivery] = useState<{
		pendingDrafts: number
		syncNote: string
	} | null>(null)
	const sealed = ctx.state.sealedDiagnosis !== null

	const runTests = async () => {
		setBusy(true)
		setMessage(null)
		const next = await verifyAndinaPay(ctx.state)
		setReport(next)
		if (registry && escenario) {
			for (const check of next.checks) {
				await registry.record(
					'test.executed',
					[testRunRef(escenario, check.id, 'andinapay')],
					{
						testId: check.id,
						source: 'student',
						outcome: check.passed ? 'pass' : 'fail',
						detail: check.evidence,
					},
					{ outcome: check.passed ? 'success' : 'failure' },
				)
			}
		}
		await ctx.attempt.recordTests(next)
		setMessage('Pruebas ejecutadas y registradas como decisi�n del estudiante.')
		setBusy(false)
	}

	const sealDiagnosis = async () => {
		if (!diagnosisText.trim() || !registry) return
		setBusy(true)
		setMessage(null)
		const next = await ctx.applyCommand({
			kind: 'submit_diagnosis',
			text: diagnosisText,
		})
		if (!next) {
			setMessage('No se pudo sellar el diagn�stico.')
			setBusy(false)
			return
		}
		await ctx.attempt.saveDiagnosis(diagnosisText, next.evidence)
		const refs = escenario ? evidenceRefs(escenario, next.evidence) : []
		const saved = await registry.saveDiagnosis('initial', diagnosisText, refs, {
			evidence: next.evidence,
		})
		setMessage(
			saved
				? 'Diagn�stico presentado. Su versi�n queda conservada en modo lectura.'
				: 'Diagn�stico sellado; el registro qued� pendiente en este navegador.',
		)
		setConfirming(false)
		setBusy(false)
	}

	const submitReport = async () => {
		if (!reportText.trim() || !registry || !escenario) return
		setBusy(true)
		setMessage(null)
		const currentReport = report ?? (await verifyAndinaPay(ctx.state))
		setReport(currentReport)
		const artifact = ctx.state.artifactSubmitted
			? ctx.state
			: await ctx.applyCommand({ kind: 'submit_artifact' })
		if (!artifact) {
			setMessage('No se pudo preparar la entrega t�cnica.')
			setBusy(false)
			return
		}
		const reported = await ctx.applyCommand({
			kind: 'submit_report',
			text: reportText,
		})
		if (!reported) {
			setMessage('No se pudo registrar el informe.')
			setBusy(false)
			return
		}
		await ctx.attempt.recordExplanation(reportText)
		await ctx.attempt.deliver(reported, currentReport)
		await registry.record('explanation.recorded', [generalRef(escenario)], {
			explanationId: 'andinapay-report',
		})
		const preparation = await registry.prepareDelivery()
		if (preparation) {
			setDelivery({
				pendingDrafts: preparation.pendingDrafts,
				syncNote: preparation.syncNote,
			})
		}
		setMessage(
			'Informe y entrega registrados. Revisa los borradores pendientes antes de confirmar.',
		)
		setBusy(false)
	}

	const confirmDelivery = async () => {
		if (!registry) return
		setBusy(true)
		setMessage(null)
		const confirmed = await registry.confirmDelivery()
		setMessage(
			confirmed
				? `Entrega confirmada. Recibo ${confirmed.id}.`
				: 'No se pudo confirmar la entrega. Revisa el estado y reintenta.',
		)
		setBusy(false)
	}

	return (
		<div className={styles.panel}>
			<p className={styles.panelLead}>
				Cierra el caso cuando hayas investigado. Primero presentas tu
				diagn�stico; despu�s ejecutas las pruebas que elijas y explicas tu
				decisi�n. Cada paso queda registrado.
			</p>

			<section>
				<h3>Diagn�stico inicial</h3>
				<textarea
					className={styles.codeBlock}
					style={{ width: '100%', minHeight: 120, color: '#111' }}
					value={diagnosisText}
					onChange={(event) => setDiagnosisText(event.target.value)}
					readOnly={sealed}
					disabled={sealed || confirming}
					placeholder="Explica qu� ocurri�, qu� evidencia lo sostiene y qu� no puedes confirmar."
				/>
				{sealed ? (
					<p className={styles.small}>
						Diagn�stico sellado. No se reemplaza; las correcciones se registran
						aparte.
					</p>
				) : null}
				{confirming ? (
					<div className={styles.statusCard}>
						<strong>Revisa antes de presentar</strong>
						<p className={styles.small}>
							Esta versi�n quedar� conservada en modo lectura y no podr�
							reemplazarse.
						</p>
						<pre className={styles.codeBlock}>{diagnosisText}</pre>
						<div className={styles.actions}>
							<button
								type="button"
								className={styles.button}
								onClick={() => void sealDiagnosis()}
								disabled={busy}
							>
								Confirmar presentaci�n
							</button>
							<button
								type="button"
								className={styles.button}
								onClick={() => setConfirming(false)}
								disabled={busy}
							>
								Volver a editar
							</button>
						</div>
					</div>
				) : (
					<button
						type="button"
						className={styles.button}
						onClick={() => setConfirming(true)}
						disabled={sealed || !diagnosisText.trim() || busy}
						style={{ marginTop: 8 }}
					>
						Revisar y presentar diagn�stico
					</button>
				)}
			</section>

			<section style={{ marginTop: 16 }}>
				<h3>Pruebas</h3>
				<button
					type="button"
					className={styles.button}
					onClick={() => void runTests()}
					disabled={busy}
				>
					Ejecutar pruebas del caso
				</button>
				{report ? (
					<ul className={styles.small}>
						{report.checks.map((check) => (
							<li key={check.id}>
								{check.passed ? 'OK' : 'Falla'} � {check.id} � {check.evidence}
							</li>
						))}
					</ul>
				) : null}
			</section>

			<section style={{ marginTop: 16 }}>
				<h3>Explicaci�n y entrega</h3>
				<textarea
					className={styles.codeBlock}
					style={{ width: '100%', minHeight: 100, color: '#111' }}
					value={reportText}
					onChange={(event) => setReportText(event.target.value)}
					placeholder="Explica la correcci�n aplicada y su alcance."
				/>
				<div className={styles.actions}>
					<button
						type="button"
						className={styles.button}
						onClick={() => void submitReport()}
						disabled={busy || !reportText.trim() || !sealed}
					>
						Registrar informe y entrega
					</button>
					<button
						type="button"
						className={styles.button}
						onClick={() =>
							void registry?.prepareDelivery().then((preparation) => {
								if (preparation) {
									setDelivery({
										pendingDrafts: preparation.pendingDrafts,
										syncNote: preparation.syncNote,
									})
								}
							})
						}
						disabled={busy}
					>
						Revisar entrega
					</button>
				</div>
				{delivery ? (
					<div className={styles.statusCard}>
						<strong>Revisi�n de entrega</strong>
						<p className={styles.small}>{delivery.syncNote}</p>
						<p className={styles.small}>
							Borradores pendientes: {delivery.pendingDrafts}
						</p>
						<button
							type="button"
							className={styles.button}
							onClick={() => void confirmDelivery()}
							disabled={busy || delivery.pendingDrafts > 0}
						>
							Confirmar entrega
						</button>
					</div>
				) : null}
			</section>

			{message ? <p className={styles.small}>{message}</p> : null}
		</div>
	)
}
