import { describe, expect, it } from 'vitest'

import {
	AL_INITIAL_REVISION,
	type AlCaseSnapshot,
	type AlRevision,
	alClosureMessages,
	alReportDraft,
	createAndeanLogixCaseState,
	emptyAndeanLogixWork,
	parseAndeanLogixSnapshot,
	prepareAndeanLogixSnapshot,
	runAndeanLogixExecution,
} from '../src/andeanlogix/case.js'
import {
	createAndeanLogixState,
	verifyAndeanLogix,
} from '../src/andeanlogix/model.js'

const REFERENCE = {
	guard: 'server_roles',
	maintenanceBypass: false,
	adminIngress: 'ops_only',
	adminService: true,
	publicTracking: true,
} as const

const REVISION: AlRevision = {
	...AL_INITIAL_REVISION,
	id: 'R1',
	number: 1,
	config: REFERENCE,
	label: 'Sesión y política del servicio',
	savedAt: '2026-03-02T09:05:00Z',
	appliedAt: '2026-03-02T09:06:00Z',
}

function execution() {
	return runAndeanLogixExecution({
		at: '2026-03-02T09:07:00Z',
		id: 'E1',
		origin: 'student',
		revision: REVISION,
		request: {
			action: 'cancel',
			method: 'POST',
			network: 'ops',
			actor: 'dispatcher',
			target: 'SH-301',
			payload: { reason: 'Prueba autorizada' },
		},
		maintenance: false,
		precondition: 'clean',
		expectation: 'Espero que la operación autorizada se complete.',
		expectationRecordedAfterRun: false,
	})
}

function confirmedDiagnosis(): AlCaseSnapshot {
	const state = {
		...createAndeanLogixCaseState(),
		noticeRead: true,
		sealedDiagnosis: 'La ruta de cancelación no comprueba sesión.',
	}
	return {
		state,
		work: {
			...emptyAndeanLogixWork(),
			diagnosisDraft: state.sealedDiagnosis,
		},
		revision: 1,
		storageError: null,
	}
}

function technicalCandidate(withExecution = true): AlCaseSnapshot {
	const base = confirmedDiagnosis()
	const run = execution()
	return {
		state: {
			...base.state,
			appliedRevision: REVISION,
			revisions: [REVISION],
			executions: withExecution ? [run] : [],
		},
		work: {
			...base.work,
			decision: 'Aplicar sesión y rol del servidor.',
			decisionRecord: {
				change: 'Aplicar sesión y rol del servidor.',
				discarded: 'Bloquear la red pública.',
				preserve: 'Operaciones debe seguir cancelando.',
				declaredEmpty: false,
			},
			interventionReady: true,
			interpretation: 'El rechazo no muta y la operación autorizada funciona.',
			selectedExecutionIds: withExecution ? [run.id] : [],
			evidencePendingDeclared: !withExecution,
		},
		revision: 2,
		storageError: null,
	}
}

describe('andeanlogix case evidence', () => {
	it('accepts the initial state as a snapshot', () => {
		const snapshot: AlCaseSnapshot = {
			state: createAndeanLogixCaseState(),
			work: emptyAndeanLogixWork(),
			revision: 0,
			storageError: null,
		}
		expect(parseAndeanLogixSnapshot(snapshot).state.appliedRevision.id).toBe(
			'R0',
		)
	})

	it('seals the initial diagnosis and preserves it', () => {
		const prepared = prepareAndeanLogixSnapshot({
			snapshot: {
				...confirmedDiagnosis(),
				state: {
					...confirmedDiagnosis().state,
					sealedDiagnosis: null,
				},
			},
			checkpoint: 'diagnosis',
			serverRevision: 2,
			storedAt: '2026-03-02T09:04:00Z',
		})
		expect(prepared.snapshot.state.sealedDiagnosis).toBe(
			'La ruta de cancelación no comprueba sesión.',
		)
	})

	it('rebuilds the report and freezes a valid technical delivery', () => {
		const prepared = prepareAndeanLogixSnapshot({
			snapshot: technicalCandidate(),
			checkpoint: 'technical',
			serverRevision: 3,
			storedAt: '2026-03-02T09:08:00Z',
		})
		expect(prepared.report?.B).toBe(true)
		expect(prepared.report?.Q).toBe(true)
		expect(prepared.report?.C.C306).toBe(true)
		expect(prepared.snapshot.state.artifactSubmitted).toBe(true)
		expect(prepared.snapshot.work.delivery?.appliedRevision.id).toBe('R1')
		expect(prepared.snapshot.work.deliveryHash).toBeTruthy()
	})

	it('rejects a forged execution', () => {
		const candidate = technicalCandidate()
		const [run] = candidate.state.executions
		const forged = {
			...candidate,
			state: {
				...candidate.state,
				executions: [
					{
						...run,
						outcome: { ...run.outcome, status: 403, changedFields: [] },
					},
				],
			},
		}
		expect(() =>
			prepareAndeanLogixSnapshot({
				snapshot: forged,
				checkpoint: 'technical',
				serverRevision: 3,
				storedAt: '2026-03-02T09:08:00Z',
			}),
		).toThrow(/no coincide/i)
	})

	it('allows a technical delivery with declared pending evidence', () => {
		const prepared = prepareAndeanLogixSnapshot({
			snapshot: technicalCandidate(false),
			checkpoint: 'technical',
			serverRevision: 3,
			storedAt: '2026-03-02T09:08:00Z',
		})
		expect(prepared.snapshot.work.delivery?.evidencePendingDeclared).toBe(true)
	})

	it('requires the technical delivery before the report', () => {
		expect(() =>
			prepareAndeanLogixSnapshot({
				snapshot: {
					...technicalCandidate(),
					work: { ...technicalCandidate().work, reportDraft: 'Informe' },
				},
				checkpoint: 'report',
				serverRevision: 4,
				storedAt: '2026-03-02T09:10:00Z',
			}),
		).toThrow(/Primero entrega/i)
	})

	it('reports the three closure outcomes separately', () => {
		const initial = verifyReport({
			...REFERENCE,
			adminIngress: 'public_and_ops',
		})
		expect(alClosureMessages(initial)[0]).toMatch(/exposición residual/i)
		const correct = verifyReport(REFERENCE)
		expect(alClosureMessages(correct)[0]).toMatch(/conservaron el acceso/i)
		const blocked = verifyReport({ ...REFERENCE, adminService: false })
		expect(alClosureMessages(blocked)[0]).toMatch(/no conserva/i)
	})

	it('serializes the six report fields', () => {
		const text = alReportDraft({
			occurred: 'Dos cancelaciones.',
			impact: 'SH-299 y SH-300.',
			cause: 'Falta de autenticación.',
			intervention: 'Sesión y rol del servidor.',
			checks: 'Rechazos sin mutación.',
			pending: 'Segmentación pendiente.',
			pendingDeclared: ['pending'],
		})
		expect(text).toContain('Qué ocurrió según la evidencia')
		expect(text).toContain('Pendiente declarado.')
	})
})

function verifyReport(config: typeof REFERENCE) {
	return verifyAndeanLogix(createAndeanLogixState(config))
}
