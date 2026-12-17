import {
	ACTIVITY_SCHEMA_VERSION,
	type ActivityEventInput,
	type ActivityEventOutcome,
	type ActivityEventRecord,
	type ActivityEventType,
	type ActivityNoteType,
	type ActivityResourceRef,
} from '@cybersim/scenario-contract'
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
import type { Escenario } from '../../../shared/types/EscenarioTypes'
import { useEscenario } from '../../common/contexts'
import {
	authToken,
	downloadRegistryExport,
	RegistryApiError,
	registryRequest,
	saveBlob,
} from './core/api'
import { registryErrorMessage } from './core/errorMessages'
import { generalRef, scopeKeyOf } from './core/resources'
import { isTerminalAttemptError } from './core/sessionConflict'
import {
	ActivityStorage,
	type StoredDraft,
	type StoredEvent,
	type StoredOperation,
} from './core/storage'

export interface ActivityNoteRevision {
	readonly id: string
	readonly noteId: string
	readonly revision: number
	readonly text: string
	readonly noteType?: ActivityNoteType
	readonly resourceRefs: readonly ActivityResourceRef[]
	readonly authorRole: 'student'
	readonly operationId: string
	readonly clientCreatedAt: string | null
	readonly createdAtServer: string
	readonly previousRevision: number | null
	readonly context: Readonly<Record<string, unknown>>
}

export interface ActivityNote {
	readonly id: string
	readonly attemptId: string
	readonly scopeKey: string
	readonly title: string | null
	readonly state: 'active' | 'archived'
	readonly currentRevision: number
	readonly createdAt: string
	readonly updatedAt: string
	readonly archivedAt: string | null
	readonly revisions: readonly ActivityNoteRevision[]
}

export interface ActivityDiagnosis {
	readonly id: string
	readonly attemptId: string
	readonly kind: 'initial' | 'amendment' | 'explanation'
	readonly revision: number
	readonly text: string
	readonly citedRefs: readonly ActivityResourceRef[]
	readonly context: Readonly<Record<string, unknown>>
	readonly operationId: string
	readonly sealedAtServer: string
	readonly previousDiagnosisId: string | null
}

export interface ActivityDelivery {
	readonly id: string
	readonly attemptId: string
	readonly deliveredAtServer: string
	readonly snapshotVersion: number
	readonly snapshot: Readonly<Record<string, unknown>>
	readonly contentHash: string
	readonly cutoffServerSequence: number
	readonly receipt: Readonly<Record<string, unknown>>
	readonly limits: Readonly<Record<string, unknown>>
}

function isApiError(cause: unknown): cause is RegistryApiError {
	return cause instanceof RegistryApiError
}

const SESSION_LEASE_HEARTBEAT_MS = 30_000
const FLUSH_DEBOUNCE_MS = 1_200
const DRAFT_DEBOUNCE_MS = 450
const REMOTE_DRAFT_DEBOUNCE_MS = 2_500

function sequenceStorageKey(sessionId: string): string {
	return `cybersim:registro:seq:${sessionId}`
}

function readClientSequence(sessionId: string): number {
	try {
		const value = Number(localStorage.getItem(sequenceStorageKey(sessionId)))
		return Number.isSafeInteger(value) && value > 0 ? value : 0
	} catch {
		return 0
	}
}

function writeClientSequence(sessionId: string, value: number): void {
	try {
		localStorage.setItem(sequenceStorageKey(sessionId), String(value))
	} catch {
		// The in-memory counter still keeps the session consistent.
	}
}

/**
 * `clientSequence` must be unique inside a session. The counter is persisted so
 * a reload of the same writer session never reuses a sequence already stored.
 */
function bumpClientSequence(
	sequenceRef: { current: number },
	sessionId: string,
): number {
	const value = sequenceRef.current++
	writeClientSequence(sessionId, sequenceRef.current)
	return value
}

async function initialClientSequence(
	storage: ActivityStorage,
	attemptId: string,
	sessionId: string,
	floor = 0,
): Promise<number> {
	const events = await storage.listEvents(attemptId)
	const maxQueued = events
		.filter((entry) => entry.event.sessionId === sessionId)
		.reduce((max, entry) => Math.max(max, entry.event.clientSequence), -1)
	return Math.max(floor + 1, readClientSequence(sessionId), maxQueued + 1)
}

export type RegistryStatus =
	| 'initializing'
	| 'ready'
	| 'course-selection'
	| 'other-session'
	| 'auth-required'
	| 'blocked'
	| 'error'

export type SyncState =
	| 'synchronized'
	| 'pending'
	| 'offline'
	| 'blocked'
	| 'conflict'

export type EditorState =
	| 'clean'
	| 'draft'
	| 'saving'
	| 'saved'
	| 'error'
	| 'conflict'

export interface AnnotationSession {
	readonly refs: readonly ActivityResourceRef[]
	readonly scopeKey: string
	readonly noteId: string | null
	readonly expectedRevision: number | null
	readonly title: string
	readonly text: string
	readonly noteType: ActivityNoteType
	readonly editorState: EditorState
	readonly message: string | null
}

export interface AnnotationTargetDescriptor {
	readonly refs: readonly ActivityResourceRef[]
	readonly title: string
}

export interface ActivityRegistry {
	readonly status: RegistryStatus
	readonly ready: boolean
	readonly attemptId: string | null
	readonly scenarioSlug: string | null
	readonly modality: 'evaluation' | 'practice' | null
	readonly syncState: SyncState
	readonly pendingCount: number
	readonly storageDurable: boolean
	readonly storageWarning: string | null
	readonly requiresWriterRecovery: boolean
	readonly error: string | null
	readonly courses: readonly { id: number; nombre: string }[]
	readonly notes: readonly ActivityNote[]
	readonly activity: readonly ActivityEventRecord[]
	readonly activityCursor: number | null
	readonly diagnosis: readonly ActivityDiagnosis[]
	readonly delivery: ActivityDelivery | null
	readonly annotation: AnnotationSession | null
	readonly bitacoraOpen: boolean
	readonly annotationMode: boolean
	readonly setAnnotationMode: (open: boolean) => void
	readonly toggleAnnotationMode: () => void
	readonly registerAnnotationTarget: (
		id: string,
		target: AnnotationTargetDescriptor,
	) => () => void
	readonly canWrite: boolean
	readonly readOnly: boolean
	readonly record: (
		type: ActivityEventType,
		refs: readonly ActivityResourceRef[],
		payload: Readonly<
			Record<string, string | number | boolean | null | readonly string[]>
		>,
		options?: {
			readonly outcome?: ActivityEventOutcome
			readonly correlationId?: string
			readonly phaseId?: string
		},
	) => Promise<void>
	readonly openAnnotation: (
		refs: readonly ActivityResourceRef[],
		title?: string,
	) => Promise<void>
	readonly openGeneralAnnotation: () => Promise<void>
	readonly openNote: (note: ActivityNote) => void
	readonly updateAnnotationText: (text: string) => void
	readonly updateAnnotationType: (noteType: ActivityNoteType) => void
	readonly saveAnnotation: () => Promise<void>
	readonly closeAnnotation: () => void
	readonly setBitacoraOpen: (open: boolean) => void
	readonly refreshNotes: () => Promise<void>
	readonly refreshActivity: () => Promise<void>
	readonly loadMoreActivity: () => Promise<void>
	readonly refreshDiagnosis: () => Promise<void>
	readonly saveDiagnosis: (
		kind: 'initial' | 'amendment' | 'explanation',
		text: string,
		refs: readonly ActivityResourceRef[],
		context?: Readonly<Record<string, unknown>>,
	) => Promise<ActivityDiagnosis | null>
	readonly prepareDelivery: () => Promise<DeliveryPreparationView | null>
	readonly confirmDelivery: () => Promise<ActivityDelivery | null>
	readonly linkLedgerAttempt: (ledgerAttemptId: string) => Promise<void>
	readonly continueHere: () => Promise<void>
	readonly requireSignIn: () => void
	readonly retry: () => void
	readonly selectCourse: (courseId: number) => Promise<void>
	readonly startPractice: () => void
	readonly downloadOwn: () => Promise<void>
}

