import {
	createTalentoAndinoCaseState,
	emptyTalentoAndinoCaseWork,
	TA_FIXTURES_VERSION,
	TA_FLOW_VERSION,
	TA_INITIAL_REVISION,
	TA_POLICY_INITIAL,
	TA_REVIEW_VERSION,
	TA_VERIFIER_VERSION,
	type TalentoAndinoCaseSnapshot,
} from '@cybersim/exercises'
import { describe, expect, it } from 'vitest'

import {
	TALENTOANDINO_RESOLVED_PREFIXES,
	talentoAndinoNotificationFacts,
} from '../src/visual/features/case-notifications/talentoAndinoNotifications'
import {
	TA_INCIDENT_MAIL_ID,
	TA_MAIL,
} from '../src/visual/features/talentoandino/data/mailbox'
import {
	createTalentoAndinoStore,
	currentTalentoAndinoReview,
	talentoAndinoStorageKey,
} from '../src/visual/features/talentoandino/state/caseProgress'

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

function store() {
	const storage = memory()
	const instance = createTalentoAndinoStore('test:talentoandino', storage, {
		requireServerConfirmation: false,
	})
	return { instance, storage }
}

async function sealDiagnosis(instance: ReturnType<typeof store>['instance']) {
	instance.markNotice()
	instance.updateWork({
		diagnosisDraft:
			'El portal admite contenido por el filtro del navegador y usa el nombre recibido en una carpeta pública.',
	})
	await instance.run({
		kind: 'submit_diagnosis',
		text: instance.getSnapshot().work.diagnosisDraft,
	})
}

