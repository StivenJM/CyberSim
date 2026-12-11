// Iconos de archivo de Visual Studio Code (tema "Seti", el que VS Code trae por
// defecto). Los glifos vienen de la fuente oficial seti.woff de Microsoft
// (extensions/theme-seti, MIT, ver public/assets/fonts/seti-NOTICE.txt) y los
// códigos/colores replican la tabla de vs-seti-icon-theme.json, para que el
// expediente se vea como un explorador de VS Code real y no con badges de texto.

import styles from '../styles/AndinaPay.module.css'

export type VsCodeIconId =
	| 'typescript'
	| 'json'
	| 'tsconfig'
	| 'npm'
	| 'markdown'
	| 'info'
	| 'yml'
	| 'docker'
	| 'dockerCompose'
	| 'git'
	| 'ignored'
	| 'lock'
	| 'csv'
	| 'config'
	| 'python'
	| 'default'

interface SetiGlyph {
	readonly char: string
	readonly color: string
}

const SETI_GLYPHS: Record<VsCodeIconId, SetiGlyph> = {
	typescript: { char: '\uE099', color: '#519aba' },
	json: { char: '\uE055', color: '#cbcb41' },
	tsconfig: { char: '\uE097', color: '#519aba' },
	npm: { char: '\uE067', color: '#41535b' },
	markdown: { char: '\uE060', color: '#519aba' },
	info: { char: '\uE04D', color: '#519aba' },
	yml: { char: '\uE0A7', color: '#a074c4' },
	docker: { char: '\uE025', color: '#4d5a5e' },
	dockerCompose: { char: '\uE025', color: '#f55385' },
	git: { char: '\uE034', color: '#41535b' },
	ignored: { char: '\uE04A', color: '#41535b' },
	lock: { char: '\uE05D', color: '#8dc149' },
	csv: { char: '\uE01E', color: '#8dc149' },
	config: { char: '\uE019', color: '#6d8086' },
	python: { char: '\uE07B', color: '#519aba' },
	default: { char: '\uE023', color: '#d4d7d6' },
}

// Nombres completos: mandan sobre la extensión, igual que en el explorador de
// VS Code (primero nombre, después extensión, al final el icono por defecto).
const NAME_ICONS: Record<string, VsCodeIconId> = {
	'package.json': 'npm',
	'package-lock.json': 'lock',
	'tsconfig.json': 'tsconfig',
	'readme.md': 'info',
	'readme.txt': 'info',
	'changelog.md': 'info',
	'.gitignore': 'git',
	'.gitattributes': 'git',
	'.gitconfig': 'git',
	'.dockerignore': 'docker',
	'.env': 'config',
	'.env.example': 'config',
}

const EXTENSION_ICONS: Record<string, VsCodeIconId> = {
	ts: 'typescript',
	tsx: 'typescript',
	json: 'json',
	jsonc: 'json',
	md: 'markdown',
	markdown: 'markdown',
	yaml: 'yml',
	yml: 'yml',
	csv: 'csv',
	log: 'default',
	txt: 'default',
	py: 'python',
	lock: 'lock',
}

export function vsCodeIconFor(fileName: string): VsCodeIconId {
	const lower = fileName.toLowerCase()
	const byName = NAME_ICONS[lower]
	if (byName) return byName
	if (lower.startsWith('.env.')) return 'config'
	if (lower.startsWith('docker-compose.')) return 'dockerCompose'
	if (lower === 'compose.yaml' || lower === 'compose.yml') {
		return 'dockerCompose'
	}
	if (lower.includes('lock') && /\.(json|ya?ml)$/.test(lower)) return 'lock'
	const dot = lower.lastIndexOf('.')
	const extension = dot >= 0 ? lower.slice(dot + 1) : ''
	return EXTENSION_ICONS[extension] ?? 'default'
}

export function VsCodeFileIcon({ name }: { readonly name: string }) {
	const id = vsCodeIconFor(name)
	const glyph = SETI_GLYPHS[id]
	return (
		<span
			className={styles.vscodeFileGlyph}
			data-vscode-icon={id}
			style={{ color: glyph.color }}
			aria-hidden="true"
		>
			{glyph.char}
		</span>
	)
}

/**
 * Carpeta del explorador. VS Code no incluye carpetas en el tema Seti y usa su
 * icono propio; se replica en el ámbar del explorador para que coincida con la
 * referencia.
 */
export function VsCodeFolderIcon() {
	return (
		<svg
			className={styles.vscodeFolderIcon}
			width="16"
			height="16"
			viewBox="0 0 16 16"
			fill="none"
			aria-hidden="true"
			data-vscode-icon="folder"
		>
			<path
				d="M1.75 3h3.38c.2 0 .39.08.53.22L7.3 4.75h6.95c.41 0 .75.34.75.75v6.75c0 .41-.34.75-.75.75H1.75A.75.75 0 0 1 1 12.25v-8.5c0-.41.34-.75.75-.75Z"
				fill="#dcb67a"
			/>
		</svg>
	)
}

/** Chevron de expansión del árbol (codicon chevron, girado cuando está abierto). */
export function VsCodeChevron({ open }: { readonly open: boolean }) {
	return (
		<svg
			className={open ? styles.vscodeChevronOpen : styles.vscodeChevron}
			width="16"
			height="16"
			viewBox="0 0 16 16"
			fill="none"
			aria-hidden="true"
		>
			<path
				d="M6 4.5 9.5 8 6 11.5"
				stroke="currentColor"
				strokeWidth="1.2"
				strokeLinecap="round"
				strokeLinejoin="round"
			/>
		</svg>
	)
}
