import {
	ANDINAPAY_CASE_VERSIONS,
	type AndinaPayState,
	type ExerciseReport,
	sha256Hex,
} from '@cybersim/exercises'
import { useCallback, useEffect, useRef, useState } from 'react'

import { API_BASE_URL } from '../../../../shared/config/apiConfig'
import { useOptionalActivityRegistry } from '../../activity-registry/ActivityRegistryProvider'

const VERSIONS = {
	task: ANDINAPAY_CASE_VERSIONS.task,
	form: ANDINAPAY_CASE_VERSIONS.form,
	fixtures: ANDINAPAY_CASE_VERSIONS.fixtures,
	engine: ANDINAPAY_CASE_VERSIONS.engine,
	verifier: ANDINAPAY_CASE_VERSIONS.verifier,
	rubric: ANDINAPAY_CASE_VERSIONS.rubric,
	aids: ANDINAPAY_CASE_VERSIONS.aids,
} as const

interface AttemptRecordShape {
	readonly attemptId: string
	readonly revisions: readonly { readonly revision: number }[]
	readonly status: string
	readonly diagnosis?: unknown
}

interface LedgerResponse {
	readonly status: string
	readonly record?: AttemptRecordShape
	readonly code?: string
	readonly errors?: readonly string[]
}

function studentKey(): string {
	try {
		const user = JSON.parse(localStorage.getItem('user') ?? 'null') as {
			id_estudiante?: number
		} | null
		return String(user?.id_estudiante ?? 'anon')
	} catch {
		return 'anon'
	}
}

function attemptStorageKey(): string {
	return `cybersim:andinapay:${studentKey()}:ledger-attempt`
}

function requestStorageKey(): string {
	return `cybersim:andinapay:${studentKey()}:ledger-request`
}

function operationId(): string {
	const cryptoObject = globalThis.crypto
	if (cryptoObject && 'randomUUID' in cryptoObject) {
		return cryptoObject.randomUUID()
	}
	return `op-${Date.now()}-${Math.random().toString(36).slice(2)}`
}

function authToken(): string | null {
	return localStorage.getItem('authToken')
}

function revisionOf(record: AttemptRecordShape | undefined): number {
	if (!record) return 0
	return record.revisions.at(-1)?.revision ?? 0
}

async function hashState(state: AndinaPayState): Promise<string> {
	return `sha256:${await sha256Hex(JSON.stringify(state))}`
}

function fixtureFor(checkId: string): string {
	switch (checkId) {
		case 'B2':
			return 'R04'
		case 'Q2':
		case 'Q3':
			return 'K2'
		case 'C2':
			return 'R03'
		case 'C4':
			return 'AP-H3'
		default:
			return 'R01'
	}
}

export interface AndinaPayAttempt {
	readonly ready: boolean
	readonly attemptId: string | null
	readonly error: string | null
	readonly createIfNeeded: () => Promise<void>
	readonly saveDiagnosis: (
		claim: string,
		citedArtifactIds: readonly string[],
	) => Promise<void>
	readonly saveRevision: (state: AndinaPayState) => Promise<void>
	readonly recordTests: (
		report: ExerciseReport,
		origin?: 'student',
	) => Promise<void>
	readonly deliver: (
		state: AndinaPayState,
		report: ExerciseReport,
	) => Promise<void>
	readonly recordExplanation: (text: string) => Promise<void>
}

interface LedgerTransportResult {
	readonly status: number
	readonly payload: LedgerResponse | null
}

/**
 * Adaptador del ledger evaluativo. La creación es idempotente mediante un
 * `requestedAttemptId` estable; un timeout no produce dos intentos y una
 * respuesta fallida nunca borra la referencia local.
 */
