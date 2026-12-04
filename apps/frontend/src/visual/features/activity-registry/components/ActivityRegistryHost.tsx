import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router'

import { useActivityRegistry } from '../ActivityRegistryProvider'
import styles from '../styles/ActivityRegistry.module.css'
import { AnnotationModeControl } from './AnnotationModeControl'
import { AnnotationPanel } from './AnnotationPanel'
import { Bitacora } from './Bitacora'

function noticeKey(attemptId: string): string {
	return `cybersim:registro:notice:${attemptId}`
}

export function ActivityRegistryHost() {
	const registry = useActivityRegistry()
	const [showNotice, setShowNotice] = useState(false)
	const location = useLocation()
	const record = registry.record
	const lastScreen = useRef<string | null>(null)

	useEffect(() => {
		if (!registry.attemptId) return
		const visit = `${registry.attemptId}:${location.pathname}`
		if (lastScreen.current === visit) return
		lastScreen.current = visit
		void record('interface.screen.entered', [], { route: location.pathname })
	}, [record, registry.attemptId, location.pathname])

	useEffect(() => {
		const onClick = (event: MouseEvent) => {
			if (!(event.target instanceof Element)) return
			if (event.target.closest('[data-activity-ignore]')) return
			const control = event.target.closest<HTMLElement>(
				'button,a[href],[role="button"],[role="tab"],[role="menuitem"],[role="option"],[role="treeitem"],summary,select,input[type="checkbox"],input[type="radio"],[data-activity-id]',
			)
			if (!control || control.matches(':disabled,[aria-disabled="true"]'))
				return
			const label =
				control.getAttribute('aria-label') ||
				control.title ||
				control.textContent?.trim().replace(/\s+/g, ' ').slice(0, 120) ||
				control.tagName
			const scope =
				control.closest<HTMLElement>('[data-activity-scope]')?.dataset
					.activityScope ?? location.pathname
			const controlId =
				control.dataset.activityId ||
				`${scope}:${control.id || control.dataset.path || control.dataset.repoRow || label}`
			void record('interface.control.activated', [], { controlId, label })
		}
		document.addEventListener('click', onClick, true)
		return () => document.removeEventListener('click', onClick, true)
	}, [record, location.pathname])

	useEffect(() => {
		if (!registry.attemptId || registry.status !== 'ready') return
		try {
			if (!localStorage.getItem(noticeKey(registry.attemptId))) {
				setShowNotice(true)
			}
		} catch {
			setShowNotice(true)
		}
	}, [registry.attemptId, registry.status])

	const dismissNotice = () => {
		if (registry.attemptId) {
			try {
				localStorage.setItem(noticeKey(registry.attemptId), '1')
			} catch {
				// The notice can be shown again if storage is blocked.
			}
		}
		setShowNotice(false)
	}

	return (
		<div data-activity-ignore style={{ display: 'contents' }}>
			<button
				type="button"
				className={styles.bitacoraButton}
				onClick={() => registry.setBitacoraOpen(true)}
				aria-label="Abrir bitácora"
			>
				Bitácora
				{registry.pendingCount > 0 ? (
					<span className={styles.badge}>{registry.pendingCount}</span>
				) : null}
			</button>

			{registry.status === 'initializing' ? (
				<p
					className={styles.statusLine}
					style={{ position: 'fixed', right: 16, bottom: 100, zIndex: 60 }}
				>
					<span className={styles.dotPending} /> Preparando registro…
				</p>
			) : null}

			{registry.error &&
			registry.status !== 'other-session' &&
			registry.status !== 'auth-required' ? (
				<div
					className={styles.bannerError}
					style={{
						position: 'fixed',
						right: 16,
						bottom: 100,
						zIndex: 61,
						maxWidth: 360,
					}}
				>
					{registry.error}
					<button
						type="button"
						className={styles.chipButton}
						onClick={registry.retry}
						style={{ marginLeft: 8 }}
					>
						Reintentar
					</button>
				</div>
			) : null}

			{showNotice && registry.status !== 'auth-required' ? (
				<div
					className={styles.gates}
					role="dialog"
					aria-modal="true"
					aria-labelledby="registro-aviso"
				>
					<div className={styles.gateCard}>
						<h2 id="registro-aviso" className={styles.drawerTitle}>
							Registro de tu recorrido
						</h2>
						<p>
							Se registrarán tus interacciones con los recursos del escenario,
							las notas que guardes y tus entregas. El docente podrá revisar
							este registro.
						</p>
						<ul>
							<li>
								Las notas guardadas y sus revisiones forman parte del registro.
							</li>
							<li>
								Al guardar una anotación, se envía al servidor y queda
								registrada.
							</li>
							<li>
								Las horas indican cuándo se registró la actuación o declaración.
							</li>
							<li>No es obligatorio escribir una nota por cada recurso.</li>
						</ul>
						<div className={styles.gateActions}>
							<button
								type="button"
								className={styles.primaryButton}
								onClick={dismissNotice}
							>
								Entendido
							</button>
						</div>
					</div>
				</div>
			) : null}

			{registry.status === 'course-selection' ? (
				<div className={styles.gates} role="dialog" aria-modal="true">
					<div className={styles.gateCard}>
						<h2 className={styles.drawerTitle}>Selecciona el curso</h2>
						<p>
							Este intento puede pertenecer a más de un curso. Elige el curso de
							esta actividad antes de iniciar.
						</p>
						<div className={styles.gateActions}>
							{registry.courses.map((course) => (
								<button
									key={course.id}
									type="button"
									className={styles.primaryButton}
									onClick={() => void registry.selectCourse(course.id)}
								>
									{course.nombre}
								</button>
							))}
							<button
								type="button"
								className={styles.secondaryButton}
								onClick={registry.startPractice}
							>
								Continuar como práctica personal
							</button>
						</div>
						<p className={styles.meta}>
							Una práctica personal no se comparte automáticamente con docentes.
						</p>
					</div>
				</div>
			) : null}

			{registry.status === 'other-session' ? (
				<div className={styles.gates} role="dialog" aria-modal="true">
					<div className={styles.gateCard}>
						<h2 className={styles.drawerTitle}>
							Este intento está abierto en otra sesión.
						</h2>
						<p>
							Puedes continuar aquí, pero la otra sesión dejará de ser el
							escritor activo. Lo que hayas guardado en este navegador se
							conserva.
						</p>
						<div className={styles.gateActions}>
							<button
								type="button"
								className={styles.primaryButton}
								onClick={() => void registry.continueHere()}
							>
								Continuar aquí
							</button>
							<button
								type="button"
								className={styles.secondaryButton}
								onClick={() => registry.setBitacoraOpen(true)}
							>
								Ver mi bitácora
							</button>
						</div>
					</div>
				</div>
			) : null}

			{registry.status === 'auth-required' ? (
				<div className={styles.gates} role="dialog" aria-modal="true">
					<div className={styles.gateCard}>
						<h2 className={styles.drawerTitle}>Vuelve a iniciar sesión</h2>
						<p>
							No pudimos validar tu sesión. La cola local se conserva. Vuelve a
							entrar con la misma cuenta para reanudar la sincronización.
						</p>
						<div className={styles.gateActions}>
							<a className={styles.primaryButton} href="/login">
								Iniciar sesión
							</a>
						</div>
					</div>
				</div>
			) : null}

			{registry.status === 'blocked' && !registry.error ? (
				<div className={styles.gates} role="dialog" aria-modal="true">
					<div className={styles.gateCard}>
						<h2 className={styles.drawerTitle}>Registro no disponible</h2>
						<p>
							No se pudo verificar el intento para esta cuenta. No se creará
							otro automáticamente.
						</p>
						<div className={styles.gateActions}>
							<button
								type="button"
								className={styles.secondaryButton}
								onClick={registry.retry}
							>
								Reintentar
							</button>
						</div>
					</div>
				</div>
			) : null}

			{registry.readOnly ? (
				<div
					className={`${styles.banner} ${styles.bannerError}`}
					style={{
						position: 'fixed',
						right: 16,
						bottom: 172,
						zIndex: 61,
						maxWidth: 360,
					}}
				>
					Este intento ya está cerrado. La bitácora es de solo lectura.
				</div>
			) : null}

			<AnnotationModeControl />
			<AnnotationPanel />
			<Bitacora />
		</div>
	)
}
