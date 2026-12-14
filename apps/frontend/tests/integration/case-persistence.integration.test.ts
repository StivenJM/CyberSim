import { describe, expect, it } from 'vitest'
import { submitCaseEvidence } from '../../../backend/src/attempt/infrastructure/CaseEvidenceController'
import { caseHarness } from '../../../backend/tests/helpers/CaseEvidenceHarness'
import { CaseSubmissionClient } from '../../src/visual/features/andinapay/state/CaseSubmissionClient'
import { createCaseStore } from '../../src/visual/features/andinapay/state/caseProgress'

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

async function setup() {
	const h = await caseHarness()
	let loseResponse = false
	let offline = false
	let finalReceipt: { id: string; contentHash: string } | null = null
	const request: typeof fetch = async (input, init) => {
		if (offline) throw new Error('offline')
		const path = new URL(String(input), 'http://test').pathname.replace(
			/^\/api/,
			'',
		)
		if (path === '/registro/activity-1')
			return Response.json({
				attempt: {
					ledgerAttemptId: 'ledger-1',
					caseId: 'cwe-321-andinapay',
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
					h.service,
					'ledger-1',
					h.actor,
					JSON.parse(String(init?.body)),
				)
				if (loseResponse && result.status !== 'rejected') {
					loseResponse = false
					throw new Error('lost after commit')
				}
				return Response.json(result, {
					status:
						result.status === 'rejected'
							? result.code === 'persistence-failure'
								? 503
								: result.code === 'revision-conflict'
									? 409
									: 422
							: 200,
				})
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
	const make = () => {
		const storage = memory()
		const client = new CaseSubmissionClient({
			activityAttemptId: 'activity-1',
			modality: 'evaluation',
			storage,
			token: () => 'token',
			request,
		})
		const store = createCaseStore('student-1:case', storage, {
			requireServerConfirmation: true,
		})
		return { storage, client, store }
	}
	return {
		...h,
		setFinalReceipt: (value: { id: string; contentHash: string }) => {
			finalReceipt = value
		},
		make,
		setOffline: (value: boolean) => {
			offline = value
		},
		loseNextResponse: () => {
			loseResponse = true
		},
	}
}

async function seal(store: ReturnType<typeof createCaseStore>) {
	store.markNotice()
	store.updateWork({
		diagnosisDraft:
			'La clave del historial debe contrastarse con los registros del material recibido.',
	})
	await store.run({
		kind: 'submit_diagnosis',
		text: store.getSnapshot().work.diagnosisDraft,
	})
}

describe('confirmed phase persistence', () => {
	it('keeps diagnosis unsealed on database failure, locks the exact pending version and retries it', async () => {
		const h = await setup()
		const c = h.make()
		await c.store.connect(c.client, 'activity-1')
		h.store.failSave = true
		await expect(seal(c.store)).rejects.toThrow()
		expect(c.store.getSnapshot().state.sealedDiagnosis).toBeNull()
		expect(c.store.getSnapshot().persistence?.pendingCheckpoint).toBe(
			'diagnosis',
		)
		c.store.updateWork({ diagnosisDraft: 'Change while request is uncertain' })
		expect(c.store.getSnapshot().work.diagnosisDraft).not.toContain(
			'Change while',
		)
		h.store.failSave = false
		await c.store.synchronize()
		expect(c.store.getSnapshot().state.sealedDiagnosis).toContain(
			'clave del historial',
		)
		expect(c.store.getSnapshot().persistence?.receipts).toHaveLength(1)
	})
	it('resolves an unknown network outcome without duplicating the sealed product', async () => {
		const h = await setup()
		const c = h.make()
		await c.store.connect(c.client, 'activity-1')
		h.loseNextResponse()
		await expect(seal(c.store)).rejects.toThrow()
		expect(c.store.getSnapshot().state.sealedDiagnosis).toBeNull()
		expect((await h.read()).diagnosis?.claim).toContain('clave del historial')
		await c.store.synchronize()
		expect((await h.read()).caseEvidence?.checkpoints).toHaveLength(1)
		expect(c.store.getSnapshot().state.sealedDiagnosis).toBeTruthy()
	})
	it('recovers the full technical delivery and final report from an empty browser', async () => {
		const h = await setup()
		const c = h.make()
		await c.store.connect(c.client, 'activity-1')
		await seal(c.store)
		c.store.updateWork({
			decision:
				'Prepararé una nueva custodia y comprobaré continuidad y exposición residual.',
		})
		await c.store.run({ kind: 'stage_key', keyId: 'recovery-v2' })
		await c.store.run({
			kind: 'set_key_source',
			source: 'restricted-key-service',
		})
		await c.store.run({ kind: 'rekey_records', records: ['R01', 'R02'] })
		await c.store.run({ kind: 'commit_recovery' })
		await c.store.run({ kind: 'restart_service' })
		c.store.updateWork({
			interventionReady: true,
			expected: { B1: 'Espero conservar lectura legítima de R01/R02/R03.' },
		})
		await c.store.run({ kind: 'run_check', checkId: 'B1' })
		c.store.updateWork({
			interpretation:
				'La lectura continúa; contrastaré por separado el riesgo de las copias históricas.',
		})
		await c.store.review()
		await c.store.run({ kind: 'submit_artifact' })
		const frozen = c.store.getSnapshot().work.delivery
		c.store.updateWork({
			reportDraft:
				'La configuración operativa cambió. La copia histórica no se vuelve confidencial por rotar la clave.',
		})
		await c.store.run({
			kind: 'submit_report',
			text: c.store.getSnapshot().work.reportDraft,
		})
		expect(c.store.getSnapshot().work.delivery).toEqual(frozen)
		expect(c.store.getSnapshot().persistence?.finalReceipt).toBeNull()
		const fresh = h.make()
		await fresh.store.connect(fresh.client, 'activity-1')
		expect(fresh.store.getSnapshot().state.reportSubmitted).toBe(true)
		expect(fresh.store.getSnapshot().work.reportDraft).toContain(
			'copia histórica',
		)
		expect(fresh.store.getSnapshot().work.delivery).toEqual(frozen)
		expect(fresh.store.getSnapshot().artifacts).toEqual([])
		fresh.store.confirmFinalReceipt({
			id: 'final-receipt',
			contentHash: 'sha256:receipt',
		})
		h.setFinalReceipt({ id: 'final-receipt', contentHash: 'sha256:receipt' })
		const anotherBrowser = h.make()
		await anotherBrowser.store.connect(anotherBrowser.client, 'activity-1')
		expect(
			anotherBrowser.store.getSnapshot().persistence?.finalReceipt?.id,
		).toBe('final-receipt')
		expect(fresh.store.getSnapshot().persistence?.finalReceipt?.id).toBe(
			'final-receipt',
		)
	})
	it('adopts the server when the local copy is old, without a conflict prompt', async () => {
		const h = await setup()
		const a = h.make()
		const b = h.make()
		await a.store.connect(a.client, 'activity-1')
		a.store.updateWork({ diagnosisDraft: 'Server-owned draft' })
		await a.store.synchronize()
		// B built an old local copy before the server advanced.
		b.store.updateWork({ diagnosisDraft: 'Old local copy' })
		expect(b.store.getSnapshot().persistence?.serverRevision).toBe(0)
		await b.store.connect(b.client, 'activity-1')
		expect(b.store.getSnapshot().persistence?.status).toBe('synchronized')
		expect(b.store.getSnapshot().work.diagnosisDraft).toBe('Server-owned draft')
	})
	it('rebases a draft queued offline against a newer server revision', async () => {
		const h = await setup()
		const a = h.make()
		const b = h.make()
		await a.store.connect(a.client, 'activity-1')
		await b.store.connect(b.client, 'activity-1')
		h.setOffline(true)
		b.store.updateWork({ diagnosisDraft: 'Offline draft from B' })
		await expect(b.store.synchronize()).rejects.toThrow()
		h.setOffline(false)
		a.store.updateWork({ diagnosisDraft: 'Server advanced by A' })
		await a.store.synchronize()
		await b.store.synchronize()
		expect(b.store.getSnapshot().persistence?.status).toBe('synchronized')
		expect((await h.read()).caseEvidence?.snapshot).toHaveProperty(
			'work.diagnosisDraft',
			'Offline draft from B',
		)
	})
	it('lets the server keep the last draft without asking the student to resolve', async () => {
		const h = await setup()
		const a = h.make(),
			b = h.make()
		await a.store.connect(a.client, 'activity-1')
		await b.store.connect(b.client, 'activity-1')
		a.store.updateWork({ diagnosisDraft: 'Draft from browser A' })
		await a.store.synchronize()
		b.store.updateWork({ diagnosisDraft: 'Draft from browser B' })
		await b.store.synchronize()
		expect(b.store.getSnapshot().persistence?.status).toBe('synchronized')
		expect((await h.read()).caseEvidence?.snapshot).toHaveProperty(
			'work.diagnosisDraft',
			'Draft from browser B',
		)
	})
	it('does not report offline draft text as a received product', async () => {
		const h = await setup()
		const c = h.make()
		await c.store.connect(c.client, 'activity-1')
		h.setOffline(true)
		c.store.updateWork({ diagnosisDraft: 'Local draft while offline' })
		await expect(c.store.synchronize()).rejects.toThrow()
		expect(c.store.getSnapshot().persistence?.status).toBe('offline')
		expect(c.store.getSnapshot().state.sealedDiagnosis).toBeNull()
		expect(c.storage.getItem('student-1:case')).toContain(
			'Local draft while offline',
		)
	})
})
