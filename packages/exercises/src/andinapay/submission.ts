import {
	type ActivityResourceRef,
	type CaseCheckpoint,
	computeAttemptContentHash,
	isCaseObject,
} from '@cybersim/scenario-contract'
import type { ExerciseReport } from '../core.js'
import { type AndinaPayKeyId, envelopeFor } from './fixtures.js'
import {
	ANDINAPAY_CHECKS,
	ANDINAPAY_EVIDENCE,
	type AndinaPayState,
	createAndinaPayState,
	verifyAndinaPay,
} from './model.js'
import {
	ANDINAPAY_ARTIFACTS,
	ANDINAPAY_ENV_VARIABLES,
	revisionById,
} from './repository.js'

export interface AndinaPayTestObservation {
	readonly checkId: string
	readonly expected: string
	readonly passed: boolean
	readonly revision: number
	readonly at: string
	readonly state?: AndinaPayState
	readonly replayedPassed?: boolean | null
}

export interface AndinaPayTechnicalDelivery {
	readonly revision: number
	readonly state: AndinaPayState
	readonly decision: string
	readonly expected: Readonly<Record<string, string>>
	readonly interpretation: string
	readonly review: ExerciseReport | null
	readonly tests: readonly AndinaPayTestObservation[]
}

export interface AndinaPayNoteRevisionCopy {
	readonly noteId: string
	readonly revision: number
	readonly noteType: 'observation' | 'action'
	readonly text: string
	readonly resourceRefs: readonly ActivityResourceRef[]
}

export type AndinaPayDeliverableKind =
	| 'diagnosis'
	| 'decision'
	| 'interpretation'
	| 'report'

export interface AndinaPayDeliverableSelection {
	readonly principal: AndinaPayNoteRevisionCopy
	readonly supporting: readonly AndinaPayNoteRevisionCopy[]
}

export interface AndinaPayDiagnosisSelection {
	readonly notes: readonly AndinaPayNoteRevisionCopy[]
	readonly additionalText: string
	readonly omitNotes: boolean
}

export type AndinaPayNoteSelection =
	| AndinaPayDeliverableSelection
	| AndinaPayDiagnosisSelection

export type AndinaPayDeliverables = Readonly<{
	diagnosis: AndinaPayNoteSelection | null
	decision: AndinaPayDeliverableSelection | null
	interpretation: AndinaPayDeliverableSelection | null
	report: AndinaPayDeliverableSelection | null
}>

export function emptyAndinaPayDeliverables(): AndinaPayDeliverables {
	return {
		diagnosis: null,
		decision: null,
		interpretation: null,
		report: null,
	}
}

export interface AndinaPayCaseWork {
	readonly briefingAcknowledged: boolean
	readonly diagnosisDraft: string
	readonly diagnosisEvidence: readonly string[]
	readonly decision: string
	readonly expected: Readonly<Record<string, string>>
	readonly interpretation: string
	readonly reportDraft: string
	readonly interventionReady: boolean
	readonly review: ExerciseReport | null
	readonly submittedAt: string | null
	readonly reportAt: string | null
	readonly testHistory: readonly AndinaPayTestObservation[]
	readonly delivery: AndinaPayTechnicalDelivery | null
	readonly deliveryHash: string | null
	readonly deliverableDrafts: AndinaPayDeliverables
	readonly deliverables: AndinaPayDeliverables
	readonly environment: Readonly<Record<string, string>>
}

export interface AndinaPayCaseSnapshot {
	readonly state: AndinaPayState
	readonly work: AndinaPayCaseWork
	readonly noticeRead: boolean
	readonly revision: number
	readonly storageError: string | null
	readonly artifacts?: readonly {
		readonly reference: string
		readonly version: string
		readonly contentHash: string
		readonly content: unknown
	}[]
}

export function emptyAndinaPayWork(): AndinaPayCaseWork {
	return {
		briefingAcknowledged: false,
		diagnosisDraft: '',
		diagnosisEvidence: [],
		decision: '',
		expected: {},
		interpretation: '',
		reportDraft: '',
		interventionReady: false,
		review: null,
		submittedAt: null,
		reportAt: null,
		testHistory: [],
		delivery: null,
		deliveryHash: null,
		deliverableDrafts: emptyAndinaPayDeliverables(),
		deliverables: emptyAndinaPayDeliverables(),
		environment: Object.fromEntries(
			ANDINAPAY_ENV_VARIABLES.map((variable) => [
				variable.name,
				variable.value,
			]),
		),
	}
}