describe('TalentoAndino local case store', () => {
	it('keeps draft, saved and applied revisions distinct and leaves the portal on the applied one', async () => {
		const { instance } = store()
		await sealDiagnosis(instance)
		expect(instance.getSnapshot().state.appliedRevision.id).toBe('R0')

		await instance.run({
			kind: 'select_policy',
			field: 'validation',
			value: 'V2',
		})
		await instance.run({ kind: 'select_policy', field: 'size', value: 'L1' })
		await instance.run({ kind: 'select_policy', field: 'name', value: 'N1' })
		await instance.run({ kind: 'select_policy', field: 'storage', value: 'S1' })
		await instance.run({
			kind: 'select_policy',
			field: 'delivery',
			value: 'D1',
		})
		await instance.run({
			kind: 'select_policy',
			field: 'publication',
			value: 'P1',
		})
		await instance.run({ kind: 'toggle_inventory', action: 'quarantine:LG02' })
		await instance.run({ kind: 'toggle_inventory', action: 'quarantine:LG03' })
		await instance.run({ kind: 'toggle_inventory', action: 'migrate:LG01' })
		expect(instance.getSnapshot().state.appliedRevision.id).toBe('R0')
		expect(instance.getSnapshot().state.draft?.policy.validation).toBe('V2')

		await instance.run({ kind: 'save_revision' })
		expect(instance.getSnapshot().state.savedRevision?.id).toBe('R1')
		expect(instance.getSnapshot().state.appliedRevision.id).toBe('R0')

		await instance.run({ kind: 'apply_revision' })
		const applied = instance.getSnapshot().state.appliedRevision
		expect(applied.id).toBe('R1')
		expect(applied.inventory).toContain('quarantine:LG02')
		expect(applied.inventory).toContain('quarantine:LG03')
		expect(applied.inventory).toContain('migrate:LG01')
		expect(instance.getSnapshot().state.savedRevision).toBeNull()
	})

	it('refuses to apply while a draft is unsaved', async () => {
		const { instance } = store()
		await sealDiagnosis(instance)
		await instance.run({
			kind: 'select_policy',
			field: 'validation',
			value: 'V2',
		})
		await expect(instance.run({ kind: 'apply_revision' })).rejects.toThrow(
			/Hay cambios sin guardar/,
		)
	})

	it('saves a student test with expectation, observed result and interpretation', async () => {
		const { instance } = store()
		await sealDiagnosis(instance)
		await instance.run({
			kind: 'select_policy',
			field: 'delivery',
			value: 'D1',
		})
		await instance.run({ kind: 'select_policy', field: 'storage', value: 'S1' })
		await instance.run({
			kind: 'select_policy',
			field: 'validation',
			value: 'V2',
		})
		await instance.run({ kind: 'save_revision' })
		await instance.run({ kind: 'apply_revision' })

		await instance.run({
			kind: 'test_setup',
			draft: {
				operation: 'retrieve',
				fixtureId: null,
				reference: 'LG01',
				actor: 'candidato-1',
				channel: 'handler',
				expected: 'recover',
				expectedText: 'Espero recuperar LG01 por el canal autorizado.',
				observed: null,
				interpretation: '',
				cannotInterpret: false,
			},
		})
		await instance.run({ kind: 'test_execute' })
		const draft = instance.getSnapshot().state.testDraft
		expect(draft?.observed?.body).toBe('TA:LG01')
		await instance.run({
			kind: 'test_interpret',
			text: 'LG01 sigue disponible por el handler.',
			cannotInterpret: false,
		})
		await instance.run({ kind: 'test_save' })
		const execution = instance.getSnapshot().state.executions.at(-1)
		expect(execution?.revisionId).toBe('R1')
		expect(execution?.expected).toBe('recover')
		expect(execution?.observed.body).toBe('TA:LG01')
		expect(execution?.interpretation).toContain('LG01')
	})

	it('persists a progressive analysis and clears a stale draft when a revision is applied', async () => {
		const { instance, storage } = store()
		await sealDiagnosis(instance)
		await instance.run({
			kind: 'select_policy',
			field: 'validation',
			value: 'V2',
		})
		await instance.run({ kind: 'select_policy', field: 'size', value: 'L1' })
		await instance.run({
			kind: 'select_policy',
			field: 'publication',
			value: 'P1',
		})
		await instance.run({ kind: 'save_revision' })
		await instance.run({ kind: 'apply_revision' })
		await instance.run({
			kind: 'analysis_begin',
			fixtureId: 'T04',
			actor: 'candidato-1',
		})
		expect(instance.getSnapshot().state.analysisDraft?.admission).toBe(
			'pending',
		)
		await instance.run({ kind: 'analysis_retrieve' })
		await instance.run({ kind: 'analysis_resolve' })
		const draft = instance.getSnapshot().state.analysisDraft
		expect(draft?.final).toBe('rejected')
		await instance.run({
			kind: 'analysis_save',
			text: 'Con la publicación P1 no se entregó contenido durante el análisis.',
			cannotInterpret: false,
		})
		const saved = instance.getSnapshot().state.executions.at(-1)
		expect(saved?.operation).toBe('analysis')
		expect(saved?.observed.steps).toHaveLength(3)

		const restored = createTalentoAndinoStore('test:talentoandino', storage, {
			requireServerConfirmation: false,
		})
		expect(restored.getSnapshot().state.sealedDiagnosis).toContain('filtro')
		expect(restored.getSnapshot().state.executions).toHaveLength(1)
	})

	it('requires selecting or omitting evidence before the technical delivery', async () => {
		const { instance } = store()
		await sealDiagnosis(instance)
		await instance.run({
			kind: 'select_policy',
			field: 'publication',
			value: 'P1',
		})
		await instance.run({ kind: 'save_revision' })
		await instance.run({ kind: 'apply_revision' })
		instance.updateWork({
			decision: 'Revisión aplicada.',
			interpretation: 'Las comprobaciones describen el estado actual.',
			interventionReady: true,
		})
		await expect(instance.run({ kind: 'submit_artifact' })).rejects.toThrow(
			/omisiones|comprobaciones/i,
		)
		await instance.run({
			kind: 'declare_omission',
			text: 'No pude comprobar una carga con un archivo real.',
		})
		await instance.run({ kind: 'submit_artifact' })
		expect(instance.getSnapshot().state.artifactSubmitted).toBe(true)
		expect(instance.getSnapshot().state.analysisDraft).toBeNull()
	})

	it('keeps the initial revision as an explicit incomplete continuation', async () => {
		const { instance } = store()
		await sealDiagnosis(instance)
		instance.updateWork({
			decision: 'Continúo con la revisión actual.',
			interpretation:
				'Conservo el estado observado para comprobar sus efectos.',
		})
		await instance.run({ kind: 'confirm_intervention', continueInitial: true })
		await instance.run({
			kind: 'declare_omission',
			text: 'No se aplicó intervención.',
		})
		await instance.run({ kind: 'submit_artifact' })
		expect(instance.getSnapshot().work.continuedWithInitial).toBe(true)
		expect(instance.getSnapshot().state.artifactSubmitted).toBe(true)
		expect(instance.getSnapshot().work.verification?.B).toBe(false)
		expect(instance.getSnapshot().work.verification?.Q).toBe(false)
	})

	it('uses a per-student and per-scenario storage key', () => {
		expect(talentoAndinoStorageKey('rev-a')).toContain('rev-a')
		expect(talentoAndinoStorageKey('rev-a')).not.toBe(
			talentoAndinoStorageKey('rev-b'),
		)
	})
})

