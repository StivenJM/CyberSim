import {
	applyTalentoAndino,
	createTalentoAndinoCaseState,
	emptyTalentoAndinoCaseWork,
	inspectTalentoAndinoFixture,
	runTalentoAndinoRetrieval,
	runTalentoAndinoUpload,
	TA_FIXTURES,
	type TaActor,
	type TaAnalysisDraft,
	type TaAnalysisStep,
	type TaChannel,
	type TaExecution,
	type TaFinalReceipt,
	type TaInventoryAction,
	type TalentoAndinoCaseSnapshot,
	type TalentoAndinoCaseWork,
	type TaObserved,
	type TaOperation,
	type TaPolicy,
	type TaRevision,
	type TaTestDraft,
	taDomainState,
	taInventoryVersion,
	taSyntheticPendingState,
	verifyTalentoAndino,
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

export type TaClassification = 'keep' | 'isolate' | 'undetermined'

export interface TaPersistence {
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
	readonly finalReceipt: TaFinalReceipt | null
}

export interface TalentoAndinoSnapshot extends TalentoAndinoCaseSnapshot {
	readonly persistence?: TaPersistence
}

export type TaCommand =
	| { readonly kind: 'mark_notice_read' }
	| { readonly kind: 'mark_notice_shown' }
	| { readonly kind: 'mark_material_seen'; readonly materialId: string }
	| { readonly kind: 'submit_diagnosis'; readonly text: string }
	| { readonly kind: 'add_amendment'; readonly text: string }
	| {
			readonly kind: 'select_policy'
			readonly field: keyof TaPolicy
			readonly value: string
	  }
	| { readonly kind: 'toggle_inventory'; readonly action: TaInventoryAction }
	| { readonly kind: 'save_revision' }
	| { readonly kind: 'discard_draft' }
	| { readonly kind: 'apply_revision' }
	| {
			readonly kind: 'confirm_intervention'
			readonly continueInitial: boolean
	  }
	| { readonly kind: 'test_setup'; readonly draft: TaTestDraft }
	| { readonly kind: 'test_execute' }
	| {
			readonly kind: 'test_interpret'
			readonly text: string
			readonly cannotInterpret: boolean
	  }
	| { readonly kind: 'test_save' }
	| { readonly kind: 'test_cancel' }
	| {
			readonly kind: 'analysis_begin'
			readonly fixtureId: string
			readonly actor: TaActor
	  }
	| { readonly kind: 'analysis_retrieve' }
	| { readonly kind: 'analysis_resolve' }
	| {
			readonly kind: 'analysis_save'
			readonly text: string
			readonly cannotInterpret: boolean
	  }
	| { readonly kind: 'analysis_cancel' }
	| {
			readonly kind: 'select_execution'
			readonly executionId: string
			readonly selected: boolean
	  }
	| { readonly kind: 'declare_omission'; readonly text: string }
	| { readonly kind: 'remove_omission'; readonly index: number }
	| {
			readonly kind: 'set_classification'
			readonly objectId: string
			readonly classification: TaClassification
	  }
	| { readonly kind: 'submit_artifact' }
	| { readonly kind: 'submit_report'; readonly text: string }

export function talentoAndinoStorageKey(scenarioRevision = 'unknown'): string {
	let student = 'anon'
	try {
		const user = JSON.parse(localStorage.getItem('user') ?? 'null') as {
			id_estudiante?: number
		} | null
		student = String(user?.id_estudiante ?? 'anon')
	} catch {
		// Anonymous simulated session.
	}
	return `cybersim:talentoandino:${student}:${scenarioRevision}:case`
}

const POLICY_VALUES: Readonly<Record<keyof TaPolicy, readonly string[]>> = {
	validation: ['V0', 'V1', 'V2'],
	size: ['L0', 'L1'],
	name: ['N0', 'N1'],
	storage: ['S0', 'S1', 'S2'],
	delivery: ['D0', 'D1'],
	publication: ['P0', 'P1'],
}

const OPERATION_LABEL: Record<TaOperation, string> = {
	upload_form: 'Envío por formulario',
	upload_direct: 'Solicitud directa',
	retrieve: 'Recuperación',
	inspect: 'Inspección',
	analysis: 'Comprobación durante el análisis',
}

export function revisionLabel(
	policy: TaPolicy,
	inventory: readonly TaInventoryAction[],
): string {
	const parts = [
		policy.validation === 'V0'
			? 'Validación del navegador'
			: policy.validation === 'V1'
				? 'Extensión y MIME'
				: 'Contenido por campo',
		policy.size === 'L0' ? 'Sin límite' : 'Límites por documento',
		policy.name === 'N0' ? 'Nombre original' : 'Identificador interno',
		policy.storage === 'S0'
			? 'Carpeta pública'
			: policy.storage === 'S1'
				? 'Almacenamiento privado'
				: 'Carpeta segregada',
		policy.delivery === 'D0' ? 'Enlace directo' : 'Entrega por registro',
		policy.publication === 'P0'
			? 'Publicación previa'
			: 'Publicación tras admisión',
	]
	if (inventory.length > 0)
		parts.push(`${inventory.length} acciones de inventario`)
	return parts.join(' · ')
}

function nowIso(): string {
	return new Date().toISOString()
}

function normalizeSnapshot(
	saved: Partial<TalentoAndinoSnapshot> | null,
): TalentoAndinoSnapshot {
	return {
		state: { ...createTalentoAndinoCaseState(), ...(saved?.state ?? {}) },
		work: {
			...emptyTalentoAndinoCaseWork(),
			...(saved?.work ?? {}),
			deliverableDrafts: {
				...emptyTalentoAndinoCaseWork().deliverableDrafts,
				...(saved?.work?.deliverableDrafts ?? {}),
			},
			deliverables: {
				...emptyTalentoAndinoCaseWork().deliverables,
				...(saved?.work?.deliverables ?? {}),
			},
			classifications: { ...(saved?.work?.classifications ?? {}) },
		},
		revision: saved?.revision ?? 0,
		storageError: null,
	}
}

function payload(source: TalentoAndinoSnapshot): TalentoAndinoCaseSnapshot {
	return {
		state: source.state,
		work: source.work,
		revision: source.revision,
		storageError: null,
	}
}

function fingerprint(source: TalentoAndinoCaseSnapshot): string {
	return computeAttemptContentHash({ state: source.state, work: source.work })
}

function nextExecutionId(
	executions: readonly TaExecution[],
	prefix: 'TEST' | 'ANA',
): string {
	let index = executions.length + 1
	for (;;) {
		const id = `TA-${prefix}-${String(index).padStart(3, '0')}`
		if (!executions.some((entry) => entry.id === id)) return id
		index += 1
	}
}

function inspectObserved(fixtureId: string): TaObserved {
	const info = inspectTalentoAndinoFixture(fixtureId)
	return {
		kind: 'inspect',
		admitted: info?.eligible ?? null,
		rejected: null,
		reason: null,
		objectReference: null,
		reference: null,
		originalName: info?.originalName ?? null,
		field: info?.field ?? null,
		channel: null,
		body: null,
		interpreted: null,
		denied: null,
		technicalError: !info,
		handle: null,
		steps: [],
		detail: info
			? `${info.integrity} · ${info.active ? 'componente activo representado' : 'sin componente activo'} · ${info.size} bytes`
			: 'El archivo no pertenece al catálogo del caso.',
	}
}

function effectOf(
	outcome: { readonly ok: boolean; readonly effects?: readonly string[] },
	prefix: string,
): string | null {
	return (
		outcome.effects
			?.find((entry) => entry.startsWith(prefix))
			?.slice(prefix.length) ?? null
	)
}

function analysisPending(draft: TaAnalysisDraft): {
	readonly handle: string
	readonly fixtureId: string
	readonly admission: 'admitted' | 'pending'
	readonly revoked: boolean
} {
	return {
		handle: draft.handle,
		fixtureId: draft.fixtureId,
		admission: draft.admission,
		revoked: draft.revoked,
	}
}

export function createTalentoAndinoStore(
	key: string,
	storage: Pick<Storage, 'getItem' | 'setItem'>,
	options: { readonly requireServerConfirmation?: boolean } = {},
) {
	let snapshot: TalentoAndinoSnapshot
	const listeners = new Set<() => void>()
	let queue: Promise<unknown> = Promise.resolve()
	let client: CaseSubmissionClient | null = null
	let writable = true
	let activityIdForClient = ''
	let pending: PendingCaseSubmission<TalentoAndinoCaseSnapshot> | null = null

	const initialPersistence = (): TaPersistence => ({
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

	const read = (): TalentoAndinoSnapshot => {
		if (options.requireServerConfirmation)
			return {
				...normalizeSnapshot(null),
				persistence: initialPersistence(),
			}
		try {
			const raw = storage.getItem(key)
			const saved = raw ? (JSON.parse(raw) as TalentoAndinoSnapshot) : null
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
	const save = (next: TalentoAndinoSnapshot, metadataOnly = false) => {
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
	const sync = (patch: Partial<TaPersistence>) =>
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
		const raw = evidence.snapshot as unknown as TalentoAndinoCaseSnapshot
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
		candidate: TalentoAndinoSnapshot,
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
		body: TalentoAndinoCaseSnapshot,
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
			) as PendingCaseSubmission<TalentoAndinoCaseSnapshot> | null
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
					remote.snapshot as unknown as TalentoAndinoCaseSnapshot,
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

	const command = (value: TaCommand): TalentoAndinoSnapshot => {
		const { state } = snapshot
		let work: TalentoAndinoCaseWork = { ...snapshot.work }
		let nextState = state
		const frozen = state.artifactSubmitted
		const applied = state.appliedRevision

		switch (value.kind) {
			case 'mark_notice_read':
				nextState = { ...state, noticeRead: true, noticeShown: true }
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
			case 'add_amendment': {
				if (state.sealedDiagnosis === null)
					throw new Error('Primero presenta el diagnóstico inicial.')
				const text = value.text.trim()
				if (!text) throw new Error('La ampliación está vacía.')
				nextState = {
					...state,
					amendments: [
						...state.amendments,
						{ id: `TA-AMD-${state.amendments.length + 1}`, text, at: nowIso() },
					],
				}
				break
			}
			case 'select_policy': {
				if (state.sealedDiagnosis === null)
					throw new Error(
						'Las alternativas de intervención se habilitan después de recibir el diagnóstico.',
					)
				if (frozen) throw new Error('La entrega técnica está congelada.')
				if (!POLICY_VALUES[value.field].includes(value.value))
					throw new Error('Valor de configuración no admitido.')
				const base = state.draft?.policy ?? applied.policy
				nextState = {
					...state,
					draft: {
						policy: { ...base, [value.field]: value.value },
						inventory: state.draft?.inventory ?? [],
						updatedAt: nowIso(),
					},
				}
				break
			}
			case 'toggle_inventory': {
				if (state.sealedDiagnosis === null)
					throw new Error(
						'Las acciones de inventario se habilitan después del diagnóstico.',
					)
				if (frozen) throw new Error('La entrega técnica está congelada.')
				const current = state.draft?.inventory ?? []
				const inventory = current.includes(value.action)
					? current.filter((entry) => entry !== value.action)
					: [...current, value.action]
				nextState = {
					...state,
					draft: {
						policy: state.draft?.policy ?? applied.policy,
						inventory,
						updatedAt: nowIso(),
					},
				}
				break
			}
			case 'save_revision': {
				if (frozen) throw new Error('La entrega técnica está congelada.')
				const draft = state.draft
				if (!draft) throw new Error('No hay cambios para guardar.')
				const number =
					Math.max(
						applied.number,
						...state.revisions.map((entry) => entry.number),
					) + 1
				const revision: TaRevision = {
					id: `R${number}`,
					number,
					policy: draft.policy,
					inventory: draft.inventory,
					label: revisionLabel(draft.policy, draft.inventory),
					savedAt: nowIso(),
					appliedAt: null,
				}
				nextState = {
					...state,
					draft: null,
					savedRevision: revision,
					revisions: [...state.revisions, revision],
				}
				break
			}
			case 'discard_draft':
				nextState = { ...state, draft: null }
				break
			case 'apply_revision': {
				if (frozen) throw new Error('La entrega técnica está congelada.')
				if (state.draft) throw new Error('Hay cambios sin guardar.')
				const saved = state.savedRevision
				if (!saved) throw new Error('Guarda una revisión antes de aplicarla.')
				const appliedRevision: TaRevision = { ...saved, appliedAt: nowIso() }
				nextState = {
					...state,
					savedRevision: null,
					appliedRevision,
					revisions: state.revisions.map((entry) =>
						entry.id === appliedRevision.id ? appliedRevision : entry,
					),
					testDraft: null,
					analysisDraft: null,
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
				if (applied.number < 1 && !value.continueInitial)
					throw new Error(
						'Aplica una revisión o confirma que continúas con la revisión actual.',
					)
				work = {
					...work,
					interventionReady: true,
					continuedWithInitial: applied.number < 1,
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
			case 'test_setup': {
				if (state.sealedDiagnosis === null)
					throw new Error(
						'Las comprobaciones propias se habilitan después del diagnóstico.',
					)
				if (frozen) throw new Error('La entrega técnica está congelada.')
				nextState = { ...state, testDraft: { ...value.draft, observed: null } }
				break
			}
			case 'test_execute': {
				const draft = state.testDraft
				if (!draft) throw new Error('Prepara una comprobación primero.')
				if (
					(draft.operation === 'upload_form' ||
						draft.operation === 'upload_direct' ||
						draft.operation === 'inspect') &&
					!draft.fixtureId
				)
					throw new Error('Selecciona un archivo del catálogo.')
				if (draft.operation === 'retrieve' && !draft.reference)
					throw new Error('Selecciona el objeto a recuperar.')
				if (draft.operation === 'retrieve' && !draft.channel)
					throw new Error('Selecciona el canal de recuperación.')
				const observed =
					draft.operation === 'inspect'
						? inspectObserved(draft.fixtureId ?? '')
						: draft.operation === 'retrieve'
							? runTalentoAndinoRetrieval({
									revision: applied,
									reference: draft.reference ?? '',
									actor: draft.actor,
									channel: draft.channel as TaChannel,
								})
							: runTalentoAndinoUpload({
									revision: applied,
									fixtureId: draft.fixtureId ?? '',
									origin: draft.operation === 'upload_form' ? 'form' : 'direct',
								})
				nextState = {
					...state,
					testDraft: {
						...draft,
						observed,
					},
					technicalFailure: observed.technicalError
						? (observed.detail ?? 'Fallo técnico de la comprobación.')
						: state.technicalFailure,
				}
				break
			}
			case 'test_interpret': {
				const draft = state.testDraft
				if (!draft) throw new Error('No hay una comprobación preparada.')
				nextState = {
					...state,
					testDraft: {
						...draft,
						interpretation: value.text,
						cannotInterpret: value.cannotInterpret,
					},
				}
				break
			}
			case 'test_save': {
				const draft = state.testDraft
				if (!draft?.observed)
					throw new Error('Ejecuta la comprobación antes de guardarla.')
				if (!draft.interpretation.trim() && !draft.cannotInterpret)
					throw new Error(
						'Interpreta el resultado o declara que todavía no puedes hacerlo.',
					)
				const fixture = draft.fixtureId
					? TA_FIXTURES.find((entry) => entry.id === draft.fixtureId)
					: undefined
				const execution: TaExecution = {
					id: nextExecutionId(state.executions, 'TEST'),
					at: nowIso(),
					origin: 'student',
					operation: draft.operation,
					fixtureId: draft.fixtureId,
					field: fixture?.field ?? draft.observed.field ?? null,
					actor: draft.actor,
					channel: draft.channel,
					revisionId: applied.id,
					revisionNumber: applied.number,
					inventoryVersion: taInventoryVersion(applied),
					expected: draft.expected,
					expectedText: draft.expectedText.trim(),
					observed: draft.observed,
					interpretation: draft.interpretation.trim(),
					cannotInterpret: draft.cannotInterpret,
				}
				nextState = {
					...state,
					executions: [...state.executions, execution],
					testDraft: null,
				}
				break
			}
			case 'test_cancel':
				nextState = { ...state, testDraft: null }
				break
			case 'analysis_begin': {
				if (state.sealedDiagnosis === null)
					throw new Error(
						'La comprobación durante el análisis se habilita después del diagnóstico.',
					)
				if (frozen) throw new Error('La entrega técnica está congelada.')
				const fixture = TA_FIXTURES.find(
					(entry) => entry.id === value.fixtureId,
				)
				if (!fixture) throw new Error('Archivo fuera del catálogo.')
				const received = applyTalentoAndino(taDomainState(applied), {
					kind: 'receive',
					fixtureId: fixture.id,
				})
				if (!received.ok) throw new Error(received.detail)
				const pendingEntry = received.state.pending.at(-1)
				if (!pendingEntry) throw new Error('No se creó el handle temporal.')
				const step: TaAnalysisStep = {
					label: 'Recepción de la carga',
					handle: pendingEntry.handle,
					admission: pendingEntry.admission,
					retrievable: null,
					body: null,
					interpretation: null,
					final: null,
					reason: null,
				}
				const draft: TaAnalysisDraft = {
					fixtureId: fixture.id,
					actor: value.actor,
					handle: pendingEntry.handle,
					admission: pendingEntry.admission,
					revoked: pendingEntry.revoked,
					revisionId: applied.id,
					revisionNumber: applied.number,
					startedAt: nowIso(),
					retrieved: false,
					body: null,
					interpreted: null,
					resolved: false,
					final: null,
					reference: null,
					reason: null,
					steps: [step],
				}
				nextState = { ...state, analysisDraft: draft }
				break
			}
			case 'analysis_retrieve': {
				const draft = state.analysisDraft
				if (!draft)
					throw new Error('Inicia una comprobación durante el análisis.')
				if (draft.resolved)
					throw new Error('La comprobación ya concluyó el análisis.')
				const synthetic = taSyntheticPendingState(
					applied,
					analysisPending(draft),
				)
				const outcome = applyTalentoAndino(synthetic, {
					kind: 'retrieve_pending',
					handle: draft.handle,
					actor: draft.actor,
				})
				const body = outcome.ok ? effectOf(outcome, 'marker:') : null
				const interpreted = outcome.ok
					? effectOf(outcome, 'interpreted:')
					: null
				const step: TaAnalysisStep = {
					label: 'Recuperación durante el análisis',
					handle: draft.handle,
					admission: draft.admission,
					retrievable: outcome.ok,
					body,
					interpretation: interpreted,
					final: null,
					reason: outcome.ok ? null : outcome.code,
				}
				nextState = {
					...state,
					analysisDraft: {
						...draft,
						retrieved: outcome.ok,
						body,
						interpreted,
						steps: [
							...draft.steps.filter(
								(entry) => entry.label !== 'Recuperación durante el análisis',
							),
							step,
						],
					},
				}
				break
			}
			case 'analysis_resolve': {
				const draft = state.analysisDraft
				if (!draft)
					throw new Error('Inicia una comprobación durante el análisis.')
				if (draft.resolved)
					throw new Error('La comprobación ya concluyó el análisis.')
				const synthetic = taSyntheticPendingState(
					applied,
					analysisPending(draft),
				)
				const outcome = applyTalentoAndino(synthetic, {
					kind: 'resolve',
					handle: draft.handle,
				})
				const pendingEntry = outcome.ok
					? outcome.state.pending.find((entry) => entry.handle === draft.handle)
					: undefined
				const final =
					pendingEntry?.resolved?.kind === 'admitted'
						? 'admitted'
						: pendingEntry?.resolved?.kind === 'rejected'
							? 'rejected'
							: null
				const reference =
					pendingEntry?.resolved?.kind === 'admitted'
						? pendingEntry.resolved.reference
						: null
				const reason =
					pendingEntry?.resolved?.kind === 'rejected'
						? pendingEntry.resolved.reason
						: outcome.ok
							? null
							: outcome.code
				const step: TaAnalysisStep = {
					label: 'Conclusión del análisis',
					handle: draft.handle,
					admission: draft.admission,
					retrievable: null,
					body: null,
					interpretation: null,
					final: final ?? 'none',
					reason,
				}
				nextState = {
					...state,
					analysisDraft: {
						...draft,
						resolved: true,
						final,
						reference,
						reason,
						steps: [
							...draft.steps.filter(
								(entry) => entry.label !== 'Conclusión del análisis',
							),
							step,
						],
					},
				}
				break
			}
			case 'analysis_save': {
				const draft = state.analysisDraft
				if (!draft?.resolved)
					throw new Error(
						'Concluye el análisis antes de guardar la comprobación.',
					)
				if (!value.text.trim() && !value.cannotInterpret)
					throw new Error(
						'Interpreta el resultado o declara que todavía no puedes hacerlo.',
					)
				const fixture = TA_FIXTURES.find(
					(entry) => entry.id === draft.fixtureId,
				)
				const observed: TaObserved = {
					kind: 'analysis',
					admitted: draft.final === 'admitted',
					rejected: draft.final === 'rejected',
					reason: draft.reason,
					objectReference: draft.reference,
					reference: null,
					originalName: fixture?.originalName ?? null,
					field: fixture?.field ?? null,
					channel: draft.body ? 'handler' : null,
					body: draft.body,
					interpreted: draft.interpreted,
					denied: null,
					technicalError: draft.final === null,
					handle: draft.handle,
					steps: draft.steps,
				}
				const execution: TaExecution = {
					id: nextExecutionId(state.executions, 'ANA'),
					at: nowIso(),
					origin: 'analysis',
					operation: 'analysis',
					fixtureId: draft.fixtureId,
					field: fixture?.field ?? null,
					actor: draft.actor,
					channel: draft.body ? 'handler' : null,
					revisionId: draft.revisionId,
					revisionNumber: draft.revisionNumber,
					inventoryVersion: taInventoryVersion(applied),
					expected: 'unknown',
					expectedText: '',
					observed,
					interpretation: value.text.trim(),
					cannotInterpret: value.cannotInterpret,
				}
				nextState = {
					...state,
					executions: [...state.executions, execution],
					analysisDraft: null,
				}
				break
			}
			case 'analysis_cancel':
				nextState = { ...state, analysisDraft: null }
				break
			case 'select_execution': {
				if (frozen) throw new Error('La entrega técnica está congelada.')
				if (!state.executions.some((entry) => entry.id === value.executionId))
					throw new Error('La comprobación ya no existe.')
				const selected = new Set(work.selectedExecutionIds)
				if (value.selected) selected.add(value.executionId)
				else selected.delete(value.executionId)
				work = { ...work, selectedExecutionIds: [...selected] }
				break
			}
			case 'declare_omission': {
				if (frozen) throw new Error('La entrega técnica está congelada.')
				const text = value.text.trim()
				if (!text)
					throw new Error('Describe la omisión o comprobación pendiente.')
				if (work.declaredOmissions.length >= 20)
					throw new Error('Se alcanzó el máximo de omisiones declaradas.')
				work = {
					...work,
					declaredOmissions: [...work.declaredOmissions, text],
				}
				break
			}
			case 'remove_omission': {
				if (frozen) throw new Error('La entrega técnica está congelada.')
				work = {
					...work,
					declaredOmissions: work.declaredOmissions.filter(
						(_, index) => index !== value.index,
					),
				}
				break
			}
			case 'set_classification': {
				if (frozen) throw new Error('La entrega técnica está congelada.')
				work = {
					...work,
					classifications: {
						...work.classifications,
						[value.objectId]: value.classification,
					},
				}
				break
			}
			case 'submit_artifact': {
				if (state.sealedDiagnosis === null)
					throw new Error('Primero debes presentar el diagnóstico.')
				if (applied.number < 1 && !work.continuedWithInitial)
					throw new Error(
						'Aplica una revisión o confirma que continúas con la revisión actual.',
					)
				if (!work.interventionReady || !work.decision.trim())
					throw new Error(
						'Registra la decisión y confirma el paso a verificación.',
					)
				if (!work.interpretation.trim())
					throw new Error('Presenta tu interpretación de las pruebas.')
				if (
					work.selectedExecutionIds.length === 0 &&
					work.declaredOmissions.length === 0
				)
					throw new Error(
						'Selecciona comprobaciones o declara explícitamente sus omisiones.',
					)
				for (const id of work.selectedExecutionIds) {
					const execution = state.executions.find((entry) => entry.id === id)
					if (!execution || execution.revisionId !== applied.id)
						throw new Error(
							'Las comprobaciones seleccionadas deben corresponder a la revisión aplicada.',
						)
				}
				const selected = work.selectedExecutionIds.flatMap((id) => {
					const execution = state.executions.find((entry) => entry.id === id)
					return execution ? [execution] : []
				})
				const report = verifyTalentoAndino(taDomainState(applied))
				const delivery = {
					revision: snapshot.revision + 1,
					appliedRevision: applied,
					decision: work.decision,
					interpretation: work.interpretation,
					verification: report,
					executions: selected,
					omissions: work.declaredOmissions,
				}
				nextState = { ...nextState, artifactSubmitted: true }
				work = {
					...work,
					verification: report,
					delivery,
					deliveryHash: computeAttemptContentHash(delivery),
					submittedAt: nowIso(),
					deliverables: {
						...work.deliverables,
						decision:
							work.deliverables.decision ??
							work.deliverableDrafts.decision ??
							null,
						interpretation:
							work.deliverables.interpretation ??
							work.deliverableDrafts.interpretation ??
							null,
					},
				}
				break
			}
			case 'submit_report': {
				if (!state.artifactSubmitted)
					throw new Error('Primero entrega la versión técnica.')
				const text = value.text.trim()
				if (!text) throw new Error('Escribe el informe final.')
				nextState = { ...nextState, reportSubmitted: true }
				work = {
					...work,
					reportDraft: text,
					reportAt: nowIso(),
					deliverables: {
						...work.deliverables,
						report:
							work.deliverables.report ?? work.deliverableDrafts.report ?? null,
					},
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
		confirmFinalReceipt: (receipt: TaFinalReceipt) => {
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
		markMaterialSeen: (materialId: string) => {
			if (snapshot.state.materialsSeen.includes(materialId)) return
			save(command({ kind: 'mark_material_seen', materialId }))
		},
		updateWork: (patch: Partial<TalentoAndinoCaseWork>) => {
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
		run: (value: TaCommand) =>
			serialize(async () => {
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

const stores = new Map<string, ReturnType<typeof createTalentoAndinoStore>>()

export function talentoAndinoStore(scenarioRevision = 'unknown') {
	const key = talentoAndinoStorageKey(scenarioRevision)
	let store = stores.get(key)
	if (!store) {
		store = createTalentoAndinoStore(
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

export function taExecutionOperationLabel(operation: TaOperation): string {
	return OPERATION_LABEL[operation]
}
