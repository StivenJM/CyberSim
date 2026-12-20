import {
	AL_CASE_VERSIONS,
	AL_FIXTURES_VERSION,
	AL_FLOW_VERSION,
	AL_INITIAL_REVISION,
	AL_REVIEW_VERSION,
	AL_VERIFIER_VERSION,
	type AlCaseSnapshot,
	type AlCaseWork,
	type AlConfig,
	type AlDecisionRecord,
	type AlExecution,
	type AlFinalClosure,
	type AlFinalReceipt,
	type AlReportFields,
	type AlReview,
	type AlRevision,
	alReportDraft,
	alReviewConfigurationSignature,
	caseSelectionText,
	createAndeanLogixCaseState,
	emptyAndeanLogixWork,
	evaluateAndeanLogixReview,
	isAlReviewCurrent,
} from '@cybersim/exercises'
import {
	type CaseCheckpoint,
	type CaseEvidence,
	type CaseEvidenceReceipt,
	computeAttemptContentHash,
} from '@cybersim/scenario-contract'

import {
	type CaseSubmissionClient,
	CaseSubmissionError,
	type PendingCaseSubmission,
} from '../../andinapay/state/CaseSubmissionClient'

export interface AlPersistence {
	readonly activityAttemptId: string | null
	readonly attemptId: string | null
	readonly serverRevision: number
	readonly contentHash: string | null
	readonly status:
		| 'initializing'
		| 'synchronized'
		| 'pending'
		| 'sending'
		| 'offline'
		| 'conflict'
		| 'error'
	readonly message: string | null
	readonly receipts: readonly CaseEvidenceReceipt[]
	readonly pendingCheckpoint: CaseCheckpoint | null
	readonly finalReceipt: AlFinalReceipt | null
}

export interface AndeanLogixSnapshot extends AlCaseSnapshot {
	readonly persistence?: AlPersistence
}

export type AlCommand =
	| { readonly kind: 'mark_notice_read' }
	| { readonly kind: 'mark_notice_shown' }
	| { readonly kind: 'mark_material_seen'; readonly materialId: string }
	| { readonly kind: 'record_execution'; readonly execution: AlExecution }
	| {
			readonly kind: 'annotate_execution'
			readonly executionId: string
			readonly expectation: string
			readonly expectationRecordedAfterRun: boolean
			readonly interpretation: string
	  }
	| {
			readonly kind: 'select_draft'
			readonly config: AlConfig
			readonly label: string
	  }
	| { readonly kind: 'save_revision' }
	| { readonly kind: 'discard_draft' }
	| { readonly kind: 'apply_revision' }
	| { readonly kind: 'start_service' }
	| { readonly kind: 'stop_service' }
	| { readonly kind: 'restart_service' }
	| { readonly kind: 'keep_initial_revision' }
	| { readonly kind: 'submit_diagnosis'; readonly text: string }
	| {
			readonly kind: 'register_decision'
			readonly record: AlDecisionRecord
			readonly text: string
	  }
	| { readonly kind: 'confirm_intervention' }
	| {
			readonly kind: 'seal_interpretation'
			readonly selectedIds: readonly string[]
			readonly interpretation: string
			readonly evidencePending: boolean
	  }
	| { readonly kind: 'submit_artifact' }
	| {
			readonly kind: 'run_intervention_review'
			readonly at?: string
			readonly reviewId?: string
	  }
	| { readonly kind: 'submit_report'; readonly text: string }

export function andeanLogixStorageKey(scenarioRevision = 'unknown'): string {
	let student = 'anon'
	try {
		const user = JSON.parse(localStorage.getItem('user') ?? 'null') as {
			id_estudiante?: number
		} | null
		student = String(user?.id_estudiante ?? 'anon')
	} catch {
		// Anonymous simulated session.
	}
	return `cybersim:andeanlogix:${student}:${scenarioRevision}:case`
}

function nowIso(): string {
	return new Date().toISOString()
}

