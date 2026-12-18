import { TA_LIMITS, type TaExecution, type TaField } from '@cybersim/exercises'
import { X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { useEscenario } from '../../../common/contexts'
import { useOptionalActivityRegistry } from '../../activity-registry/ActivityRegistryProvider'
import { useAnnotationTarget } from '../../activity-registry/annotationTarget'
import ModalExploradorArchivos from '../../hardening-de-dispositivos/components/ModalExploradorArchivos'
import { taPortalRef } from '../activity'
import {
	formatTaFileSize,
	TA_PC_FILES,
	taPcFileById,
	taPcFilesForField,
} from '../data/pcFiles'
import { useTalentoAndinoCase } from '../hooks/useTalentoAndinoCase'
import styles from '../styles/TalentoAndino.module.css'

const FIELDS: readonly TaField[] = ['cv', 'photo']

const FIELD_TITLE: Record<TaField, string> = {
	cv: 'Hoja de vida',
	photo: 'Fotografía',
}

type UploadStatus =
	| { readonly kind: 'idle' }
	| { readonly kind: 'sending' }
	| {
			readonly kind: 'result'
			readonly message: string
			readonly tone: 'success' | 'neutral' | 'error'
	  }

function emptyStatuses(): Record<TaField, UploadStatus> {
	return { cv: { kind: 'idle' }, photo: { kind: 'idle' } }
}

function limitLabel(field: TaField): string {
	return `${field === 'cv' ? 'PDF' : 'JPG'} · Hasta ${formatTaFileSize(TA_LIMITS[field])}`
}

export function taPortalUploadMessage(
	execution: TaExecution,
	field: TaField,
): {
	readonly message: string
	readonly tone: 'success' | 'neutral' | 'error'
} {
	const observed = execution.observed
	if (observed.technicalError)
		return {
			message: 'No pudimos procesar el envío. Inténtalo de nuevo.',
			tone: 'error',
		}
	if (observed.rejected) {
		if (observed.reason === 'rejected_size')
			return {
				message: 'El archivo supera el tamaño máximo permitido.',
				tone: 'error',
			}
		if (
			observed.reason === 'rejected_type' ||
			observed.reason === 'browser_blocked'
		)
			return {
				message:
					'No se pudo enviar el documento. Elige un archivo con el formato admitido para el campo.',
				tone: 'error',
			}
		if (observed.reason === 'rejected_content')
			return {
				message: 'El contenido del archivo no cumple las reglas.',
				tone: 'error',
			}
		return {
			message:
				'El documento no fue aceptado. Revisa el archivo antes de volver a enviarlo.',
			tone: 'error',
		}
	}
	if (observed.admitted === true)
		return {
			message:
				field === 'cv' ? 'Hoja de vida recibida.' : 'Fotografía recibida.',
			tone: 'success',
		}
	if (observed.admitted === null && observed.rejected === null)
		return {
			message: 'Documento recibido. Está en revisión.',
			tone: 'neutral',
		}
	return {
		message:
			'El documento no fue aceptado. Revisa el archivo antes de volver a enviarlo.',
		tone: 'error',
	}
}

export function TalentoAndinoPortalWindow() {
	const { state, store, persistence } = useTalentoAndinoCase()
	const { escenario } = useEscenario()
	const registry = useOptionalActivityRegistry()
	const [selected, setSelected] = useState<Record<TaField, string | null>>({
		cv: null,
		photo: null,
	})
	const [photoOpen, setPhotoOpen] = useState(false)
	const [pickerField, setPickerField] = useState<TaField | null>(null)
	const [dialogSelectionId, setDialogSelectionId] = useState<string | null>(
		null,
	)
	const [statuses, setStatuses] =
		useState<Record<TaField, UploadStatus>>(emptyStatuses)
	const sendingRef = useRef<TaField | null>(null)
	const pendingExecutionsRef = useRef<Partial<Record<TaField, string>>>({})
	const triggerRefs = {
		cv: useRef<HTMLButtonElement>(null),
		photo: useRef<HTMLButtonElement>(null),
	}
	const dialogRef = useRef<HTMLDivElement>(null)
	const lastPickerFieldRef = useRef<TaField | null>(null)
	const writable = registry ? registry.canWrite : true
	const frozen = state.artifactSubmitted || state.reportSubmitted
	const canIntervene = writable && !frozen && !registry?.readOnly
	const serviceStopped = state.serviceStatus === 'stopped'
	const available = canIntervene && !serviceStopped
	const anySending = FIELDS.some((field) => statuses[field].kind === 'sending')

	const portalTarget = useAnnotationTarget(
		escenario ? [taPortalRef(escenario)] : [],
		'Anotación · Portal TalentoAndino',
	)

	useEffect(() => {
		store.markMaterialSeen('portal:applications')
	}, [store])

	useEffect(() => {
		if (pickerField) {
			lastPickerFieldRef.current = pickerField
			dialogRef.current?.focus()
			return
		}
		const previous = lastPickerFieldRef.current
		if (previous) {
			lastPickerFieldRef.current = null
			triggerRefs[previous].current?.focus()
		}
	}, [pickerField])

	useEffect(() => {
		const pending = pendingExecutionsRef.current
		if (!pending.cv && !pending.photo) return
		if (persistence && persistence.status !== 'synchronized') return
		const executions = state.executions
		setStatuses((current) => {
			let changed = false
			const next = { ...current }
			for (const field of FIELDS) {
				const executionId = pending[field]
				if (!executionId) continue
				const execution = executions.find((entry) => entry.id === executionId)
				if (!execution) continue
				const result = taPortalUploadMessage(execution, field)
				next[field] = { kind: 'result', ...result }
				delete pending[field]
				changed = true
			}
			return changed ? next : current
		})
	}, [persistence, state.executions])

	const setFieldStatus = (field: TaField, status: UploadStatus) => {
		setStatuses((current) => ({ ...current, [field]: status }))
	}

	const openPicker = (field: TaField) => {
		if (!available || anySending) return
		setPickerField(field)
		setDialogSelectionId(selected[field])
	}

	const closePicker = () => {
		setPickerField(null)
		setDialogSelectionId(null)
	}

	const confirmPicker = () => {
		if (!pickerField || !dialogSelectionId) return
		const file = taPcFileById(dialogSelectionId)
		if (!file || file.field !== pickerField) return
		setSelected((current) => ({ ...current, [pickerField]: file.id }))
		setFieldStatus(pickerField, { kind: 'idle' })
		setPickerField(null)
		setDialogSelectionId(null)
	}

	const send = async (field: TaField) => {
		if (
			!available ||
			sendingRef.current !== null ||
			anySending ||
			statuses[field].kind === 'sending'
		)
			return
		const file = taPcFileById(selected[field])
		if (!file) return
		sendingRef.current = field
		setFieldStatus(field, { kind: 'sending' })
		const beforeIds = new Set(
			store.getSnapshot().state.executions.map((entry) => entry.id),
		)
		try {
			await store.run({
				kind: 'run_portal_operation',
				operation: 'upload_form',
				fixtureId: file.fixtureId,
				reference: null,
				actor: 'candidato-1',
				channel: null,
			})
			const latest = store.getSnapshot()
			const execution =
				latest.state.executions.find((entry) => !beforeIds.has(entry.id)) ??
				latest.state.executions.at(-1)
			if (!execution) {
				setFieldStatus(field, {
					kind: 'result',
					message: 'No pudimos procesar el envío. Inténtalo de nuevo.',
					tone: 'error',
				})
				return
			}
			if (latest.persistence && latest.persistence.status !== 'synchronized') {
				pendingExecutionsRef.current[field] = execution.id
				setFieldStatus(field, { kind: 'sending' })
				return
			}
			setFieldStatus(field, {
				kind: 'result',
				...taPortalUploadMessage(execution, field),
			})
		} catch {
			setFieldStatus(field, {
				kind: 'result',
				message: 'No pudimos procesar el envío. Inténtalo de nuevo.',
				tone: 'error',
			})
		} finally {
			sendingRef.current = null
		}
	}

	const renderField = (field: TaField) => {
		const file = taPcFileById(selected[field])
		const fieldStatus = statuses[field]
		const disabled = !available || anySending
		return (
			<section
				key={field}
				className={styles.portalSection}
				aria-labelledby={`ta-${field}-title`}
			>
				<div className={styles.portalSectionHead}>
					<div>
						<h2 id={`ta-${field}-title`}>{FIELD_TITLE[field]}</h2>
						<p className={styles.portalHint}>{limitLabel(field)}</p>
					</div>
				</div>

				{file ? (
					<div className={styles.portalAttached}>
						<div className={styles.portalFileInfo}>
							<span className={styles.portalFileKind}>{file.typeLabel}</span>
							<span className={styles.portalFileName}>{file.nombre}</span>
							<span className={styles.portalFileSize}>{file.sizeLabel}</span>
						</div>
						<button
							ref={triggerRefs[field]}
							type="button"
							className={styles.secondary}
							disabled={disabled}
							onClick={() => openPicker(field)}
						>
							Cambiar archivo
						</button>
					</div>
				) : (
					<div className={styles.portalAttachRow}>
						<button
							ref={triggerRefs[field]}
							type="button"
							className={styles.secondary}
							disabled={disabled}
							onClick={() => openPicker(field)}
						>
							{field === 'cv' ? 'Adjuntar hoja de vida' : 'Adjuntar fotografía'}
						</button>
					</div>
				)}

				<div className={styles.portalSubmitRow}>
					<button
						type="button"
						className={styles.primary}
						disabled={disabled || !file}
						onClick={() => void send(field)}
					>
						{field === 'cv' ? 'Enviar hoja de vida' : 'Enviar fotografía'}
					</button>
				</div>

				{fieldStatus.kind === 'sending' ? (
					<p role="status" aria-live="polite" className={styles.message}>
						Enviando documento…
					</p>
				) : fieldStatus.kind === 'result' ? (
					<p
						role={fieldStatus.tone === 'error' ? 'alert' : 'status'}
						aria-live="polite"
						className={
							fieldStatus.tone === 'error'
								? styles.error
								: fieldStatus.tone === 'success'
									? styles.message
									: styles.notice
						}
					>
						{fieldStatus.message}
					</p>
				) : null}
			</section>
		)
	}

	const pickerFiles = pickerField ? taPcFilesForField(pickerField) : TA_PC_FILES

	return (
		<div className={styles.portalShell} {...portalTarget}>
			<header className={styles.portalHeader}>
				<div className={styles.portalBrand}>
					<img
						className={styles.portalAppIcon}
						src="/assets/pictures/talentoandino-portal.png"
						alt=""
						width={32}
						height={32}
					/>
					<span className={styles.portalBrandName}>TalentoAndino</span>
				</div>
			</header>

			<main className={styles.portalMain}>
				<div className={styles.portalIntro}>
					<h1>Postula a Asistente de Operaciones</h1>
					<p>
						Adjunta tu hoja de vida para que el equipo de Reclutamiento pueda
						revisarla.
					</p>
				</div>

				{!canIntervene ? (
					<p role="status" className={styles.notice}>
						Este intento es de solo lectura.
					</p>
				) : null}
				{serviceStopped ? (
					<p role="alert" className={styles.error}>
						El servicio web está temporalmente indisponible. Vuelve a intentarlo
						cuando se inicie.
					</p>
				) : null}

				<form
					className={styles.portalForm}
					aria-label="Formulario de postulación"
					onSubmit={(event) => event.preventDefault()}
				>
					{renderField('cv')}

					<div className={styles.portalPhotoToggleRow}>
						<button
							type="button"
							className={styles.portalSecondaryAction}
							aria-expanded={photoOpen}
							aria-controls="ta-photo-section"
							disabled={!available || anySending}
							onClick={() => setPhotoOpen((open) => !open)}
						>
							Añadir fotografía (opcional)
						</button>
					</div>

					{photoOpen ? (
						<div id="ta-photo-section" className={styles.portalPhotoPanel}>
							{renderField('photo')}
						</div>
					) : null}
				</form>
			</main>

			{pickerField ? (
				<div className={styles.portalDialogOverlay} role="presentation">
					<div
						ref={dialogRef}
						className={styles.portalDialog}
						role="dialog"
						aria-modal="true"
						aria-labelledby="ta-file-dialog-title"
						tabIndex={-1}
						onKeyDown={(event) => {
							if (event.key === 'Escape') {
								event.preventDefault()
								closePicker()
							}
						}}
					>
						<header className={styles.portalDialogHeader}>
							<h2 id="ta-file-dialog-title">Seleccionar archivo</h2>
							<button
								type="button"
								className={styles.portalDialogClose}
								aria-label="Cerrar"
								onClick={closePicker}
							>
								<X size={18} aria-hidden="true" />
							</button>
						</header>
						<div className={styles.portalDialogBody}>
							<ModalExploradorArchivos
								archivos={pickerFiles}
								seleccion={{
									seleccionadoId: dialogSelectionId,
									onSeleccionar: (archivo) => setDialogSelectionId(archivo.id),
								}}
							/>
						</div>
						<footer className={styles.portalDialogActions}>
							<button
								type="button"
								className={styles.secondary}
								onClick={closePicker}
							>
								Cancelar
							</button>
							<button
								type="button"
								className={styles.primary}
								disabled={!dialogSelectionId}
								onClick={confirmPicker}
							>
								Abrir
							</button>
						</footer>
					</div>
				</div>
			) : null}
		</div>
	)
}