function assert(condition: unknown, message: string): asserts condition {
	if (!condition) throw new Error(message)
}

const keyIds = ['legacy-demo', 'recovery-v2', 'archive-independent']
function knownKey(value: unknown): value is AndinaPayKeyId {
	return typeof value === 'string' && keyIds.includes(value)
}
function strings(value: unknown, max: number, size: number): value is string[] {
	return (
		Array.isArray(value) &&
		value.length <= max &&
		value.every((entry) => typeof entry === 'string' && entry.length <= size)
	)
}

/** Validate the closed simulation state before passing it to cryptographic code. */
export function assertAndinaPayState(
	value: unknown,
): asserts value is AndinaPayState {
	assert(isCaseObject(value), 'La configuración debe ser un objeto.')
	const fields = Object.keys(createAndinaPayState())
	assert(
		Object.keys(value).length === fields.length &&
			Object.keys(value).every((key) => fields.includes(key)),
		'Configuración con campos desconocidos o incompletos.',
	)
	assert(
		['AP-H1', 'AP-H2', 'AP-H3'].includes(String(value.headRevision)),
		'Revisión del repositorio inválida.',
	)
	assert(
		isCaseObject(value.index) &&
			Object.keys(value.index).sort().join(',') === 'R01,R02,R03',
		'Índice inválido.',
	)
	for (const record of ['R01', 'R02', 'R03'] as const) {
		const reference = value.index[record]
		assert(
			isCaseObject(reference) &&
				Object.keys(reference).sort().join(',') === 'keyId,version' &&
				knownKey(reference.keyId) &&
				Number.isInteger(reference.version) &&
				envelopeFor(record, reference.keyId, Number(reference.version)),
			'Referencia de registro desconocida.',
		)
	}
	assert(
		value.staged === null || isCaseObject(value.staged),
		'Migración preparada inválida.',
	)
	if (isCaseObject(value.staged))
		for (const [record, ref] of Object.entries(value.staged))
			assert(
				['R01', 'R02'].includes(record) &&
					isCaseObject(ref) &&
					ref.keyId === 'recovery-v2' &&
					ref.version === 2 &&
					Object.keys(ref).length === 2,
				'Registro preparado inválido.',
			)
	assert(
		Array.isArray(value.stagedKeys) &&
			value.stagedKeys.length <= 3 &&
			value.stagedKeys.every(knownKey),
		'Claves preparadas inválidas.',
	)
	assert(
		value.keySource === null ||
			['restricted-key-service', 'restricted-runtime-file'].includes(
				String(value.keySource),
			),
		'Fuente de claves inválida.',
	)
	assert(
		knownKey(value.writerKey) && knownKey(value.appPaymentsKey),
		'Referencia operativa inválida.',
	)
	assert(
		Array.isArray(value.retiredKeys) &&
			value.retiredKeys.length <= 3 &&
			value.retiredKeys.every(knownKey),
		'Claves retiradas inválidas.',
	)
	assert(
		isCaseObject(value.prevention) &&
			Object.keys(value.prevention).length === 2 &&
			['head-only', 'history-and-new-diff'].includes(
				String(value.prevention.scope),
			) &&
			['silent-bypass', 'review-required'].includes(
				String(value.prevention.exceptionPolicy),
			),
		'Política preventiva inválida.',
	)
	assert(
		strings(value.evidence, 100, 200) &&
			value.evidence.every((ref) => ANDINAPAY_EVIDENCE.includes(ref)) &&
			new Set(value.evidence).size === value.evidence.length,
		'Referencias de evidencia desconocidas o duplicadas.',
	)
	assert(
		value.sealedDiagnosis === null ||
			(typeof value.sealedDiagnosis === 'string' &&
				value.sealedDiagnosis.length <= 5000),
		'Diagnóstico inválido.',
	)
	assert(
		typeof value.artifactSubmitted === 'boolean' &&
			typeof value.reportSubmitted === 'boolean',
		'Estado de entrega inválido.',
	)
	assert(
		['running', 'stopped'].includes(String(value.serviceStatus)) &&
			knownKey(value.serviceKey),
		'Estado del servicio inválido.',
	)
	assert(
		Array.isArray(value.checks) &&
			value.checks.length <= ANDINAPAY_CHECKS.length &&
			value.checks.every(
				(entry) =>
					isCaseObject(entry) &&
					Object.keys(entry).length === 2 &&
					(ANDINAPAY_CHECKS as readonly unknown[]).includes(entry.checkId) &&
					typeof entry.passed === 'boolean',
			) &&
			new Set(value.checks.map((entry) => entry.checkId)).size ===
				value.checks.length,
		'Pruebas actuales inválidas.',
	)
	assert(strings(value.audit, 5000, 500), 'Historial de operaciones inválido.')
}

