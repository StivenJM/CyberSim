import { useCallback, useEffect, useState } from 'react'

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
		<section className={styles.section}>
			<header className={styles.header}>
				<div>
					<h2 className={styles.title}>Registros de actividad</h2>
					<p className={styles.meta}>
						Descarga el JSON de un intento autorizado para revisar el recorrido
						registrado.
					</p>
				</div>
				<button
					type="button"
					className={styles.secondary}
					onClick={() => void load()}
					disabled={loading}
				>
					Actualizar
				</button>
			</header>

			{loading ? <p className={styles.meta}>Cargando registros…</p> : null}
			{error ? (
				<p className={styles.error}>
					{error}{' '}
					<button
						type="button"
						className={styles.link}
						onClick={() => void load()}
					>
						Reintentar
					</button>
				</p>
			) : null}
			{downloadError ? <p className={styles.error}>{downloadError}</p> : null}

			{!loading && !error && attempts.length === 0 ? (
				<p className={styles.meta}>
					Este estudiante no tiene registros de actividad en tus cursos. Los
					intentos antiguos sin trazas se muestran en el historial de progreso y
					no aparentan tener un registro.
				</p>
			) : null}

			{attempts.length > 0 ? (
				<ul className={styles.list}>
					{attempts.map((attempt) => (
						<li key={attempt.attemptId} className={styles.row}>
							<div>
								<p className={styles.scenario}>
									{scenarioName(attempt.scenarioSlug)}
								</p>
								<p className={styles.meta}>
									{new Date(attempt.createdAt).toLocaleString()} ·{' '}
									{STATUS_LABEL[attempt.status]}
									{attempt.modality === 'practice' ? ' · Práctica' : ''}
								</p>
							</div>
							<button
								type="button"
								className={styles.primary}
								onClick={() => void download(attempt.attemptId)}
								disabled={downloading === attempt.attemptId}
							>
								{downloading === attempt.attemptId
									? 'Descargando…'
									: 'Descargar registro JSON'}
							</button>
						</li>
					))}
				</ul>
			) : null}
			<p className={styles.meta}>
				La descarga no modifica el intento. Un intento en curso se entrega como
				copia parcial; uno entregado, como la versión congelada con sus límites.
			</p>
		</section>
	)
}
