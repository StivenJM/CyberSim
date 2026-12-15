import {
	ANDINAPAY_LEAKED_TOKEN,
	type AndinaPayCaseSnapshot,
	type AndinaPayCaseWork,
	type AndinaPayCommand,
	type AndinaPayTechnicalDelivery,
	type AndinaPayTestObservation,
	applyAndinaPay,
	createAndinaPayState,
	diagnosisSelectionReady,
	diagnosisWithoutNotes,
	emptyAndinaPayWork,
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
		name: 'Familiarización',
		description:
			'Lee el aviso del incidente y explora los archivos y herramientas del caso en el orden que prefieras. Puedes anotar tus observaciones seleccionando el elemento sobre el que quieras escribir.',
		product: 'Aviso del incidente consultado.',
	},
	{
		name: 'Diagnóstico',
		description:
			'Explica qué crees que está pasando a partir de tus observaciones. Selecciona las notas que quieras presentar e indica qué has comprobado y qué todavía desconoces.',
		product:
			'Diagnóstico inicial presentado desde tus notas, con un comentario adicional opcional. Terminar el diagnóstico antes de avanzar a la siguiente fase.',
	},
	{
		name: 'Intervención',
		description:
			'Decide cómo responder al problema que has diagnosticado. Justifica la prioridad y las alternativas consideradas; cambia el token del archivo de liquidaciones en Variables de entorno y reinicia el servicio para que la API deje de usar la credencial filtrada.',
		product: 'Decisión justificada y configuración resultante identificable.',
	},
	{
		name: 'Verificación y entrega técnica',
		description:
			'Elige comprobaciones que puedan poner a prueba tu intervención. Registra qué esperas observar, contrasta el resultado e interpreta sus límites. Puedes volver a intervenir antes de congelar la entrega.',
		product: 'Pruebas propias interpretadas y una entrega técnica congelada.',
	},
	{
		name: 'Informe y cierre',
		description:
			'Comunica qué has demostrado, qué cambió y qué queda pendiente. Apóyate en tus notas y en los resultados de tus pruebas, explica qué continúa expuesto y evita atribuciones que no puedas sostener.',
		product:
			'Informe final vinculado a la entrega técnica. La valoración de tu razonamiento requiere revisión docente.',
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
	...createAndinaPayState(),
	...state,
})
const normalizeWork = (
	work: Partial<CaseWork> | null | undefined,
): CaseWork => ({
	...emptyWork(),
	...work,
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

export function phaseIndex(snapshot: CaseSnapshot): number {
	if (!snapshot.noticeRead) return 0
	if (snapshot.state.sealedDiagnosis === null) return 1
	if (!snapshot.work.interventionReady && !snapshot.state.artifactSubmitted)
		return 2
	if (!snapshot.state.artifactSubmitted) return 3
	return 4
}

export function phaseRequirements({
	state,
	work,
	noticeRead,
	persistence,
}: CaseSnapshot): readonly (readonly [string, boolean])[][] {
	const recoveryCommitted =
		state.writerKey === 'recovery-v2' &&
		state.retiredKeys.includes('legacy-demo')
	const appliedToken = (state.environment.SETTLEMENT_ARCHIVE_TOKEN ?? '').trim()
	return [
		[['Aviso del incidente consultado', noticeRead]],
		[['Diagnóstico inicial presentado', state.sealedDiagnosis !== null]],
		[
			['Decisión y alternativas registradas', Boolean(work.decision.trim())],
			[
				'Token filtrado reemplazado',
				appliedToken !== '' && appliedToken !== ANDINAPAY_LEAKED_TOKEN,
			],
			[
				'Intervención preparada para contrastar',
				work.interventionReady || state.artifactSubmitted,
			],
			[
				'Servicio de aplicación en ejecución',
				state.serviceStatus === 'running',
			],
			...(recoveryCommitted
				? [
						[
							'Servicio reiniciado con el token nuevo',
							state.serviceKey === 'recovery-v2',
						] as [string, boolean],
					]
				: []),
		],
		[
			['Pruebas propias ejecutadas', state.checks.length > 0],
			['Interpretación registrada', Boolean(work.interpretation.trim())],
			['Versión actual revisada automáticamente', Boolean(work.review)],
			['Entrega técnica congelada', state.artifactSubmitted],
		],
		[
			['Informe final recibido', state.reportSubmitted],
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
					state: { ...initial.state, ...saved.state },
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
				throw new Error('El informe aún no tiene confirmación del servidor.')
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
		run: (command: AndinaPayCommand) =>
			serialize(async () => {
				const retriedCheckpoint = options.requireServerConfirmation
					? pending?.checkpoint
					: null
				if (options.requireServerConfirmation && pending) await sendPending()
				const { state, work } = snapshot
				if (
					(retriedCheckpoint === 'diagnosis' &&
						command.kind === 'submit_diagnosis' &&
						state.sealedDiagnosis !== null) ||
					(retriedCheckpoint === 'technical' &&
						command.kind === 'submit_artifact' &&
						state.artifactSubmitted) ||
					(retriedCheckpoint === 'report' &&
						command.kind === 'submit_report' &&
						state.reportSubmitted)
				)
					return state
				if (state.reportSubmitted)
					throw new Error(
						'El expediente final está cerrado y no puede sobrescribirse.',
					)
				if (command.kind === 'submit_diagnosis' && !snapshot.noticeRead) {
					throw new Error(
						'Consulta el aviso del incidente antes de presentar el diagnóstico.',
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
				const recoveryCommitted =
					state.writerKey === 'recovery-v2' &&
					state.retiredKeys.includes('legacy-demo')
				const serviceReady =
					state.serviceStatus === 'running' &&
					(!recoveryCommitted || state.serviceKey === 'recovery-v2')
				if (
					(command.kind === 'run_check' ||
						command.kind === 'submit_artifact') &&
					!serviceReady
				) {
					throw new Error(
						'Reinicia el servicio de aplicación para que tome la clave nueva antes de verificar o entregar.',
					)
				}
				const intervention = ![
					'record_evidence',
					'submit_diagnosis',
					'run_check',
					'start_service',
					'stop_service',
					'restart_service',
					'submit_artifact',
					'submit_report',
				].includes(command.kind)
				if (
					(intervention ||
						command.kind === 'run_check' ||
						command.kind === 'submit_artifact') &&
					state.sealedDiagnosis === null
				) {
					throw new Error(
						'Sella tu diagnóstico inicial antes de intervenir o verificar.',
					)
				}
				if (intervention && !work.decision.trim())
					throw new Error(
						'Registra primero la decisión que justifica tu intervención.',
					)
				if (
					command.kind === 'run_check' &&
					!work.expected[command.checkId]?.trim()
				)
					throw new Error(
						'Escribe el resultado esperado antes de ejecutar esta prueba.',
					)
				if (
					command.kind === 'submit_artifact' &&
					(!work.review ||
						state.checks.length === 0 ||
						!work.interpretation.trim() ||
						!work.interventionReady)
				) {
					throw new Error(
						'Revisa la versión actual y conserva tus pruebas e interpretación antes de entregarla.',
					)
				}
				const outcome = await applyAndinaPay(
					state,
					command.kind === 'submit_diagnosis'
						? {
								...command,
								withoutNotes: diagnosisWithoutNotes(
									work.deliverableDrafts.diagnosis,
								),
							}
						: command,
				)
				if (!outcome.ok) throw new Error(outcome.detail)
				const nextState = intervention
					? { ...outcome.state, checks: [] }
					: outcome.state
				const nextWork = intervention
					? { ...work, review: null, interventionReady: false }
					: { ...work }
				if (command.kind === 'submit_diagnosis') {
					nextWork.diagnosisEvidence = [...state.evidence]
					nextWork.deliverables = {
						...work.deliverables,
						diagnosis: work.deliverableDrafts.diagnosis,
					}
				}
				if (command.kind === 'run_check') {
					nextWork.testHistory = [
						...work.testHistory,
						{
							checkId: command.checkId,
							expected: work.expected[command.checkId],
							passed:
								nextState.checks.find(
									(entry) => entry.checkId === command.checkId,
								)?.passed ?? false,
							revision: snapshot.revision + 1,
							at: new Date().toISOString(),
							state: {
								...state,
								sealedDiagnosis: null,
								evidence: [],
								audit: [],
								checks: [],
								artifactSubmitted: false,
								reportSubmitted: false,
							},
						},
					]
				}
				if (command.kind === 'submit_artifact') {
					nextWork.submittedAt = new Date().toISOString()
					nextWork.delivery = {
						revision: snapshot.revision + 1,
						state: nextState,
						decision: work.decision,
						expected: work.expected,
						interpretation: work.interpretation,
						review: work.review,
						tests: work.testHistory,
					}
					nextWork.deliveryHash = `sha256:${await sha256Hex(JSON.stringify(nextWork.delivery))}`
				}
				if (command.kind === 'submit_report') {
					nextWork.reportDraft = command.text.trim()
					nextWork.reportAt = new Date().toISOString()
				}
				const candidate = { ...snapshot, state: nextState, work: nextWork }
				const checkpoint: CaseCheckpoint | null =
					command.kind === 'submit_diagnosis'
						? 'diagnosis'
						: command.kind === 'submit_artifact'
							? 'technical'
							: command.kind === 'submit_report'
								? 'report'
								: null
				if (options.requireServerConfirmation && checkpoint) {
					await submit(checkpoint, candidate)
					return snapshot.state
				}
				save(candidate)
				return nextState
			}),
		review: () =>
			serialize(async () => {
				if (snapshot.state.artifactSubmitted)
					throw new Error(
						'La comprobación de la entrega congelada ya está conservada.',
					)
				if (snapshot.state.sealedDiagnosis === null)
					throw new Error('Primero debes sellar el diagnóstico.')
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
