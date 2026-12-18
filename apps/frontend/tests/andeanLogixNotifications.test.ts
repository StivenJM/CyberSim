import {
	AL_FIXTURES_VERSION,
	AL_INITIAL_REVISION,
	AL_REVIEW_CONDITIONS,
	AL_REVIEW_VERSION,
	type AlCaseSnapshot,
	type AlReview,
	type AlRevision,
	alReviewConfigurationSignature,
	createAndeanLogixCaseState,
	emptyAndeanLogixWork,
} from '@cybersim/exercises'
import { describe, expect, it } from 'vitest'
import type { AndeanLogixSnapshot } from '../src/visual/features/andeanlogix/state/caseProgress'
import {
	ANDEANLOGIX_RESOLVED_IDS,
	ANDEANLOGIX_RESOLVED_PREFIXES,
	andeanLogixNotificationFacts,
} from '../src/visual/features/case-notifications/andeanLogixNotifications'
import { mergeNotificationFacts } from '../src/visual/features/case-notifications/ledger'

const ATTEMPT = { attemptId: 'attempt-1', explored: false }

const APPLIED: AlRevision = {
	...AL_INITIAL_REVISION,
	id: 'R1',
	number: 1,
	config: {
		guard: 'server_roles',
		maintenanceBypass: false,
		adminIngress: 'ops_only',
		adminService: true,
		publicTracking: true,
	},
	label: 'Sesión y política del servicio',
	savedAt: '2026-03-02T09:05:00Z',
	appliedAt: '2026-03-02T09:06:00Z',
}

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

function reviewFor(state: AndeanLogixSnapshot['state']): AlReview {
	return {
		reviewId: 'review-1',
		at: '2026-03-02T10:10:00Z',
		verifierVersion: AL_REVIEW_VERSION,
		dataVersion: AL_FIXTURES_VERSION,
		appliedRevisionId: state.appliedRevision.id,
		appliedRevisionNumber: state.appliedRevision.number,
		savedRevisionId: state.savedRevision?.id ?? null,
		configurationSignature: alReviewConfigurationSignature(
			state.appliedRevision,
			state.savedRevision?.id ?? null,
		),
		conditions: AL_REVIEW_CONDITIONS.map((definition) => ({
			conditionId: definition.id,
			status: 'met' as const,
			summary: 'Resumen.',
		})),
		incidents: [],
		revision: (state.reviews?.length ?? 0) + 1,
	}
}

