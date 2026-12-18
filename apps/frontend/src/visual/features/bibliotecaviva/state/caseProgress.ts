import {
	type BibliotecaVivaCaseSnapshot,
	type BibliotecaVivaCaseWork,
	BV_FLOW_VERSION,
	BV_REVIEW_VERSION,
	BV_SIMPLIFIED_FIXTURES,
	BV_SIMPLIFIED_VERIFIER,
	type BvExecution,
	type BvFinalClosure,
	type BvFinalReceipt,
	type BvQueryConfig,
	type BvReview,
	type BvRevision,
	bvCodeFor,
	bvReviewConfigurationSignature,
	caseSelectionText,
	createBibliotecaVivaCaseState,
	emptyBibliotecaVivaWork,
	isBvReviewCurrent,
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
import { evaluateBvReviewInBrowser } from '../engine'

export interface BvPersistence {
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
	readonly finalReceipt: BvFinalReceipt | null
}

export interface BibliotecaVivaSnapshot extends BibliotecaVivaCaseSnapshot {
	readonly persistence?: BvPersistence
}

export type BvCommand =
	| { readonly kind: 'mark_notice_read' }
	| { readonly kind: 'mark_notice_shown' }
	| {
			readonly kind: 'seed_executions'
			readonly executions: readonly BvExecution[]
	  }
	| { readonly kind: 'record_execution'; readonly execution: BvExecution }
	| { readonly kind: 'set_session'; readonly sessionId: string | null }
	| {
			readonly kind: 'select_draft'
			readonly config: BvQueryConfig
			readonly code: string
	  }
	| { readonly kind: 'save_revision' }
	| { readonly kind: 'discard_draft' }
	| { readonly kind: 'start_service' }
	| { readonly kind: 'stop_service' }
	| { readonly kind: 'restart_service' }
	| { readonly kind: 'submit_diagnosis'; readonly text: string }
	| { readonly kind: 'confirm_intervention' }
	| { readonly kind: 'submit_artifact' }
	| {
			readonly kind: 'run_intervention_review'
			readonly at?: string
			readonly reviewId?: string
	  }
	| { readonly kind: 'submit_report'; readonly text: string }

export function bibliotecaVivaStorageKey(scenarioRevision = 'unknown'): string {
	let student = 'anon'
	try {
		const user = JSON.parse(localStorage.getItem('user') ?? 'null') as {
			id_estudiante?: number
		} | null
		student = String(user?.id_estudiante ?? 'anon')
	} catch {
		// Anonymous simulated session.
	}
	return `cybersim:bibliotecaviva:${student}:${scenarioRevision}:case`
}

function nowIso(): string {
	return new Date().toISOString()
}

function normalizeSnapshot(
	saved: Partial<BibliotecaVivaSnapshot> | null,
): BibliotecaVivaSnapshot {
	return {
		state: {
			...createBibliotecaVivaCaseState(),
			...(saved?.state ?? {}),
			reviews: Array.isArray(saved?.state?.reviews) ? saved.state.reviews : [],
		},
		work: {
			...emptyBibliotecaVivaWork(),
			...(saved?.work ?? {}),
			closure: saved?.work?.closure ?? null,
			deliverableDrafts: {
				...emptyBibliotecaVivaWork().deliverableDrafts,
				...(saved?.work?.deliverableDrafts ?? {}),
			},
			deliverables: {
				...emptyBibliotecaVivaWork().deliverables,
				...(saved?.work?.deliverables ?? {}),
			},
		},
		revision: saved?.revision ?? 0,
		storageError: null,
	}
}

export function currentBibliotecaVivaReview(
	snapshot: BibliotecaVivaSnapshot,
): BvReview | null {
	return (
		[...snapshot.state.reviews]
			.reverse()
			.find((review) => isBvReviewCurrent(review, snapshot.state)) ?? null
	)
}

function diagnosisTextOf(
	work: BibliotecaVivaCaseWork,
	state: BibliotecaVivaSnapshot['state'],
): string {
	return (
		work.diagnosisDraft.trim() ||
		(work.deliverableDrafts.diagnosis
			? caseSelectionText(work.deliverableDrafts.diagnosis).trim()
			: '') ||
		(work.deliverables.diagnosis
			? caseSelectionText(work.deliverables.diagnosis).trim()
			: '') ||
		(state.sealedDiagnosis ?? '').trim()
	)
}

function payload(source: BibliotecaVivaSnapshot): BibliotecaVivaCaseSnapshot {
	return {
		state: source.state,
		work: source.work,
		revision: source.revision,
		storageError: null,
	}
}

function fingerprint(source: BibliotecaVivaCaseSnapshot): string {
	return computeAttemptContentHash({ state: source.state, work: source.work })
}

export function createBibliotecaVivaStore(
	key: string,
	storage: Pick<Storage, 'getItem' | 'setItem'>,
	options: {
		readonly requireServerConfirmation?: boolean
		readonly evaluateReview?: typeof evaluateBvReviewInBrowser
	} = {},
) {
	let snapshot: BibliotecaVivaSnapshot
	const evaluateReview = options.evaluateReview ?? evaluateBvReviewInBrowser
	const listeners = new Set<() => void>()
	let queue: Promise<unknown> = Promise.resolve()
	let client: CaseSubmissionClient | null = null
	let writable = true
	let activityIdForClient = ''
	let pending: PendingCaseSubmission<BibliotecaVivaCaseSnapshot> | null = null

	const initialPersistence = (): BvPersistence => ({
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

	const read = (): BibliotecaVivaSnapshot => {
		if (options.requireServerConfirmation)
			return {
				...normalizeSnapshot(null),
				persistence: initialPersistence(),
			}
		try {
			const raw = storage.getItem(key)
			const saved = raw ? (JSON.parse(raw) as BibliotecaVivaSnapshot) : null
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
	const save = (
		next: BibliotecaVivaSnapshot,
		metadataOnly = false,
		rejectOnStorageError = false,
	) => {
		const updated: BibliotecaVivaSnapshot = {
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
				storage.setItem(key, JSON.stringify(updated))
		} catch {
			if (rejectOnStorageError)
				throw new Error('No se pudo guardar tu trabajo en este equipo.')
			snapshot = {
				...updated,
				storageError: 'No se pudo guardar tu trabajo en este equipo.',
			}
			emit()
			return
		}
		snapshot = updated
		emit()
	}
	const serialize = <T>(operation: () => Promise<T>): Promise<T> => {
		const next = queue.then(operation)
		queue = next.catch(() => undefined)
		return next
	}
	const sync = (patch: Partial<BvPersistence>) =>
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
		const raw = evidence.snapshot as unknown as BibliotecaVivaCaseSnapshot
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
						releasePending()
						adopt(remote)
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
				const remote = await client.load().catch(() => null)
				if (remote) {
					adopt(remote)
					return
				}
				fail(cause)
				throw cause
			}
			fail(cause)
			throw cause
		}
	}
	const submit = async (
		checkpoint: CaseCheckpoint,
		candidate: BibliotecaVivaSnapshot,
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
	const enqueueDraft = async (
		baseRevision: number,
		body: BibliotecaVivaCaseSnapshot,
	) => {
		if (!writable) return
		save({ ...snapshot, state: body.state, work: body.work })
		pending = {
			operationId: crypto.randomUUID(),
			checkpoint: 'draft',
			expectedCaseRevision: baseRevision,
			snapshot: body,
		}
		try {
			storage.setItem(pendingKey(), JSON.stringify(pending))
		} catch {
			// The in-memory request still reaches the server this session.
		}
		await sendPending()
	}
	const connect = async (
		nextClient: CaseSubmissionClient,
		activityAttemptId: string,
	) => {
		client = nextClient
		activityIdForClient = activityAttemptId
		sync({
			status: 'initializing',
			message: 'Consultando el expediente del servidor.',
		})
		try {
			const remote = await client.load()
			if (options.requireServerConfirmation) {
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
			) as PendingCaseSubmission<BibliotecaVivaCaseSnapshot> | null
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
				if (stillNewer) await enqueueDraft(remote.revision, localPayload)
				return
			}
			if (remote && pending) {
				await sendPending()
				return
			}
			if (remote) {
				const remoteSnapshot = normalizeSnapshot(
					remote.snapshot as unknown as BibliotecaVivaCaseSnapshot,
				)
				const same = fingerprint(localPayload) === fingerprint(remoteSnapshot)
				const localOnlyEdit = !same && localBase === remote.revision
				adopt(remote)
				if (localOnlyEdit) await enqueueDraft(remote.revision, localPayload)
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
		}
	}

	const command = (value: BvCommand): BibliotecaVivaSnapshot => {
		const { state } = snapshot
		let work: BibliotecaVivaCaseWork = { ...snapshot.work }
		let nextState = state
		const frozen = state.artifactSubmitted
		switch (value.kind) {
			case 'mark_notice_read':
				nextState = { ...state, noticeRead: true }
				break
			case 'mark_notice_shown':
				nextState = { ...state, noticeShown: true }
				break
			case 'seed_executions':
				if (state.seedReady || state.executions.length > 0) return snapshot
				nextState = {
					...state,
					seedReady: true,
					executions: value.executions,
				}
				break
			case 'record_execution':
				if (frozen) throw new Error('La entrega técnica está congelada.')
				nextState = {
					...state,
					executions: [...state.executions, value.execution],
					technicalFailure:
						value.execution.status === 'technical_error'
							? (value.execution.detail ?? 'Fallo técnico del laboratorio.')
							: state.technicalFailure,
				}
				break
			case 'set_session':
				if (frozen) throw new Error('La entrega técnica está congelada.')
				nextState = { ...state, sessionId: value.sessionId }
				break
			case 'select_draft': {
				if (frozen) throw new Error('La entrega técnica está congelada.')
				const number =
					Math.max(
						state.appliedRevision.number,
						...state.revisions.map((entry) => entry.number),
					) + 1
				const draft: BvRevision = {
					id: `R${number}`,
					number,
					config: value.config,
					code: value.code,
					label:
						value.config.constructor === 'positional'
							? 'Separar la consulta y sus valores'
							: value.config.constructor === 'strip_apostrophes'
								? 'Quitar apóstrofos del título'
								: value.config.constructor === 'truncate'
									? 'Reducir la longitud del título'
									: 'Construir la consulta como texto',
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
				const saved: BvRevision = { ...draft, savedAt: nowIso() }
				nextState = {
					...state,
					draftRevision: null,
					savedRevision: saved,
					revisions: [...state.revisions, saved],
				}
				break
			}
			case 'discard_draft':
				if (frozen) throw new Error('La entrega técnica está congelada.')
				if (!state.draftRevision)
					throw new Error('No hay un borrador para descartar.')
				nextState = { ...state, draftRevision: null }
				break
			case 'stop_service':
				if (frozen) throw new Error('La entrega técnica está congelada.')
				if (state.serviceStatus === 'stopped') return snapshot
				nextState = { ...state, serviceStatus: 'stopped' }
				break
			case 'start_service':
			case 'restart_service': {
				if (frozen) throw new Error('La entrega técnica está congelada.')
				const running = state.serviceStatus === 'running'
				if (running && value.kind === 'start_service') return snapshot
				const saved = state.savedRevision
				if (!saved) {
					if (running) return snapshot
					nextState = { ...state, serviceStatus: 'running' }
					break
				}
				const applied: BvRevision = { ...saved, appliedAt: nowIso() }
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
			case 'confirm_intervention': {
				if (state.sealedDiagnosis === null)
					throw new Error(
						'Presenta el diagnóstico inicial antes de intervenir.',
					)
				if (!work.decision.trim())
					throw new Error('Registra la decisión que justifica tu intervención.')
				if (state.appliedRevision.number < 1)
					throw new Error('Aplica un cambio en la consulta antes de verificar.')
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
			case 'submit_artifact': {
				if (state.sealedDiagnosis === null)
					throw new Error('Primero debes presentar el diagnóstico.')
				if (state.appliedRevision.number < 1)
					throw new Error('Aplica un cambio en la consulta.')
				if (!work.interventionReady || !work.decision.trim())
					throw new Error(
						'Registra la decisión y confirma el paso a verificación.',
					)
				if (!work.interpretation.trim())
					throw new Error('Presenta tu interpretación de las pruebas.')
				if (!work.selectedRoutineExecutionId || !work.selectedReportExecutionId)
					throw new Error(
						'Selecciona la búsqueda habitual y la búsqueda del reporte.',
					)
				for (const id of [
					work.selectedRoutineExecutionId,
					work.selectedReportExecutionId,
				]) {
					const execution = state.executions.find((entry) => entry.id === id)
					if (!execution || execution.revisionId !== state.appliedRevision.id)
						throw new Error(
							'Las pruebas deben corresponder a los cambios aplicados.',
						)
				}
				break
			}
			case 'submit_report': {
				const text = value.text.trim()
				if (!text) throw new Error('Escribe el informe antes de entregar.')
				const now = nowIso()
				const legacyFrozen = state.artifactSubmitted && !state.reportSubmitted
				if (legacyFrozen) {
					nextState = { ...state, reportSubmitted: true }
					work = {
						...work,
						reportDraft: text,
						reportAt: now,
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
				const closure: BvFinalClosure = {
					revision: snapshot.revision + 1,
					report: text,
					diagnosis: diagnosisTextOf(work, state),
					decision: work.decision.trim(),
					appliedRevision: state.appliedRevision,
					deliverables,
					executions: state.executions,
					reviews: state.reviews,
					verification: work.verification,
					presentedAt: now,
					versions: {
						flow: BV_FLOW_VERSION,
						review: BV_REVIEW_VERSION,
						fixtures: BV_SIMPLIFIED_FIXTURES,
						verifier: BV_SIMPLIFIED_VERIFIER,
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
		synchronize: () =>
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
				if (pending) {
					await sendPending()
					return
				}
				if (
					!snapshot.state.reportSubmitted &&
					snapshot.persistence?.status !== 'synchronized'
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
		confirmFinalReceipt: (receipt: BvFinalReceipt) => {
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
		updateWork: (patch: Partial<BibliotecaVivaCaseWork>) => {
			if (!writable) return
			if (snapshot.state.reportSubmitted) return
			if (snapshot.state.artifactSubmitted) {
				if (
					patch.reportDraft === undefined &&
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
		run: (value: BvCommand) =>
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
				if (value.kind === 'run_intervention_review') {
					if (snapshot.state.artifactSubmitted)
						throw new Error('La entrega técnica está congelada.')
					const capturedState = snapshot.state
					if (capturedState.serviceStatus === 'stopped')
						throw new Error('El servicio web de BibliotecaViva está detenido.')
					const applied = capturedState.appliedRevision
					const savedRevisionId = capturedState.savedRevision?.id ?? null
					const at = value.at
					const validAt =
						typeof at === 'string' && Number.isFinite(Date.parse(at))
							? new Date(at).toISOString()
							: nowIso()
					const evaluation = await evaluateReview(
						applied.config,
						applied.id,
						savedRevisionId,
					)
					const latest = snapshot
					if (latest.state.artifactSubmitted || latest.state.reportSubmitted)
						return latest.state
					const reviews = latest.state.reviews ?? []
					const preferredId =
						typeof value.reviewId === 'string' &&
						value.reviewId.trim() &&
						value.reviewId.length <= 100
							? value.reviewId.trim()
							: `review-${reviews.length + 1}`
					const reviewId = reviews.some(
						(review) => review.reviewId === preferredId,
					)
						? `${preferredId}-${reviews.length + 1}`
						: preferredId
					const review: BvReview = {
						reviewId,
						at: validAt,
						verifierVersion: BV_REVIEW_VERSION,
						dataVersion: BV_SIMPLIFIED_FIXTURES,
						appliedRevisionId: applied.id,
						appliedRevisionNumber: applied.number,
						savedRevisionId,
						configurationSignature: bvReviewConfigurationSignature(
							applied,
							savedRevisionId,
						),
						conditions: evaluation.conditions,
						incidents: evaluation.incidents,
						revision: reviews.length + 1,
					}
					const next = {
						...latest,
						state: {
							...latest.state,
							reviews: [...reviews, review],
						},
					}
					save(next)
					return next.state
				}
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
				if (next === snapshot) return snapshot.state
				save(
					next,
					false,
					value.kind === 'start_service' ||
						value.kind === 'stop_service' ||
						value.kind === 'restart_service' ||
						value.kind === 'save_revision',
				)
				return next.state
			}),
	}
}

const stores = new Map<string, ReturnType<typeof createBibliotecaVivaStore>>()
export function bibliotecaVivaStore(scenarioRevision = 'unknown') {
	const key = bibliotecaVivaStorageKey(scenarioRevision)
	let store = stores.get(key)
	if (!store) {
		store = createBibliotecaVivaStore(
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

export function codeForConfig(config: BvQueryConfig): string {
	return bvCodeFor(config)
}
