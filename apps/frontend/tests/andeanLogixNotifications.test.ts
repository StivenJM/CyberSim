import {
	AL_INITIAL_REVISION,
	type AlCaseSnapshot,
	createAndeanLogixCaseState,
	emptyAndeanLogixWork,
	runAndeanLogixExecution,
} from '@cybersim/exercises'
import { describe, expect, it } from 'vitest'
import type { AndeanLogixSnapshot } from '../src/visual/features/andeanlogix/state/caseProgress'
import { andeanLogixNotificationFacts } from '../src/visual/features/case-notifications/andeanLogixNotifications'

const ATTEMPT = { attemptId: 'attempt-1', explored: false }

function snapshot(
	overrides: Partial<AlCaseSnapshot['state']> = {},
	workOverrides: Partial<AlCaseSnapshot['work']> = {},
	persistence?: AndeanLogixSnapshot['persistence'],
): AndeanLogixSnapshot {
	return {
		state: { ...createAndeanLogixCaseState(), ...overrides },
		work: { ...emptyAndeanLogixWork(), ...workOverrides },
		revision: 1,
		storageError: null,
		...(persistence ? { persistence } : {}),
	}
}

function ids(facts: ReturnType<typeof andeanLogixNotificationFacts>) {
	return facts.map((fact) => fact.id)
}

describe('andeanLogix notification facts', () => {
	it('starts with the incident guidance and acknowledges the real mail', () => {
		expect(ids(andeanLogixNotificationFacts(snapshot(), ATTEMPT))).toEqual([
			'al:notice',
		])
		const read = andeanLogixNotificationFacts(
			snapshot({ noticeRead: true }),
			ATTEMPT,
		)
		expect(ids(read)).toEqual(['al:mail-read', 'al:resources'])
		expect(read[0]?.tone).toBe('confirmed')
		expect(read[1]?.tone).toBe('pending')
	})

	it('recognizes exploration and requests an initial explanation', () => {
		const facts = andeanLogixNotificationFacts(snapshot({ noticeRead: true }), {
			...ATTEMPT,
			explored: true,
		})
		expect(ids(facts)).toContain('al:exploration')
		expect(ids(facts)).toContain('al:diagnosis-pending')
	})

	it('moves from diagnosis to intervention guidance', () => {
		const facts = andeanLogixNotificationFacts(
			snapshot({ noticeRead: true, sealedDiagnosis: 'Falta sesión.' }),
			ATTEMPT,
		)
		expect(ids(facts)).toContain('al:diagnosis-received')
		expect(ids(facts)).toContain('al:intervention-pending')
		expect(ids(facts)).not.toContain('al:resources')
	})

	it('reports saved, applied and executed events with revision scope', () => {
		const revision = {
			...AL_INITIAL_REVISION,
			id: 'R1',
			number: 1,
			label: 'Sesión y política del servicio',
			savedAt: '2026-03-02T09:05:00Z',
			appliedAt: '2026-03-02T09:06:00Z',
		}
		const execution = runAndeanLogixExecution({
			at: '2026-03-02T09:07:00Z',
			id: 'E1',
			origin: 'student',
			revision,
			request: {
				action: 'tracking',
				method: 'GET',
				network: 'public',
				actor: 'anonymous',
			},
			maintenance: false,
			precondition: 'clean',
			expectation: '',
			expectationRecordedAfterRun: false,
		})
		const facts = andeanLogixNotificationFacts(
			snapshot(
				{
					noticeRead: true,
					sealedDiagnosis: 'Falta sesión.',
					appliedRevision: revision,
					revisions: [revision],
					executions: [execution],
				},
				{ interventionReady: true, decision: 'Aplicar política.' },
			),
			ATTEMPT,
		)
		expect(ids(facts)).toContain('al:saved:R1')
		expect(ids(facts)).toContain('al:applied:R1:2026-03-02T09:06:00Z')
		expect(ids(facts)).toContain('al:execution:E1')
		expect(ids(facts)).toContain('al:decision:R1')
	})

	it('separates the closure outcome by B, Q and C', () => {
		const report = {
			caseId: 'cwe-306-andeanlogix',
			B: true,
			Q: true,
			C: { C306: false },
			checks: [],
			residualExposure: true,
		}
		const facts = andeanLogixNotificationFacts(
			snapshot(
				{
					noticeRead: true,
					sealedDiagnosis: 'Falta sesión.',
					artifactSubmitted: true,
					reportSubmitted: true,
				},
				{ verification: report },
				{
					activityAttemptId: ATTEMPT.attemptId,
					attemptId: 'ledger-1',
					serverRevision: 5,
					contentHash: 'hash',
					status: 'synchronized',
					message: null,
					receipts: [
						{
							operationId: 'op-report',
							checkpoint: 'report',
							revision: 4,
							contentHash: 'hash',
							requestHash: 'request-hash',
							storedAt: '2026-03-02T09:20:00Z',
						},
					],
					pendingCheckpoint: null,
					finalReceipt: { id: 'r1', contentHash: 'hash' },
				},
			),
			ATTEMPT,
		)
		expect(ids(facts)).toContain('al:outcome:exposure')
	})
})