function normalizeSnapshot(
	saved: Partial<AndeanLogixSnapshot> | null,
): AndeanLogixSnapshot {
	return {
		state: {
			...createAndeanLogixCaseState(),
			...(saved?.state ?? {}),
			reviews: Array.isArray(saved?.state?.reviews) ? saved.state.reviews : [],
			serviceStatus:
				saved?.state?.serviceStatus === 'stopped' ? 'stopped' : 'running',
			materialsSeen: Array.isArray(saved?.state?.materialsSeen)
				? [...saved.state.materialsSeen]
				: [],
		},
		work: {
			...emptyAndeanLogixWork(),
			...(saved?.work ?? {}),
			closure: saved?.work?.closure ?? null,
			decisionRecord: {
				...emptyAndeanLogixWork().decisionRecord,
				...(saved?.work?.decisionRecord ?? {}),
			},
			reportFields: {
				...emptyAndeanLogixWork().reportFields,
				...(saved?.work?.reportFields ?? {}),
			},
			deliverableDrafts: {
				...emptyAndeanLogixWork().deliverableDrafts,
				...(saved?.work?.deliverableDrafts ?? {}),
			},
			deliverables: {
				...emptyAndeanLogixWork().deliverables,
				...(saved?.work?.deliverables ?? {}),
			},
		},
		revision: saved?.revision ?? 0,
		storageError: null,
	}
}

export function currentAndeanLogixReview(
	snapshot: AndeanLogixSnapshot,
): AlReview | null {
	return (
		[...snapshot.state.reviews]
			.reverse()
			.find((review) => isAlReviewCurrent(review, snapshot.state)) ?? null
	)
}

function diagnosisTextOf(
	work: AlCaseWork,
	state: AndeanLogixSnapshot['state'],
): string {
	return (
		work.diagnosisDraft.trim() ||
		(work.deliverables.diagnosis
			? caseSelectionText(work.deliverables.diagnosis).trim()
			: '') ||
		(work.deliverableDrafts.diagnosis
			? caseSelectionText(work.deliverableDrafts.diagnosis).trim()
			: '') ||
		(state.sealedDiagnosis ?? '').trim()
	)
}

function payload(source: AndeanLogixSnapshot): AlCaseSnapshot {
	return {
		state: source.state,
		work: source.work,
		revision: source.revision,
		storageError: null,
	}
}

function fingerprint(source: AlCaseSnapshot): string {
	return computeAttemptContentHash({ state: source.state, work: source.work })
}

function reportText(fields: AlReportFields): string {
	return alReportDraft(fields)
}