function assertDeliverableCopy(
	value: unknown,
	label: string,
): asserts value is AndinaPayNoteRevisionCopy {
	assert(isCaseObject(value), `${label}: selección inválida.`)
	assert(
		typeof value.noteId === 'string' &&
			value.noteId.length <= 64 &&
			Number.isSafeInteger(value.revision) &&
			Number(value.revision) >= 1 &&
			(value.noteType === 'observation' || value.noteType === 'action') &&
			typeof value.text === 'string' &&
			value.text.length <= 10_000 &&
			Array.isArray(value.resourceRefs) &&
			value.resourceRefs.length <= 30,
		`${label}: copia de nota inválida.`,
	)
	for (const ref of value.resourceRefs) {
		assert(
			isCaseObject(ref) &&
				typeof ref.resourceId === 'string' &&
				typeof ref.resourceKind === 'string' &&
				typeof ref.scenarioRevisionId === 'string' &&
				typeof ref.label === 'string',
			`${label}: referencia de nota inválida.`,
		)
	}
}

function assertDeliverableSelection(
	value: unknown,
	label: string,
	diagnosis = false,
): void {
	assert(isCaseObject(value), `${label}: preparación inválida.`)
	if (diagnosis && 'notes' in value) {
		assert(
			Array.isArray(value.notes) &&
				value.notes.length <= 11 &&
				typeof value.additionalText === 'string' &&
				value.additionalText.length <= 5000 &&
				typeof value.omitNotes === 'boolean' &&
				(!value.omitNotes || value.notes.length === 0),
			`${label}: selección de diagnóstico inválida.`,
		)
		for (const [index, copy] of value.notes.entries()) {
			assertDeliverableCopy(copy, `${label}.notes[${index}]`)
			assert(
				copy.noteType === 'observation',
				`${label}: selecciona notas de Observaciones.`,
			)
		}
		assert(
			new Set(value.notes.map((copy) => copy.noteId)).size ===
				value.notes.length,
			`${label}: hay notas repetidas.`,
		)
		return
	}
	assertDeliverableCopy(value.principal, `${label}.principal`)
	assert(
		Array.isArray(value.supporting) && value.supporting.length <= 10,
		`${label}: demasiadas notas de apoyo.`,
	)
	for (const [index, copy] of value.supporting.entries()) {
		assertDeliverableCopy(copy, `${label}.supporting[${index}]`)
	}
}

function assertDeliverables(value: unknown, label: string): void {
	assert(isCaseObject(value), `${label}: entregables inválidos.`)
	for (const kind of [
		'diagnosis',
		'decision',
		'interpretation',
		'report',
	] as const) {
		const selection = value[kind]
		if (selection !== null)
			assertDeliverableSelection(
				selection,
				`${label}.${kind}`,
				kind === 'diagnosis',
			)
	}
}

export function selectionText(
	selection: AndinaPayNoteSelection | null,
): string {
	if (!selection) return ''
	const notesText = selectionNotes(selection)
		.map((copy) => copy.text.trim())
		.filter(Boolean)
		.join('\n\n')
		.trim()
	return [
		notesText,
		'notes' in selection ? selection.additionalText.trim() : '',
	]
		.filter(Boolean)
		.join('\n\n')
}

export function selectionNotes(
	selection: AndinaPayNoteSelection | null,
): readonly AndinaPayNoteRevisionCopy[] {
	if (!selection) return []
	return 'notes' in selection
		? selection.notes
		: [selection.principal, ...selection.supporting]
}

export function diagnosisSelectionReady(
	selection: AndinaPayNoteSelection | null,
): boolean {
	if (!selection) return false
	return 'notes' in selection
		? selection.omitNotes
			? selection.notes.length === 0
			: selection.notes.length > 0
		: true
}