describe('TalentoAndino collaboration flow store', () => {
	it('edits policy and inventory without a sealed diagnosis while preserving the complete selected base', async () => {
		const { instance } = store()
		expect(instance.getSnapshot().state.sealedDiagnosis).toBeNull()

		await instance.run({
			kind: 'select_policy',
			field: 'validation',
			value: 'V2',
		})
		await instance.run({
			kind: 'toggle_inventory',
			action: 'quarantine:LG02',
		})
		expect(instance.getSnapshot().state.draft).toMatchObject({
			policy: { ...TA_POLICY_INITIAL, validation: 'V2' },
			inventory: ['quarantine:LG02'],
		})

		await instance.run({ kind: 'save_revision' })
		expect(instance.getSnapshot().state.savedRevision?.id).toBe('R1')
		await instance.run({
			kind: 'toggle_inventory',
			action: 'quarantine:LG03',
		})
		await instance.run({
			kind: 'select_policy',
			field: 'size',
			value: 'L1',
		})
		expect(instance.getSnapshot().state.draft).toMatchObject({
			policy: {
				...TA_POLICY_INITIAL,
				validation: 'V2',
				size: 'L1',
			},
			inventory: ['quarantine:LG02', 'quarantine:LG03'],
		})

		await instance.run({ kind: 'save_revision' })
		await instance.run({ kind: 'apply_revision' })
		expect(instance.getSnapshot().state.appliedRevision).toMatchObject({
			id: 'R2',
			inventory: ['quarantine:LG02', 'quarantine:LG03'],
		})
		await instance.run({
			kind: 'select_policy',
			field: 'validation',
			value: 'V1',
		})
		expect(instance.getSnapshot().state.draft).toMatchObject({
			policy: {
				...TA_POLICY_INITIAL,
				validation: 'V1',
				size: 'L1',
			},
			inventory: ['quarantine:LG02', 'quarantine:LG03'],
		})
	})

	it('discards only a draft and blocks frozen historical work', async () => {
		const { instance } = store()
		await instance.run({
			kind: 'select_policy',
			field: 'validation',
			value: 'V2',
		})
		await instance.run({ kind: 'discard_draft' })
		expect(instance.getSnapshot().state.draft).toBeNull()

		const legacyStorage = memory()
		legacyStorage.setItem(
			'legacy:talentoandino',
			JSON.stringify({
				state: {
					...createTalentoAndinoCaseState(),
					artifactSubmitted: true,
					reportSubmitted: false,
					draft: {
						policy: { ...TA_POLICY_INITIAL, validation: 'V2' },
						inventory: [],
						updatedAt: '2026-12-10T12:00:00.000Z',
					},
				},
				work: {
					...emptyTalentoAndinoCaseWork(),
					diagnosisDraft: 'Diagnóstico congelado.',
					decision: 'Decisión congelada.',
					reportDraft: 'Informe en curso.',
				},
				revision: 2,
				storageError: null,
			}),
		)
		const legacy = createTalentoAndinoStore(
			'legacy:talentoandino',
			legacyStorage,
			{ requireServerConfirmation: false },
		)
		await expect(legacy.run({ kind: 'discard_draft' })).rejects.toThrow(
			/congelada/,
		)
		legacy.updateWork({
			diagnosisDraft: 'No debe cambiar.',
			reportDraft: 'Informe final completado.',
		})
		expect(legacy.getSnapshot().work.diagnosisDraft).toBe(
			'Diagnóstico congelado.',
		)
		expect(legacy.getSnapshot().work.reportDraft).toBe(
			'Informe final completado.',
		)
		await legacy.run({
			kind: 'submit_report',
			text: 'Informe final completado.',
		})
		expect(legacy.getSnapshot().state.reportSubmitted).toBe(true)
		expect(legacy.getSnapshot().work.closure).toBeNull()
	})

	it('records automatic reviews and invalidates them only on saved or applied changes', async () => {
		const { instance } = store()
		expect(currentTalentoAndinoReview(instance.getSnapshot())).toBeNull()
		await instance.run({
			kind: 'run_intervention_review',
			at: '2026-12-10T12:00:00.000Z',
			reviewId: 'review-1',
		})
		let review = currentTalentoAndinoReview(instance.getSnapshot())
		expect(review).toMatchObject({
			reviewId: 'review-1',
			appliedRevisionId: 'R0',
			appliedRevisionNumber: 0,
			savedRevisionId: null,
			revision: 1,
			incidents: [],
		})
		expect(review?.conditions).toHaveLength(5)

		instance.updateWork({
			diagnosisDraft: 'Editar una nota no invalida.',
			decision: 'Editar la decisión tampoco.',
		})
		await instance.run({
			kind: 'select_policy',
			field: 'validation',
			value: 'V2',
		})
		expect(currentTalentoAndinoReview(instance.getSnapshot())).not.toBeNull()

		await instance.run({ kind: 'save_revision' })
		expect(currentTalentoAndinoReview(instance.getSnapshot())).toBeNull()
		expect(instance.getSnapshot().state.reviews).toHaveLength(1)

		await instance.run({
			kind: 'run_intervention_review',
			at: '2026-12-10T12:10:00.000Z',
		})
		review = currentTalentoAndinoReview(instance.getSnapshot())
		expect(review).toMatchObject({
			reviewId: 'review-2',
			appliedRevisionId: 'R0',
			savedRevisionId: 'R1',
			revision: 2,
		})

		await instance.run({ kind: 'apply_revision' })
		expect(currentTalentoAndinoReview(instance.getSnapshot())).toBeNull()
		await instance.run({
			kind: 'run_intervention_review',
			at: '2026-12-10T12:20:00.000Z',
		})
		review = currentTalentoAndinoReview(instance.getSnapshot())
		expect(review).toMatchObject({
			appliedRevisionId: 'R1',
			appliedRevisionNumber: 1,
			savedRevisionId: null,
			revision: 3,
		})
		expect(instance.getSnapshot().state.reviews).toHaveLength(3)
	})

	it('closes directly and once with the final report and captures review, delivery and versions', async () => {
		const { instance, storage } = store()
		await expect(
			instance.run({ kind: 'submit_report', text: '   ' }),
		).rejects.toThrow(/Escribe el informe antes de entregar/)
		await instance.run({
			kind: 'run_intervention_review',
			at: '2026-12-10T12:00:00.000Z',
		})
		instance.updateWork({
			diagnosisDraft: 'El receptor aceptaba cualquier archivo.',
			decision: 'Apliqué la política y aislé los archivos.',
			reportDraft: 'Informe con versión inicial.',
		})
		await instance.run({
			kind: 'submit_report',
			text: 'Informe con versión inicial.',
		})
		const snapshot = instance.getSnapshot()
		expect(snapshot.state.artifactSubmitted).toBe(true)
		expect(snapshot.state.reportSubmitted).toBe(true)
		expect(snapshot.work.closure).toMatchObject({
			report: 'Informe con versión inicial.',
			diagnosis: 'El receptor aceptaba cualquier archivo.',
			decision: 'Apliqué la política y aislé los archivos.',
			appliedRevision: TA_INITIAL_REVISION,
			versions: {
				flow: TA_FLOW_VERSION,
				review: TA_REVIEW_VERSION,
				fixtures: TA_FIXTURES_VERSION,
				verifier: TA_VERIFIER_VERSION,
			},
		})
		expect(snapshot.work.closure?.reviews).toHaveLength(1)
		expect(snapshot.work.closure?.executions).toEqual([])

		const restored = createTalentoAndinoStore('test:talentoandino', storage, {
			requireServerConfirmation: false,
		})
		expect(restored.getSnapshot().state.reportSubmitted).toBe(true)
		expect(restored.getSnapshot().work.closure?.report).toBe(
			'Informe con versión inicial.',
		)
		await expect(
			restored.run({ kind: 'submit_report', text: 'Otro informe.' }),
		).rejects.toThrow(/cerrado/)
	})

	it('auto-registers portal operations and analysis without expectation or interpretation forms', async () => {
		const { instance } = store()
		await instance.run({
			kind: 'run_portal_operation',
			operation: 'upload_direct',
			fixtureId: 'T01',
			reference: null,
			actor: 'candidato-1',
			channel: null,
		})
		expect(instance.getSnapshot().state.executions).toHaveLength(1)
		expect(instance.getSnapshot().state.executions[0]).toMatchObject({
			origin: 'student',
			operation: 'upload_direct',
			fixtureId: 'T01',
			expected: 'unknown',
			interpretation: '',
			cannotInterpret: true,
			revisionId: 'R0',
		})
		await instance.run({
			kind: 'analysis_begin',
			fixtureId: 'T04',
			actor: 'candidato-1',
		})
		await instance.run({ kind: 'analysis_retrieve' })
		await instance.run({ kind: 'analysis_resolve' })
		await instance.run({
			kind: 'analysis_save',
			text: '',
			cannotInterpret: true,
		})
		expect(instance.getSnapshot().state.executions).toHaveLength(2)
		expect(instance.getSnapshot().state.executions[1]).toMatchObject({
			origin: 'analysis',
			operation: 'analysis',
			cannotInterpret: true,
		})
	})

	it('enforces read-only permission in the store', async () => {
		const { instance } = store()
		instance.setWritable(false)
		await expect(
			instance.run({
				kind: 'select_policy',
				field: 'validation',
				value: 'V2',
			}),
		).rejects.toThrow(/solo lectura/)
		instance.updateWork({ diagnosisDraft: 'No debe cambiar.' })
		expect(instance.getSnapshot().work.diagnosisDraft).toBe('')
	})

	it('keeps the legacy snapshot readable without reviews or closure fields', () => {
		const legacyStorage = memory()
		const legacySnapshot = {
			state: {
				noticeRead: true,
				noticeShown: true,
				materialsSeen: [],
				sealedDiagnosis: 'Diagnóstico histórico.',
				amendments: [],
				draft: null,
				savedRevision: null,
				appliedRevision: TA_INITIAL_REVISION,
				revisions: [],
				executions: [],
				testDraft: null,
				analysisDraft: null,
				artifactSubmitted: true,
				reportSubmitted: false,
				technicalFailure: null,
			},
			work: {
				diagnosisDraft: 'Diagnóstico histórico.',
				decision: 'Decisión histórica.',
				interpretation: 'Interpretación histórica.',
				reportDraft: 'Informe pendiente.',
				deliverableDrafts: {
					diagnosis: null,
					decision: null,
					interpretation: null,
					report: null,
				},
				deliverables: {
					diagnosis: null,
					decision: null,
					interpretation: null,
					report: null,
				},
				interventionReady: true,
				continuedWithInitial: false,
				selectedExecutionIds: [],
				declaredOmissions: [],
				classifications: {},
				verification: null,
				delivery: null,
				deliveryHash: null,
				submittedAt: '2026-12-10T12:00:00.000Z',
				reportAt: null,
				closureReceipt: null,
			},
			revision: 3,
			storageError: null,
		} satisfies Record<string, unknown>
		legacyStorage.setItem(
			'legacy:talentoandino',
			JSON.stringify(legacySnapshot),
		)
		const legacy = createTalentoAndinoStore(
			'legacy:talentoandino',
			legacyStorage,
			{ requireServerConfirmation: false },
		)
		const snapshot: TalentoAndinoCaseSnapshot = legacy.getSnapshot()
		expect(snapshot.state.reviews).toEqual([])
		expect(snapshot.work.closure).toBeNull()
		expect(snapshot.state.sealedDiagnosis).toBe('Diagnóstico histórico.')
	})

	it('emits only the initial notice and read confirmation while resolving old families', () => {
		const base = {
			state: createTalentoAndinoCaseState(),
			work: emptyTalentoAndinoCaseWork(),
			revision: 0,
			storageError: null,
		}
		expect(
			talentoAndinoNotificationFacts(base, { attemptId: 'ledger-1' }),
		).toEqual([
			expect.objectContaining({
				id: 'ta:notice',
				title: 'Nuevo mensaje de Reclutamiento',
				text: 'Hay un aviso sobre archivos inesperados. Puedes leerlo en Correo, en el PC de TalentoAndino.',
				pending: true,
			}),
		])
		expect(
			talentoAndinoNotificationFacts(
				{
					...base,
					state: { ...base.state, noticeRead: true },
				},
				{ attemptId: 'ledger-1' },
			),
		).toEqual([
			expect.objectContaining({
				id: 'ta:mail-read',
				title: 'Aviso consultado',
				text: 'Veo que ya consultaste el aviso. Puedes seguir investigando los otros elementos, ayudanos a resolver este incidente.',
				pending: false,
			}),
		])
		expect(TALENTOANDINO_RESOLVED_PREFIXES).toEqual(
			expect.arrayContaining([
				'ta:new-revision:',
				'ta:verification:',
				'ta:resources',
				'ta:delivery-request',
				'ta:report-received',
			]),
		)
	})

	it('keeps the Reclutamiento mail identity and literal copy', () => {
		const mail = TA_MAIL.find((entry) => entry.id === TA_INCIDENT_MAIL_ID)
		expect(mail).toMatchObject({
			sender: 'Lucía Torres · Reclutamiento',
			address: 'reclutamiento@talentoandino.com',
			subject: 'Páginas y archivos que no reconocemos en el portal',
			date: '2026-10-20T13:20:00Z',
			preview:
				'Reclutamiento encontró una página inesperada y archivos que no reconoce.',
		})
		expect(mail?.paragraphs).toEqual([
			'Encontramos una página que no pertenece al portal y archivos que no reconocemos entre los documentos de postulación. El formulario indica que recibe PDF o JPG.',
			'También observamos lentitud. Todavía no sabemos si está relacionada con los archivos.',
			'El portal conserva el inventario y los registros. El código del servicio web de Talento Andino está en Visual Studio Code. Necesitamos que las personas puedan seguir enviando y revisando los documentos de reclutamiento, así que ayudanos lo antes posible a determinar porqué surgió el problema.',
		])
		expect(mail?.attachments.map((entry) => entry.reference)).toEqual([
			'reporte-reclutamiento.txt',
		])
	})
})
