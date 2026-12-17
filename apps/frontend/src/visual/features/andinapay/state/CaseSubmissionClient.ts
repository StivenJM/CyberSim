import {
	ANDINAPAY_CASE_VERSIONS,
	type AndinaPayCaseSnapshot,
} from '@cybersim/exercises'
import type {
	AttemptRecord,
	CaseCheckpoint,
	CaseEvidence,
} from '@cybersim/scenario-contract'
import { API_BASE_URL } from '../../../../shared/config/apiConfig'

export interface PendingCaseSubmission<TSnapshot = AndinaPayCaseSnapshot> {
	readonly operationId: string
	readonly checkpoint: CaseCheckpoint
	readonly expectedCaseRevision: number
	readonly snapshot: TSnapshot
}

export class CaseSubmissionError extends Error {
	constructor(
		readonly status: number,
		readonly code: string,
		message: string,
	) {
		super(message)
	}
}

const versions = {
	task: ANDINAPAY_CASE_VERSIONS.task,
	form: ANDINAPAY_CASE_VERSIONS.form,
	fixtures: ANDINAPAY_CASE_VERSIONS.fixtures,
	engine: ANDINAPAY_CASE_VERSIONS.engine,
	verifier: ANDINAPAY_CASE_VERSIONS.verifier,
	rubric: ANDINAPAY_CASE_VERSIONS.rubric,
	aids: ANDINAPAY_CASE_VERSIONS.aids,
} as const

/** A client per activity attempt; recovery always resolves ownership on the server. */
export class CaseSubmissionClient {
	private ledgerId: string | null = null
	private savedFinalReceipt: { id: string; contentHash: string } | null = null
	constructor(
		private readonly options: {
			readonly activityAttemptId: string
			readonly modality: 'evaluation' | 'practice'
			readonly storage: Pick<Storage, 'getItem' | 'setItem'>
			readonly token: () => string | null
			readonly onAuthenticationRequired?: () => void
			readonly request?: typeof fetch
			readonly uuid?: () => string
			readonly caseId?: string
			readonly versions?: Readonly<Record<string, string>>
			readonly ledgerStoragePrefix?: string
		},
	) {}
	private get caseId() {
		return this.options.caseId ?? 'cwe-321-andinapay'
	}
	private get caseVersions() {
		return this.options.versions ?? versions
	}
	get attemptId() {
		return this.ledgerId
	}
	get finalReceipt() {
		return this.savedFinalReceipt
	}
	private authenticationError(code: string): CaseSubmissionError {
		this.options.onAuthenticationRequired?.()
		return new CaseSubmissionError(
			401,
			code,
			'Vuelve a iniciar sesión para sincronizar el expediente. Los cambios pendientes se conservan.',
		)
	}
	private async api(
		path: string,
		body?: unknown,
	): Promise<Record<string, unknown>> {
		const token = this.options.token()
		if (!token) throw this.authenticationError('AUTH_REQUIRED')
		let response: Response
		try {
			response = await (this.options.request ?? fetch)(
				`${API_BASE_URL}${path}`,
				{
					method: body === undefined ? 'GET' : 'POST',
					headers: {
						authorization: `Bearer ${token}`,
						'content-type': 'application/json',
					},
					body: body === undefined ? undefined : JSON.stringify(body),
					signal: AbortSignal.timeout(15_000),
				},
			)
		} catch {
			throw new CaseSubmissionError(
				0,
				'OFFLINE',
				'No se confirmó la recepción. Conservamos esta solicitud para reintentar.',
			)
		}
		let payload: Record<string, unknown> = {}
		try {
			payload = (await response.json()) as Record<string, unknown>
		} catch {
			/* Rejected responses may have no JSON body. */
		}
		if (!response.ok) {
			const error = payload.error as
				| { code?: string; message?: string }
				| undefined
			const code = String(
				payload.code ?? error?.code ?? `HTTP_${response.status}`,
			)
			if (response.status === 401) throw this.authenticationError(code)
			throw new CaseSubmissionError(
				response.status,
				code,
				(Array.isArray(payload.errors)
					? payload.errors.join(' ')
					: error?.message) ||
					`No se confirmó el guardado (HTTP ${response.status}).`,
			)
		}
		return payload
	}
	async load(): Promise<CaseEvidence | null> {
		const activity = (
			await this.api(`/registro/${this.options.activityAttemptId}`)
		).attempt as {
			ledgerAttemptId: string | null
			caseId: string | null
			status?: string
		}
		if (activity.caseId !== this.caseId)
			throw new CaseSubmissionError(
				409,
				'CASE_MISMATCH',
				'El registro activo pertenece a otro caso.',
			)
		const key = `${this.options.ledgerStoragePrefix ?? 'cybersim:andinapay'}:activity:${this.options.activityAttemptId}:ledger`
		let id = activity.ledgerAttemptId ?? this.options.storage.getItem(key)
		if (!id) {
			id = (this.options.uuid ?? (() => crypto.randomUUID()))()
			this.options.storage.setItem(key, id)
		}
		let result: Record<string, unknown>
		if (activity.ledgerAttemptId) result = await this.api(`/attempts/${id}`)
		else {
			result = await this.api('/attempts', {
				caseId: this.caseId,
				versions: this.caseVersions,
				practice: this.options.modality === 'practice',
				requestedAttemptId: id,
			})
			await this.api(
				`/registro/${this.options.activityAttemptId}/link-ledger`,
				{ ledgerAttemptId: id },
			)
		}
		const record = result.record as AttemptRecord | undefined
		if (!record || record.attemptId !== id || record.caseId !== this.caseId)
			throw new CaseSubmissionError(
				502,
				'INVALID_RECEIPT',
				'La respuesta no identifica el expediente solicitado.',
			)
		this.ledgerId = id
		if (activity.status === 'delivered') {
			const response = await this.api(
				`/registro/${this.options.activityAttemptId}/delivery`,
			)
			const delivery = response.delivery as {
				id?: string
				contentHash?: string
			} | null
			if (
				delivery &&
				typeof delivery.id === 'string' &&
				typeof delivery.contentHash === 'string'
			)
				this.savedFinalReceipt = {
					id: delivery.id,
					contentHash: delivery.contentHash,
				}
		}
		return record.caseEvidence ?? null
	}
	async submit<TSnapshot>(
		pending: PendingCaseSubmission<TSnapshot>,
	): Promise<CaseEvidence> {
		if (!this.ledgerId) await this.load()
		const result = await this.api(
			`/attempts/${this.ledgerId}/case-evidence`,
			pending,
		)
		const record = result.record as AttemptRecord | undefined
		const evidence = record?.caseEvidence
		if (
			!evidence?.receipts.some(
				(receipt) => receipt.operationId === pending.operationId,
			) ||
			record?.attemptId !== this.ledgerId
		)
			throw new CaseSubmissionError(
				502,
				'INVALID_RECEIPT',
				'Falta el recibo de este producto. Se conserva la solicitud para reintentar.',
			)
		return evidence
	}
}