export function diagnosisWithoutNotes(
	selection: AndinaPayNoteSelection | null,
): boolean {
	return Boolean(
		selection &&
			'notes' in selection &&
			selection.omitNotes &&
			selection.notes.length === 0,
	)
}

export function parseAndinaPaySnapshot(value: unknown): AndinaPayCaseSnapshot {
	assert(isCaseObject(value), 'Falta el expediente completo.')
	assert(
		Object.keys(value).every((key) =>
			[
				'state',
				'work',
				'noticeRead',
				'revision',
				'storageError',
				'artifacts',
			].includes(key),
		),
		'Expediente con campos desconocidos.',
	)
	const stateValue = {
		...createAndinaPayState(),
		...(isCaseObject(value.state) ? value.state : {}),
	}
	assertAndinaPayState(stateValue)
	assert(isCaseObject(value.work), 'Faltan los productos de las fases.')
	const allowedWorkKeys = Object.keys(emptyAndinaPayWork())
	assert(
		Object.keys(value.work).every((key) => allowedWorkKeys.includes(key)),
		'Productos con campos desconocidos.',
	)
	const rawWork = value.work as unknown as Partial<AndinaPayCaseWork>
	const work: AndinaPayCaseWork = {
		...emptyAndinaPayWork(),
		...rawWork,
		environment: {
			...emptyAndinaPayWork().environment,
			...(isCaseObject(rawWork.environment) ? rawWork.environment : {}),
		},
	}
	for (const key of [
		'diagnosisDraft',
		'decision',
		'interpretation',
		'reportDraft',
	] as const)
		assert(
			typeof work[key] === 'string' && work[key].length <= 5000,
			'Cada texto admite hasta 5000 caracteres.',
		)
	assert(
		typeof work.briefingAcknowledged === 'boolean' &&
			typeof work.interventionReady === 'boolean',
		'Estado de preparación inválido.',
	)
	assertDeliverables(work.deliverableDrafts, 'deliverableDrafts')
	assertDeliverables(work.deliverables, 'deliverables')
	const environmentNames = new Set(
		ANDINAPAY_ENV_VARIABLES.map((variable) => variable.name),
	)
	assert(
		isCaseObject(work.environment) &&
			Object.entries(work.environment).every(
				([name, value]) =>
					environmentNames.has(name) &&
					typeof value === 'string' &&
					value.length <= 500,
			),
		'Variables de entorno inválidas.',
	)
	assert(
		strings(work.diagnosisEvidence, 100, 200) &&
			work.diagnosisEvidence.every((ref) => ANDINAPAY_EVIDENCE.includes(ref)),
		'Citas del diagnóstico inválidas.',
	)
	assert(
		isCaseObject(work.expected) &&
			Object.keys(work.expected).length <= 10 &&
			Object.entries(work.expected).every(
				([id, text]) =>
					(ANDINAPAY_CHECKS as readonly string[]).includes(id) &&
					typeof text === 'string' &&
					text.length <= 5000,
			),
		'Predicciones de prueba inválidas.',
	)
	assert(
		Array.isArray(work.testHistory) && work.testHistory.length <= 300,
		'Se admiten hasta 300 ejecuciones conservadas por expediente.',
	)
	for (const test of work.testHistory) {
		assert(
			isCaseObject(test) &&
				Object.keys(test).every((key) =>
					[
						'checkId',
						'expected',
						'passed',
						'revision',
						'at',
						'state',
						'replayedPassed',
					].includes(key),
				) &&
				(ANDINAPAY_CHECKS as readonly unknown[]).includes(test.checkId) &&
				typeof test.expected === 'string' &&
				test.expected.length <= 5000 &&
				typeof test.passed === 'boolean' &&
				Number.isSafeInteger(test.revision) &&
				Number(test.revision) >= 0 &&
				typeof test.at === 'string' &&
				Number.isFinite(Date.parse(test.at)),
			'Ejecución de prueba inválida.',
		)
		if (test.state !== undefined) assertAndinaPayState(test.state)
	}
	assert(
		typeof value.noticeRead === 'boolean' &&
			Number.isSafeInteger(value.revision) &&
			Number(value.revision) >= 0 &&
			(value.storageError === null || typeof value.storageError === 'string'),
		'Metadatos del expediente inválidos.',
	)
	assert(
		new TextEncoder().encode(JSON.stringify(value)).length <= 1_500_000,
		'El expediente supera 1,5 MB. Exporta la copia local y registra una incidencia.',
	)
	// Structured technical snapshots and server feedback are always rebuilt below.
	return JSON.parse(
		JSON.stringify({ ...value, state: stateValue, work }),
	) as AndinaPayCaseSnapshot
}

