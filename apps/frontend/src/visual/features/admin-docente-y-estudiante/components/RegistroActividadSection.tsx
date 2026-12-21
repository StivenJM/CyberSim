import { AlertCircle, Download, History, RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import Button from '../../../common/components/Button'
import {
	downloadRegistryExport,
	registryRequest,
	saveBlob,
} from '../../activity-registry/core/api'
import styles from '../styles/RegistroActividad.module.css'

interface TeacherAttempt {
	readonly attemptId: string
	readonly studentId: number
	readonly courseId: number | null
	readonly scenarioSlug: string
	readonly status:
		| 'initializing'
		| 'active'
		| 'paused'
		| 'finalizing'
		| 'delivered'
		| 'abandoned'
		| 'technical-incident'
	readonly modality: 'evaluation' | 'practice'
	readonly createdAt: string
	readonly deliveredAt: string | null
}

const STATUS_LABEL: Record<TeacherAttempt['status'], string> = {
	initializing: 'Iniciando',
	active: 'En curso',
	paused: 'Pausado',
	finalizing: 'Finalizando',
	delivered: 'Entregado',
	abandoned: 'Abandonado',
	'technical-incident': 'Con incidencia',
}

function scenarioName(slug: string): string {
	return slug
		.split('-')
		.map((part) => part.charAt(0).toUpperCase() + part.slice(1))
		.join(' ')
}

export function RegistroActividadSection({
	studentId,
}: {
	readonly studentId: number
}) {
	const [attempts, setAttempts] = useState<readonly TeacherAttempt[]>([])
	const [loading, setLoading] = useState(true)
	const [error, setError] = useState<string | null>(null)
	const [downloading, setDownloading] = useState<string | null>(null)
	const [downloadError, setDownloadError] = useState<string | null>(null)

	const load = useCallback(async () => {
		setLoading(true)
		setError(null)
		try {
			const response = (await registryRequest<{
				attempts: TeacherAttempt[]
			}>(`/docente/estudiante/${studentId}`)) as {
				attempts: TeacherAttempt[]
			}
			setAttempts(response.attempts)
		} catch (cause) {
			setError(
				cause instanceof Error
					? 'No se pudieron cargar los registros autorizados.'
					: 'Error desconocido',
			)
		} finally {
			setLoading(false)
		}
	}, [studentId])

	useEffect(() => {
		void load()
	}, [load])

	const download = async (attemptId: string) => {
		setDownloading(attemptId)
		setDownloadError(null)
		try {
			const file = await downloadRegistryExport(attemptId)
			saveBlob(file.blob, file.filename)
		} catch {
			setDownloadError('No se pudo descargar el registro. Reintenta.')
		} finally {
			setDownloading(null)
		}
	}

	return (
		<section className={styles.section} aria-labelledby="registros-actividad">
			<header className={styles.header}>
				<div className={styles.heading}>
					<h2 id="registros-actividad" className={styles.title}>
						Registros de actividad
					</h2>
					<p className={styles.description}>
						Descarga el JSON de un intento autorizado para revisar el recorrido
						registrado.
					</p>
				</div>
				<Button
					variant="secondary"
					className={styles.refreshButton}
					icon={
						<RefreshCw
							size={14}
							className={loading ? styles.spinner : undefined}
							aria-hidden="true"
						/>
					}
					onClick={() => void load()}
					disabled={loading}
				>
					Actualizar
				</Button>
			</header>

			{error ? (
				<div className={styles.alert} role="alert">
					<AlertCircle size={16} aria-hidden="true" />
					<p className={styles.alertText}>{error}</p>
					<button
						type="button"
						className={styles.retryButton}
						onClick={() => void load()}
					>
						Reintentar
					</button>
				</div>
			) : null}

			{downloadError ? (
				<div className={styles.alert} role="alert">
					<AlertCircle size={16} aria-hidden="true" />
					<p className={styles.alertText}>{downloadError}</p>
				</div>
			) : null}

			{loading ? (
				<div className={styles.loadingState} role="status" aria-live="polite">
					<RefreshCw size={14} className={styles.spinner} aria-hidden="true" />
					<span>Cargando registros…</span>
				</div>
			) : null}

			{!loading && !error && attempts.length === 0 ? (
				<div className={styles.emptyState}>
					<span className={styles.emptyIcon} aria-hidden="true">
						<History size={16} />
					</span>
					<p className={styles.emptyText}>
						Este estudiante no tiene registros de actividad en tus cursos. Los
						intentos antiguos sin trazas se muestran en el historial de progreso
						y no aparentan tener un registro.
					</p>
				</div>
			) : null}

			{attempts.length > 0 ? (
				<ul className={styles.list}>
					{attempts.map((attempt) => (
						<li key={attempt.attemptId} className={styles.row}>
							<div className={styles.rowMain}>
								<p className={styles.scenario}>
									{scenarioName(attempt.scenarioSlug)}
								</p>
								<div className={styles.rowMeta}>
									<span className={styles.timestamp}>
										{new Date(attempt.createdAt).toLocaleString()}
									</span>
									<span className={styles.metaDot} aria-hidden="true">
										·
									</span>
									<span className={styles.status} data-status={attempt.status}>
										{STATUS_LABEL[attempt.status]}
									</span>
									{attempt.modality === 'practice' ? (
										<>
											<span className={styles.metaDot} aria-hidden="true">
												·
											</span>
											<span className={styles.modality}>Práctica</span>
										</>
									) : null}
								</div>
							</div>
							<Button
								variant="accent"
								className={styles.downloadButton}
								icon={
									downloading === attempt.attemptId ? (
										<RefreshCw
											size={14}
											className={styles.spinner}
											aria-hidden="true"
										/>
									) : (
										<Download size={14} aria-hidden="true" />
									)
								}
								onClick={() => void download(attempt.attemptId)}
								disabled={downloading === attempt.attemptId}
							>
								{downloading === attempt.attemptId
									? 'Descargando…'
									: 'Descargar registro JSON'}
							</Button>
						</li>
					))}
				</ul>
			) : null}

			<p className={styles.footnote}>
				La descarga no modifica el intento. Un intento en curso se entrega como
				copia parcial; uno entregado, como la versión congelada con sus límites.
			</p>
		</section>
	)
}
