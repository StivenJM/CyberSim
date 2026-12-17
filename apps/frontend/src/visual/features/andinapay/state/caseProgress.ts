import {
	ANDINAPAY_CASE_VERSIONS,
	ANDINAPAY_INSTRUMENTS,
	type AndinaPayAidRecord,
	type AndinaPayCaseSnapshot,
	type AndinaPayCaseWork,
	type AndinaPayCommand,
	type AndinaPayObservation,
	type AndinaPayReview,
	type AndinaPayTechnicalDelivery,
	type AndinaPayTestObservation,
	type AndinaPayTestPlan,
	andinaPayConfigSignature,
	applyAndinaPay,
	createAndinaPayState,
	diagnosisSelectionReady,
	diagnosisWithoutNotes,
	emptyAndinaPayWork,
	isAndinaPayObservationCurrent,
	isAndinaPayReviewCurrent,
	restoreAndinaPayState,
	selectionText,
	sha256Hex,
	verifyAndinaPay,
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
} from './CaseSubmissionClient'

export const ANDINAPAY_PHASES = [
	{
		name: 'Encargo',
		description:
			'Consulta el aviso inicial y los recursos disponibles. Puedes volver a esta sección en cualquier momento; tus notas son opcionales.',
		product: 'Si consultaste el aviso inicial.',
	},
	{
		name: 'Investigación',
		description:
			'Explora los materiales y escribe tu diagnóstico. Puedes revisarlo y cambiarlo mientras trabajas.',
		product: 'Tu diagnóstico de lo que ocurre en AndinaPay.',
	},
	{
		name: 'Intervención',
		description: 'Registra qué decides hacer y por qué.',
		product: 'Las notas que seleccionaste para explicar tu decisión.',
	},
	{
		name: 'Comprobación',
		description:
			'Comprueba la intervención y consulta qué condiciones técnicas del ejercicio se cumplen.',
		product:
			'El resultado de la revisión automática de tu intervención y su vigencia.',
	},
	{
		name: 'Entrega',
		description: 'Entrega tu informe final del ejercicio realizado.',
		product: 'Una copia de tu trabajo y la confirmación de que se recibió.',
	},
] as const

export type TestObservation = AndinaPayTestObservation
export type TechnicalDelivery = AndinaPayTechnicalDelivery
export type CaseWork = AndinaPayCaseWork

export interface CasePersistence {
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
	readonly finalReceipt: {
		readonly id: string
		readonly contentHash: string
	} | null
}
export interface CaseSnapshot extends AndinaPayCaseSnapshot {
	readonly persistence?: CasePersistence
}
const emptyWork = emptyAndinaPayWork
const normalizeState = (
	state: Partial<AndinaPayCaseSnapshot['state']> | null | undefined,
): AndinaPayCaseSnapshot['state'] => ({
	...restoreAndinaPayState(state),
	observations: Array.isArray(state?.observations) ? state.observations : [],
	reviews: Array.isArray(state?.reviews) ? state.reviews : [],
})
const normalizeWork = (
	work: Partial<CaseWork> | null | undefined,
): CaseWork => ({
	...emptyWork(),
	...work,
	aids: Array.isArray(work?.aids) ? work.aids : [],
	testPlan: work?.testPlan ?? null,
	currentConclusion:
		typeof work?.currentConclusion === 'string' ? work.currentConclusion : '',
	environment: {
		...emptyWork().environment,
		...(work?.environment ?? {}),
	},
})

export function andinaPayStorageKey(): string {
	let student = 'anon'
	try {
		const user = JSON.parse(localStorage.getItem('user') ?? 'null')
		student = String(user?.id_estudiante ?? 'anon')
	} catch {
		/* Anonymous simulated session. */
	}
	return `cybersim:andinapay:${student}:case`
}

export function andinaPayNoticeKey(): string {
	return andinaPayStorageKey().replace(/:case$/, ':notice')
}

export function currentObservations(
	snapshot: CaseSnapshot,
): readonly AndinaPayObservation[] {
	return snapshot.state.observations.filter((observation) =>
		isAndinaPayObservationCurrent(observation, snapshot.state),
	)
}

export function historicalObservations(
	snapshot: CaseSnapshot,
): readonly AndinaPayObservation[] {
	return snapshot.state.observations.filter(
		(observation) =>
			!isAndinaPayObservationCurrent(observation, snapshot.state),
	)
}

