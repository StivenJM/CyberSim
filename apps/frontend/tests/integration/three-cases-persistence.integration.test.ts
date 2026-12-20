import {
	AL_CASE_VERSIONS,
	NUBEANDINA_CASE_VERSIONS,
	TA_VERSIONS,
} from '@cybersim/exercises'
import { describe, expect, it } from 'vitest'
import { submitCaseEvidence } from '../../../backend/src/attempt/infrastructure/CaseEvidenceController'
import { genericCaseHarness } from '../../../backend/tests/helpers/CaseEvidenceHarness'
import { createAndeanLogixStore } from '../../src/visual/features/andeanlogix/state/caseProgress'
import { CaseSubmissionClient } from '../../src/visual/features/andinapay/state/CaseSubmissionClient'
import { createNubeAndinaStore } from '../../src/visual/features/nubeandina/state/caseProgress'
import { createTalentoAndinoStore } from '../../src/visual/features/talentoandino/state/caseProgress'

function memory() {
	const values = new Map<string, string>()
	return {
		values,
		getItem: (key: string) => values.get(key) ?? null,
		setItem: (key: string, value: string) => {
			values.set(key, value)
		},
	}
}

interface CaseStore {
	getSnapshot: () => {
		state: { reportSubmitted: boolean; artifactSubmitted: boolean }
		work: { closure: unknown; reportDraft: string }
		persistence?: {
			readonly status?: string
			readonly receipts?: readonly { readonly checkpoint: string }[]
			readonly finalReceipt?: { readonly id: string } | null
		}
	}
	connect: (client: CaseSubmissionClient, activityId: string) => Promise<void>
	updateWork: (patch: Record<string, unknown>) => void
	run: (command: unknown) => Promise<unknown>
	synchronize: () => Promise<void>
	confirmFinalReceipt: (receipt: { id: string; contentHash: string }) => void
}

const cases = [
	{
		name: 'TalentoAndino',
		caseId: 'cwe-434-talentoandino',
		versions: TA_VERSIONS,
		create: (key: string, storage: ReturnType<typeof memory>) =>
			createTalentoAndinoStore(key, storage, {
				requireServerConfirmation: true,
			}),
	},
	{
		name: 'AndeanLogix',
		caseId: 'cwe-306-andeanlogix',
		versions: AL_CASE_VERSIONS,
		create: (key: string, storage: ReturnType<typeof memory>) =>
			createAndeanLogixStore(key, storage, {
				requireServerConfirmation: true,
			}),
	},
	{
		name: 'NubeAndina',
		caseId: 'cwe-502-nubeandina',
		versions: NUBEANDINA_CASE_VERSIONS,
		create: (key: string, storage: ReturnType<typeof memory>) =>
			createNubeAndinaStore(key, storage, {
				requireServerConfirmation: true,
			}),
	},
] as const

const serverTime = '2026-12-17T12:00:00.000Z'