export interface DeliveryPreparationView {
	readonly attemptId: string
	readonly pendingDrafts: number
	readonly syncNote: string
	readonly notes: readonly {
		id: string
		title: string | null
		currentRevision: number
	}[]
	readonly diagnosis: readonly { id: string; kind: string; revision: number }[]
	readonly ledger: { id: string; status: string; delivered: boolean } | null
}

const ActivityRegistryContext = createContext<ActivityRegistry | undefined>(
	undefined,
)

function readStudentId(): number | null {
	try {
		const user = JSON.parse(localStorage.getItem('user') ?? 'null') as {
			id_estudiante?: number
		} | null
		return typeof user?.id_estudiante === 'number' ? user.id_estudiante : null
	} catch {
		return null
	}
}

function readScenarioMeta(escenario: Escenario | null) {
	if (!escenario) return null
	return {
		slug: escenario.slug,
		revisionId: escenario.contentHash || undefined,
		contentHash: escenario.contentHash || undefined,
		caseId: escenario.exercise?.caseId,
	}
}

function randomId(): string {
	const cryptoObject = globalThis.crypto
	if (cryptoObject && 'randomUUID' in cryptoObject)
		return cryptoObject.randomUUID()
	return `id-${Date.now()}-${Math.random().toString(36).slice(2)}`
}

function storageKey(account: number, suffix: string): string {
	return `cybersim:registro:${account}:${suffix}`
}

function readStored(key: string): string | null {
	try {
		return localStorage.getItem(key)
	} catch {
		return null
	}
}

function writeStored(key: string, value: string): void {
	try {
		localStorage.setItem(key, value)
	} catch {
		// The provider reports the failure through sync state.
	}
}

class RetryableError extends Error {
	constructor(
		readonly delayMs: number,
		message: string,
	) {
		super(message)
	}
}

class StopFlushError extends Error {
	constructor(
		readonly sync: SyncState,
		message: string,
	) {
		super(message)
	}
}