export function currentReviews(
	snapshot: CaseSnapshot,
): readonly AndinaPayReview[] {
	return snapshot.state.reviews.filter((review) =>
		isAndinaPayReviewCurrent(review, snapshot.state),
	)
}

export function historicalReviews(
	snapshot: CaseSnapshot,
): readonly AndinaPayReview[] {
	return snapshot.state.reviews.filter(
		(review) => !isAndinaPayReviewCurrent(review, snapshot.state),
	)
}

export function latestCurrentReview(
	snapshot: CaseSnapshot,
): AndinaPayReview | null {
	return currentReviews(snapshot).at(-1) ?? null
}

function diagnosisTextOf(work: CaseWork, state: CaseSnapshot['state']): string {
	return (
		work.diagnosisDraft.trim() ||
		(work.deliverables.diagnosis
			? selectionText(work.deliverables.diagnosis).trim()
			: '') ||
		(work.deliverableDrafts.diagnosis
			? selectionText(work.deliverableDrafts.diagnosis).trim()
			: '') ||
		(state.sealedDiagnosis ?? '').trim()
	)
}

export function phaseIndex(snapshot: CaseSnapshot): number {
	if (!snapshot.noticeRead) return 0
	if (snapshot.state.reportSubmitted) return 4
	if (!diagnosisTextOf(snapshot.work, snapshot.state)) return 1
	if (!latestCurrentReview(snapshot)) return 3
	return 4
}

export function phaseRequirements({
	state,
	work,
	noticeRead,
	persistence,
}: CaseSnapshot): readonly (readonly [string, boolean])[][] {
	const currentReviewCount = state.reviews.filter((review) =>
		isAndinaPayReviewCurrent(review, state),
	).length
	const historicalReviewCount = state.reviews.length - currentReviewCount
	return [
		[['Aviso consultado', noticeRead]],
		[['Diagnóstico registrado', Boolean(diagnosisTextOf(work, state))]],
		[['Decisión registrada', Boolean(work.decision.trim())]],
		[
			['Revisión con la configuración actual', currentReviewCount > 0],
			['Revisiones anteriores', historicalReviewCount > 0],
		],
		[
			['Explicación final guardada', Boolean(work.reportDraft.trim())],
			['Presentación confirmada permanentemente', state.reportSubmitted],
			...(persistence
				? [
						[
							'Recibo de cierre confirmado',
							Boolean(persistence.finalReceipt),
						] as [string, boolean],
					]
				: []),
		],
	]
}

