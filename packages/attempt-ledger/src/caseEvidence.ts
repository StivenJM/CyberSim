import {
	type AttemptRecord,
	type CaseEvidenceReceipt,
	computeAttemptContentHash,
	isCaseObject,
} from '@cybersim/scenario-contract'
import type { SaveCaseEvidenceCommand } from './commands.js'

type Plan =
	| {
			readonly ok: true
			readonly patch: Partial<AttemptRecord>
			readonly revisionAfter: number
	  }
	| {
			readonly ok: false
			readonly code: 'invalid-state' | 'revision-conflict'
			readonly errors: readonly string[]
	  }

export function planCaseEvidence(
	record: AttemptRecord,
	command: SaveCaseEvidenceCommand,
	now: string,
): Plan {
	const fail = (
		detail: string,
		code: 'invalid-state' | 'revision-conflict' = 'invalid-state',
	): Plan => ({ ok: false, code, errors: [detail] })
	const previous = record.caseEvidence
	const revision = previous?.revision ?? 0
	if (command.expectedCaseRevision !== revision)
		return fail(
			'Existe otra revisión del expediente en el servidor.',
			'revision-conflict',
		)
	if (previous?.checkpoints.some((entry) => entry.checkpoint === 'report'))
		return fail('El expediente final está cerrado.')
	const kinds = previous?.checkpoints.map((entry) => entry.checkpoint) ?? []
	const newAndinaPay =
		record.caseId === 'cwe-321-andinapay' &&
		['andinapay-fixtures-2', 'andinapay-fixtures-3'].includes(
			record.versions.fixtures,
		)
	const directClosureFlows: Readonly<Record<string, readonly string[]>> = {
		'cwe-89-bibliotecaviva': ['bibliotecaviva-flow-2'],
		'cwe-434-talentoandino': ['talentoandino-flow-2', 'talentoandino-flow-3'],
		'cwe-306-andeanlogix': ['andeanlogix-flow-2', 'andeanlogix-flow-3'],
		'cwe-502-nubeandina': ['nubeandina-flow-2', 'nubeandina-flow-3'],
	}
	const directClosureFlow = directClosureFlows[record.caseId] ?? []
	const newDirectClosureFlow =
		directClosureFlow.length > 0 &&
		((record.versions.flow !== undefined &&
			directClosureFlow.includes(record.versions.flow)) ||
			(record.versions.flow === undefined &&
				command.checkpoint === 'report' &&
				!kinds.includes('technical') &&
				!record.delivery))
	if (command.checkpoint !== 'draft') {
		if (newAndinaPay) {
			const allowed = kinds.includes('report')
				? []
				: kinds.length === 0
					? ['diagnosis', 'technical', 'report']
					: kinds.length === 1
						? kinds[0] === 'diagnosis'
							? ['technical', 'report']
							: kinds[0] === 'technical'
								? ['diagnosis', 'report']
								: []
						: kinds.length === 2 && !kinds.includes('report')
							? ['report']
							: []
			if (!(allowed as readonly string[]).includes(command.checkpoint))
				return fail('El producto no corresponde a la siguiente entrega.')
		} else if (newDirectClosureFlow) {
			if (command.checkpoint !== 'report')
				return fail('El producto no corresponde a la siguiente entrega.')
		} else if (
			command.checkpoint !== ['diagnosis', 'technical', 'report'][kinds.length]
		)
			return fail('El producto no corresponde a la siguiente entrega.')
	}
	if (
		record.delivery &&
		!kinds.includes('technical') &&
		!newAndinaPay &&
		!newDirectClosureFlow
	)
		return fail('La entrega anterior debe conservarse; no puede reemplazarse.')
	const snapshot = command.snapshot
	if (
		!isCaseObject(snapshot) ||
		!isCaseObject(snapshot.state) ||
		!isCaseObject(snapshot.work)
	)
		return fail('El expediente completo es obligatorio.')
	const state = snapshot.state
	const work = snapshot.work
	const contentHash = computeAttemptContentHash(snapshot)
	const receipt: CaseEvidenceReceipt = {
		operationId: command.operationId,
		checkpoint: command.checkpoint,
		revision: revision + 1,
		contentHash,
		requestHash: command.requestHash,
		storedAt: now,
	}
	const patch: Partial<AttemptRecord> = {
		caseEvidence: {
			schemaVersion: 1,
			revision: revision + 1,
			snapshot,
			contentHash,
			storedAt: now,
			receipts: [...(previous?.receipts ?? []), receipt],
			checkpoints:
				command.checkpoint === 'draft'
					? (previous?.checkpoints ?? [])
					: [...(previous?.checkpoints ?? []), { ...receipt, snapshot }],
		},
	}
	let revisionAfter = record.revisions.at(-1)?.revision ?? 0
	if (command.checkpoint === 'diagnosis') {
		const deliverables = isCaseObject(work.deliverables)
			? work.deliverables
			: null
		const selection =
			deliverables && isCaseObject(deliverables.diagnosis)
				? deliverables.diagnosis
				: null
		const explicitlyWithoutNotes =
			selection?.omitNotes === true &&
			Array.isArray(selection.notes) &&
			selection.notes.length === 0
		if (
			typeof state.sealedDiagnosis !== 'string' ||
			(!state.sealedDiagnosis.trim() && !explicitlyWithoutNotes)
		)
			return fail('Falta la presentación del diagnóstico.')
		if (record.diagnosis && record.diagnosis.claim !== state.sealedDiagnosis)
			return fail('El diagnóstico inicial ya está sellado.')
		const diagnosisEvidence = Array.isArray(work.diagnosisEvidence)
			? work.diagnosisEvidence.filter(
					(entry): entry is string => typeof entry === 'string',
				)
			: []
		const frontierId =
			record.caseId === 'cwe-321-andinapay' ? 'AP-F1' : `${record.caseId}-F1`
		Object.assign(patch, {
			diagnosis: record.diagnosis ?? {
				frontierId,
				claim: state.sealedDiagnosis,
				citedArtifactIds: diagnosisEvidence,
				sealedAt: now,
				sealedBeforeMenu: true,
				...(explicitlyWithoutNotes ? { withoutNotes: true } : {}),
			},
		})
	}
	if (command.checkpoint === 'technical') {
		if (newAndinaPay) {
			// Preparation checkpoint: persists a preview without freezing the
			// configuration, observations or explanation.
		} else {
			if (
				!record.diagnosis ||
				!command.teacherBattery?.tests.length ||
				command.teacherBattery.tests.some((test) => test.source !== 'teacher')
			)
				return fail(
					'Se requiere diagnóstico y batería independiente del servidor.',
				)
			revisionAfter += 1
			Object.assign(patch, {
				status: record.status === 'practice' ? 'practice' : 'delivered',
				revisions: [
					...record.revisions,
					{ revision: revisionAfter, savedAt: now, diffHash: contentHash },
				],
				tests: [
					...record.tests,
					...(command.studentTests ?? []).map((test) => ({
						...test,
						source: 'student',
						expectedRevision: revisionAfter,
					})),
					...command.teacherBattery.tests.map((test) => ({
						...test,
						source: 'teacher',
						expectedRevision: revisionAfter,
					})),
				],
				delivery: {
					deliveredAt: now,
					revision: revisionAfter,
					evidenceHash: contentHash,
					teacherBatteryId: command.teacherBattery.batteryId,
				},
			})
		}
	}
	if (command.checkpoint === 'report') {
		if (newDirectClosureFlow) {
			const reportText =
				isCaseObject(work) && typeof work.reportDraft === 'string'
					? work.reportDraft.trim()
					: ''
			if (
				!command.teacherBattery?.tests.length ||
				command.teacherBattery.tests.some((test) => test.source !== 'teacher')
			)
				return fail('Se requiere la batería independiente del servidor.')
			if (!reportText) return fail('Se requiere el informe final del trabajo.')
			revisionAfter += 1
			Object.assign(patch, {
				status: record.status === 'practice' ? 'practice' : 'delivered',
				revisions: [
					...record.revisions,
					{ revision: revisionAfter, savedAt: now, diffHash: contentHash },
				],
				tests: [
					...record.tests,
					...(command.studentTests ?? []).map((test) => ({
						...test,
						source: 'student',
						expectedRevision: revisionAfter,
					})),
					...command.teacherBattery.tests.map((test) => ({
						...test,
						source: 'teacher',
						expectedRevision: revisionAfter,
					})),
				],
				delivery: {
					deliveredAt: now,
					revision: revisionAfter,
					evidenceHash: contentHash,
					teacherBatteryId: command.teacherBattery.batteryId,
				},
				explanations: [
					...record.explanations,
					{
						promptId: `${record.caseId}-report`,
						recordedAt: now,
						text: reportText,
					},
				],
			})
		} else if (newAndinaPay) {
			const reportText =
				isCaseObject(work) && typeof work.reportDraft === 'string'
					? work.reportDraft.trim()
					: ''
			if (
				!command.teacherBattery?.tests.length ||
				command.teacherBattery.tests.some((test) => test.source !== 'teacher')
			)
				return fail('Se requiere la batería independiente del servidor.')
			if (!reportText)
				return fail('Se requiere la explicación final del trabajo.')
			const diagnosisClaim =
				typeof state.sealedDiagnosis === 'string'
					? state.sealedDiagnosis.trim()
					: ''
			const diagnosisDeliverables =
				isCaseObject(work.deliverables) &&
				isCaseObject(work.deliverables.diagnosis)
					? work.deliverables.diagnosis
					: null
			const explicitlyWithoutNotes =
				diagnosisDeliverables?.omitNotes === true &&
				Array.isArray(diagnosisDeliverables.notes) &&
				diagnosisDeliverables.notes.length === 0
			const diagnosisEvidence = Array.isArray(work.diagnosisEvidence)
				? work.diagnosisEvidence.filter(
						(entry): entry is string => typeof entry === 'string',
					)
				: Array.isArray(state.evidence)
					? state.evidence.filter(
							(entry): entry is string => typeof entry === 'string',
						)
					: []
			revisionAfter += 1
			Object.assign(patch, {
				diagnosis: {
					frontierId: 'AP-F1',
					claim: diagnosisClaim,
					citedArtifactIds: diagnosisEvidence,
					sealedAt: now,
					sealedBeforeMenu: true,
					...(diagnosisClaim === '' || explicitlyWithoutNotes
						? { withoutNotes: true }
						: {}),
				},
				status: record.status === 'practice' ? 'practice' : 'delivered',
				revisions: [
					...record.revisions,
					{ revision: revisionAfter, savedAt: now, diffHash: contentHash },
				],
				tests: [
					...record.tests,
					...(command.studentTests ?? []).map((test) => ({
						...test,
						source: 'student',
						expectedRevision: revisionAfter,
					})),
					...command.teacherBattery.tests.map((test) => ({
						...test,
						source: 'teacher',
						expectedRevision: revisionAfter,
					})),
				],
				delivery: {
					deliveredAt: now,
					revision: revisionAfter,
					evidenceHash: contentHash,
					teacherBatteryId: command.teacherBattery.batteryId,
				},
				explanations: [
					...record.explanations,
					{
						promptId: 'andinapay-report',
						recordedAt: now,
						text: reportText,
					},
				],
			})
		} else {
			if (
				!record.delivery ||
				typeof work.reportDraft !== 'string' ||
				!work.reportDraft.trim()
			)
				return fail('Se requiere entrega técnica e informe final.')
			Object.assign(patch, {
				explanations: [
					...record.explanations,
					{
						promptId:
							record.caseId === 'cwe-321-andinapay'
								? 'andinapay-report'
								: `${record.caseId}-report`,
						recordedAt: now,
						text: work.reportDraft,
					},
				],
			})
		}
	}
	return { ok: true, patch, revisionAfter }
}