describe('new flow persistence for TalentoAndino, AndeanLogix and NubeAndina', () => {
	it('persists an AndeanLogix review after synchronization and reconnect', async () => {
		const caseId = 'cwe-306-andeanlogix'
		const h = await genericCaseHarness({
			caseId,
			versions: AL_CASE_VERSIONS,
			attemptId: 'ledger-review',
			actor: 'actor-review',
		})
		const storage = memory()
		let rejectNext = false
		const request: typeof fetch = async (input, init) => {
			const path = new URL(String(input), 'http://test').pathname.replace(
				/^\/api/,
				'',
			)
			if (path === '/registro/activity-review')
				return Response.json({
					attempt: {
						ledgerAttemptId: 'ledger-review',
						caseId,
						status: 'active',
					},
				})
			if (path === '/attempts/ledger-review')
				return Response.json({ record: await h.read() })
			if (path === '/attempts/ledger-review/case-evidence') {
				if (rejectNext) {
					rejectNext = false
					return Response.json(
						{ error: { message: 'Revisión rechazada.' } },
						{ status: 422 },
					)
				}
				try {
					const result = await submitCaseEvidence(
						h.service,
						'ledger-review',
						'actor-review',
						JSON.parse(String(init?.body)),
						serverTime,
					)
					return Response.json(result)
				} catch (cause) {
					const error = cause as { status?: number; message?: string }
					return Response.json({ error }, { status: error.status ?? 500 })
				}
			}
			throw new Error(`Unexpected request ${path}`)
		}
		const makeClient = (local: ReturnType<typeof memory>) =>
			new CaseSubmissionClient({
				activityAttemptId: 'activity-review',
				modality: 'evaluation',
				storage: local,
				token: () => 'token',
				request,
				caseId,
				versions: AL_CASE_VERSIONS,
			})
		const store = createAndeanLogixStore('review-case', storage, {
			requireServerConfirmation: true,
		})
		await store.connect(makeClient(storage), 'activity-review')
		await store.run({
			kind: 'select_draft',
			config: {
				guard: 'server_roles',
				maintenanceBypass: false,
				adminIngress: 'ops_only',
				adminService: true,
				publicTracking: true,
			},
			label: 'Protección',
		})
		await store.run({ kind: 'save_revision' })
		await store.run({ kind: 'restart_service' })
		await store.synchronize()
		await store.run({ kind: 'run_intervention_review' })
		expect(store.getSnapshot().state.reviews).toHaveLength(1)
		await store.synchronize()
		expect(store.getSnapshot().state.reviews).toHaveLength(1)
		expect(store.getSnapshot().persistence?.status).toBe('synchronized')
		await store.run({ kind: 'run_intervention_review' })
		rejectNext = true
		await expect(store.synchronize()).rejects.toThrow('Revisión rechazada.')
		expect(store.getSnapshot().state.reviews).toHaveLength(2)
		const recovered = createAndeanLogixStore('review-case', storage, {
			requireServerConfirmation: true,
		})
		await recovered.connect(makeClient(storage), 'activity-review')
		expect(recovered.getSnapshot().state.reviews).toHaveLength(2)
		await recovered.synchronize(true)
		expect(recovered.getSnapshot().persistence?.status).toBe('synchronized')
		const other = memory()
		const restored = createAndeanLogixStore('restored-review', other, {
			requireServerConfirmation: true,
		})
		await restored.connect(makeClient(other), 'activity-review')
		expect(restored.getSnapshot().state.reviews).toHaveLength(2)
	})
	it.each(cases)(
		'$name recovers from a lost response, reloads the saved closure and keeps the pending final confirmation',
		async ({ caseId, versions, create }) => {
			const h = await genericCaseHarness({
				caseId,
				versions,
				attemptId: 'ledger-1',
				actor: 'actor-1',
			})
			const { service } = h
			let loseResponse = false
			let finalReceipt: { id: string; contentHash: string } | null = null
			const storage = memory()
			const request: typeof fetch = async (input, init) => {
				const path = new URL(String(input), 'http://test').pathname.replace(
					/^\/api/,
					'',
				)
				if (path === '/registro/activity-1')
					return Response.json({
						attempt: {
							ledgerAttemptId: 'ledger-1',
							caseId,
							status: finalReceipt ? 'delivered' : 'active',
						},
					})
				if (path === '/registro/activity-1/delivery')
					return Response.json({ delivery: finalReceipt })
				if (path === '/attempts/ledger-1')
					return Response.json({ record: await h.read() })
				if (path === '/attempts/ledger-1/case-evidence') {
					try {
						const result = await submitCaseEvidence(
							service,
							'ledger-1',
							'actor-1',
							JSON.parse(String(init?.body)),
							serverTime,
						)
						if (loseResponse && result.status !== 'rejected') {
							loseResponse = false
							throw new Error('lost after commit')
						}
						return Response.json(result, { status: 200 })
					} catch (cause) {
						if (cause instanceof Error && cause.message === 'lost after commit')
							throw cause
						const error = cause as {
							code?: string
							status?: number
							message?: string
						}
						return Response.json({ error }, { status: error.status ?? 500 })
					}
				}
				throw new Error(`Unexpected request ${path}`)
			}
			const client = new CaseSubmissionClient({
				activityAttemptId: 'activity-1',
				modality: 'evaluation',
				storage,
				token: () => 'token',
				request,
				caseId,
				versions,
			})
			const store = create('student-1:case', storage) as unknown as CaseStore
			await store.connect(client, 'activity-1')
			store.updateWork({ reportDraft: 'Informe de un intento incompleto.' })
			store.updateWork({
				diagnosisDraft: 'Diagnóstico escrito durante el intento.',
			})

			loseResponse = true
			await expect(
				store.run({
					kind: 'submit_report',
					text: 'Informe de un intento incompleto.',
				}),
			).rejects.toThrow()
			expect(store.getSnapshot().state.reportSubmitted).toBe(false)
			await store.synchronize()
			expect(store.getSnapshot().state.reportSubmitted).toBe(true)
			expect(store.getSnapshot().state.artifactSubmitted).toBe(true)
			expect(store.getSnapshot().work.closure).not.toBeNull()
			expect(
				store
					.getSnapshot()
					.persistence?.receipts?.some(
						(entry) => entry.checkpoint === 'report',
					),
			).toBe(true)
			expect(store.getSnapshot().persistence?.finalReceipt).toBeNull()
			await expect(
				store.run({ kind: 'submit_report', text: 'Otra vez.' }),
			).rejects.toThrow(/cerrado/)

			const freshStorage = memory()
			const freshClient = new CaseSubmissionClient({
				activityAttemptId: 'activity-1',
				modality: 'evaluation',
				storage: freshStorage,
				token: () => 'token',
				request,
				caseId,
				versions,
			})
			const fresh = create(
				'student-1:case',
				freshStorage,
			) as unknown as CaseStore
			await fresh.connect(freshClient, 'activity-1')
			expect(fresh.getSnapshot().state.reportSubmitted).toBe(true)
			expect(fresh.getSnapshot().work.closure).not.toBeNull()
			expect(fresh.getSnapshot().persistence?.finalReceipt).toBeNull()

			finalReceipt = { id: 'final-receipt', contentHash: 'sha256:receipt' }
			if (!finalReceipt) throw new Error('missing final receipt')
			fresh.confirmFinalReceipt(finalReceipt)
			const anotherStorage = memory()
			const anotherClient = new CaseSubmissionClient({
				activityAttemptId: 'activity-1',
				modality: 'evaluation',
				storage: anotherStorage,
				token: () => 'token',
				request,
				caseId,
				versions,
			})
			const another = create(
				'student-1:case',
				anotherStorage,
			) as unknown as CaseStore
			await another.connect(anotherClient, 'activity-1')
			expect(another.getSnapshot().persistence?.finalReceipt?.id).toBe(
				'final-receipt',
			)
		},
	)
})