/** One store per student, shared by Partida and the desktop, including remounts. */
export function createCaseStore(
	key: string,
	storage: Pick<Storage, 'getItem' | 'setItem'>,
	options: { readonly requireServerConfirmation?: boolean } = {},
) {
	const noticeKey = key.replace(/:case$/, ':notice')
	let snapshot: CaseSnapshot
	const listeners = new Set<() => void>()
	let queue: Promise<unknown> = Promise.resolve()
	let client: CaseSubmissionClient | null = null
	let writable = true
	let activityIdForClient = ''
	let pending: PendingCaseSubmission | null = null
	const initialPersistence = (): CasePersistence => ({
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
	const payload = (source: CaseSnapshot): AndinaPayCaseSnapshot => ({
		schemaVersion: 2,
		versions: { ...ANDINAPAY_CASE_VERSIONS },
		state: source.state,
		work: { ...source.work, delivery: null, deliveryHash: null },
		noticeRead: source.noticeRead,
		revision: source.revision,
		storageError: null,
	})
	const fingerprint = (source: AndinaPayCaseSnapshot) =>
		computeAttemptContentHash({
			state: source.state,
			work: { ...source.work, delivery: null, deliveryHash: null },
			noticeRead: source.noticeRead,
		})
	const read = (): CaseSnapshot => {
		const initial = {
			state: createAndinaPayState(),
			work: emptyWork(),
			noticeRead: false,
			revision: 0,
			storageError: null,
			...(options.requireServerConfirmation
				? { persistence: initialPersistence() }
				: {}),
		}
		if (options.requireServerConfirmation) return initial
		try {
			const raw = storage.getItem(key)
			const saved = raw ? JSON.parse(raw) : null
			// Migrate the existing { state } shape without losing its evidence.
			if (
				saved?.state &&
				Array.isArray(saved.state.evidence) &&
				saved.state.index?.R01
			) {
				return {
					...initial,
					state: normalizeState(saved.state),
					work: normalizeWork(saved.work),
					revision: saved.revision ?? 0,
					artifacts: saved.artifacts ?? [],
					...(options.requireServerConfirmation
						? {
								persistence: {
									...initialPersistence(),
									...saved.persistence,
									status: 'initializing' as const,
								},
							}
						: {}),
					noticeRead: storage.getItem(noticeKey) === '1',
				}
			}
			return { ...initial, noticeRead: storage.getItem(noticeKey) === '1' }
		} catch {
			return {
				...initial,
				storageError:
					'No se pudo recuperar el trabajo guardado en este navegador.',
			}
		}
	}
	snapshot = read()
	const emit = () => {
		for (const listener of listeners) listener()
	}
	const save = (next: CaseSnapshot, metadataOnly = false) => {
		snapshot = {
			...next,
			revision: metadataOnly ? next.revision : snapshot.revision + 1,
			storageError: null,
			...(next.persistence && !metadataOnly
				? { persistence: { ...next.persistence, status: 'pending' as const } }
				: {}),
		}
		try {
			if (!options.requireServerConfirmation || writable)
				storage.setItem(key, JSON.stringify(snapshot))
		} catch {
			snapshot = {
				...snapshot,
				storageError:
					'No se pudo guardar el trabajo. Mantén esta sesión abierta y exporta el expediente.',
			}
		}
		emit()
	}
	const serialize = <T>(operation: () => Promise<T>): Promise<T> => {
		const next = queue.then(operation)
		queue = next.catch(() => undefined)
		return next
	}
	const sync = (patch: Partial<CasePersistence>) =>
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
		const raw = evidence.snapshot as unknown as AndinaPayCaseSnapshot
		const body: AndinaPayCaseSnapshot = {
			...raw,
			state: normalizeState(raw.state),
			work: normalizeWork(raw.work),
		}
		const base = preserveNewDraft ? snapshot : { ...snapshot, ...body }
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
		if (!preserveNewDraft)
			storage.setItem(noticeKey, body.noticeRead ? '1' : '0')
	}
	const sendPending = async (attempt = 0): Promise<void> => {
		if (!client || !pending)
			throw new Error('El expediente aún no se ha conectado con el servidor.')
		if (!writable)
			throw new CaseSubmissionError(
				409,
				'READ_ONLY',
				'Este registro está abierto en modo lectura. Continúa aquí desde la bitácora para editarlo.',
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
			// A lost response may replay a request after another tab advanced: never
			// overwrite that newer server revision with a speculative local copy.
			const isLatest =
				evidence.receipts.at(-1)?.operationId === sent.operationId
			storage.setItem(pendingKey(), 'null')
			pending = null
			adopt(evidence, newer && isLatest)
		} catch (cause) {
			// A stale base revision is not a user decision: the server is the truth.
			// Rebase the queued snapshot on the latest server revision and retry.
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
				// A validation rejection cannot succeed on replay. The server remains
				// the source of truth: adopt what it already stored, otherwise release
				// the request so the student can correct the reported field.
				releasePending()
				const remote = await client.load().catch(() => null)
				if (remote) {
					adopt(remote)
					return
				}
				fail(cause)
				sync({ pendingCheckpoint: null })
				throw cause
			}
			fail(cause)
			throw cause
		}
	}
	const submit = async (
		checkpoint: CaseCheckpoint,
		candidate: CaseSnapshot,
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
		body: AndinaPayCaseSnapshot,
	) => {
		if (!writable) return
		// Present the local edit while it is in flight; the server result replaces it.
		save({
			...snapshot,
			state: body.state,
			work: body.work,
			noticeRead: body.noticeRead,
		})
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
				try {
					storage.setItem(noticeKey, '0')
				} catch {
					// El snapshot limpio sigue siendo la fuente inicial.
				}
				save(
					{
						state: createAndinaPayState(),
						work: emptyWork(),
						noticeRead: false,
						revision: 0,
						storageError: null,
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
						state: createAndinaPayState(),
						work: emptyWork(),
						noticeRead: false,
						revision: 0,
						storageError: null,
						persistence: initialPersistence(),
					},
					true,
				)
				storage.setItem(noticeKey, '0')
			}
			sync({
				activityAttemptId,
				attemptId: client.attemptId,
				finalReceipt: client.finalReceipt,
			})
			pending = JSON.parse(
				storage.getItem(pendingKey()) ?? 'null',
			) as PendingCaseSubmission | null
			const localPayload = payload(snapshot)
			const localBase = snapshot.persistence?.serverRevision ?? 0

			if (
				remote &&
				pending &&
				remote.receipts.some(
					(entry) => entry.operationId === pending?.operationId,
				)
			) {
				// The server already applied the queued operation. Its result is truth;
				// keep edits made after that request if any.
				const stillNewer =
					fingerprint(localPayload) !== fingerprint(pending.snapshot)
				releasePending()
				adopt(remote, stillNewer)
				if (stillNewer) await enqueueDraft(remote.revision, localPayload)
				return
			}
			if (remote && pending) {
				// Durable outbox first; sendPending rebases on the latest revision and
				// preserves any newer local draft after the server confirms.
				await sendPending()
				return
			}
			if (remote) {
				const remoteRaw = remote.snapshot as unknown as AndinaPayCaseSnapshot
				const remoteSnapshot: AndinaPayCaseSnapshot = {
					...remoteRaw,
					state: normalizeState(remoteRaw.state),
					work: normalizeWork(remoteRaw.work),
				}
				const same = fingerprint(localPayload) === fingerprint(remoteSnapshot)
				// An edit made on top of the confirmed revision has not reached the
				// server yet; push it after adopting the server projection.
				const localOnlyEdit = !same && localBase === remote.revision
				adopt(remote)
				if (localOnlyEdit) await enqueueDraft(remote.revision, localPayload)
				return
			}
			// No server evidence yet: the local copy becomes a draft. Older local-only
			// deliveries are downgraded and their narrative text is preserved.
			if (
				snapshot.state.sealedDiagnosis !== null ||
				snapshot.state.artifactSubmitted ||
				snapshot.state.reportSubmitted
			) {
				storage.setItem(`${key}:legacy-backup`, JSON.stringify(snapshot))
				save({
					...snapshot,
					state: {
						...snapshot.state,
						sealedDiagnosis: null,
						artifactSubmitted: false,
						reportSubmitted: false,
					},
					work: {
						...snapshot.work,
						diagnosisDraft:
							snapshot.state.sealedDiagnosis ?? snapshot.work.diagnosisDraft,
						diagnosisEvidence: [],
						submittedAt: null,
						reportAt: null,
						delivery: null,
						deliveryHash: null,
					},
				})
			}
			sync({
				serverRevision: 0,
				contentHash: null,
				status: 'pending',
				message:
					'Los borradores se conservan; el servidor confirmará los productos.',
			})
			if (pending) await sendPending()
		} catch (cause) {
			fail(cause)
		}
	}
	const aidRecord = (
		definition: {
			readonly aidId: string
			readonly version: string
			readonly level: AndinaPayAidRecord['level']
			readonly title: string
			readonly criterion: string
			readonly context: string
			readonly text: string
		},
		state: AndinaPayCaseSnapshot['state'],
		patch: Partial<AndinaPayAidRecord>,
		base?: AndinaPayAidRecord,
	): AndinaPayAidRecord => {
		const now = new Date().toISOString()
		return {
			aidId: definition.aidId,
			version: definition.version,
			level: definition.level,
			title: definition.title,
			criterion: definition.criterion,
			context: definition.context,
			text: base?.text ?? '',
			offeredAt: base?.offeredAt ?? now,
			requestedAt: base?.requestedAt ?? null,
			shownAt: base?.shownAt ?? null,
			effectiveVersion:
				base?.effectiveVersion ?? andinaPayConfigSignature(state),
			...patch,
		}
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
		confirmFinalReceipt: (receipt: { id: string; contentHash: string }) => {
			if (snapshot.persistence?.finalReceipt?.id === receipt.id) return
			if (
				!snapshot.state.reportSubmitted ||
				!snapshot.persistence?.receipts.some(
					(entry) => entry.checkpoint === 'report',
				)
			)
				throw new Error('La entrega aún no tiene confirmación del servidor.')
			sync({ finalReceipt: receipt })
		},
		subscribe: (listener: () => void) => {
			listeners.add(listener)
			return () => {
				listeners.delete(listener)
			}
		},
		reload: () => {
			snapshot = read()
			emit()
		},
		markNotice: () => {
			if (snapshot.noticeRead) return
			try {
				storage.setItem(noticeKey, '1')
			} catch {
				/* save reports persistence failures. */
			}
			save({ ...snapshot, noticeRead: true })
		},
		updateWork: (work: Partial<CaseWork>) => {
			if (pending && pending.checkpoint !== 'draft') return
			if (snapshot.state.reportSubmitted) return
			if (snapshot.state.artifactSubmitted) {
				if (
					work.reportDraft !== undefined ||
					work.deliverableDrafts !== undefined
				) {
					save({
						...snapshot,
						work: {
							...snapshot.work,
							...(work.reportDraft !== undefined
								? { reportDraft: work.reportDraft }
								: {}),
							...(work.deliverableDrafts !== undefined
								? {
										deliverableDrafts: {
											...snapshot.work.deliverableDrafts,
											report: work.deliverableDrafts.report,
										},
									}
								: {}),
						},
					})
				}
				return
			}
			save({ ...snapshot, work: { ...snapshot.work, ...work } })
		},
		offerAid: (definition: {
			readonly aidId: string
			readonly version: string
			readonly level: AndinaPayAidRecord['level']
			readonly title: string
			readonly criterion: string
			readonly context: string
			readonly text: string
		}) =>
			serialize(async () => {
				if (snapshot.state.reportSubmitted) return null
				const existing = snapshot.work.aids.find(
					(aid) =>
						aid.aidId === definition.aidId &&
						aid.version === definition.version,
				)
				if (existing) return existing
				const record = aidRecord(definition, snapshot.state, {})
				save({
					...snapshot,
					work: { ...snapshot.work, aids: [...snapshot.work.aids, record] },
				})
				return record
			}),
		showAid: (definition: {
			readonly aidId: string
			readonly version: string
			readonly level: AndinaPayAidRecord['level']
			readonly title: string
			readonly criterion: string
			readonly context: string
			readonly text: string
		}) =>
			serialize(async () => {
				if (snapshot.state.reportSubmitted) return null
				const now = new Date().toISOString()
				const existing = [...snapshot.work.aids]
					.reverse()
					.find(
						(aid) =>
							aid.aidId === definition.aidId &&
							aid.version === definition.version &&
							aid.shownAt === null,
					)
				let record: AndinaPayAidRecord
				let nextAids: readonly AndinaPayAidRecord[]
				if (existing) {
					record = {
						...existing,
						text: definition.text,
						title: definition.title,
						criterion: definition.criterion,
						context: definition.context,
						level: definition.level,
						requestedAt: existing.requestedAt ?? now,
						shownAt: now,
					}
					nextAids = snapshot.work.aids.map((aid) =>
						aid === existing ? record : aid,
					)
				} else {
					record = aidRecord(definition, snapshot.state, {
						text: definition.text,
						requestedAt: now,
						shownAt: now,
					})
					nextAids = [...snapshot.work.aids, record]
				}
				save({
					...snapshot,
					work: { ...snapshot.work, aids: nextAids },
				})
				return record
			}),
		run: (command: AndinaPayCommand) =>
			serialize(async () => {
				const retriedCheckpoint = options.requireServerConfirmation
					? pending?.checkpoint
					: null
				if (options.requireServerConfirmation && pending) await sendPending()
				const { state, work } = snapshot
				const retried =
					(retriedCheckpoint === 'diagnosis' &&
						command.kind === 'submit_diagnosis' &&
						state.sealedDiagnosis !== null) ||
					(retriedCheckpoint === 'report' &&
						(command.kind === 'submit_report' ||
							command.kind === 'submit_delivery') &&
						state.reportSubmitted)
				if (retried) return state
				if (state.reportSubmitted)
					throw new Error(
						'El expediente final está cerrado y ya no puede modificarse.',
					)
				if (command.kind === 'submit_diagnosis' && !snapshot.noticeRead) {
					throw new Error(
						'Consulta el aviso del incidente antes de guardar el diagnóstico.',
					)
				}
				if (
					command.kind === 'submit_diagnosis' &&
					work.deliverableDrafts.diagnosis &&
					!diagnosisSelectionReady(work.deliverableDrafts.diagnosis)
				) {
					throw new Error(
						'Selecciona las notas que quieras incluir o deja la selección vacía.',
					)
				}
				if (command.kind === 'save_test_plan') {
					const question = command.question.trim()
					const expectation = command.expectation.trim()
					if (
						typeof command.question !== 'string' ||
						typeof command.expectation !== 'string' ||
						typeof command.uncertainty !== 'boolean' ||
						question.length > 5000 ||
						expectation.length > 5000
					)
						throw new Error('El plan de comprobación no es válido.')
					const previousPlan = work.testPlan
					let nextPlan: AndinaPayTestPlan | null = previousPlan
					if (!question && !expectation && !command.uncertainty) {
						nextPlan = null
					} else if (
						!previousPlan ||
						previousPlan.question !== question ||
						previousPlan.expectation !== expectation ||
						previousPlan.uncertainty !== command.uncertainty
					) {
						nextPlan = {
							planId: previousPlan?.planId ?? 'plan-1',
							version: previousPlan ? previousPlan.version + 1 : 1,
							question,
							expectation,
							uncertainty: command.uncertainty,
							updatedAt: new Date().toISOString(),
						}
					}
					save({
						...snapshot,
						work: { ...work, testPlan: nextPlan },
					})
					return state
				}
				let domainCommand = command
				if (command.kind === 'submit_delivery') {
					const text = command.text.trim()
					if (!text)
						throw new Error(
							'La entrega necesita una explicación final o una declaración de lo pendiente.',
						)
					domainCommand = { kind: 'submit_delivery', text }
				}
				if (command.kind === 'submit_report' && !state.artifactSubmitted) {
					const text = command.text.trim()
					if (!text)
						throw new Error(
							'La entrega necesita una explicación final o una declaración de lo pendiente.',
						)
					domainCommand = { kind: 'submit_delivery', text }
				}
				const finalDelivery =
					domainCommand.kind === 'submit_delivery' ||
					command.kind === 'submit_report'
				const planSnapshot = work.testPlan
					? {
							planId: work.testPlan.planId,
							version: work.testPlan.version,
							question: work.testPlan.question,
							expectation: work.testPlan.expectation,
							uncertainty: work.testPlan.uncertainty,
						}
					: null
				const effectiveCommand =
					domainCommand.kind === 'run_check'
						? {
								...domainCommand,
								instrumentId:
									domainCommand.instrumentId ??
									ANDINAPAY_INSTRUMENTS.find(
										(entry) => entry.id === domainCommand.checkId,
									)?.id,
								plan: domainCommand.plan ?? planSnapshot,
								at: domainCommand.at ?? new Date().toISOString(),
								observationId:
									domainCommand.observationId ??
									`obs-${state.observations.length + 1}`,
							}
						: domainCommand.kind === 'submit_diagnosis'
							? {
									...domainCommand,
									withoutNotes: diagnosisWithoutNotes(
										work.deliverableDrafts.diagnosis,
									),
								}
							: domainCommand
				const beforeSignature = andinaPayConfigSignature(state)
				const outcome = await applyAndinaPay(state, effectiveCommand)
				if (!outcome.ok) throw new Error(outcome.detail)
				const afterSignature = andinaPayConfigSignature(outcome.state)
				const configChanged = beforeSignature !== afterSignature
				let nextState = outcome.state
				const latestSnapshot = snapshot
				const changedDuringExecution =
					domainCommand.kind === 'run_intervention_review' &&
					latestSnapshot.state !== state
				if (changedDuringExecution) {
					const executedReview = outcome.state.reviews.at(-1)
					if (executedReview) {
						const existingIds = new Set(
							latestSnapshot.state.reviews.map((review) => review.reviewId),
						)
						const reviewId = existingIds.has(executedReview.reviewId)
							? `${executedReview.reviewId}-${latestSnapshot.state.reviews.length + 1}`
							: executedReview.reviewId
						nextState = {
							...latestSnapshot.state,
							reviews: [
								...latestSnapshot.state.reviews,
								{
									...executedReview,
									reviewId,
									revision: latestSnapshot.state.reviews.length + 1,
								},
							],
						}
					}
				}
				if (
					configChanged &&
					nextState.checks.length > 0 &&
					!nextState.observations.length
				) {
					nextState = { ...nextState, checks: [] }
				}
				let nextWork: CaseWork = {
					...(changedDuringExecution ? latestSnapshot.work : work),
				}
				if (configChanged) {
					nextWork = {
						...nextWork,
						review: null,
						interventionReady: false,
					}
				}
				if (domainCommand.kind === 'save_environment') {
					nextWork = { ...nextWork, environment: outcome.state.environment }
				}
				if (domainCommand.kind === 'submit_diagnosis') {
					nextWork = {
						...nextWork,
						diagnosisEvidence: [...state.evidence],
						deliverables: {
							...work.deliverables,
							diagnosis: work.deliverableDrafts.diagnosis,
						},
					}
				}
				if (domainCommand.kind === 'run_check') {
					nextWork = {
						...nextWork,
						testHistory: nextState.observations,
					}
				}
				if (finalDelivery) {
					const submittedText =
						'text' in command && typeof command.text === 'string'
							? command.text.trim()
							: work.reportDraft.trim()
					const finalDiagnosis = diagnosisTextOf(work, state)
					const finalText =
						submittedText ||
						work.reportDraft.trim() ||
						work.interpretation.trim() ||
						finalDiagnosis
					const currentConclusion = finalDiagnosis || finalText
					nextState = {
						...nextState,
						sealedDiagnosis: finalDiagnosis,
					}
					const now = new Date().toISOString()
					const report = await verifyAndinaPay(nextState)
					const delivery: AndinaPayTechnicalDelivery = {
						revision: snapshot.revision + 1,
						state: nextState,
						decision: work.decision,
						currentConclusion,
						plan: work.testPlan,
						interpretation: work.interpretation,
						report: finalText,
						review: report,
						tests: nextState.observations,
						observationReplays: [],
						aids: work.aids,
						versions: { ...ANDINAPAY_CASE_VERSIONS },
						presentedAt: now,
						expected: work.expected,
					}
					nextWork = {
						...nextWork,
						diagnosisDraft: finalDiagnosis,
						diagnosisEvidence: [...state.evidence],
						reportDraft: finalText,
						currentConclusion,
						testHistory: nextState.observations,
						submittedAt: now,
						reportAt: now,
						review: report,
						delivery,
						deliveryHash: `sha256:${await sha256Hex(JSON.stringify(delivery))}`,
						deliverables: {
							...work.deliverables,
							diagnosis:
								work.deliverableDrafts.diagnosis ??
								work.deliverables.diagnosis ??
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
								work.deliverables.report ??
								work.deliverableDrafts.report ??
								null,
						},
					}
				}
				const candidate = { ...snapshot, state: nextState, work: nextWork }
				const checkpoint: CaseCheckpoint | null =
					domainCommand.kind === 'submit_diagnosis'
						? 'diagnosis'
						: finalDelivery
							? 'report'
							: null
				if (options.requireServerConfirmation && checkpoint) {
					// Preserve narrative edits locally before confirmation; never show
					// frozen flags or a receipt until the server persists the snapshot.
					save({
						...snapshot,
						work: {
							...nextWork,
							delivery: finalDelivery ? work.delivery : nextWork.delivery,
							deliveryHash: finalDelivery
								? work.deliveryHash
								: nextWork.deliveryHash,
						},
						state:
							finalDelivery || domainCommand.kind === 'submit_diagnosis'
								? snapshot.state
								: nextState,
					})
					await submit(checkpoint, candidate)
					return snapshot.state
				}
				save(candidate)
				return nextState
			}),
		review: () =>
			serialize(async () => {
				if (snapshot.state.reportSubmitted)
					throw new Error(
						'La comprobación de la entrega congelada ya está conservada.',
					)
				const report = await verifyAndinaPay(snapshot.state)
				save({ ...snapshot, work: { ...snapshot.work, review: report } })
				return report
			}),
	}
}

const stores = new Map<string, ReturnType<typeof createCaseStore>>()
export function andinaPayStore() {
	const key = andinaPayStorageKey()
	let store = stores.get(key)
	if (!store) {
		store = createCaseStore(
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

export function markAndinaPayNoticeRead() {
	andinaPayStore().markNotice()
}
export function isAndinaPayNoticeRead() {
	return andinaPayStore().getSnapshot().noticeRead
}
export function readAndinaPayState() {
	return andinaPayStore().getSnapshot().state
}

if (typeof window !== 'undefined') {
	window.addEventListener('storage', (event) => {
		const key = andinaPayStorageKey()
		if (
			event.key === null ||
			event.key === key ||
			event.key === andinaPayNoticeKey()
		) {
			const store = stores.get(key)
			// Connected tabs resolve version changes through the server CAS;
			// replacing an in-memory draft on a storage event would lose edits.
			if (!store?.getSnapshot().persistence?.activityAttemptId) store?.reload()
		}
	})
}
