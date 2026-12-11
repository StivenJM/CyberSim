import { PenLine } from 'lucide-react'
import { useEffect } from 'react'
import { useLocation } from 'react-router'

import { useActivityRegistry } from '../ActivityRegistryProvider'
import styles from '../styles/ActivityRegistry.module.css'

const ANNOTATION_ROUTES = new Set(['/', '/redes', '/dispositivos'])

/**
 * Single entry point for annotations. It arms a page-wide pick mode instead
 * of scattering annotation buttons inside the simulated tools.
 */
export function AnnotationModeControl() {
	const registry = useActivityRegistry()
	const location = useLocation()
	const enabled = registry.canWrite && ANNOTATION_ROUTES.has(location.pathname)

	useEffect(() => {
		if (!enabled) registry.setAnnotationMode(false)
	}, [enabled, registry])

	if (!enabled) return null

	const active = registry.annotationMode
	return (
		<>
			{active ? (
				<p className={styles.annotationHint} role="status">
					<strong>Modo anotación</strong>
					<span>Haz clic en un elemento resaltado. Esc para salir.</span>
				</p>
			) : null}
			<button
				type="button"
				className={`${styles.annotationButton} ${active ? styles.annotationButtonActive : ''}`}
				aria-pressed={active}
				aria-label={
					active ? 'Salir del modo anotación' : 'Activar modo anotación'
				}
				title={
					active
						? 'Salir del modo anotación (Esc)'
						: 'Anotar un elemento del escenario'
				}
				onClick={() => registry.toggleAnnotationMode()}
			>
				<PenLine size={19} aria-hidden="true" />
			</button>
		</>
	)
}
