import {
	type CaseTextSelection,
	caseSelectionText,
	createTalentoAndinoCaseState,
	emptyTalentoAndinoCaseWork,
	prepareTalentoAndinoSnapshot,
	TA_FIXTURES_VERSION,
	TA_FLOW_VERSION,
	TA_INITIAL_REVISION,
	TA_LEGACY_INITIAL_REVISION,
	TA_RECEPTION_INITIAL,
	TA_REVIEW_CONDITIONS,
	TA_REVIEW_VERSION,
	TA_VERIFIER_VERSION,
	type TalentoAndinoCaseSnapshot,
	type TaReview,
	type TaRevision,
	taReviewConfigurationSignature,
} from '@cybersim/exercises'
import { describe, expect, it, vi } from 'vitest'
import {
	type CaseSubmissionClient,
	CaseSubmissionError,
	type PendingCaseSubmission,
} from '../src/visual/features/andinapay/state/CaseSubmissionClient'
import { mergeNotificationFacts } from '../src/visual/features/case-notifications/ledger'
import {
	TALENTOANDINO_RESOLVED_PREFIXES,
	talentoAndinoNotificationFacts,
} from '../src/visual/features/case-notifications/talentoAndinoNotifications'

import {
	taAdministracionRef,
	taExecutionRef,
	taFileRef,
	taLogRef,
	taObjectRef,
	taPortalRef,
	taRevisionRef,
	taUploadRef,
} from '../src/visual/features/talentoandino/activity'
import {
	TA_INCIDENT_MAIL_ID,
	TA_MAIL,
} from '../src/visual/features/talentoandino/data/mailbox'
import {
	TA_README_PATH,
	TA_SERVICE_CODE_PATH,
	taResolveEditorTarget,
} from '../src/visual/features/talentoandino/data/project'
import {
	createTalentoAndinoStore,
	currentTalentoAndinoReview,
	talentoAndinoStorageKey,
} from '../src/visual/features/talentoandino/state/caseProgress'
import {
	consumeTaWindowRequest,
	requestTaWindow,
} from '../src/visual/features/talentoandino/windowRequests'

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

		expect(instance.getSnapshot().state.appliedRevision.reception).toBe(
			TA_RECEPTION_INITIAL,
		)
		await instance.run({
			kind: 'select_reception',
			reception: 'content_validation',
		})
		expect(instance.getSnapshot().state.appliedRevision.id).toBe('R0')
		expect(instance.getSnapshot().state.draft?.reception).toBe(
			'content_validation',
		)

		await instance.run({ kind: 'save_revision' })
		expect(instance.getSnapshot().state.savedRevision?.id).toBe('R1')
		expect(instance.getSnapshot().state.savedRevision?.reception).toBe(
			'content_validation',
		)
		expect(instance.getSnapshot().state.appliedRevision.id).toBe('R0')

		await instance.run({ kind: 'apply_revision' })
		const applied = instance.getSnapshot().state.appliedRevision
		expect(applied.id).toBe('R1')
		expect(applied.reception).toBe('content_validation')
		expect(instance.getSnapshot().state.savedRevision).toBeNull()
	})

	it('refuses to apply while a draft is unsaved', async () => {
		const { instance } = store()
		await sealDiagnosis(instance)
		await instance.run({
			kind: 'select_reception',
			reception: 'content_validation',
		})
		await expect(instance.run({ kind: 'apply_revision' })).rejects.toThrow(
			/Hay cambios sin guardar/,
		)
	})

	it('refuses historical policy edits in the reception flow', async () => {
		const { instance } = store()
		await expect(
			instance.run({
				kind: 'select_policy',
				field: 'validation',
				value: 'V2',
			}),
		).rejects.toThrow(/política histórica/)
	})

	it('saves a student test with expectation, observed result and interpretation', async () => {
		const { instance } = store()
		await sealDiagnosis(instance)
		await instance.run({
			kind: 'select_reception',
			reception: 'content_validation',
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
			kind: 'select_reception',
			reception: 'content_validation',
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
			kind: 'select_reception',
			reception: 'content_validation',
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

describe('TalentoAndino document and service store', () => {
	it('isolates and deletes documents as distinct persisted actions and protects read-only attempts', async () => {
		const { instance, storage } = store()
		await instance.run({ kind: 'isolate_document', documentId: 'LG02' })
		expect(instance.getSnapshot().state.documentState.isolated).toEqual([
			'LG02',
		])
		expect(instance.getSnapshot().state.documentEvents[0]).toMatchObject({
			documentId: 'LG02',
			documentName: 'pagina.php',
			action: 'isolate',
		})
		await instance.run({ kind: 'delete_document', documentId: 'LG03' })
		expect(instance.getSnapshot().state.documentState.deleted).toEqual(['LG03'])
		expect(instance.getSnapshot().state.documentEvents[1]).toMatchObject({
			documentId: 'LG03',
			documentName: 'foto.jpg',
			action: 'delete',
		})
		await instance.run({ kind: 'isolate_document', documentId: 'LG02' })
		expect(instance.getSnapshot().state.documentEvents).toHaveLength(2)

		const restored = createTalentoAndinoStore('test:talentoandino', storage, {
			requireServerConfirmation: false,
		})
		expect(restored.getSnapshot().state.documentState.isolated).toEqual([
			'LG02',
		])
		expect(restored.getSnapshot().state.documentState.deleted).toEqual(['LG03'])
		restored.setWritable(false)
		await expect(
			restored.run({ kind: 'delete_document', documentId: 'LG01' }),
		).rejects.toThrow(/solo lectura/)
	})

	it('preserves drafts and loads saved reception changes on restart while portal uses the applied change', async () => {
		const { instance } = store()
		await instance.run({ kind: 'migrate_stored_documents' })
		expect(instance.getSnapshot().state.documentState.migrated).toEqual([])
		await instance.run({
			kind: 'select_reception',
			reception: 'content_validation',
		})
		await instance.run({ kind: 'save_revision' })
		await instance.run({
			kind: 'select_reception',
			reception: 'pending_review',
		})
		expect(instance.getSnapshot().state.draft).not.toBeNull()
		await instance.run({ kind: 'restart_service' })
		expect(instance.getSnapshot().state.appliedRevision.id).toBe('R1')
		expect(instance.getSnapshot().state.appliedRevision.reception).toBe(
			'content_validation',
		)
		expect(instance.getSnapshot().state.savedRevision).toBeNull()
		expect(instance.getSnapshot().state.draft).not.toBeNull()
		expect(instance.getSnapshot().state.serviceStatus).toBe('running')

		await instance.run({ kind: 'stop_service' })
		expect(instance.getSnapshot().state.serviceStatus).toBe('stopped')
		await expect(
			instance.run({
				kind: 'run_portal_operation',
				operation: 'upload_form',
				fixtureId: 'T01',
				reference: null,
				actor: 'candidato-1',
				channel: null,
			}),
		).rejects.toThrow(/temporalmente indisponible/)
	})

	it('keeps a restarted reception change after the server validates earlier uploads', async () => {
		const original: TaRevision = {
			...TA_INITIAL_REVISION,
			reception: 'pending_review',
			label: 'Recepción: Dejar pendiente de revisión',
		}
		const storedAt = '2026-12-18T09:35:00.000Z'
		let remote = {
			revision: 1,
			contentHash: 'sha256:seed',
			receipts: [],
			snapshot: {
				state: {
					...createTalentoAndinoCaseState(),
					appliedRevision: original,
				},
				work: emptyTalentoAndinoCaseWork(),
				revision: 1,
				storageError: null,
			} as TalentoAndinoCaseSnapshot,
		}
		const client = {
			attemptId: 'ledger-talentoandino',
			finalReceipt: null,
			load: async () => remote,
			submit: async (
				request: PendingCaseSubmission<TalentoAndinoCaseSnapshot>,
			) => {
				const revision = remote.revision + 1
				try {
					const { snapshot } = prepareTalentoAndinoSnapshot({
						snapshot: request.snapshot,
						previous: remote.snapshot,
						checkpoint: request.checkpoint,
						serverRevision: revision,
						storedAt,
						flow: TA_FLOW_VERSION,
					})
					remote = { ...remote, snapshot, revision }
					return remote
				} catch (error) {
					throw new CaseSubmissionError(
						400,
						'INVALID_CASE_EVIDENCE',
						String(error),
					)
				}
			},
		} as unknown as CaseSubmissionClient
		const instance = createTalentoAndinoStore('test:talentoandino', memory(), {
			requireServerConfirmation: true,
		})
		await instance.connect(client, 'activity-talentoandino')

		const upload = () =>
			instance.run({
				kind: 'run_portal_operation',
				operation: 'upload_form',
				fixtureId: 'T01',
				reference: null,
				actor: 'candidato-1',
				channel: null,
			})
		await upload()
		await instance.synchronize()
		expect(remote.snapshot.state.executions[0]?.observed.reason).toBe(
			'pending_review',
		)

		await instance.run({
			kind: 'select_reception',
			reception: 'content_validation',
		})
		await instance.run({ kind: 'save_revision' })
		await instance.synchronize()
		expect(remote.snapshot.state.savedRevision?.reception).toBe(
			'content_validation',
		)

		await instance.run({ kind: 'restart_service' })
		await instance.synchronize()
		expect(remote.snapshot.state.savedRevision).toBeNull()
		expect(remote.snapshot.state.appliedRevision.reception).toBe(
			'content_validation',
		)
		expect(instance.getSnapshot().state.savedRevision).toBeNull()

		await upload()
		await instance.synchronize()
		expect(remote.snapshot.state.executions.at(-1)).toMatchObject({
			revisionId: 'R1',
			observed: { admitted: true, originalName: 'cv_ana.pdf' },
		})
	})

	it('invalidates reviews on document actions and evaluates the effective treatment', async () => {
		const { instance } = store()
		await instance.run({
			kind: 'select_reception',
			reception: 'content_validation',
		})
		await instance.run({ kind: 'save_revision' })
		await instance.run({ kind: 'apply_revision' })
		await instance.run({
			kind: 'run_intervention_review',
			at: '2026-12-10T12:00:00.000Z',
			reviewId: 'review-1',
		})
		const before = currentTalentoAndinoReview(instance.getSnapshot())
		expect(
			before?.conditions.find(
				(condition) => condition.conditionId === 'legacy_treatment',
			)?.status,
		).toBe('not_met')

		await instance.run({ kind: 'isolate_document', documentId: 'LG02' })
		expect(currentTalentoAndinoReview(instance.getSnapshot())).toBeNull()
		await instance.run({ kind: 'isolate_document', documentId: 'LG03' })
		await instance.run({
			kind: 'run_intervention_review',
			at: '2026-12-10T12:10:00.000Z',
			reviewId: 'review-2',
		})
		const after = currentTalentoAndinoReview(instance.getSnapshot())
		expect(
			after?.conditions.every((condition) => condition.status === 'met'),
		).toBe(true)
		expect(after?.documentState).toMatchObject({
			isolated: ['LG02', 'LG03'],
			migrated: [],
		})
	})
})

describe('TalentoAndino collaboration flow store', () => {
	it('edits only the reception decision without a sealed diagnosis and preserves saved changes', async () => {
		const { instance } = store()
		expect(instance.getSnapshot().state.sealedDiagnosis).toBeNull()

		await instance.run({
			kind: 'select_reception',
			reception: 'content_validation',
		})
		expect(instance.getSnapshot().state.draft).toMatchObject({
			reception: 'content_validation',
		})

		await instance.run({ kind: 'save_revision' })
		expect(instance.getSnapshot().state.savedRevision?.id).toBe('R1')
		expect(instance.getSnapshot().state.savedRevision?.reception).toBe(
			'content_validation',
		)
		await instance.run({
			kind: 'select_reception',
			reception: 'pending_review',
		})
		expect(instance.getSnapshot().state.draft).toMatchObject({
			reception: 'pending_review',
		})

		await instance.run({ kind: 'save_revision' })
		await instance.run({ kind: 'apply_revision' })
		expect(instance.getSnapshot().state.appliedRevision).toMatchObject({
			id: 'R2',
			reception: 'pending_review',
		})
	})

	it('keeps the initial declared-only reception until content validation is saved and deployed', async () => {
		const { instance } = store()
		await instance.run({
			kind: 'run_portal_operation',
			operation: 'upload_form',
			fixtureId: 'T04',
			reference: null,
			actor: 'candidato-1',
			channel: null,
		})
		const initialUpload = instance.getSnapshot().state.executions.at(-1)
		expect(initialUpload?.revisionId).toBe('R0')
		expect(initialUpload?.observed).toMatchObject({
			admitted: true,
			rejected: false,
			objectReference: expect.stringMatching(/^TA-\d{4}\.pdf$/),
		})

		await instance.run({
			kind: 'select_reception',
			reception: 'content_validation',
		})
		await instance.run({ kind: 'save_revision' })
		expect(instance.getSnapshot().state.savedRevision?.id).toBe('R1')
		expect(instance.getSnapshot().state.appliedRevision.id).toBe('R0')
		await instance.run({
			kind: 'run_portal_operation',
			operation: 'upload_form',
			fixtureId: 'T04',
			reference: null,
			actor: 'candidato-1',
			channel: null,
		})
		const beforeDeploy = instance.getSnapshot().state.executions.at(-1)
		expect(beforeDeploy?.revisionId).toBe('R0')
		expect(beforeDeploy?.observed.admitted).toBe(true)

		await instance.run({ kind: 'restart_service' })
		expect(instance.getSnapshot().state.appliedRevision.id).toBe('R1')
		await instance.run({
			kind: 'run_portal_operation',
			operation: 'upload_form',
			fixtureId: 'T04',
			reference: null,
			actor: 'candidato-1',
			channel: null,
		})
		const afterDeploy = instance.getSnapshot().state.executions.at(-1)
		expect(afterDeploy?.revisionId).toBe('R1')
		expect(afterDeploy?.observed).toMatchObject({
			admitted: false,
			rejected: true,
			reason: 'rejected_content',
		})
		expect(instance.getSnapshot().state.executions).toHaveLength(3)
	})

	it('discards only a draft and blocks frozen historical work', async () => {
		const { instance } = store()
		await instance.run({
			kind: 'select_reception',
			reception: 'content_validation',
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
			kind: 'select_reception',
			reception: 'content_validation',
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
			observed: {
				admitted: true,
				rejected: false,
				reason: null,
				technicalError: false,
			},
		})
	})

	it('enforces read-only permission in the store', async () => {
		const { instance } = store()
		instance.setWritable(false)
		await expect(
			instance.run({
				kind: 'select_reception',
				reception: 'content_validation',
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
				appliedRevision: TA_LEGACY_INITIAL_REVISION,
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

	it('emits only the exact notice while unread and then the mail confirmation', () => {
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
				tone: 'pending',
				title: 'Nuevo mensaje de Reclutamiento',
				text: 'Reclutamiento dejó un aviso sobre archivos inesperados. Puedes leerlo en Correo, en el PC de TalentoAndino.',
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
				tone: 'confirmed',
				title: 'Aviso consultado',
				text: 'Ya abriste el mensaje de Reclutamiento. En Administración TalentoAndino puedes consultar los archivos y los registros.',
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
		const facts = talentoAndinoNotificationFacts(base, {
			attemptId: 'ledger-1',
		})
		expect(JSON.stringify(facts)).not.toMatch(
			/Configuración inicial|Versión inicial|Revisión inicial|Versión en uso|Siguiente/,
		)
	})

	it('emits the case tools notice after the first incident preview without revealing content', () => {
		const state = {
			...createTalentoAndinoCaseState(),
			noticeRead: true,
			materialsSeen: ['legacy:LG02'],
		}
		const facts = talentoAndinoNotificationFacts(
			{
				state,
				work: emptyTalentoAndinoCaseWork(),
				revision: 1,
				storageError: null,
			},
			{ attemptId: 'ledger-1' },
		)
		const tools = facts.find((fact) => fact.id === 'ta:case-tools')
		expect(tools).toEqual(
			expect.objectContaining({
				tone: 'pending',
				title: 'Herramientas del caso',
				text: 'Ya puedes comparar lo que viste en Archivos con lo que aparece en Registros. Si necesitas revisar cómo se reciben los documentos, el código del servicio está en Visual Studio Code.',
			}),
		)
		expect(tools?.text).not.toMatch(/Opción 2|cv\.php|anexo\.pdf|Debes/)

		const afterSaving = {
			...state,
			draft: null,
			savedRevision: {
				id: 'R1',
				number: 1,
				reception: 'content_validation' as const,
				label: 'Recepción: Comprobar contenido antes de admitir',
				savedAt: '2026-12-18T07:00:00Z',
				appliedAt: null,
			},
		}
		const lateFacts = talentoAndinoNotificationFacts(
			{
				state: afterSaving,
				work: emptyTalentoAndinoCaseWork(),
				revision: 2,
				storageError: null,
			},
			{ attemptId: 'ledger-1' },
		)
		expect(lateFacts.some((fact) => fact.id === 'ta:case-tools')).toBe(false)
	})

	it('emits saved and applied change confirmations with exact timing and no false green', () => {
		const savedRevision = {
			id: 'R1',
			number: 1,
			reception: 'content_validation' as const,
			label: 'Recepción: Comprobar contenido antes de admitir',
			savedAt: '2026-12-18T07:00:00Z',
			appliedAt: null,
		}
		const baseState = {
			...createTalentoAndinoCaseState(),
			noticeRead: true,
			revisions: [savedRevision],
		}
		const savedFacts = talentoAndinoNotificationFacts(
			{
				state: { ...baseState, savedRevision },
				work: emptyTalentoAndinoCaseWork(),
				revision: 2,
				storageError: null,
			},
			{ attemptId: 'ledger-1' },
		)
		expect(savedFacts.find((fact) => fact.id === 'ta:saved-change')).toEqual(
			expect.objectContaining({
				tone: 'pending',
				title: 'Cambios guardados',
				text: 'Tu cambio está guardado. En Despliegue puedes revisar el estado del servicio y poner los cambios en uso.',
				pending: true,
			}),
		)
		expect(savedFacts.some((fact) => fact.id === 'ta:applied-change')).toBe(
			false,
		)

		const appliedRevision = {
			...savedRevision,
			appliedAt: '2026-12-18T07:05:00Z',
		}
		const appliedFacts = talentoAndinoNotificationFacts(
			{
				state: {
					...baseState,
					revisions: [appliedRevision],
					appliedRevision,
					savedRevision: null,
				},
				work: emptyTalentoAndinoCaseWork(),
				revision: 3,
				storageError: null,
			},
			{ attemptId: 'ledger-1' },
		)
		expect(
			appliedFacts.find((fact) => fact.id === 'ta:applied-change'),
		).toEqual(
			expect.objectContaining({
				tone: 'confirmed',
				title: 'Cambios en uso',
				text: 'El servicio ya usa tus cambios. Puedes enviar un documento de ejemplo en el Portal y revisar qué ocurrió en Comprobación.',
				occurredAt: '2026-12-18T07:05:00Z',
				pending: false,
			}),
		)
		expect(appliedFacts.some((fact) => fact.id === 'ta:saved-change')).toBe(
			false,
		)
	})

	it('announces only valid current post-change checks and keeps technical failures out', () => {
		const appliedRevision = {
			id: 'R1',
			number: 1,
			reception: 'content_validation' as const,
			label: 'Recepción: Comprobar contenido antes de admitir',
			savedAt: '2026-12-18T07:00:00Z',
			appliedAt: '2026-12-18T07:05:00Z',
		}
		const state = {
			...createTalentoAndinoCaseState(),
			noticeRead: true,
			appliedRevision,
			revisions: [appliedRevision],
		}
		const review: TaReview = {
			reviewId: 'review-1',
			at: '2026-12-18T07:10:00Z',
			verifierVersion: TA_REVIEW_VERSION,
			dataVersion: TA_FIXTURES_VERSION,
			appliedRevisionId: 'R1',
			appliedRevisionNumber: 1,
			savedRevisionId: null,
			configurationSignature: taReviewConfigurationSignature(
				appliedRevision,
				null,
			),
			documentState: { isolated: [], deleted: [], migrated: [] },
			conditions: TA_REVIEW_CONDITIONS.map((definition) => ({
				conditionId: definition.id,
				status: 'met' as const,
				summary: 'Resumen.',
			})),
			incidents: [],
			revision: 1,
		}
		const factsFor = (reviews: readonly TaReview[]) =>
			talentoAndinoNotificationFacts(
				{
					state: { ...state, reviews: [...reviews] },
					work: emptyTalentoAndinoCaseWork(),
					revision: 3,
					storageError: null,
				},
				{ attemptId: 'ledger-1' },
			)
		expect(
			factsFor([review]).find(
				(fact) => fact.id === 'ta:review-result:review-1',
			),
		).toEqual(
			expect.objectContaining({
				tone: 'pending',
				title: 'Resultado disponible',
				text: 'Ya puedes consultar el resultado en Comprobación. Los documentos que estaban guardados durante el incidente se pueden revisar desde Administración TalentoAndino.',
				occurredAt: '2026-12-18T07:10:00Z',
			}),
		)
		const failed: TaReview = {
			...review,
			incidents: [
				{
					conditionId: 'valid_documents',
					source: 'client',
					detail: 'Fallo del simulador.',
				},
			],
		}
		expect(
			factsFor([failed]).some((fact) =>
				fact.id.startsWith('ta:review-result:'),
			),
		).toBe(false)
		const beforeChange: TaReview = {
			...review,
			appliedRevisionId: 'R0',
			appliedRevisionNumber: 0,
		}
		expect(
			factsFor([beforeChange]).some((fact) =>
				fact.id.startsWith('ta:review-result:'),
			),
		).toBe(false)
	})

	it('announces retired files only after confirmed deletions and preserves isolation as containment', () => {
		const base = {
			...createTalentoAndinoCaseState(),
			noticeRead: true,
		}
		const factsWith = (stateOverrides: Partial<typeof base>) =>
			talentoAndinoNotificationFacts(
				{
					state: { ...base, ...stateOverrides },
					work: emptyTalentoAndinoCaseWork(),
					revision: 2,
					storageError: null,
				},
				{ attemptId: 'ledger-1' },
			)
		expect(
			factsWith({
				documentState: {
					isolated: ['LG02', 'LG03'],
					deleted: [],
					migrated: [],
				},
			}).some((fact) => fact.id === 'ta:files-retired'),
		).toBe(false)
		expect(
			factsWith({
				documentState: { isolated: ['LG02'], deleted: ['LG03'], migrated: [] },
			}).some((fact) => fact.id === 'ta:files-retired'),
		).toBe(false)
		const retired = factsWith({
			documentState: { isolated: [], deleted: ['LG02', 'LG03'], migrated: [] },
			documentEvents: [
				{
					id: 'TA-DOC-1',
					documentId: 'LG02',
					documentName: 'pagina.php',
					action: 'delete',
					at: '2026-12-18T07:20:00Z',
				},
				{
					id: 'TA-DOC-2',
					documentId: 'LG03',
					documentName: 'foto.jpg',
					action: 'delete',
					at: '2026-12-18T07:21:00Z',
				},
			],
		}).find((fact) => fact.id === 'ta:files-retired')
		expect(retired).toEqual(
			expect.objectContaining({
				tone: 'confirmed',
				title: 'Archivos retirados',
				text: 'Las eliminaciones quedaron registradas en Administración TalentoAndino. Puedes dejar constancia de lo que comprobaste y de lo que quedó pendiente en Entrega.',
				occurredAt: '2026-12-18T07:21:00Z',
			}),
		)
	})

	it('confirms delivery only with the real server receipt and deduplicates reloads by receipt and fact', () => {
		const receipt = {
			operationId: 'op-report',
			checkpoint: 'report' as const,
			revision: 3,
			contentHash: 'sha256:x',
			requestHash: 'sha256:y',
			storedAt: '2026-12-18T08:00:00Z',
		}
		const state = {
			...createTalentoAndinoCaseState(),
			noticeRead: true,
			reportSubmitted: true,
		}
		const withPersistence = (
			finalReceipt: { id: string; contentHash: string } | null,
		) => ({
			state,
			work: emptyTalentoAndinoCaseWork(),
			revision: 4,
			storageError: null,
			persistence: {
				activityAttemptId: 'activity-1',
				attemptId: 'ledger-1',
				serverRevision: 3,
				contentHash: 'sha256:x',
				status: 'synchronized',
				message: null,
				receipts: [receipt],
				pendingCheckpoint: null,
				finalReceipt,
			},
		})
		expect(
			talentoAndinoNotificationFacts(withPersistence(null), {
				attemptId: 'ledger-1',
			}).some((fact) => fact.id.startsWith('ta:delivery-received:')),
		).toBe(false)
		const receiptFact = talentoAndinoNotificationFacts(
			withPersistence({ id: 'delivery-1', contentHash: 'sha256:x' }),
			{ attemptId: 'ledger-1' },
		).find((fact) => fact.id === 'ta:delivery-received:delivery-1')
		expect(receiptFact).toEqual(
			expect.objectContaining({
				tone: 'confirmed',
				title: 'Entrega recibida',
				text: 'Tu trabajo quedó guardado. La valoración queda pendiente del docente.',
				occurredAt: '2026-12-18T08:00:00Z',
			}),
		)

		const facts = talentoAndinoNotificationFacts(
			withPersistence({ id: 'delivery-1', contentHash: 'sha256:x' }),
			{ attemptId: 'ledger-1' },
		)
		const first = mergeNotificationFacts([], facts, {
			now: '2026-12-18T08:05:00Z',
			seedAllSeen: true,
			resolvePrefixes: TALENTOANDINO_RESOLVED_PREFIXES,
		})
		expect(
			first.records.filter((record) =>
				record.id.startsWith('ta:delivery-received:'),
			),
		).toHaveLength(1)
		const reload = mergeNotificationFacts(first.records, facts, {
			now: '2026-12-18T08:10:00Z',
			seedAllSeen: true,
			resolvePrefixes: TALENTOANDINO_RESOLVED_PREFIXES,
		})
		expect(reload.changed).toBe(false)
		expect(
			reload.records.filter((record) =>
				record.id.startsWith('ta:delivery-received:'),
			),
		).toHaveLength(1)
	})

	it('does not discard new notice identifiers when resolving historical families', () => {
		const savedRevision = {
			id: 'R1',
			number: 1,
			reception: 'content_validation' as const,
			label: 'Recepción: Comprobar contenido antes de admitir',
			savedAt: '2026-12-18T07:00:00Z',
			appliedAt: null,
		}
		const state = {
			...createTalentoAndinoCaseState(),
			noticeRead: true,
			savedRevision,
			revisions: [savedRevision],
		}
		const facts = talentoAndinoNotificationFacts(
			{
				state,
				work: emptyTalentoAndinoCaseWork(),
				revision: 2,
				storageError: null,
			},
			{ attemptId: 'ledger-1' },
		)
		const previous = [
			{
				id: 'ta:revision-saved:old',
				order: 10,
				tone: 'pending' as const,
				title: 'Aviso anterior',
				text: 'Aviso de una versión previa.',
				occurredAt: null,
				revision: null,
				pending: true,
				status: 'pending' as const,
				recordedAt: '2026-12-18T06:00:00Z',
				seenAt: null,
				attendedAt: null,
			},
		]
		const merged = mergeNotificationFacts(previous, facts, {
			now: '2026-12-18T07:05:00Z',
			seedAllSeen: true,
			resolvePrefixes: TALENTOANDINO_RESOLVED_PREFIXES,
		})
		const saved = merged.records.find(
			(record) => record.id === 'ta:saved-change',
		)
		expect(saved).toBeTruthy()
		expect(saved?.title).toBe('Cambios guardados')
		const old = merged.records.find(
			(record) => record.id === 'ta:revision-saved:old',
		)
		expect(old?.status).toBe('attended')
	})

	it('keeps the Reclutamiento mail identity and literal copy', () => {
		const mail = TA_MAIL.find((entry) => entry.id === TA_INCIDENT_MAIL_ID)
		expect(mail).toMatchObject({
			sender: 'Lucía Torres · Reclutamiento',
			address: 'reclutamiento@talentoandino.com',
			subject: 'Documentos de postulación que requieren revisión',
			date: '2026-10-20T13:20:00Z',
			preview:
				'Encontramos documentos de postulación cuyo contenido no coincide con el formato anunciado.',
		})
		expect(mail?.paragraphs).toEqual([
			'Encontramos documentos de postulación cuyo contenido no coincide con el formato anunciado. Por ahora, los nuevos envíos quedan pendientes de revisión. Necesitamos entender cómo llegaron esos archivos y volver a procesar las postulaciones válidas con seguridad.',
		])
		expect(mail?.attachments.map((entry) => entry.reference)).toEqual([
			'reporte-reclutamiento.txt',
		])
		expect(JSON.stringify(mail)).not.toMatch(
			/Configuración inicial|Versión inicial|Revisión inicial|Versión en uso/,
		)
	})

	it('routes valid and legacy internal views to Administración, Registros or Despliegue', () => {
		for (const view of ['files', 'records'] as const) {
			requestTaWindow({ window: 'talentoandinoAdministracion', view })
			expect(consumeTaWindowRequest()).toEqual({
				window: 'talentoandinoAdministracion',
				view,
			})
			requestTaWindow({
				window: 'talentoandinoPortal',
				view,
			} as never)
			expect(consumeTaWindowRequest()).toEqual({
				window: 'talentoandinoAdministracion',
				view,
			})
		}
		requestTaWindow({
			window: 'talentoandinoPortal',
			view: 'service',
		} as never)
		expect(consumeTaWindowRequest()).toEqual({
			window: 'talentoandinoDespliegue',
		})
		requestTaWindow({
			window: 'talentoandinoAdministracion',
			view: 'service',
		} as never)
		expect(consumeTaWindowRequest()).toEqual({
			window: 'talentoandinoDespliegue',
		})
		requestTaWindow({
			window: 'talentoandinoPortal',
			view: 'checks',
		} as never)
		expect(consumeTaWindowRequest()).toEqual({
			window: 'talentoandinoAdministracion',
			view: 'records',
		})
		requestTaWindow({ window: 'talentoandinoPortal' })
		expect(consumeTaWindowRequest()).toEqual({
			window: 'talentoandinoPortal',
		})
		requestTaWindow({
			window: 'talentoandinoPortal',
			view: 'applications',
		})
		expect(consumeTaWindowRequest()).toEqual({
			window: 'talentoandinoPortal',
			view: 'applications',
		})
	})

	it('keeps a distinct Administración tool reference while preserving existing resource ids', () => {
		const scenario = {
			id: 103,
			slug: 'talentoandino-cargas-seguras',
			revision: 1,
			contentHash: 'hash',
		} as never
		const portal = taPortalRef(scenario)
		const administration = taAdministracionRef(scenario)
		expect(portal.resourceId).toBe('talentoandino:tool:portal')
		expect(administration.resourceId).toBe('talentoandino:tool:administracion')
		expect(administration.resourceId).not.toBe(portal.resourceId)
		expect(taObjectRef(scenario, 'LG01', 'R1', 'LG01').resourceId).toBe(
			'talentoandino:object:LG01',
		)
		expect(taUploadRef(scenario, 'TA-TEST-1', 'upload').resourceId).toBe(
			'talentoandino:upload:TA-TEST-1',
		)
		expect(taLogRef(scenario, 'TA-LOG-R101-A', 'R101').resourceId).toBe(
			'talentoandino:log:TA-LOG-R101-A',
		)
		expect(taExecutionRef(scenario, 'TA-TEST-1', 'test').resourceId).toBe(
			'talentoandino:test:TA-TEST-1',
		)
		expect(taRevisionRef(scenario, 'R1', 'R1').resourceId).toBe(
			'talentoandino:revision:R1',
		)
	})

	it('maps historical editor references to the current evidence location', () => {
		expect(taResolveEditorTarget('requisitos/lanzamiento.md')).toEqual({
			path: TA_README_PATH,
		})
		expect(taResolveEditorTarget('requisitos/servicio.md')).toEqual({
			path: 'documentacion/servicio.md',
		})
		expect(taResolveEditorTarget('servicio/recepcion.policy')).toEqual({
			path: TA_SERVICE_CODE_PATH,
			section: 'reception',
		})
		expect(taResolveEditorTarget('servicio/almacenamiento.policy')).toEqual({
			path: TA_SERVICE_CODE_PATH,
			section: 'storage',
		})
		expect(taResolveEditorTarget('servicio/entrega.policy')).toEqual({
			path: TA_SERVICE_CODE_PATH,
			section: 'delivery',
		})
		const scenario = {
			id: 103,
			slug: 'talentoandino-cargas-seguras',
			revision: 1,
			contentHash: 'hash',
		} as never
		const ref = taFileRef(
			scenario,
			'servicio/recepcion.policy',
			'R1',
			'recepcion.policy',
		)
		expect(ref.resourceId).toBe('talentoandino:file:servicio/recepcion.policy')
		expect(ref.locator).toEqual({
			filePath: TA_SERVICE_CODE_PATH,
			section: 'reception',
		})
	})
})

describe('TalentoAndino complete intervention route', () => {
	it('keeps the report and its two notes editable when a note cannot be confirmed', async () => {
		const remote = {
			revision: 1,
			contentHash: 'sha256:seed',
			receipts: [],
			checkpoints: [],
			snapshot: {
				state: createTalentoAndinoCaseState(),
				work: emptyTalentoAndinoCaseWork(),
				revision: 1,
				storageError: null,
			},
		}
		const submit = vi.fn(
			async (request: PendingCaseSubmission<TalentoAndinoCaseSnapshot>) => {
				const snapshot = prepareTalentoAndinoSnapshot({
					snapshot: request.snapshot,
					previous: remote.snapshot,
					checkpoint: request.checkpoint,
					serverRevision: 2,
					storedAt: '2026-12-18T09:35:00.000Z',
					flow: TA_FLOW_VERSION,
				}).snapshot
				const receipt = {
					checkpoint: request.checkpoint,
					operationId: request.operationId,
				}
				return { ...remote, revision: 2, snapshot, receipts: [receipt] }
			},
		)
		submit.mockRejectedValueOnce(
			new CaseSubmissionError(
				409,
				'DELIVERABLE_NOTE_REVISION_NOT_FOUND',
				'Una de las revisiones seleccionadas ya no existe.',
			),
		)
		const client = {
			attemptId: 'ledger-talentoandino',
			finalReceipt: null,
			load: async () => remote,
			submit,
		} as unknown as CaseSubmissionClient
		const instance = createTalentoAndinoStore('test:talentoandino', memory(), {
			requireServerConfirmation: true,
		})
		await instance.connect(client, 'activity-talentoandino')
		const selection: CaseTextSelection = {
			additionalText: 'Informe final.',
			omitNotes: false,
			notes: ['vscode', 'portal'].map((noteId) => ({
				noteId,
				revision: 1,
				noteType: 'observation',
				text: 'hola',
				resourceRefs: [],
			})),
		}
		const reportDraft = caseSelectionText(selection)
		instance.updateWork({
			reportDraft,
			deliverableDrafts: {
				...remote.snapshot.work.deliverableDrafts,
				report: selection,
			},
		})

		await expect(
			instance.run({ kind: 'submit_report', text: reportDraft }),
		).rejects.toMatchObject({
			code: 'DELIVERABLE_NOTE_REVISION_NOT_FOUND',
		})
		expect(submit).toHaveBeenCalledTimes(1)
		const draft = instance.getSnapshot()
		expect(draft.state.reportSubmitted).toBe(false)
		expect(draft.work.reportDraft).toBe(reportDraft)
		expect(draft.work.deliverableDrafts.report).toEqual(selection)

		await instance.run({ kind: 'submit_report', text: reportDraft })
		expect(instance.getSnapshot().work.closure?.deliverables.report).toEqual(
			selection,
		)
		expect(
			instance.getSnapshot().persistence?.receipts.at(-1)?.checkpoint,
		).toBe('report')
		expect(submit).toHaveBeenCalledTimes(2)
	})

	it('completes edit, save, restart, valid and invalid portal uploads, check, deletion and delivery', async () => {
		const { instance } = store()
		instance.markNotice()
		instance.updateWork({
			diagnosisDraft:
				'La recepción solo comprobaba el formato declarado y el tamaño.',
			decision: 'Comprobar el contenido antes de admitir documentos.',
		})
		await instance.run({
			kind: 'select_reception',
			reception: 'content_validation',
		})
		await instance.run({ kind: 'save_revision' })
		expect(instance.getSnapshot().state.savedRevision?.reception).toBe(
			'content_validation',
		)
		expect(instance.getSnapshot().state.appliedRevision.id).toBe('R0')

		await instance.run({ kind: 'restart_service' })
		expect(instance.getSnapshot().state.appliedRevision).toMatchObject({
			id: 'R1',
			reception: 'content_validation',
		})
		expect(instance.getSnapshot().state.savedRevision).toBeNull()

		await instance.run({
			kind: 'run_portal_operation',
			operation: 'upload_form',
			fixtureId: 'T01',
			reference: null,
			actor: 'candidato-1',
			channel: null,
		})
		const validUpload = instance.getSnapshot().state.executions.at(-1)
		expect(validUpload).toMatchObject({
			revisionId: 'R1',
			observed: { admitted: true, rejected: false },
		})
		await instance.run({
			kind: 'run_portal_operation',
			operation: 'upload_form',
			fixtureId: 'T04',
			reference: null,
			actor: 'candidato-1',
			channel: null,
		})
		expect(
			instance.getSnapshot().state.executions.at(-1)?.observed,
		).toMatchObject({
			admitted: false,
			rejected: true,
			reason: 'rejected_content',
		})

		await instance.run({
			kind: 'run_intervention_review',
			at: '2026-12-18T07:30:00.000Z',
			reviewId: 'review-1',
		})
		let review = currentTalentoAndinoReview(instance.getSnapshot())
		expect(review?.incidents).toEqual([])
		expect(
			review?.conditions.find(
				(condition) => condition.conditionId === 'valid_documents',
			)?.status,
		).toBe('met')
		expect(
			review?.conditions.find(
				(condition) => condition.conditionId === 'rejects_invalid',
			)?.status,
		).toBe('met')

		await instance.run({ kind: 'delete_document', documentId: 'LG02' })
		await instance.run({ kind: 'delete_document', documentId: 'LG03' })
		expect(currentTalentoAndinoReview(instance.getSnapshot())).toBeNull()
		expect(instance.getSnapshot().state.documentState.deleted).toEqual([
			'LG02',
			'LG03',
		])
		expect(instance.getSnapshot().state.documentState.deleted).not.toContain(
			'LG01',
		)
		await instance.run({
			kind: 'run_intervention_review',
			at: '2026-12-18T07:31:00.000Z',
			reviewId: 'review-2',
		})
		review = currentTalentoAndinoReview(instance.getSnapshot())
		expect(review?.incidents).toEqual([])
		expect(
			review?.conditions.every((condition) => condition.status === 'met'),
		).toBe(true)

		await instance.run({
			kind: 'submit_report',
			text: 'Informe con las reglas aplicadas, el envío válido y los archivos retirados.',
		})
		const closed = instance.getSnapshot()
		expect(closed.state.reportSubmitted).toBe(true)
		expect(closed.work.closure?.appliedRevision.reception).toBe(
			'content_validation',
		)
		expect(closed.work.closure?.diagnosis).toContain('formato declarado')
		expect(closed.work.closure?.decision).toContain('contenido')
		expect(closed.work.closure?.reviews.at(-1)?.reviewId).toBe('review-2')
		expect(closed.work.closure?.executions).toHaveLength(2)
		await expect(
			instance.run({ kind: 'select_reception', reception: 'pending_review' }),
		).rejects.toThrow(/cerrado/)
	})

	it('withdraws incident files before deployment and presents a partial intervention', async () => {
		const { instance } = store()
		instance.markNotice()
		await instance.run({ kind: 'delete_document', documentId: 'LG02' })
		await instance.run({ kind: 'delete_document', documentId: 'LG03' })
		instance.updateWork({
			diagnosisDraft: 'Retiré los archivos sospechosos antes de desplegar.',
			decision:
				'Contengo el incidente mientras preparo el cambio de recepción.',
		})
		await instance.run({
			kind: 'submit_report',
			text: 'Intervención parcial: archivos retirados, cambio de recepción pendiente.',
		})
		const snapshot = instance.getSnapshot()
		expect(snapshot.state.reportSubmitted).toBe(true)
		expect(snapshot.state.appliedRevision.id).toBe('R0')
		expect(snapshot.state.savedRevision).toBeNull()
		expect(snapshot.state.documentState.deleted).toEqual(['LG02', 'LG03'])
		expect(snapshot.work.closure?.appliedRevision.id).toBe('R0')
		expect(snapshot.work.closure?.report).toContain('Intervención parcial')
	})
})