function configuration(state: AndinaPayState) {
	return {
		...state,
		sealedDiagnosis: null,
		artifactSubmitted: false,
		reportSubmitted: false,
	}
}

/** Normalize confirmations on the server; text quality remains a human judgment. */
export async function prepareAndinaPaySnapshot(input: {
	readonly snapshot: unknown
	readonly previous?: AndinaPayCaseSnapshot
	readonly checkpoint: CaseCheckpoint
	readonly serverRevision: number
	readonly storedAt: string
	readonly legacyDiagnosis?: string
}): Promise<{
	snapshot: AndinaPayCaseSnapshot
	report: ExerciseReport | null
}> {
	const candidate = parseAndinaPaySnapshot(input.snapshot)
	const previous = input.previous
	const diagnosis =
		previous?.state.sealedDiagnosis ?? input.legacyDiagnosis ?? null
	if (diagnosis !== null && candidate.state.sealedDiagnosis !== diagnosis)
		throw new Error('No se puede cambiar el diagnóstico inicial sellado.')
	if (
		diagnosis === null &&
		candidate.state.sealedDiagnosis !== null &&
		input.checkpoint !== 'diagnosis'
	)
		throw new Error('El diagnóstico necesita confirmación del servidor.')
	let state: AndinaPayState = {
		...candidate.state,
		sealedDiagnosis: diagnosis,
		artifactSubmitted: previous?.state.artifactSubmitted ?? false,
		reportSubmitted: previous?.state.reportSubmitted ?? false,
	}
	let work: AndinaPayCaseWork = {
		...candidate.work,
		diagnosisEvidence: previous?.work.diagnosisEvidence ?? [],
		submittedAt: previous?.work.submittedAt ?? null,
		reportAt: previous?.work.reportAt ?? null,
		delivery: previous?.work.delivery ?? null,
		deliveryHash: previous?.work.deliveryHash ?? null,
		deliverables: {
			diagnosis: previous?.work.deliverables.diagnosis ?? null,
			decision: previous?.work.deliverables.decision ?? null,
			interpretation: previous?.work.deliverables.interpretation ?? null,
			report: previous?.work.deliverables.report ?? null,
		},
	}
	for (const kind of [
		'diagnosis',
		'decision',
		'interpretation',
		'report',
	] as const) {
		const selection = work.deliverableDrafts[kind]
		if (!selection) continue
		const text =
			kind === 'diagnosis'
				? work.diagnosisDraft
				: kind === 'decision'
					? work.decision
					: kind === 'interpretation'
						? work.interpretation
						: work.reportDraft
		assert(
			selectionText(selection) === text.trim(),
			`La preparación de ${kind} no coincide con el texto presentado.`,
		)
	}
	let report: ExerciseReport | null = null
	if (!previous?.state.artifactSubmitted) {
		work = {
			...work,
			testHistory: work.testHistory.map((test) => ({
				...test,
				replayedPassed: null,
			})),
			review: work.review === null ? null : await verifyAndinaPay(state),
		}
	}
	if (previous?.state.artifactSubmitted) {
		assert(
			computeAttemptContentHash(configuration(candidate.state)) ===
				computeAttemptContentHash(configuration(previous.state)),
			'La entrega técnica está congelada.',
		)
		for (const field of [
			'decision',
			'expected',
			'interpretation',
			'testHistory',
		] as const)
			assert(
				computeAttemptContentHash(candidate.work[field]) ===
					computeAttemptContentHash(previous.work[field]),
				'No se pueden sustituir productos de la entrega técnica.',
			)
		state = previous.state
		work = {
			...previous.work,
			reportDraft: candidate.work.reportDraft,
			deliverableDrafts: {
				...previous.work.deliverableDrafts,
				report: candidate.work.deliverableDrafts.report,
			},
		}
	}
	if (input.checkpoint === 'diagnosis') {
		const selection = work.deliverableDrafts.diagnosis
		assert(
			candidate.noticeRead &&
				(selection
					? diagnosisSelectionReady(selection)
					: work.diagnosisDraft.trim()),
			'Consulta el aviso y selecciona al menos una nota o indica que no usarás notas.',
		)
		assert(
			diagnosis === null || diagnosis === work.diagnosisDraft.trim(),
			'El diagnóstico inicial anterior debe conservarse.',
		)
		state = { ...state, sealedDiagnosis: work.diagnosisDraft.trim() }
		work = {
			...work,
			diagnosisDraft: work.diagnosisDraft.trim(),
			diagnosisEvidence: [...state.evidence],
			deliverables: {
				...work.deliverables,
				diagnosis:
					work.deliverables.diagnosis ??
					work.deliverableDrafts.diagnosis ??
					null,
			},
		}
	}
	if (input.checkpoint === 'technical') {
		assert(
			diagnosis !== null &&
				work.decision.trim() &&
				work.interventionReady &&
				work.interpretation.trim() &&
				state.checks.length,
			'Conserva diagnóstico, decisión, pruebas e interpretación antes de entregar.',
		)
		assert(
			state.checks.every((test) => work.expected[test.checkId]?.trim()),
			'Cada prueba elegida necesita su predicción.',
		)
		report = await verifyAndinaPay(state)
		// Keep client observations and server replays distinct, including legacy tests.
		const cache = new Map<string, ExerciseReport>()
		const tests: AndinaPayTestObservation[] = []
		for (const test of work.testHistory) {
			let replayedPassed: boolean | null = null
			if (test.state) {
				const hash = computeAttemptContentHash(test.state)
				const replay = cache.get(hash) ?? (await verifyAndinaPay(test.state))
				cache.set(hash, replay)
				replayedPassed =
					replay.checks.find((check) => check.id === test.checkId)?.passed ??
					false
			}
			tests.push({ ...test, replayedPassed })
		}
		state = { ...state, artifactSubmitted: true }
		const delivery: AndinaPayTechnicalDelivery = {
			revision: input.serverRevision,
			state,
			decision: work.decision,
			expected: work.expected,
			interpretation: work.interpretation,
			review: report,
			tests,
		}
		work = {
			...work,
			testHistory: tests,
			review: report,
			submittedAt: input.storedAt,
			delivery,
			deliveryHash: computeAttemptContentHash(delivery),
			deliverables: {
				...work.deliverables,
				decision:
					work.deliverables.decision ?? work.deliverableDrafts.decision ?? null,
				interpretation:
					work.deliverables.interpretation ??
					work.deliverableDrafts.interpretation ??
					null,
			},
		}
	}
	if (input.checkpoint === 'report') {
		assert(
			previous?.state.artifactSubmitted && work.reportDraft.trim(),
			'Primero entrega la versión técnica y después el informe.',
		)
		state = { ...state, reportSubmitted: true }
		work = {
			...work,
			reportDraft: work.reportDraft.trim(),
			reportAt: input.storedAt,
			deliverables: {
				...work.deliverables,
				report:
					work.deliverables.report ?? work.deliverableDrafts.report ?? null,
			},
		}
	}
	return {
		snapshot: {
			state,
			work,
			noticeRead: candidate.noticeRead,
			revision: input.serverRevision,
			storageError: null,
			artifacts: state.evidence.map((reference) => {
				const revision = revisionById(
					reference as Parameters<typeof revisionById>[0],
				)
				const file = ANDINAPAY_ARTIFACTS.find(
					(entry) => entry.path === reference,
				)
				const envelopeRef = /^(R0[1-4])\/(K1|K2|KI)\/v(\d+)$/.exec(reference)
				const aliases = {
					K1: 'legacy-demo',
					K2: 'recovery-v2',
					KI: 'archive-independent',
				} as const
				const content =
					revision ??
					file ??
					(envelopeRef
						? envelopeFor(
								envelopeRef[1] as 'R01' | 'R02' | 'R03' | 'R04',
								aliases[envelopeRef[2] as keyof typeof aliases],
								Number(envelopeRef[3]),
							)
						: null)
				assert(content, 'No se pudo recuperar el contenido de una referencia.')
				return {
					reference,
					version: revision?.hash ?? 'andinapay-fixtures-1',
					contentHash: computeAttemptContentHash(content),
					content,
				}
			}),
		},
		report,
	}
}