export function useAndinaPayAttempt(): AndinaPayAttempt {
	const registry = useOptionalActivityRegistry()
	const [ready, setReady] = useState(false)
	const [attemptId, setAttemptId] = useState<string | null>(null)
	const [error, setError] = useState<string | null>(null)
	const revisionRef = useRef(0)
	const attemptRef = useRef<string | null>(null)
	const creatingRef = useRef<Promise<void> | null>(null)

	const transport = useCallback(
		async (path: string, body?: unknown): Promise<LedgerTransportResult> => {
			const token = authToken()
			if (!token) {
				return { status: 401, payload: null }
			}
			try {
				const response = await fetch(`${API_BASE_URL}${path}`, {
					method: body === undefined ? 'GET' : 'POST',
					headers: {
						'content-type': 'application/json',
						authorization: `Bearer ${token}`,
					},
					body: body === undefined ? undefined : JSON.stringify(body),
				})
				let payload: LedgerResponse | null = null
				try {
					payload = (await response.json()) as LedgerResponse
				} catch {
					payload = null
				}
				return { status: response.status, payload }
			} catch {
				return { status: 0, payload: null }
			}
		},
		[],
	)

	const adopt = useCallback(
		(record: AttemptRecordShape) => {
			attemptRef.current = record.attemptId
			revisionRef.current = revisionOf(record)
			setAttemptId(record.attemptId)
			setError(null)
			try {
				localStorage.setItem(attemptStorageKey(), record.attemptId)
			} catch {
				// The in-memory reference still works for this page.
			}
			void registry?.linkLedgerAttempt(record.attemptId)
		},
		[registry],
	)

	const create = useCallback(async (): Promise<void> => {
		if (creatingRef.current) return creatingRef.current
		const run = (async () => {
			const stored = localStorage.getItem(attemptStorageKey())
			if (stored) {
				const existing = await transport(`/attempts/${stored}`)
				if (existing.status === 200 && existing.payload?.record) {
					adopt(existing.payload.record)
					setReady(true)
					return
				}
				if (existing.status === 404) {
					try {
						localStorage.removeItem(attemptStorageKey())
					} catch {
						// Keep the in-memory state.
					}
				} else {
					setError(
						existing.status === 401
							? 'Tu sesión caducó; no se creó otro intento.'
							: existing.status === 403
								? 'No tienes acceso a este intento; no se creó otro.'
								: 'No se pudo consultar el intento. Se conserva la referencia local.',
					)
					setReady(true)
					return
				}
			}

			let requested = localStorage.getItem(requestStorageKey())
			if (!requested) {
				requested = operationId()
				try {
					localStorage.setItem(requestStorageKey(), requested)
				} catch {
					// A per-page id is still stable across this attempt.
				}
			}

			for (let round = 0; round < 3; round += 1) {
				const created = await transport('/attempts', {
					caseId: 'cwe-321-andinapay',
					versions: VERSIONS,
					requestedAttemptId: requested,
				})
				if (created.payload?.record) {
					adopt(created.payload.record)
					try {
						localStorage.removeItem(requestStorageKey())
					} catch {
						// Not removing the request id is harmless.
					}
					setReady(true)
					return
				}
				if (created.status === 409) {
					const existing = await transport(`/attempts/${requested}`)
					if (existing.payload?.record) {
						adopt(existing.payload.record)
						setReady(true)
						return
					}
				}
				if (created.status === 401 || created.status === 403) {
					setError(
						created.status === 401
							? 'Tu sesión caducó antes de crear el intento.'
							: 'No se pudo autorizar el intento.',
					)
					setReady(true)
					return
				}
				await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** round))
			}
			setError(
				'El intento no pudo confirmarse. Se conserva el identificador para reintentar sin duplicarlo.',
			)
			setReady(true)
		})()
		creatingRef.current = run.finally(() => {
			creatingRef.current = null
		})
		return creatingRef.current
	}, [adopt, transport])

	const command = useCallback(
		async (body: Record<string, unknown>): Promise<boolean> => {
			const id = attemptRef.current
			if (!id) return false
			const result = await transport(`/attempts/${id}/commands`, {
				...body,
				operationId: operationId(),
				expectedRevision: revisionRef.current,
			})
			if (
				result.status >= 200 &&
				result.status < 300 &&
				result.payload?.record
			) {
				revisionRef.current = revisionOf(result.payload.record)
				return true
			}
			if (result.status === 0) {
				setError('Sin conexión con el ledger; la evidencia local se conserva.')
			} else if (result.payload?.code) {
				setError(result.payload.code)
			}
			return false
		},
		[transport],
	)

	const saveDiagnosis = useCallback(
		async (claim: string, citedArtifactIds: readonly string[]) => {
			await command({
				kind: 'save-diagnosis',
				frontierId: 'AP-F1',
				citedArtifactIds,
				claim,
			})
		},
		[command],
	)

	const saveRevision = useCallback(
		async (state: AndinaPayState) => {
			await command({
				kind: 'save-revision',
				diffHash: await hashState(state),
			})
		},
		[command],
	)

	const recordTests = useCallback(
		async (report: ExerciseReport) => {
			for (const check of report.checks) {
				await command({
					kind: 'run-test',
					testId: check.id,
					fixtureId: fixtureFor(check.id),
					outcome: check.passed ? 'pass' : 'fail',
				})
			}
		},
		[command],
	)

	const deliver = useCallback(
		async (state: AndinaPayState, _report: ExerciseReport) => {
			await command({
				kind: 'deliver',
				evidenceHash: await hashState(state),
				teacherBattery: { batteryId: 'server-battery-pending', tests: [] },
			})
		},
		[command],
	)

	const recordExplanation = useCallback(
		async (text: string) => {
			await command({
				kind: 'record-explanation',
				promptId: 'andinapay-report',
				text,
			})
		},
		[command],
	)

	useEffect(() => {
		void create()
	}, [create])

	return {
		ready,
		attemptId,
		error,
		createIfNeeded: create,
		saveDiagnosis,
		saveRevision,
		recordTests,
		deliver,
		recordExplanation,
	}
}