export function createAndeanLogixStore(
	key: string,
	storage: Pick<Storage, 'getItem' | 'setItem'>,
	options: {
		readonly requireServerConfirmation?: boolean
		readonly evaluateReview?: typeof evaluateAndeanLogixReview
	} = {},
) {
	let snapshot: AndeanLogixSnapshot
	const evaluateReview = options.evaluateReview ?? evaluateAndeanLogixReview
	const listeners = new Set<() => void>()
	let queue: Promise<unknown> = Promise.resolve()
	let client: CaseSubmissionClient | null = null
	let writable = true
	let activityIdForClient = ''
	let pending: PendingCaseSubmission<AlCaseSnapshot> | null = null

	const initialPersistence = (): AlPersistence => ({
		activityAttemptId: null,
		attemptId: null,
		serverRevision: 0,
		contentHash: null,
		status: 'initializing',
		message: null,
		receipts: [],
		pendingCheckpoint: null,
		finalReceipt: null,
	})

	const read = (): AndeanLogixSnapshot => {
		if (options.requireServerConfirmation)
			return {
				...normalizeSnapshot(null),
				persistence: initialPersistence(),
			}
		try {
			const raw = storage.getItem(key)
			const saved = raw ? (JSON.parse(raw) as AndeanLogixSnapshot) : null
			return {
				...normalizeSnapshot(saved),
				...(options.requireServerConfirmation
					? {
							persistence: {
								...initialPersistence(),
								...saved?.persistence,
								status: 'initializing' as const,
							},
						}
					: {}),
			}
		} catch {
			return {
				...normalizeSnapshot(null),
				storageError:
					'No se pudo recuperar el trabajo guardado en este navegador.',
			}
		}
	}
	snapshot = read()

	const emit = () => {
		for (const listener of listeners) listener()
	}
	const save = (next: AndeanLogixSnapshot, metadataOnly = false) => {
		snapshot = {
			...next,
			revision: metadataOnly ? next.revision : snapshot.revision + 1,
			storageError: null,
			...(next.persistence && !metadataOnly
				? {
						persistence: {
							...next.persistence,
							status: 'pending' as const,
							message: 'Guardado en este navegador. Pendiente de sincronizar.',
						},
					}
				: {}),
		}
		try {
			if (!options.requireServerConfirmation || writable)
				storage.setItem(key, JSON.stringify(snapshot))
		} catch {
			snapshot = {
				...snapshot,
				storageError: 'No se pudo guardar tu trabajo en este equipo.',
			}
		}
		emit()
	}
	const serialize = <T>(operation: () => Promise<T>): Promise<T> => {
		const next = queue.then(operation)
		queue = next.catch(() => undefined)
		return next
	}
	const sync = (patch: Partial<AlPersistence>) =>
		save(
			{
				...snapshot,
				persistence: {
					...(snapshot.persistence ?? initialPersistence()),
					...patch,
				},
			},
			true,
		)
	const pendingKey = () => `${key}:pending:${client?.attemptId ?? 'unbound'}`
	const releasePending = () => {
		try {
			storage.setItem(pendingKey(), 'null')
		} catch {
			// The in-memory release still allows a new attempt this session.
		}
		pending = null
	}
	const fail = (cause: unknown) => {
		const status = cause instanceof CaseSubmissionError ? cause.status : null
		const retryable =
			status === 0 ||
			status === 409 ||
			(status !== null && status >= 500) ||
			status === null
		sync({
			status: status === 0 ? 'offline' : retryable ? 'pending' : 'error',
			message:
				cause instanceof Error
					? cause.message
					: 'Se reintentará la sincronización automáticamente.',
		})
	}
	const adopt = (evidence: CaseEvidence, preserveNewDraft = false) => {
		const raw = evidence.snapshot as unknown as AlCaseSnapshot
		const base = preserveNewDraft
			? snapshot
			: { ...snapshot, ...normalizeSnapshot(raw) }
		save(
			{
				...base,
				persistence: {
					...(snapshot.persistence ?? initialPersistence()),
					attemptId: client?.attemptId ?? null,
					serverRevision: evidence.revision,
					contentHash: evidence.contentHash,
					receipts: evidence.receipts,
					pendingCheckpoint: null,
					status: preserveNewDraft ? 'pending' : 'synchronized',
					message: preserveNewDraft
						? 'Hay cambios más recientes pendientes de envío.'
						: 'Expediente confirmado en el servidor.',
				},
			},
			true,
		)
	}
	const sendPending = async (attempt = 0): Promise<void> => {
		if (!client || !pending)
			throw new Error('El expediente aún no se ha conectado con el servidor.')
		if (!writable)
			throw new CaseSubmissionError(
				409,
				'READ_ONLY',
				'Este registro está abierto en modo lectura.',
			)
		const sent = pending
		sync({
			status: 'sending',
			pendingCheckpoint: sent.checkpoint,
			message: 'Sincronizando con el servidor.',
		})
		try {
			const evidence = await client.submit(sent)
			const newer =
				sent.checkpoint === 'draft' &&
				fingerprint(payload(snapshot)) !== fingerprint(sent.snapshot)
			const isLatest =
				evidence.receipts.at(-1)?.operationId === sent.operationId
			storage.setItem(pendingKey(), 'null')
			pending = null
			adopt(evidence, newer && isLatest)
		} catch (cause) {
			if (
				cause instanceof CaseSubmissionError &&
				cause.status === 409 &&
				attempt < 3
			) {
				const remote = await client.load().catch(() => null)
				if (remote) {
					if (
						remote.receipts.some(
							(entry) => entry.operationId === sent.operationId,
						)
					) {
						const newer =
							sent.checkpoint === 'draft' &&
							fingerprint(payload(snapshot)) !== fingerprint(sent.snapshot)
						releasePending()
						adopt(remote, newer)
						return
					}
					const alreadySealed =
						sent.checkpoint !== 'draft' &&
						remote.checkpoints.some(
							(entry) => entry.checkpoint === sent.checkpoint,
						)
					if (alreadySealed) {
						releasePending()
						adopt(remote)
						return
					}
					pending = {
						...sent,
						operationId: crypto.randomUUID(),
						expectedCaseRevision: remote.revision,
					}
					try {
						storage.setItem(pendingKey(), JSON.stringify(pending))
					} catch {
						// The in-memory retry still carries the rebased request.
					}
					await sendPending(attempt + 1)
					return
				}
			}
			const nonRetryable =
				cause instanceof CaseSubmissionError &&
				(cause.status === 400 ||
					cause.status === 422 ||
					(cause.status === 409 && cause.code.startsWith('DELIVERABLE_')))
			if (nonRetryable) {
				releasePending()
				sync({ status: 'error', message: cause.message })
				throw cause
			}
			fail(cause)
			throw cause
		}
	}
	const submit = async (
		checkpoint: CaseCheckpoint,
		candidate: AndeanLogixSnapshot,
	) => {
		if (!client?.attemptId)
			throw new Error(
				'Conecta el expediente antes de confirmar un producto. Tus borradores se conservan.',
			)
		if (pending) await sendPending()
		pending = {
			operationId: crypto.randomUUID(),
			checkpoint,
			expectedCaseRevision: snapshot.persistence?.serverRevision ?? 0,
			snapshot: payload(candidate),
		}
		try {
			storage.setItem(pendingKey(), JSON.stringify(pending))
		} catch {
			pending = null
			throw new Error(
				'No se pudo conservar la solicitud de entrega. Exporta tu copia local antes de reintentar.',
			)
		}
		await sendPending()
	}
	const connect = async (
		nextClient: CaseSubmissionClient,
		activityAttemptId: string,
	) => {
		client = nextClient
		activityIdForClient = activityAttemptId
		let savedErrorDraft: AndeanLogixSnapshot | null = null
		if (options.requireServerConfirmation) {
			try {
				const raw = storage.getItem(key)
				const saved = raw ? (JSON.parse(raw) as AndeanLogixSnapshot) : null
				if (
					saved?.persistence?.status === 'error' &&
					saved.persistence.activityAttemptId === activityAttemptId
				)
					savedErrorDraft = saved
			} catch {
				// Ignore malformed local data and use the server copy.
			}
		}
		sync({
			status: 'initializing',
			message: 'Consultando el expediente del servidor.',
		})
		try {
			const remote = await client.load()
			if (options.requireServerConfirmation) {
				const remoteState = (
					remote?.snapshot as unknown as AlCaseSnapshot | undefined
				)?.state
				const rejectedDraft =
					savedErrorDraft?.persistence?.attemptId === client.attemptId &&
					savedErrorDraft.persistence.serverRevision ===
						(remote?.revision ?? 0) &&
					!remoteState?.artifactSubmitted &&
					!remoteState?.reportSubmitted
						? savedErrorDraft
						: null
				pending = null
				try {
					storage.setItem(pendingKey(), 'null')
				} catch {
					// La cola local no es fuente de verdad al iniciar.
				}
				sync({
					activityAttemptId,
					attemptId: client.attemptId,
					finalReceipt: client.finalReceipt,
				})
				if (rejectedDraft) {
					save(
						{
							...normalizeSnapshot(rejectedDraft),
							persistence: {
								...initialPersistence(),
								...rejectedDraft.persistence,
								activityAttemptId,
								attemptId: client.attemptId,
								finalReceipt: client.finalReceipt,
								status: 'error',
							},
						},
						true,
					)
					return
				}
				if (remote) {
					adopt(remote)
					return
				}
				save(
					{
						...normalizeSnapshot(null),
						persistence: {
							...initialPersistence(),
							activityAttemptId,
							attemptId: client.attemptId,
							finalReceipt: client.finalReceipt,
							status: 'synchronized',
							message: 'Expediente inicializado desde el servidor.',
						},
					},
					true,
				)
				return
			}
			if (
				snapshot.persistence?.activityAttemptId &&
				snapshot.persistence.activityAttemptId !== activityAttemptId
			) {
				storage.setItem(
					`${key}:archive:${snapshot.persistence.activityAttemptId}`,
					JSON.stringify(snapshot),
				)
				save(
					{
						...normalizeSnapshot(null),
						persistence: initialPersistence(),
					},
					true,
				)
			}
			sync({
				activityAttemptId,
				attemptId: client.attemptId,
				finalReceipt: client.finalReceipt,
			})
			pending = JSON.parse(
				storage.getItem(pendingKey()) ?? 'null',
			) as PendingCaseSubmission<AlCaseSnapshot> | null
			const localPayload = payload(snapshot)
			const localBase = snapshot.persistence?.serverRevision ?? 0
			if (
				remote &&
				pending &&
				remote.receipts.some(
					(entry) => entry.operationId === pending?.operationId,
				)
			) {
				const stillNewer =
					fingerprint(localPayload) !== fingerprint(pending.snapshot)
				releasePending()
				adopt(remote, stillNewer)
				if (stillNewer) {
					pending = {
						operationId: crypto.randomUUID(),
						checkpoint: 'draft',
						expectedCaseRevision: remote.revision,
						snapshot: localPayload,
					}
					await sendPending()
				}
				return
			}
			if (remote && pending) {
				await sendPending()
				return
			}
			if (remote) {
				const remoteSnapshot = normalizeSnapshot(
					remote.snapshot as unknown as AlCaseSnapshot,
				)
				const same = fingerprint(localPayload) === fingerprint(remoteSnapshot)
				const localOnlyEdit = !same && localBase === remote.revision
				adopt(remote)
				if (localOnlyEdit) {
					pending = {
						operationId: crypto.randomUUID(),
						checkpoint: 'draft',
						expectedCaseRevision: remote.revision,
						snapshot: localPayload,
					}
					await sendPending()
				}
				return
			}
			sync({
				serverRevision: 0,
				contentHash: null,
				status: 'pending',
				message:
					'Los borradores se conservan; el servidor confirmará los productos.',
			})
			await submit('draft', snapshot)
		} catch (cause) {
			fail(cause)
			if (savedErrorDraft) {
				try {
					storage.setItem(key, JSON.stringify(savedErrorDraft))
				} catch {
					/* The existing storage error remains visible. */
				}
			}
		}
	}

	const command = (value: AlCommand): AndeanLogixSnapshot => {
		const { state } = snapshot
		let work: AlCaseWork = { ...snapshot.work }
		let nextState = state
		const frozen = state.artifactSubmitted
		switch (value.kind) {
			case 'mark_notice_read':
				nextState = { ...state, noticeRead: true }
				break
			case 'mark_notice_shown':
				nextState = { ...state, noticeShown: true }
				break
			case 'mark_material_seen':
				if (state.materialsSeen.includes(value.materialId)) return snapshot
				nextState = {
					...state,
					materialsSeen: [...state.materialsSeen, value.materialId],
				}
				break
			case 'record_execution':
				if (frozen) throw new Error('La entrega técnica está congelada.')
				nextState = {
					...state,
					executions: [...state.executions, value.execution],
					technicalFailure:
						value.execution.outcome.reason === 'technical_error'
							? 'Fallo técnico del laboratorio.'
							: state.technicalFailure,
				}
				break
			case 'annotate_execution': {
				if (frozen) throw new Error('La entrega técnica está congelada.')
				const exists = state.executions.some(
					(entry) => entry.id === value.executionId,
				)
				if (!exists) throw new Error('La ejecución indicada no existe.')
				nextState = {
					...state,
					executions: state.executions.map((entry) =>
						entry.id === value.executionId
							? {
									...entry,
									expectation: value.expectation,
									expectationRecordedAfterRun:
										value.expectationRecordedAfterRun,
									interpretation: value.interpretation,
								}
							: entry,
					),
				}
				break
			}
			case 'select_draft': {
				if (frozen) throw new Error('La entrega técnica está congelada.')
				const number =
					state.draftRevision?.number ??
					Math.max(
						state.appliedRevision.number,
						...state.revisions.map((entry) => entry.number),
					) + 1
				const draft: AlRevision = {
					id: `R${number}`,
					number,
					config: value.config,
					label: value.label,
					savedAt: nowIso(),
					appliedAt: null,
				}
				nextState = { ...state, draftRevision: draft }
				break
			}
			case 'save_revision': {
				if (frozen) throw new Error('La entrega técnica está congelada.')
				const draft = state.draftRevision
				if (!draft) throw new Error('No hay cambios para guardar.')
				const saved: AlRevision = { ...draft, savedAt: nowIso() }
				nextState = {
					...state,
					draftRevision: null,
					savedRevision: saved,
					revisions: [
						...state.revisions.filter((entry) => entry.id !== saved.id),
						saved,
					],
				}
				break
			}
			case 'discard_draft':
				if (frozen) throw new Error('La entrega técnica está congelada.')
				if (!state.draftRevision)
					throw new Error('No hay un borrador para descartar.')
				nextState = { ...state, draftRevision: null }
				break
			case 'apply_revision': {
				if (frozen) throw new Error('La entrega técnica está congelada.')
				if (state.draftRevision) throw new Error('Hay cambios sin guardar.')
				const saved = state.savedRevision
				if (!saved) throw new Error('Guarda una revisión antes de aplicarla.')
				const applied: AlRevision = { ...saved, appliedAt: nowIso() }
				nextState = {
					...state,
					serviceStatus: 'running',
					savedRevision: null,
					appliedRevision: applied,
					revisions: state.revisions.map((entry) =>
						entry.id === applied.id ? applied : entry,
					),
				}
				break
			}
			case 'stop_service': {
				if (frozen) throw new Error('La entrega técnica está congelada.')
				if (state.serviceStatus === 'stopped') return snapshot
				nextState = { ...state, serviceStatus: 'stopped' }
				break
			}
			case 'start_service':
			case 'restart_service': {
				if (frozen) throw new Error('La entrega técnica está congelada.')
				const running = state.serviceStatus !== 'stopped'
				if (running && value.kind === 'start_service') return snapshot
				const saved = state.savedRevision
				if (!saved) {
					if (running && value.kind === 'restart_service') return snapshot
					nextState = { ...state, serviceStatus: 'running' }
					break
				}
				const applied: AlRevision = { ...saved, appliedAt: nowIso() }
				nextState = {
					...state,
					serviceStatus: 'running',
					savedRevision: null,
					appliedRevision: applied,
					revisions: state.revisions.map((entry) =>
						entry.id === applied.id ? applied : entry,
					),
				}
				break
			}
			case 'keep_initial_revision':
				if (frozen) throw new Error('La entrega técnica está congelada.')
				nextState = {
					...state,
					draftRevision: null,
					savedRevision: null,
					appliedRevision: AL_INITIAL_REVISION,
				}
				work = {
					...work,
					keepInitialRevision: true,
					decision: work.decision || 'Entrego el estado inicial sin cambios.',
					decisionRecord: {
						...work.decisionRecord,
						preserve:
							work.decisionRecord.preserve ||
							'Entrego el estado inicial sin cambios.',
					},
				}
				break
			case 'submit_diagnosis': {
				if (!state.noticeRead)
					throw new Error(
						'Consulta el aviso del incidente antes de presentar el diagnóstico.',
					)
				if (state.sealedDiagnosis !== null)
					throw new Error(
						'El diagnóstico inicial ya está presentado y se conserva.',
					)
				const text = value.text.trim()
				if (!text)
					throw new Error('Escribe una explicación o declara que no lo sabes.')
				nextState = { ...state, sealedDiagnosis: text }
				work = {
					...work,
					diagnosisDraft: text,
					deliverables: {
						...work.deliverables,
						diagnosis: work.deliverableDrafts.diagnosis ?? null,
					},
				}
				break
			}
			case 'register_decision':
				if (state.sealedDiagnosis === null)
					throw new Error(
						'Presenta el diagnóstico inicial antes de intervenir.',
					)
				work = {
					...work,
					decision: value.text.trim(),
					decisionRecord: value.record,
					deliverables: {
						...work.deliverables,
						decision:
							work.deliverables.decision ??
							work.deliverableDrafts.decision ??
							null,
					},
				}
				break
			case 'confirm_intervention': {
				if (state.sealedDiagnosis === null)
					throw new Error(
						'Presenta el diagnóstico inicial antes de intervenir.',
					)
				if (!work.decision.trim() && !work.decisionRecord.declaredEmpty)
					throw new Error('Registra la decisión que justifica tu intervención.')
				if (state.appliedRevision.number < 1 && !work.keepInitialRevision)
					throw new Error(
						'Aplica una revisión o conserva expresamente la revisión inicial antes de verificar.',
					)
				work = {
					...work,
					interventionReady: true,
					deliverables: {
						...work.deliverables,
						decision:
							work.deliverables.decision ??
							work.deliverableDrafts.decision ??
							null,
					},
				}
				break
			}
			case 'seal_interpretation':
				if (frozen) throw new Error('La entrega técnica está congelada.')
				for (const id of value.selectedIds) {
					const execution = state.executions.find((entry) => entry.id === id)
					if (!execution || execution.revisionId !== state.appliedRevision.id)
						throw new Error(
							'Las pruebas deben corresponder a la revisión aplicada.',
						)
				}
				work = {
					...work,
					selectedExecutionIds: value.selectedIds,
					interpretation: value.interpretation.trim(),
					interpretationSealedAt: nowIso(),
					evidencePendingDeclared: value.evidencePending,
				}
				break
			case 'submit_artifact': {
				if (state.sealedDiagnosis === null)
					throw new Error('Primero debes presentar el diagnóstico.')
				if (state.appliedRevision.number < 1 && !work.keepInitialRevision)
					throw new Error('Aplica una revisión o conserva la revisión inicial.')
				if (!work.interventionReady)
					throw new Error(
						'Registra la decisión y confirma el paso a verificación.',
					)
				if (!work.interpretation.trim() && !work.evidencePendingDeclared)
					throw new Error('Presenta tu interpretación de las pruebas.')
				if (
					work.selectedExecutionIds.length === 0 &&
					!work.evidencePendingDeclared
				)
					throw new Error(
						'Selecciona al menos una prueba o declara la evidencia pendiente.',
					)
				break
			}
			case 'run_intervention_review': {
				if (state.artifactSubmitted)
					throw new Error('La entrega técnica está congelada.')
				if (state.serviceStatus !== 'running')
					throw new Error('El servicio está detenido.')
				const reviews = state.reviews
				if (reviews.length >= 100)
					throw new Error(
						'Se alcanzó el límite de comprobaciones de este intento.',
					)
				const appliedRevision = state.appliedRevision
				const savedRevisionId = state.savedRevision?.id ?? null
				const at =
					typeof value.at === 'string' && Number.isFinite(Date.parse(value.at))
						? new Date(value.at).toISOString()
						: nowIso()
				const evaluation = evaluateReview({
					config: appliedRevision.config,
					appliedRevisionId: appliedRevision.id,
					savedRevisionId,
					savedConfig: state.savedRevision?.config ?? null,
					source: 'client',
				})
				const preferred =
					typeof value.reviewId === 'string' &&
					value.reviewId.trim() &&
					value.reviewId.trim().length <= 100
						? value.reviewId.trim()
						: `review-${reviews.length + 1}`
				const reviewId = reviews.some((review) => review.reviewId === preferred)
					? `${preferred}-${reviews.length + 1}`
					: preferred
				const review: AlReview = {
					reviewId,
					at,
					verifierVersion: AL_REVIEW_VERSION,
					dataVersion: AL_FIXTURES_VERSION,
					appliedRevisionId: appliedRevision.id,
					appliedRevisionNumber: appliedRevision.number,
					savedRevisionId,
					configurationSignature: alReviewConfigurationSignature(
						appliedRevision,
						savedRevisionId,
					),
					conditions: evaluation.conditions,
					incidents: evaluation.incidents,
					revision: reviews.length + 1,
				}
				nextState = {
					...state,
					reviews: [...reviews, review],
				}
				break
			}
			case 'submit_report': {
				const text = value.text.trim()
				if (!text) throw new Error('Escribe el informe antes de entregar.')
				const legacyFrozen = state.artifactSubmitted && !state.reportSubmitted
				if (legacyFrozen) {
					nextState = { ...state, reportSubmitted: true }
					work = {
						...work,
						reportDraft: text,
						reportAt: nowIso(),
						deliverables: {
							...work.deliverables,
							report:
								work.deliverables.report ??
								work.deliverableDrafts.report ??
								null,
						},
					}
					break
				}
				const now = nowIso()
				const deliverables = {
					diagnosis:
						work.deliverables.diagnosis ??
						work.deliverableDrafts.diagnosis ??
						null,
					decision:
						work.deliverables.decision ??
						work.deliverableDrafts.decision ??
						null,
					interpretation:
						work.deliverables.interpretation ??
						work.deliverableDrafts.interpretation ??
						null,
					report:
						work.deliverables.report ?? work.deliverableDrafts.report ?? null,
				}
				const closure: AlFinalClosure = {
					revision: snapshot.revision + 1,
					report: text,
					diagnosis: diagnosisTextOf(work, state),
					decision: work.decision.trim(),
					appliedRevision: state.appliedRevision,
					deliverables,
					executions: state.executions,
					reviews: state.reviews,
					verification: work.verification ?? null,
					presentedAt: now,
					versions: {
						flow: AL_FLOW_VERSION,
						review: AL_REVIEW_VERSION,
						fixtures: AL_FIXTURES_VERSION,
						verifier: AL_VERIFIER_VERSION,
					},
				}
				nextState = {
					...state,
					artifactSubmitted: true,
					reportSubmitted: true,
				}
				work = {
					...work,
					reportDraft: text,
					reportAt: now,
					submittedAt: now,
					closure,
					deliverables,
				}
				break
			}
		}
		return { ...snapshot, state: nextState, work }
	}

	return {
		getSnapshot: () => snapshot,
		setWritable: (value: boolean) => {
			writable = value
		},
		connect: (value: CaseSubmissionClient, activityAttemptId: string) =>
			serialize(() => connect(value, activityAttemptId)),
		synchronize: (retryRejected = false) =>
			serialize(async () => {
				if (!client)
					throw new Error(
						'Selecciona un curso o reanuda el registro para conectar los entregables.',
					)
				if (
					!client.attemptId ||
					snapshot.persistence?.status === 'initializing'
				)
					await connect(client, activityIdForClient)
				if (retryRejected && snapshot.persistence?.status === 'error')
					sync({ status: 'pending', message: 'Pendiente de sincronizar.' })
				if (pending) {
					await sendPending()
					return
				}
				if (
					!snapshot.state.reportSubmitted &&
					snapshot.persistence?.status !== 'synchronized' &&
					snapshot.persistence?.status !== 'error'
				)
					await submit('draft', snapshot)
			}),
		restoreServerCopy: () =>
			serialize(async () => {
				if (!client) throw new Error('No hay conexión con el servidor.')
				const remote = await client.load()
				if (!remote)
					throw new Error('No hay una copia del expediente en el servidor.')
				storage.setItem(
					`${key}:conflict-backup:${Date.now()}`,
					JSON.stringify(snapshot),
				)
				storage.setItem(pendingKey(), 'null')
				pending = null
				adopt(remote)
			}),
		confirmFinalReceipt: (receipt: AlFinalReceipt) => {
			if (snapshot.persistence?.finalReceipt?.id === receipt.id) return
			if (
				!snapshot.state.reportSubmitted ||
				!snapshot.persistence?.receipts.some(
					(entry) => entry.checkpoint === 'report',
				)
			)
				throw new Error('El informe aún no tiene confirmación del servidor.')
			sync({ finalReceipt: receipt })
		},
		subscribe: (listener: () => void) => {
			listeners.add(listener)
			return () => listeners.delete(listener)
		},
		markNotice: () => {
			if (snapshot.state.noticeRead) return
			save(command({ kind: 'mark_notice_read' }))
		},
		markNoticeShown: () => {
			if (snapshot.state.noticeShown) return
			save(command({ kind: 'mark_notice_shown' }))
		},
		updateWork: (patch: Partial<AlCaseWork>) => {
			if (!writable) return
			if (snapshot.state.reportSubmitted) return
			if (snapshot.state.artifactSubmitted) {
				if (
					patch.reportDraft === undefined &&
					patch.reportFields === undefined &&
					patch.deliverableDrafts === undefined
				)
					return
				save({
					...snapshot,
					work: {
						...snapshot.work,
						...(patch.reportDraft !== undefined
							? { reportDraft: patch.reportDraft }
							: {}),
						...(patch.reportFields !== undefined
							? { reportFields: patch.reportFields }
							: {}),
						...(patch.deliverableDrafts !== undefined
							? {
									deliverableDrafts: {
										...snapshot.work.deliverableDrafts,
										report: patch.deliverableDrafts.report,
									},
								}
							: {}),
					},
				})
				return
			}
			save({ ...snapshot, work: { ...snapshot.work, ...patch } })
		},
		run: (value: AlCommand) =>
			serialize(async () => {
				if (
					!writable &&
					value.kind !== 'mark_notice_read' &&
					value.kind !== 'mark_notice_shown'
				)
					throw new Error('Este intento está en solo lectura.')
				if (snapshot.state.reportSubmitted && value.kind !== 'mark_notice_read')
					throw new Error(
						'El expediente final está cerrado y no puede sobrescribirse.',
					)
				const next = command(value)
				const checkpoint: CaseCheckpoint | null =
					value.kind === 'submit_diagnosis'
						? 'diagnosis'
						: value.kind === 'submit_artifact'
							? 'technical'
							: value.kind === 'submit_report'
								? 'report'
								: null
				if (checkpoint && options.requireServerConfirmation) {
					await submit(checkpoint, next)
					return snapshot.state
				}
				save(next)
				return next.state
			}),
	}
}

const stores = new Map<string, ReturnType<typeof createAndeanLogixStore>>()
export function andeanLogixStore(scenarioRevision = 'unknown') {
	const key = andeanLogixStorageKey(scenarioRevision)
	let store = stores.get(key)
	if (!store) {
		store = createAndeanLogixStore(
			key,
			{
				getItem: (storageKey) => localStorage.getItem(storageKey),
				setItem: (storageKey, value) => localStorage.setItem(storageKey, value),
			},
			{ requireServerConfirmation: true },
		)
		stores.set(key, store)
	}
	return store
}

export { AL_CASE_VERSIONS, reportText }
