import {
	AL_INITIAL_REVISION,
	type AlCaseSnapshot,
	createAndeanLogixCaseState,
	emptyAndeanLogixWork,
	runAndeanLogixExecution,
} from '@cybersim/exercises'
import { describe, expect, it } from 'vitest'
import type { AndeanLogixSnapshot } from '../src/visual/features/andeanlogix/state/caseProgress'
import {
	ANDEANLOGIX_RESOLVED_IDS,
	ANDEANLOGIX_RESOLVED_PREFIXES,
	andeanLogixNotificationFacts,
} from '../src/visual/features/case-notifications/andeanLogixNotifications'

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
	it('emits only the initial Soporte notice with its literal text', () => {
		const facts = andeanLogixNotificationFacts(snapshot(), ATTEMPT)
		expect(ids(facts)).toEqual(['al:notice'])
		expect(facts[0]).toMatchObject({
			title: 'Nuevo mensaje de Soporte',
			text: 'Hay un aviso sobre cancelaciones que Operaciones no reconoce. Puedes leerlo en Correo, en el PC de AndeanLogix.',
			tone: 'pending',
			pending: true,
		})
	})

	it('emits only the read confirmation after the notice is read', () => {
		const facts = andeanLogixNotificationFacts(
			snapshot({ noticeRead: true }),
			ATTEMPT,
		)
		expect(ids(facts)).toEqual(['al:mail-read'])
		expect(facts[0]).toMatchObject({
			title: 'Aviso consultado',
			text: 'Ya consultaste el aviso.',
			tone: 'confirmed',
			pending: false,
		})
	})

	it('does not emit automatic notices for updates, executions, reviews or delivery', () => {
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
					reviews: [],
					artifactSubmitted: true,
					reportSubmitted: true,
				},
				{
					decision: 'Aplicar política.',
					interpretation: 'Interpretación.',
					interventionReady: true,
					reportDraft: 'Informe.',
					verification: {
						caseId: 'cwe-306-andeanlogix',
						B: true,
						Q: true,
						C: { C306: true },
						checks: [],
						residualExposure: false,
					},
				},
			),
			{ attemptId: ATTEMPT.attemptId, explored: true },
		)
		expect(ids(facts)).toEqual(['al:mail-read'])
	})

	it('stays silent without an attempt scope and resolves historical families', () => {
		expect(
			andeanLogixNotificationFacts(snapshot(), {
				attemptId: null,
			}),
		).toEqual([])
		expect(ANDEANLOGIX_RESOLVED_PREFIXES).toEqual(
			expect.arrayContaining([
				'al:verification:',
				'al:applied:',
				'al:saved:',
				'al:execution:',
				'al:outcome:',
			]),
		)
		expect(ANDEANLOGIX_RESOLVED_IDS).toEqual(
			expect.arrayContaining([
				'al:notice',
				'al:resources',
				'al:diagnosis-pending',
				'al:intervention-pending',
				'al:report-pending',
				'al:confirmation-pending',
			]),
		)
	})
})