export function ActivityRegistryProvider({
	children,
}: {
	readonly children: ReactNode
}) {
	const { escenario } = useEscenario()
	const studentId = readStudentId()
	const scenarioMeta = readScenarioMeta(escenario)

	const [registryStatus, setStatus] = useState<RegistryStatus>('initializing')
	const [signInRequired, setSignInRequired] = useState(false)
	const status = signInRequired ? 'auth-required' : registryStatus
	const [attempt, setAttempt] = useState<{
		id: string
		modality: 'evaluation' | 'practice'
		manual: boolean
	} | null>(null)
	const [courses, setCourses] = useState<
		readonly { id: number; nombre: string }[]
	>([])
	const [syncState, setSyncState] = useState<SyncState>('pending')
	const [pendingCount, setPendingCount] = useState(0)
	const [storageDurable, setStorageDurable] = useState(true)
	const [storageWarning, setStorageWarning] = useState<string | null>(null)
	const [requiresWriterRecovery, setRequiresWriterRecovery] = useState(false)
	const [error, setError] = useState<string | null>(null)
	const [notes, setNotes] = useState<readonly ActivityNote[]>([])
	const [activity, setActivity] = useState<readonly ActivityEventRecord[]>([])
	const [activityCursor, setActivityCursor] = useState<number | null>(null)
	const [diagnosis, setDiagnosis] = useState<readonly ActivityDiagnosis[]>([])
	const [delivery, setDelivery] = useState<ActivityDelivery | null>(null)
	const [annotation, setAnnotation] = useState<AnnotationSession | null>(null)
	const [bitacoraOpen, setBitacoraOpen] = useState(false)
	const [annotationMode, setAnnotationModeState] = useState(false)
	const [retryToken, setRetryToken] = useState(0)
	const [readOnly, setReadOnly] = useState(false)

	const storageRef = useRef<ActivityStorage | null>(null)
	const attemptRef = useRef<string | null>(null)
	const sessionRef = useRef<{ id: string; generation: number } | null>(null)
	const sequenceRef = useRef(0)
	const sequenceFloorRef = useRef(0)
	const startedRef = useRef(false)
	const flushingRef = useRef(false)
	const signInRequiredRef = useRef(false)
	const flushTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
	const draftTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
	const remoteDraftTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
	const backoffRef = useRef(0)
	const savingNoteRef = useRef(false)
	const annotationRef = useRef<AnnotationSession | null>(null)
	annotationRef.current = annotation
	const annotationTargetsRef = useRef(
		new Map<string, AnnotationTargetDescriptor>(),
	)
	const hoveredAnnotationTargetRef = useRef<HTMLElement | null>(null)

	const attemptId = attempt?.id ?? null
	const canWrite =
		status === 'ready' &&
		attempt !== null &&
		!readOnly &&
		!requiresWriterRecovery &&
		(attempt.modality === 'practice' || storageDurable)

	const setAnnotationMode = useCallback(
		(open: boolean) => {
			setAnnotationModeState(open && canWrite)
		},
		[canWrite],
	)

	const toggleAnnotationMode = useCallback(() => {
		setAnnotationModeState((open) => (open ? false : canWrite))
	}, [canWrite])

	const registerAnnotationTarget = useCallback(
		(id: string, target: AnnotationTargetDescriptor) => {
			annotationTargetsRef.current.set(id, target)
			return () => {
				annotationTargetsRef.current.delete(id)
			}
		},
		[],
	)

	useEffect(() => {
		if (canWrite) return
		setAnnotationModeState(false)
	}, [canWrite])

	const requireSignIn = useCallback(() => {
		if (signInRequiredRef.current) return
		signInRequiredRef.current = true
		if (flushTimer.current) clearTimeout(flushTimer.current)
		if (remoteDraftTimer.current) clearTimeout(remoteDraftTimer.current)
		setSignInRequired(true)
		setSyncState('blocked')
	}, [])

	const refreshPending = useCallback(async (): Promise<number> => {
		const storage = storageRef.current
		const id = attemptRef.current
		if (!storage || !id) {
			setPendingCount(0)
			return 0
		}
		const [events, operations] = await Promise.all([
			storage.listEvents(id),
			storage.listOperations(id),
		])
		const total = events.length + operations.length
		setPendingCount(total)
		return total
	}, [])

	const sendOperation = useCallback(
		async (operation: StoredOperation): Promise<unknown> => {
			const id = operation.attemptId
			const body = {
				...operation.body,
				sessionId: sessionRef.current?.id,
				generation: sessionRef.current?.generation,
			}
			switch (operation.kind) {
				case 'save-note':
					return registryRequest(`/${id}/notes`, { body })
				case 'archive-note':
					return registryRequest(
						`/${id}/notes/${String(operation.body.noteId)}/archive`,
						{ body },
					)
				case 'restore-note':
					return registryRequest(
						`/${id}/notes/${String(operation.body.noteId)}/restore`,
						{ body },
					)
				case 'diagnosis':
					return registryRequest(`/${id}/diagnosis`, { body })
				case 'delivery':
					return registryRequest(`/${id}/delivery/confirm`, { body })
				default:
					throw new Error(`Operación desconocida: ${operation.kind}`)
			}
		},
		[],
	)

	const loadNotes = useCallback(async (id: string): Promise<ActivityNote[]> => {
		const response = (await registryRequest<{ notes: ActivityNote[] }>(
			`/${id}/notes?includeArchived=1`,
		)) as { notes: ActivityNote[] }
		return response.notes
	}, [])

	/**
	 * A 409 is not a decision for the student. Rebase the queued operation on the
	 * latest server revision (notes) or drop it when the server already applied it.
	 * Returns false only when the operation cannot be reconciled and must not block
	 * the rest of the queue.
	 */
	const rebaseOperation = useCallback(
		async (operation: StoredOperation): Promise<boolean> => {
			const storage = storageRef.current
			const id = attemptRef.current
			if (!storage || !id) return false
			if (
				operation.kind === 'save-note' ||
				operation.kind === 'archive-note' ||
				operation.kind === 'restore-note'
			) {
				const noteId = operation.body.noteId
				if (typeof noteId !== 'string') return false
				const notes = await loadNotes(id)
				const note = notes.find((entry) => entry.id === noteId)
				if (!note) return false
				const operationId = randomId()
				await storage.putOperation({
					...operation,
					id: operationId,
					body: {
						...operation.body,
						operationId,
						expectedRevision: note.currentRevision,
					},
				})
				await storage.deleteOperation(operation.id)
				return true
			}
			if (operation.kind === 'diagnosis') {
				const response = (await registryRequest<{
					diagnosis: ActivityDiagnosis[]
				}>(`/${id}/diagnosis`)) as { diagnosis: ActivityDiagnosis[] }
				if (
					response.diagnosis.some((entry) => entry.operationId === operation.id)
				) {
					await storage.deleteOperation(operation.id)
					return true
				}
				const operationId = randomId()
				await storage.putOperation({
					...operation,
					id: operationId,
					body: { ...operation.body, operationId },
				})
				await storage.deleteOperation(operation.id)
				return true
			}
			if (operation.kind === 'delivery') {
				const response = (await registryRequest<{
					delivery: ActivityDelivery | null
				}>(`/${id}/delivery`)) as { delivery: ActivityDelivery | null }
				if (response.delivery) {
					setDelivery(response.delivery)
					await storage.deleteOperation(operation.id)
					return true
				}
			}
			return false
		},
		[loadNotes],
	)

	const applyNote = useCallback((note: ActivityNote) => {
		setNotes((previous) => {
			const next = previous.filter((entry) => entry.id !== note.id)
			return [note, ...next].sort((a, b) =>
				b.updatedAt.localeCompare(a.updatedAt),
			)
		})
	}, [])

	const flush = useCallback(async () => {
		const storage = storageRef.current
		const id = attemptRef.current
		if (!storage || !id || flushingRef.current || signInRequiredRef.current)
			return
		if (typeof navigator !== 'undefined' && navigator.onLine === false) {
			setSyncState('offline')
			return
		}
		flushingRef.current = true
		try {
			let progressed = false
			let rebased = false
			const operations = await storage.listOperations(id)
			for (const operation of operations) {
				if (signInRequiredRef.current) return
				try {
					const result = (await sendOperation(operation)) as {
						note?: ActivityNote
						diagnosis?: ActivityDiagnosis
						delivery?: ActivityDelivery
					}
					if (result.note) applyNote(result.note)
					if (result.diagnosis) {
						setDiagnosis((previous) => [
							...previous,
							result.diagnosis as ActivityDiagnosis,
						])
					}
					if (result.delivery) setDelivery(result.delivery)
					if (operation.kind === 'save-note' && result.note) {
						await storage.deleteDraft(
							`${id}:${String(operation.body.scopeKey)}`,
						)
					}
					await storage.deleteOperation(operation.id)
					progressed = true
				} catch (cause) {
					if (isApiError(cause) && cause.status === 409) {
						if (await rebaseOperation(operation)) {
							progressed = true
							rebased = true
							continue
						}
						// One irreconcilable operation must not block the whole queue.
						await storage.putOperationDead({
							...operation,
							error: 'No se pudo reconciliar la operación con el servidor.',
						})
						await storage.deleteOperation(operation.id)
						setError(
							'Una operación quedó en cuarentena; el resto del registro continúa.',
						)
						continue
					}
					throw cause
				}
			}
			if (rebased) {
				if (flushTimer.current) clearTimeout(flushTimer.current)
				flushTimer.current = setTimeout(() => void flush(), 250)
			}

			const events = await storage.listEvents(id)
			if (events.length > 0) {
				const batch: StoredEvent[] = []
				let bytes = 0
				for (const entry of events) {
					const size = new TextEncoder().encode(
						JSON.stringify(entry.event),
					).length
					if (size > 64 * 1024) {
						await storage.deleteEvents([entry.id])
						await storage.putDead({
							...entry,
							error: 'event exceeds 64 KiB',
						})
						continue
					}
					if (
						batch.length > 0 &&
						(batch.length >= 50 || bytes + size > 512 * 1024)
					) {
						break
					}
					batch.push(entry)
					bytes += size
				}
				if (batch.length > 0) {
					if (signInRequiredRef.current) return
					const current = sessionRef.current
					if (!current) {
						throw new StopFlushError(
							'blocked',
							'La sesión de registro no está abierta. Recarga para continuar.',
						)
					}
					// Events queued by a previous session keep their own sequence, so
					// they are stamped with the current writer before sending.
					const outgoing: StoredEvent[] = []
					for (const entry of batch) {
						if (
							entry.event.sessionId === current.id &&
							entry.event.clientSequence > sequenceFloorRef.current
						) {
							outgoing.push(entry)
							continue
						}
						const restamped: StoredEvent = {
							...entry,
							event: {
								...entry.event,
								sessionId: current.id,
								clientSequence: bumpClientSequence(sequenceRef, current.id),
							},
						}
						await storage.putEvent(restamped)
						outgoing.push(restamped)
					}
					let response: {
						accepted: string[]
						rejected: { eventId: string; errors: string[] }[]
					}
					try {
						response = (await registryRequest<{
							accepted: string[]
							rejected: { eventId: string; errors: string[] }[]
						}>(`/${id}/events`, {
							body: {
								sessionId: current.id,
								generation: current.generation,
								events: outgoing.map((entry) => entry.event),
							},
						})) as {
							accepted: string[]
							rejected: { eventId: string; errors: string[] }[]
						}
					} catch (cause) {
						if (isApiError(cause) && cause.status === 409) {
							// A sequence conflict is recoverable: keep the event ids and send
							// them again with fresh sequences instead of blocking the log.
							const restampedOutgoing: StoredEvent[] = []
							for (const entry of outgoing) {
								const restamped: StoredEvent = {
									...entry,
									event: {
										...entry.event,
										sessionId: current.id,
										clientSequence: bumpClientSequence(sequenceRef, current.id),
									},
								}
								await storage.putEvent(restamped)
								restampedOutgoing.push(restamped)
							}
							outgoing.length = 0
							outgoing.push(...restampedOutgoing)
							try {
								response = (await registryRequest<{
									accepted: string[]
									rejected: { eventId: string; errors: string[] }[]
								}>(`/${id}/events`, {
									body: {
										sessionId: current.id,
										generation: current.generation,
										events: outgoing.map((entry) => entry.event),
									},
								})) as {
									accepted: string[]
									rejected: { eventId: string; errors: string[] }[]
								}
							} catch {
								throw new RetryableError(
									2_000,
									'El registro se reorganizará y reintentará.',
								)
							}
						} else if (isApiError(cause)) {
							if (cause.status === 401) throw cause
							if (cause.status === 403 || cause.status === 404) {
								throw new StopFlushError(
									'blocked',
									'El intento no está disponible para esta cuenta. No se recreará automáticamente.',
								)
							}
							if (cause.status === 413) {
								throw new RetryableError(
									2_000,
									'Lote demasiado grande; se dividirá.',
								)
							}
							if (cause.status === 422) {
								throw new RetryableError(
									2_000,
									'El lote contiene un elemento inválido.',
								)
							}
							if (cause.status === 429) {
								throw new RetryableError(5_000, 'Demasiadas peticiones.')
							}
							if (cause.status >= 500) {
								throw new RetryableError(5_000, 'Servidor no disponible.')
							}
							throw new RetryableError(3_000, 'Sin conexión con el servidor.')
						} else {
							throw new RetryableError(3_000, 'Sin conexión con el servidor.')
						}
					}
					await storage.deleteEvents(response.accepted)
					for (const rejected of response.rejected) {
						const entry = outgoing.find(
							(item) => item.event.eventId === rejected.eventId,
						)
						if (entry) {
							await storage.deleteEvents([entry.id])
							await storage.putDead({
								...entry,
								error: rejected.errors.join('; '),
							})
						}
					}
					progressed = true
					if (response.rejected.length > 0) {
						setError(
							'Algunos eventos fueron rechazados y se conservaron en cuarentena.',
						)
					}
				}
			}

			const remaining = await refreshPending()
			if (progressed) backoffRef.current = 0
			setSyncState(remaining > 0 ? 'pending' : 'synchronized')
		} catch (cause) {
			if (isApiError(cause) && cause.status === 401) {
				requireSignIn()
				return
			}
			if (signInRequiredRef.current) return
			if (cause instanceof StopFlushError) {
				setSyncState(cause.sync)
				setError(cause.message)
				return
			}
			if (cause instanceof RetryableError) {
				setSyncState('offline')
				const attemptNumber = Math.min(backoffRef.current + 1, 6)
				backoffRef.current = attemptNumber
				const delay = cause.delayMs * 2 ** attemptNumber + Math.random() * 1_000
				if (flushTimer.current) clearTimeout(flushTimer.current)
				flushTimer.current = setTimeout(() => void flush(), delay)
				return
			}
			setSyncState('offline')
			setError(registryErrorMessage(cause, 'Fallo de sincronización'))
		} finally {
			flushingRef.current = false
		}
	}, [applyNote, refreshPending, requireSignIn, sendOperation])

	const scheduleFlush = useCallback(
		(delay = FLUSH_DEBOUNCE_MS) => {
			if (signInRequiredRef.current) return
			if (flushTimer.current) clearTimeout(flushTimer.current)
			flushTimer.current = setTimeout(() => void flush(), delay)
		},
		[flush],
	)

	const record = useCallback(
		async (
			type: ActivityEventType,
			refs: readonly ActivityResourceRef[],
			payload: Readonly<
				Record<string, string | number | boolean | null | readonly string[]>
			>,
			options: {
				readonly outcome?: ActivityEventOutcome
				readonly correlationId?: string
				readonly phaseId?: string
			} = {},
		) => {
			const storage = storageRef.current
			const id = attemptRef.current
			const session = sessionRef.current
			if (!storage || !id || !session || signInRequiredRef.current) return
			const event: ActivityEventInput = {
				eventId: randomId(),
				sessionId: session.id,
				clientSequence: bumpClientSequence(sequenceRef, session.id),
				type,
				schemaVersion: ACTIVITY_SCHEMA_VERSION,
				resourceRefs: refs,
				correlationId: options.correlationId,
				occurredAtClient: new Date().toISOString(),
				elapsedMonotonicMs: Math.max(
					0,
					Math.round(
						typeof performance !== 'undefined' ? performance.now() : 0,
					),
				),
				origin: 'client-observation',
				outcome: options.outcome,
				phaseId: options.phaseId,
				payload,
			}
			await storage.putEvent({
				id: event.eventId,
				attemptId: id,
				event,
				createdAt: new Date().toISOString(),
			})
			await refreshPending()
			scheduleFlush()
		},
		[refreshPending, scheduleFlush],
	)

	const fetchNotes = useCallback(async (id: string, includeArchived = true) => {
		const response = (await registryRequest<{ notes: ActivityNote[] }>(
			`/${id}/notes${includeArchived ? '?includeArchived=1' : ''}`,
		)) as { notes: ActivityNote[] }
		setNotes(response.notes)
		if (annotationRef.current) {
			const current = response.notes.find(
				(entry) => entry.id === annotationRef.current?.noteId,
			)
			if (current) {
				const latest = current.revisions.at(-1)
				if (latest) {
					setAnnotation((previous) =>
						previous
							? {
									...previous,
									text: latest.text,
									expectedRevision: current.currentRevision,
									editorState: 'clean',
									message: null,
								}
							: previous,
					)
				}
			}
		}
	}, [])

	const refreshNotes = useCallback(async () => {
		if (!attemptRef.current) return
		await fetchNotes(attemptRef.current)
	}, [fetchNotes])

	const refreshActivity = useCallback(async () => {
		if (!attemptRef.current) return
		const response = (await registryRequest<{
			events: ActivityEventRecord[]
			nextCursor: number | null
		}>(`/${attemptRef.current}/events?limit=50`)) as {
			events: ActivityEventRecord[]
			nextCursor: number | null
		}
		setActivity(response.events)
		setActivityCursor(response.nextCursor)
	}, [])

	const loadMoreActivity = useCallback(async () => {
		if (!attemptRef.current || activityCursor === null) return
		const response = (await registryRequest<{
			events: ActivityEventRecord[]
			nextCursor: number | null
		}>(`/${attemptRef.current}/events?cursor=${activityCursor}&limit=50`)) as {
			events: ActivityEventRecord[]
			nextCursor: number | null
		}
		setActivity((previous) => [...previous, ...response.events])
		setActivityCursor(response.nextCursor)
	}, [activityCursor])

	const refreshDiagnosis = useCallback(async () => {
		if (!attemptRef.current) return
		const response = (await registryRequest<{
			diagnosis: ActivityDiagnosis[]
		}>(`/${attemptRef.current}/diagnosis`)) as {
			diagnosis: ActivityDiagnosis[]
		}
		setDiagnosis(response.diagnosis)
	}, [])

	const bootstrap = useCallback(async () => {
		if (!studentId || !scenarioMeta) {
			setStatus('blocked')
			setError('No se pudo identificar al estudiante o el escenario actual.')
			return
		}
		setStatus('initializing')
		setError(null)
		const storage = await ActivityStorage.open(String(studentId))
		storageRef.current = storage
		setStorageDurable(storage.durable)
		if (!storage.durable) {
			setStorageWarning(
				'El almacenamiento de este navegador no está disponible. Los cambios no pueden conservarse localmente.',
			)
		}
		const attemptKey = storageKey(studentId, `attempt:${scenarioMeta.slug}`)
		const creationKeyStorage = storageKey(
			studentId,
			`creation:${scenarioMeta.slug}`,
		)
		const modalityStorage = storageKey(
			studentId,
			`modality:${scenarioMeta.slug}`,
		)
		const courseStorage = storageKey(studentId, `course:${scenarioMeta.slug}`)
		const storedCourse = readStored(courseStorage)
		const storedModality = readStored(modalityStorage)
		const modality: 'evaluation' | 'practice' =
			storedModality === 'practice' ? 'practice' : 'evaluation'
		const initialCourseId =
			storedCourse && Number.isInteger(Number(storedCourse))
				? Number(storedCourse)
				: undefined
		const creationKey = `v1:${studentId}:${scenarioMeta.slug}`

		type AttemptView = {
			id: string
			modality: 'evaluation' | 'practice'
			status?: string
			scenarioSlug?: string
			courseId?: number | null
			creationKey?: string
		}
		type AttemptSummary = {
			attemptId: string
			scenarioSlug: string
			status?: string
			modality: 'evaluation' | 'practice'
			courseId?: number | null
		}
		const getAttempt = async (id: string) =>
			(
				await registryRequest<{ attempt: AttemptView }>(
					`/${encodeURIComponent(id)}`,
				)
			).attempt
		const listAttempts = async () =>
			(await registryRequest<{ attempts: AttemptSummary[] }>('/')).attempts
		const create = async (courseId?: number) => {
			const response = (await registryRequest<{
				attempt: AttemptView
				replayed: boolean
			}>('/', {
				body: {
					creationKey,
					scenarioSlug: scenarioMeta.slug,
					scenarioRevisionId: scenarioMeta.revisionId,
					scenarioContentHash: scenarioMeta.contentHash,
					caseId: scenarioMeta.caseId,
					modality,
					courseId,
					appVersion: '5.0.0',
					instrumentationVersion: 'activity-instrumentation-1',
					storageVersion: 1,
				},
			})) as {
				attempt: AttemptView
				replayed: boolean
			}
			return response.attempt
		}
		const createWithRecovery = async (
			courseId?: number,
		): Promise<AttemptView | null> => {
			try {
				return await create(courseId)
			} catch (cause) {
				if (
					isApiError(cause) &&
					cause.status === 403 &&
					cause.code === 'COURSE_FORBIDDEN' &&
					courseId !== undefined
				) {
					writeStored(courseStorage, '')
					return createWithRecovery(undefined)
				}
				if (
					isApiError(cause) &&
					cause.status === 409 &&
					cause.code === 'CREATION_CONFLICT'
				) {
					const existingId = (
						cause.details as { existingAttemptId?: unknown } | undefined
					)?.existingAttemptId
					if (typeof existingId !== 'string' || !existingId) throw cause
					return getAttempt(existingId)
				}
				if (
					isApiError(cause) &&
					cause.status === 409 &&
					(cause.code === 'COURSE_SELECTION_REQUIRED' ||
						cause.code === 'COURSE_REQUIRED_FOR_EVALUATION')
				) {
					const details = cause.details as
						| { courses?: { id: number; nombre: string }[] }
						| undefined
					setCourses(details?.courses ?? [])
					setStatus('course-selection')
					return null
				}
				throw cause
			}
		}

		try {
			const serverAttempts = await listAttempts()
			const matchingAttempt = serverAttempts.find(
				(entry) => entry.scenarioSlug === scenarioMeta.slug,
			)
			let created: AttemptView
			if (matchingAttempt) {
				created = await getAttempt(matchingAttempt.attemptId)
			} else {
				writeStored(creationKeyStorage, creationKey)
				const newAttempt = await createWithRecovery(initialCourseId)
				if (!newAttempt) return
				created = newAttempt
			}
			const previousAttemptId = readStored(attemptKey)
			const attemptsToClear = new Set(
				[previousAttemptId, created.id].filter((value): value is string =>
					Boolean(value),
				),
			)
			for (const attemptId of attemptsToClear)
				await storage.clearAttempt(attemptId)
			attemptRef.current = created.id
			writeStored(attemptKey, created.id)
			writeStored(modalityStorage, created.modality)
			writeStored(creationKeyStorage, created.creationKey ?? creationKey)
			writeStored(
				courseStorage,
				created.courseId === null || created.courseId === undefined
					? ''
					: String(created.courseId),
			)
			setAttempt({
				id: created.id,
				modality: created.modality,
				manual: false,
			})
			const terminal =
				created.status === 'delivered' || created.status === 'abandoned'
			setReadOnly(terminal)
			if (terminal) {
				setStatus('ready')
				await Promise.all([
					fetchNotes(created.id),
					refreshActivity(),
					refreshDiagnosis(),
				])
				await refreshPending()
				return
			}
			const sessionKey = `cybersim:registro:session:${created.id}`
			const openSession = async (sessionId: string) => {
				sessionStorage.setItem(sessionKey, sessionId)
				sessionRef.current = { id: sessionId, generation: 0 }
				return registryRequest<{
					session: { id: string; generation: number }
					lastClientSequence?: number
				}>(`/${created.id}/sessions`, {
					body: { sessionId, clientKind: 'web' },
				})
			}
			try {
				let opened: Awaited<ReturnType<typeof openSession>>
				try {
					opened = await openSession(
						sessionStorage.getItem(sessionKey) ?? randomId(),
					)
				} catch (cause) {
					if (
						!isApiError(cause) ||
						cause.status !== 409 ||
						(cause.code !== 'SESSION_CLOSED' &&
							cause.code !== 'STALE_WRITER_SESSION')
					)
						throw cause
					opened = await openSession(randomId())
				}
				sessionRef.current = {
					id: opened.session.id,
					generation: opened.session.generation,
				}
				sequenceFloorRef.current = opened.lastClientSequence ?? 0
				sequenceRef.current = await initialClientSequence(
					storage,
					created.id,
					opened.session.id,
					sequenceFloorRef.current,
				)
				setStatus('ready')
				await Promise.all([
					fetchNotes(created.id),
					refreshActivity(),
					refreshDiagnosis(),
				])
				await refreshPending()
				scheduleFlush(300)
			} catch (cause) {
				if (
					isApiError(cause) &&
					cause.status === 409 &&
					cause.code === 'WRITER_CONFLICT'
				) {
					setRequiresWriterRecovery(true)
					setStatus('other-session')
					return
				}
				throw cause
			}
		} catch (cause) {
			if (isApiError(cause)) {
				if (cause.status === 401) {
					requireSignIn()
					return
				}
				if (cause.status === 403) {
					setStatus('blocked')
					setError(
						'No tienes acceso a este intento. No se creará otro automáticamente.',
					)
					return
				}
				if (cause.status === 404) {
					writeStored(storageKey(studentId, `attempt:${scenarioMeta.slug}`), '')
					setError('El intento ya no existe. Reintenta para crear uno nuevo.')
					setStatus('error')
					return
				}
			}
			setStatus('error')
			setError(registryErrorMessage(cause, 'No se pudo iniciar el registro.'))
		}
	}, [
		fetchNotes,
		refreshActivity,
		refreshDiagnosis,
		refreshPending,
		requireSignIn,
		scheduleFlush,
		scenarioMeta,
		studentId,
	])

	useEffect(() => {
		if (startedRef.current) return
		startedRef.current = true
		void bootstrap()
	}, [bootstrap, retryToken])

	useEffect(() => {
		if (!attemptId || status !== 'ready' || readOnly) return
		const heartbeat = setInterval(() => {
			const session = sessionRef.current
			if (!session || signInRequiredRef.current) return
			void registryRequest(`/${attemptId}/sessions/${session.id}/heartbeat`, {
				body: { generation: session.generation },
			}).catch((cause) => {
				if (isApiError(cause) && cause.status === 401) {
					requireSignIn()
				} else if (isTerminalAttemptError(cause)) {
					setReadOnly(true)
					setRequiresWriterRecovery(false)
					setStatus('ready')
				} else if (isApiError(cause) && cause.status === 409) {
					setRequiresWriterRecovery(true)
					setStatus('other-session')
				}
			})
		}, SESSION_LEASE_HEARTBEAT_MS)
		const online = () => {
			if (signInRequiredRef.current) return
			setSyncState('pending')
			void flush()
		}
		const offline = () => setSyncState('offline')
		window.addEventListener('online', online)
		window.addEventListener('offline', offline)
		return () => {
			clearInterval(heartbeat)
			window.removeEventListener('online', online)
			window.removeEventListener('offline', offline)
		}
	}, [attemptId, flush, readOnly, requireSignIn, status])

	useEffect(() => {
		const onVisibility = () => {
			void record('tab.visibility.changed', [], {
				state: document.visibilityState,
			})
			if (document.visibilityState === 'hidden') void flush()
		}
		const onFocus = () => {
			void record('window.focus.changed', [], { state: 'focused' })
		}
		const onBlur = () => {
			void record('window.focus.changed', [], { state: 'blurred' })
		}
		document.addEventListener('visibilitychange', onVisibility)
		window.addEventListener('focus', onFocus)
		window.addEventListener('blur', onBlur)
		return () => {
			document.removeEventListener('visibilitychange', onVisibility)
			window.removeEventListener('focus', onFocus)
			window.removeEventListener('blur', onBlur)
		}
	}, [flush, record])

	const openAnnotation = useCallback(
		async (refs: readonly ActivityResourceRef[], title?: string) => {
			if (!canWrite) return
			setAnnotationModeState(false)
			const scopeKey = scopeKeyOf(refs)
			let text = ''
			let noteType: ActivityNoteType = 'observation'
			const storage = storageRef.current
			const id = attemptRef.current
			if (storage && id) {
				const local = await storage.getDraft(`${id}:${scopeKey}`)
				if (local) {
					text = local.text
					noteType = local.noteType ?? 'observation'
				}
				try {
					const response = (await registryRequest<{ drafts: StoredDraft[] }>(
						`/${id}/drafts`,
					)) as { drafts: StoredDraft[] }
					const remote = response.drafts.find(
						(entry) => entry.scopeKey === scopeKey,
					)
					// Drafts are last-write-wins: present the newest copy, no prompt.
					if (remote && (!local || remote.updatedAt > local.updatedAt)) {
						text = remote.text
						noteType = remote.noteType ?? noteType
					}
				} catch {
					// Remote draft recovery is best effort; the local copy remains.
				}
			}
			setAnnotation({
				refs,
				scopeKey,
				noteId: null,
				expectedRevision: null,
				title: title ?? refs[0]?.label ?? 'Anotación',
				text,
				noteType,
				editorState: text ? 'draft' : 'clean',
				message: null,
			})
			void record('resource.selected', refs, {
				resourceId: refs[0]?.resourceId ?? 'general',
			})
		},
		[canWrite, record],
	)

	const openGeneralAnnotation = useCallback(async () => {
		if (!escenario) return
		await openAnnotation([generalRef(escenario)], 'Nota general del caso')
	}, [escenario, openAnnotation])

	useEffect(() => {
		if (!annotationMode) return
		document.body.dataset.annotationMode = 'true'
		const isInteractiveControl = (element: Element) =>
			element.closest(
				'button,a[href],input,select,textarea,[role="button"],[role="tab"],[role="menuitem"]',
			)

		const onClick = (event: MouseEvent) => {
			if (!(event.target instanceof Element)) return
			const target = event.target.closest<HTMLElement>(
				'[data-annotation-target]',
			)
			if (!target) return
			const control = isInteractiveControl(event.target)
			if (control && control !== target) return
			const id = target.dataset.annotationTarget
			const descriptor = id ? annotationTargetsRef.current.get(id) : undefined
			if (!descriptor) return
			event.preventDefault()
			event.stopPropagation()
			event.stopImmediatePropagation?.()
			setAnnotationModeState(false)
			void openAnnotation(descriptor.refs, descriptor.title)
		}

		const onPointerMove = (event: PointerEvent) => {
			const target =
				event.target instanceof Element
					? event.target.closest<HTMLElement>('[data-annotation-target]')
					: null
			if (target === hoveredAnnotationTargetRef.current) return
			hoveredAnnotationTargetRef.current?.classList.remove(
				'annotation-target-hover',
			)
			hoveredAnnotationTargetRef.current = target
			target?.classList.add('annotation-target-hover')
		}

		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key !== 'Escape') return
			setAnnotationModeState(false)
		}

		document.addEventListener('click', onClick, true)
		document.addEventListener('pointermove', onPointerMove, true)
		document.addEventListener('keydown', onKeyDown, true)
		return () => {
			delete document.body.dataset.annotationMode
			hoveredAnnotationTargetRef.current?.classList.remove(
				'annotation-target-hover',
			)
			hoveredAnnotationTargetRef.current = null
			document.removeEventListener('click', onClick, true)
			document.removeEventListener('pointermove', onPointerMove, true)
			document.removeEventListener('keydown', onKeyDown, true)
		}
	}, [annotationMode, openAnnotation])

	const openNote = useCallback((note: ActivityNote) => {
		const latest = note.revisions.at(-1)
		if (!latest) return
		setAnnotation({
			refs: latest.resourceRefs,
			scopeKey: note.scopeKey,
			noteId: note.id,
			expectedRevision: note.currentRevision,
			title: note.title ?? latest.resourceRefs[0]?.label ?? 'Anotación',
			text: latest.text,
			noteType: latest.noteType ?? 'observation',
			editorState: 'clean',
			message: null,
		})
	}, [])

	const updateAnnotationText = useCallback((text: string) => {
		setAnnotation((previous) =>
			previous
				? { ...previous, text, editorState: 'draft', message: null }
				: previous,
		)
		const current = annotationRef.current
		const storage = storageRef.current
		const id = attemptRef.current
		if (!current || !storage || !id) return
		const draft: StoredDraft = {
			key: `${id}:${current.scopeKey}`,
			attemptId: id,
			scopeKey: current.scopeKey,
			text,
			noteType: current.noteType,
			resourceRefs: current.refs,
			updatedAt: new Date().toISOString(),
		}
		if (draftTimer.current) clearTimeout(draftTimer.current)
		draftTimer.current = setTimeout(() => {
			void storage.putDraft(draft)
		}, DRAFT_DEBOUNCE_MS)
		if (remoteDraftTimer.current) clearTimeout(remoteDraftTimer.current)
		remoteDraftTimer.current = setTimeout(() => {
			void registryRequest(
				`/${id}/drafts/${encodeURIComponent(current.scopeKey)}`,
				{
					method: 'PUT',
					body: {
						text,
						noteType: current.noteType,
						resourceRefs: current.refs,
					},
				},
			).catch(() => undefined)
		}, REMOTE_DRAFT_DEBOUNCE_MS)
	}, [])

	const updateAnnotationType = useCallback((noteType: ActivityNoteType) => {
		setAnnotation((previous) =>
			previous
				? { ...previous, noteType, editorState: 'draft', message: null }
				: previous,
		)
		const current = annotationRef.current
		const storage = storageRef.current
		const id = attemptRef.current
		if (!current || !storage || !id) return
		const draft: StoredDraft = {
			key: `${id}:${current.scopeKey}`,
			attemptId: id,
			scopeKey: current.scopeKey,
			text: current.text,
			noteType,
			resourceRefs: current.refs,
			updatedAt: new Date().toISOString(),
		}
		if (draftTimer.current) clearTimeout(draftTimer.current)
		draftTimer.current = setTimeout(() => {
			void storage.putDraft(draft)
		}, DRAFT_DEBOUNCE_MS)
		if (remoteDraftTimer.current) clearTimeout(remoteDraftTimer.current)
		remoteDraftTimer.current = setTimeout(() => {
			void registryRequest(
				`/${id}/drafts/${encodeURIComponent(current.scopeKey)}`,
				{
					method: 'PUT',
					body: {
						text: current.text,
						noteType,
						resourceRefs: current.refs,
					},
				},
			).catch(() => undefined)
		}, REMOTE_DRAFT_DEBOUNCE_MS)
	}, [])

	const saveAnnotation = useCallback(async () => {
		const current = annotationRef.current
		const id = attemptRef.current
		const storage = storageRef.current
		if (!current || !id || !storage) return
		if (savingNoteRef.current) return
		if (current.editorState === 'saving') return
		if (current.text.length > 10_000) {
			setAnnotation({
				...current,
				editorState: 'error',
				message: 'La nota supera 10 000 caracteres.',
			})
			return
		}
		if (current.refs.length > 30) {
			setAnnotation({
				...current,
				editorState: 'error',
				message: 'La nota supera 30 referencias.',
			})
			return
		}
		let operationId = randomId()
		let expectedRevision = current.expectedRevision
		const makeBody = () => ({
			operationId,
			noteId: current.noteId ?? undefined,
			scopeKey: current.scopeKey,
			title: current.title,
			text: current.text,
			noteType: current.noteType,
			resourceRefs: current.refs,
			expectedRevision: expectedRevision ?? undefined,
		})
		let operation: StoredOperation = {
			id: operationId,
			attemptId: id,
			kind: 'save-note',
			body: makeBody(),
			createdAt: new Date().toISOString(),
		}
		savingNoteRef.current = true
		await storage.putDraft({
			key: `${id}:${current.scopeKey}`,
			attemptId: id,
			scopeKey: current.scopeKey,
			text: current.text,
			noteType: current.noteType,
			resourceRefs: current.refs,
			updatedAt: new Date().toISOString(),
		})
		setAnnotation({ ...current, editorState: 'saving', message: 'Guardando…' })
		await refreshPending()
		try {
			let response: { note: ActivityNote } | null = null
			for (let attempt = 0; attempt < 2 && !response; attempt += 1) {
				operation = { ...operation, id: operationId, body: makeBody() }
				await storage.putOperation(operation)
				try {
					response = (await sendOperation(operation)) as {
						note: ActivityNote
					}
				} catch (cause) {
					// The server is the truth: append a new revision on top of the
					// latest one instead of asking the student to resolve a conflict.
					if (
						isApiError(cause) &&
						cause.status === 409 &&
						attempt === 0 &&
						current.noteId
					) {
						const notes = await loadNotes(id)
						const latest = notes.find((entry) => entry.id === current.noteId)
						if (!latest) throw cause
						expectedRevision = latest.currentRevision
						operationId = randomId()
						await storage.deleteOperation(operation.id)
						continue
					}
					throw cause
				}
			}
			if (!response) throw new Error('No se pudo guardar la anotación.')
			await storage.deleteOperation(operation.id)
			await storage.deleteDraft(`${id}:${current.scopeKey}`)
			void registryRequest(
				`/${id}/drafts/${encodeURIComponent(current.scopeKey)}`,
				{ method: 'DELETE' },
			).catch(() => undefined)
			applyNote(response.note)
			if (current.noteId) {
				setAnnotation({
					...current,
					noteId: response.note.id,
					expectedRevision: response.note.currentRevision,
					editorState: 'saved',
					message: 'Guardado.',
				})
			} else {
				setAnnotation({
					...current,
					noteId: null,
					expectedRevision: null,
					text: '',
					editorState: 'saved',
					message: 'Anotación guardada en el servidor.',
				})
			}
			await refreshPending()
			setSyncState('synchronized')
		} catch {
			setAnnotation({
				...current,
				editorState: 'error',
				message: storage.durable
					? 'Guardado en este navegador. Se sincronizará automáticamente.'
					: 'No se pudo guardar. Mantén esta pantalla abierta y reintenta.',
			})
			setSyncState(storage.durable ? 'pending' : 'blocked')
			scheduleFlush(4_000)
		} finally {
			savingNoteRef.current = false
		}
	}, [applyNote, loadNotes, refreshPending, scheduleFlush, sendOperation])

	const closeAnnotation = useCallback(() => setAnnotation(null), [])

	const saveDiagnosis = useCallback(
		async (
			kind: 'initial' | 'amendment' | 'explanation',
			text: string,
			refs: readonly ActivityResourceRef[],
			context: Readonly<Record<string, unknown>> = {},
		) => {
			const id = attemptRef.current
			const storage = storageRef.current
			if (!id || !storage) return null
			const operationId = randomId()
			const operation: StoredOperation = {
				id: operationId,
				attemptId: id,
				kind: 'diagnosis',
				body: { operationId, kind, text, citedRefs: refs, context },
				createdAt: new Date().toISOString(),
			}
			await storage.putOperation(operation)
			try {
				const response = (await sendOperation(operation)) as {
					diagnosis: ActivityDiagnosis
				}
				await storage.deleteOperation(operation.id)
				setDiagnosis((previous) => [...previous, response.diagnosis])
				return response.diagnosis
			} catch {
				scheduleFlush(4_000)
				return null
			}
		},
		[scheduleFlush, sendOperation],
	)

	const prepareDelivery =
		useCallback(async (): Promise<DeliveryPreparationView | null> => {
			const id = attemptRef.current
			if (!id) return null
			await flush()
			const pending = await refreshPending()
			if (pending > 0) {
				setSyncState('pending')
				setError(
					'Hay cambios guardados en este navegador que aún no se han sincronizado. Resuélvelos antes de revisar la entrega.',
				)
				return null
			}
			const response = (await registryRequest<{
				preparation: {
					attempt: { id: string }
					pendingDrafts: number
					syncNote: string
					notes: { id: string; title: string | null; currentRevision: number }[]
					diagnosis: { id: string; kind: string; revision: number }[]
					ledger: { id: string; status: string; delivered: boolean } | null
				}
			}>(`/${id}/delivery/prepare`, { body: {} })) as {
				preparation: {
					attempt: { id: string }
					pendingDrafts: number
					syncNote: string
					notes: { id: string; title: string | null; currentRevision: number }[]
					diagnosis: { id: string; kind: string; revision: number }[]
					ledger: { id: string; status: string; delivered: boolean } | null
				}
			}
			return {
				attemptId: response.preparation.attempt.id,
				pendingDrafts: response.preparation.pendingDrafts,
				syncNote: response.preparation.syncNote,
				notes: response.preparation.notes,
				diagnosis: response.preparation.diagnosis,
				ledger: response.preparation.ledger,
			}
		}, [flush])

	const confirmDelivery = useCallback(async () => {
		const id = attemptRef.current
		if (!id) return null
		await flush()
		const pending = await refreshPending()
		if (pending > 0) {
			setSyncState('pending')
			setError(
				'Hay cambios guardados en este navegador que aún no se han sincronizado. Confirma la entrega cuando estén sincronizados.',
			)
			return null
		}
		const operationId = randomId()
		try {
			const response = (await registryRequest<{ delivery: ActivityDelivery }>(
				`/${id}/delivery/confirm`,
				{
					body: {
						operationId,
						sessionId: sessionRef.current?.id,
						generation: sessionRef.current?.generation,
					},
				},
			)) as { delivery: ActivityDelivery }
			setDelivery(response.delivery)
			setReadOnly(true)
			setRequiresWriterRecovery(false)
			setAttempt((previous) =>
				previous ? { ...previous, manual: true } : previous,
			)
			return response.delivery
		} catch (cause) {
			if (isApiError(cause)) {
				setError(registryErrorMessage(cause))
			}
			return null
		}
	}, [flush])

	const linkLedgerAttempt = useCallback(async (ledgerAttemptId: string) => {
		const id = attemptRef.current
		if (!id) return
		try {
			await registryRequest(`/${id}/link-ledger`, {
				body: { ledgerAttemptId },
			})
		} catch (cause) {
			if (isApiError(cause) && cause.status !== 409) {
				setError(registryErrorMessage(cause))
			}
		}
	}, [])

	const continueHere = useCallback(async () => {
		const id = attemptRef.current
		const session = sessionRef.current
		const storage = storageRef.current
		if (!id || !session || !storage) return
		try {
			const opened = (await registryRequest<{
				session: { id: string; generation: number }
				lastClientSequence?: number
			}>(`/${id}/sessions`, {
				body: { sessionId: session.id, clientKind: 'web', force: true },
			})) as {
				session: { id: string; generation: number }
				lastClientSequence?: number
			}
			sessionRef.current = opened.session
			sequenceFloorRef.current = opened.lastClientSequence ?? 0
			sequenceRef.current = await initialClientSequence(
				storage,
				id,
				opened.session.id,
				sequenceFloorRef.current,
			)
			setRequiresWriterRecovery(false)
			setStatus('ready')
			await flush()
		} catch (cause) {
			setError(registryErrorMessage(cause, 'No se pudo continuar aquí.'))
		}
	}, [flush])

	const selectCourse = useCallback(
		async (courseId: number) => {
			setStatus('initializing')
			setCourses([])
			writeStored(
				storageKey(studentId ?? 0, `course:${scenarioMeta?.slug ?? 'unknown'}`),
				String(courseId),
			)
			startedRef.current = false
			setRetryToken((value) => value + 1)
		},
		[scenarioMeta?.slug, studentId],
	)

	const startPractice = useCallback(() => {
		writeStored(
			storageKey(studentId ?? 0, `modality:${scenarioMeta?.slug ?? 'unknown'}`),
			'practice',
		)
		startedRef.current = false
		setRetryToken((value) => value + 1)
	}, [scenarioMeta?.slug, studentId])

	const downloadOwn = useCallback(async () => {
		const id = attemptRef.current
		if (!id) return
		const file = await downloadRegistryExport(id)
		saveBlob(file.blob, file.filename)
	}, [])

	const retry = useCallback(() => {
		startedRef.current = false
		setRetryToken((value) => value + 1)
	}, [])

	const value = useMemo<ActivityRegistry>(
		() => ({
			status,
			ready: status === 'ready',
			attemptId,
			scenarioSlug: scenarioMeta?.slug ?? null,
			modality: attempt?.modality ?? null,
			syncState,
			pendingCount,
			storageDurable,
			storageWarning,
			requiresWriterRecovery,
			error,
			courses,
			notes,
			activity,
			activityCursor,
			diagnosis,
			delivery,
			annotation,
			bitacoraOpen,
			annotationMode,
			setAnnotationMode,
			toggleAnnotationMode,
			registerAnnotationTarget,
			canWrite,
			readOnly,
			record,
			openAnnotation,
			openGeneralAnnotation,
			openNote,
			updateAnnotationText,
			updateAnnotationType,
			saveAnnotation,
			closeAnnotation,
			setBitacoraOpen,
			refreshNotes,
			refreshActivity,
			loadMoreActivity,
			refreshDiagnosis,
			saveDiagnosis,
			prepareDelivery,
			confirmDelivery,
			linkLedgerAttempt,
			continueHere,
			requireSignIn,
			retry,
			selectCourse,
			startPractice,
			downloadOwn,
		}),
		[
			activity,
			activityCursor,
			annotation,
			annotationMode,
			attempt,
			attemptId,
			bitacoraOpen,
			canWrite,
			closeAnnotation,
			confirmDelivery,
			continueHere,
			courses,
			diagnosis,
			delivery,
			downloadOwn,
			error,
			linkLedgerAttempt,
			loadMoreActivity,
			attempt?.modality,
			notes,
			openAnnotation,
			openGeneralAnnotation,
			openNote,
			pendingCount,
			prepareDelivery,
			record,
			registerAnnotationTarget,
			requireSignIn,
			refreshActivity,
			refreshDiagnosis,
			refreshNotes,
			requiresWriterRecovery,
			retry,
			readOnly,
			saveAnnotation,
			saveDiagnosis,
			scenarioMeta?.slug,
			selectCourse,
			setAnnotationMode,
			setBitacoraOpen,
			startPractice,
			status,
			storageDurable,
			storageWarning,
			syncState,
			toggleAnnotationMode,
			updateAnnotationText,
			updateAnnotationType,
		],
	)

	if (!studentId || !scenarioMeta) {
		return (
			<ActivityRegistryContext.Provider value={value}>
				{children}
			</ActivityRegistryContext.Provider>
		)
	}

	return (
		<ActivityRegistryContext.Provider value={value}>
			{children}
		</ActivityRegistryContext.Provider>
	)
}

export function useActivityRegistry(): ActivityRegistry {
	const context = useContext(ActivityRegistryContext)
	if (!context) {
		throw new Error(
			'useActivityRegistry debe usarse dentro de ActivityRegistryProvider',
		)
	}
	return context
}

export function useOptionalActivityRegistry(): ActivityRegistry | null {
	return useContext(ActivityRegistryContext) ?? null
}

export function useActivityToken(): boolean {
	return Boolean(authToken())
}