describe('andeanLogix notification facts', () => {
	it('emits the exact initial Soporte notice and mail confirmation', () => {
		const unread = andeanLogixNotificationFacts(snapshot(), ATTEMPT)
		expect(ids(unread)).toEqual(['al:notice'])
		expect(unread[0]).toMatchObject({
			title: 'Nuevo mensaje de Soporte',
			text: 'Soporte dejó un aviso sobre envíos cancelados. Puedes leerlo en Correo, en el PC de AndeanLogix.',
			tone: 'pending',
			pending: true,
		})
		const read = andeanLogixNotificationFacts(
			snapshot({ noticeRead: true }),
			ATTEMPT,
		)
		expect(ids(read)).toEqual(['al:mail-read'])
		expect(read[0]).toMatchObject({
			title: 'Aviso consultado',
			text: 'Ya abriste el mensaje. En Administración AndeanLogix puedes revisar los envíos y sus registros.',
			tone: 'confirmed',
			pending: false,
		})
	})

	it('emits tools after an effective incident consult and avoids late guidance after progress', () => {
		const consulted = snapshot({
			noticeRead: true,
			materialsSeen: ['al:admin:envios'],
		})
		const tools = andeanLogixNotificationFacts(consulted, ATTEMPT).find(
			(fact) => fact.id === 'al:case-tools',
		)
		expect(tools).toMatchObject({
			title: 'Herramientas del caso',
			text: 'Puedes comparar lo que viste en Envíos con los registros. El código del servicio está en Visual Studio Code.',
			tone: 'pending',
		})
		const afterProgress = andeanLogixNotificationFacts(
			snapshot({
				noticeRead: true,
				materialsSeen: ['al:admin:envios'],
				savedRevision: { ...APPLIED, appliedAt: null },
			}),
			ATTEMPT,
		)
		expect(afterProgress.some((fact) => fact.id === 'al:case-tools')).toBe(
			false,
		)
	})

	it('emits saved, applied, review result and delivery with exact copy and deduplication', () => {
		const saved = andeanLogixNotificationFacts(
			snapshot({
				noticeRead: true,
				savedRevision: { ...APPLIED, appliedAt: null },
			}),
			ATTEMPT,
		)
		expect(
			saved.find((fact) => fact.id === 'al:change-saved:R1'),
		).toMatchObject({
			title: 'Cambios guardados',
			text: 'Tu cambio está guardado. Puedes ponerlo en uso desde Despliegue.',
			tone: 'pending',
			pending: true,
		})
		expect(saved.some((fact) => fact.id.startsWith('al:change-applied:'))).toBe(
			false,
		)

		const appliedState = {
			noticeRead: true,
			appliedRevision: APPLIED,
			revisions: [APPLIED],
		}
		const applied = andeanLogixNotificationFacts(
			snapshot(appliedState),
			ATTEMPT,
		)
		expect(
			applied.find((fact) => fact.id === 'al:change-applied:R1'),
		).toMatchObject({
			title: 'Cambios en uso',
			text: 'El servicio ya usa tus cambios. Puedes revisar el seguimiento de un envío y probar una operación de Operaciones.',
			tone: 'confirmed',
		})

		const reviewedState = {
			...appliedState,
			reviews: [reviewFor(appliedState as never)],
		}
		const withReview = andeanLogixNotificationFacts(
			snapshot(reviewedState),
			ATTEMPT,
		)
		expect(
			withReview.find((fact) => fact.id === 'al:result-available:review-1'),
		).toMatchObject({
			title: 'Resultado disponible',
			text: 'Puedes revisar qué ocurrió en Comprobación y decidir qué resultados incluir en tu informe.',
			tone: 'pending',
		})
		const failedReview = andeanLogixNotificationFacts(
			snapshot({
				...reviewedState,
				reviews: [
					{
						...reviewFor(appliedState as never),
						incidents: [
							{
								conditionId: 'panel_permissions',
								source: 'client',
								detail: 'x',
							},
						],
					},
				],
			}),
			ATTEMPT,
		)
		expect(
			failedReview.some((fact) => fact.id.startsWith('al:result-available:')),
		).toBe(false)

		const delivery = andeanLogixNotificationFacts(
			snapshot(
				{ noticeRead: true, reportSubmitted: true },
				{},
				{
					activityAttemptId: 'activity-1',
					attemptId: 'attempt-1',
					serverRevision: 3,
					contentHash: 'sha256:x',
					status: 'synchronized',
					message: null,
					receipts: [
						{
							operationId: 'op',
							checkpoint: 'report',
							revision: 3,
							contentHash: 'sha256:x',
							requestHash: 'sha256:y',
							storedAt: '2026-03-02T11:00:00Z',
						},
					],
					pendingCheckpoint: null,
					finalReceipt: { id: 'delivery-1', contentHash: 'sha256:x' },
				},
			),
			ATTEMPT,
		)
		expect(
			delivery.find((fact) => fact.id === 'al:delivery-received:delivery-1'),
		).toMatchObject({
			title: 'Entrega recibida',
			text: 'Tu trabajo quedó guardado. La valoración queda pendiente del docente.',
			tone: 'confirmed',
		})

		const nextSaved = andeanLogixNotificationFacts(
			snapshot({
				noticeRead: true,
				appliedRevision: APPLIED,
				revisions: [APPLIED],
				savedRevision: {
					...APPLIED,
					id: 'R2',
					number: 2,
					appliedAt: null,
				},
			}),
			ATTEMPT,
		)
		expect(
			nextSaved.find((fact) => fact.id === 'al:change-saved:R2'),
		).toBeTruthy()
		expect(nextSaved.some((fact) => fact.id === 'al:change-saved:R1')).toBe(
			false,
		)

		const facts = andeanLogixNotificationFacts(snapshot(), ATTEMPT)
		const first = mergeNotificationFacts([], facts, {
			now: '2026-03-02T11:10:00Z',
			seedAllSeen: true,
			resolvePrefixes: ANDEANLOGIX_RESOLVED_PREFIXES,
		})
		const reload = mergeNotificationFacts(first.records, facts, {
			now: '2026-03-02T11:20:00Z',
			seedAllSeen: true,
			resolvePrefixes: ANDEANLOGIX_RESOLVED_PREFIXES,
		})
		expect(reload.changed).toBe(false)
	})

	it('stays silent without an attempt scope and preserves historical resolution', () => {
		expect(
			andeanLogixNotificationFacts(snapshot(), { attemptId: null }),
		).toEqual([])
		expect(ANDEANLOGIX_RESOLVED_PREFIXES).toEqual(
			expect.arrayContaining([
				'al:verification:',
				'al:applied:',
				'al:saved:',
				'al:change-saved:',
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
