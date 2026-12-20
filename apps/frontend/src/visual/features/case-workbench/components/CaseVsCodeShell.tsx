import { type ReactNode, useMemo, useState } from 'react'
import {
	VsCodeChevron,
	VsCodeFileIcon,
	VsCodeFolderIcon,
} from '../../andinapay/components/VsCodeFileIcon'
import styles from '../../andinapay/styles/AndinaPay.module.css'

export interface VsTreeNode {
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

export function buildVsCodeTree(
	paths: readonly string[],
): readonly VsTreeNode[] {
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

function VsCodeTree({
	nodes,
	depth,
	indentSize,
	selected,
	collapsed,
	onSelect,
	onToggle,
}: {
	readonly nodes: readonly VsTreeNode[]
	readonly depth: number
	readonly indentSize: number
	readonly selected: string
	readonly collapsed: ReadonlySet<string>
	readonly onSelect: (path: string) => void
	readonly onToggle: (path: string) => void
}) {
	return (
		<>
			{nodes.map((node) => {
				const isFolder = node.kind === 'folder'
				const isOpen = isFolder && !collapsed.has(node.path)
				const isSelected = node.path === selected
				return (
					<div key={node.path} className={styles.vscodeNode}>
						<button
							type="button"
							className={
								isSelected
									? `${styles.vscodeRow} ${styles.vscodeRowActive}`
									: styles.vscodeRow
							}
							style={{ paddingLeft: `${4 + depth * indentSize}px` }}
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
								indentSize={indentSize}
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

export interface CaseVsCodeShellProps {
	readonly rootName: string
	readonly files: readonly string[]
	readonly selected: string
	readonly onSelect: (path: string) => void
	readonly children: ReactNode
	readonly lineCount: number
	readonly language?: string
	readonly dataTestId?: string
	readonly sidebarExtra?: ReactNode
	readonly editorAnnotationTarget?: Record<string, string>
	readonly fileLabel?: string
	readonly indentSize?: number
}

function languageOf(path: string): string {
	if (path.endsWith('.py')) return 'Python'
	if (path.endsWith('.ts')) return 'TypeScript'
	if (path.endsWith('.json')) return 'JSON'
	if (path.endsWith('.csv')) return 'CSV'
	if (path.endsWith('.md')) return 'Markdown'
	return 'Plain Text'
}

export function CaseVsCodeShell({
	rootName,
	files,
	selected,
	onSelect,
	children,
	lineCount,
	language,
	dataTestId,
	sidebarExtra,
	editorAnnotationTarget,
	fileLabel,
	indentSize = 8,
}: CaseVsCodeShellProps) {
	const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set())
	const tree = useMemo(() => buildVsCodeTree(files), [files])
	const label = fileLabel ?? selected.split('/').pop() ?? selected

	const toggleFolder = (folder: string) => {
		setCollapsed((previous) => {
			const next = new Set(previous)
			if (next.has(folder)) next.delete(folder)
			else next.add(folder)
			return next
		})
	}

	return (
		<div className={styles.toolShell}>
			<div className={styles.vscode} data-testid={dataTestId}>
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
							<span className={styles.vscodeRootName}>{rootName}</span>
						</button>

						{!collapsed.has('__root__') ? (
							<div className={styles.vscodeTree}>
								<VsCodeTree
									nodes={tree}
									depth={0}
									indentSize={indentSize}
									selected={selected}
									collapsed={collapsed}
									onSelect={onSelect}
									onToggle={toggleFolder}
								/>
							</div>
						) : null}
					</div>
					{sidebarExtra}
				</aside>

				<div className={styles.vscodeEditor}>
					<div className={styles.vscodeTabs}>
						<span className={styles.vscodeTabActive}>
							<VsCodeFileIcon name={label} />
							<span className={styles.vscodeTabLabel}>{label}</span>
						</span>
					</div>
					<p className={styles.vscodeBreadcrumb}>
						{rootName} <span aria-hidden="true">›</span>{' '}
						{selected.split('/').join(' › ')}
					</p>
					<section
						className={styles.vscodeCode}
						aria-label={`Contenido de ${selected}`}
						{...editorAnnotationTarget}
					>
						{children}
					</section>
					<div className={styles.vscodeStatusbar}>
						<span>UTF-8</span>
						<span>{language ?? languageOf(selected)}</span>
						<span>Ln {lineCount}</span>
						<span className={styles.vscodeStatusSpacer} />
					</div>
				</div>
			</div>
		</div>
	)
}
