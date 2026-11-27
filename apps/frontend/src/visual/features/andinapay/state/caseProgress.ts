import {
	type AndinaPayCommand,
	type AndinaPayState,
	applyAndinaPay,
	createAndinaPayState,
	type ExerciseReport,
	sha256Hex,
	verifyAndinaPay,
} from '@cybersim/exercises'

export const ANDINAPAY_PHASES = [
	{
		name: 'Familiarización',
		description:
			'Conoce el encargo y los materiales disponibles. Distingue lo que comunica el aviso de aquello que todavía debes comprobar. Puedes explorar las fuentes en el orden que consideres pertinente.',
		product: 'Aviso consultado y fuentes incorporadas al expediente.',
	},
	{
		name: 'Diagnóstico fundamentado',
		description:
			'Formula una explicación del problema con referencias concretas. Relaciona tus observaciones con los datos que podrían estar afectados y deja explícitas las hipótesis y los hechos que aún no puedes confirmar.',
		product:
			'Diagnóstico inicial con evidencia citada. Se conserva antes de intervenir.',
	},
	{
		name: 'Intervención justificada',
		description:
			'Decide cómo responder al problema que has diagnosticado. Justifica la prioridad y las alternativas consideradas; aplica tus cambios en el entorno simulado y procura conservar las operaciones legítimas.',
		product: 'Decisión justificada y configuración resultante identificable.',
	},
	{
		name: 'Verificación y entrega técnica',
		description:
			'Elige comprobaciones que puedan poner a prueba tu intervención. Registra qué esperas observar, contrasta el resultado e interpreta sus límites. Puedes volver a intervenir antes de congelar la entrega.',
		product: 'Pruebas propias interpretadas y una entrega técnica congelada.',
	},
	{
		name: 'Informe y cierre',
		description:
			'Comunica qué has demostrado, qué cambió y qué queda pendiente. Vincula tus conclusiones con las fuentes y pruebas conservadas, delimita la exposición residual y evita atribuciones que no puedas sostener.',
		product:
			'Informe final vinculado a la entrega técnica. La valoración de tu razonamiento requiere revisión docente.',
	},
] as const

export interface TestObservation {
	readonly checkId: string
	readonly expected: string
	readonly passed: boolean
	readonly revision: number
	readonly at: string
}

export interface TechnicalDelivery {
	readonly revision: number
	readonly state: AndinaPayState
	readonly decision: string
	readonly expected: Readonly<Record<string, string>>
	readonly interpretation: string
	readonly review: ExerciseReport | null
	readonly tests: readonly TestObservation[]
}

export interface CaseWork {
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
	readonly testHistory: readonly TestObservation[]
	readonly delivery: TechnicalDelivery | null
	readonly deliveryHash: string | null
}

export interface CaseSnapshot {
	readonly state: AndinaPayState
	readonly work: CaseWork
	readonly noticeRead: boolean
	readonly revision: number
	readonly storageError: string | null
}

const emptyWork = (): CaseWork => ({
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
})

export function andinaPayStorageKey(): string {
	let student = 'anon'
	try {
		const user = JSON.parse(localStorage.getItem('user') ?? 'null')
		student = String(user?.id_estudiante ?? 'anon')
	} catch {
		/* Anonymous simulated session. */
	}
	return `cybersim:andinapay:${student}:case`
}

export function andinaPayNoticeKey(): string {
	return andinaPayStorageKey().replace(/:case$/, ':notice')
}

export function phaseIndex(snapshot: CaseSnapshot): number {
	if (!snapshot.noticeRead || snapshot.state.evidence.length === 0) return 0
	if (!snapshot.state.sealedDiagnosis) return 1
	if (!snapshot.work.interventionReady && !snapshot.state.artifactSubmitted)
		return 2
	if (!snapshot.state.artifactSubmitted) return 3
	return 4
}

export function phaseRequirements({
	state,
	work,
	noticeRead,
}: CaseSnapshot): readonly (readonly [string, boolean])[][] {
	return [
		[
			['Aviso del incidente consultado', noticeRead],
			['Al menos una fuente conservada', state.evidence.length > 0],
		],
		[
			[
				'Diagnóstico inicial sellado con las fuentes del expediente',
				Boolean(state.sealedDiagnosis),
			],
		],
		[
			['Decisión y alternativas registradas', Boolean(work.decision.trim())],
			[
				'Intervención preparada para contrastar',
				work.interventionReady || state.artifactSubmitted,
			],
		],
		[
			['Pruebas propias ejecutadas', state.checks.length > 0],
			['Interpretación registrada', Boolean(work.interpretation.trim())],
			['Versión actual revisada automáticamente', Boolean(work.review)],
			['Entrega técnica congelada', state.artifactSubmitted],
		],
		[['Informe final entregado', state.reportSubmitted]],
	]
}

/** One store per student, shared by Partida and the desktop, including remounts. */
export function createCaseStore(
	key: string,
	storage: Pick<Storage, 'getItem' | 'setItem'>,
) {
	const noticeKey = key.replace(/:case$/, ':notice')
	let snapshot: CaseSnapshot
	const listeners = new Set<() => void>()
	let queue: Promise<unknown> = Promise.resolve()
	const read = (): CaseSnapshot => {
		const initial = {
			state: createAndinaPayState(),
			work: emptyWork(),
			noticeRead: false,
			revision: 0,
			storageError: null,
		}
		try {
			const raw = storage.getItem(key)
			const saved = raw ? JSON.parse(raw) : null
			// Migrate the existing { state } shape without losing its evidence.
			if (
				saved?.state &&
				Array.isArray(saved.state.evidence) &&
				saved.state.index?.R01
			) {
				return {
					...initial,
					state: { ...initial.state, ...saved.state },
					work: { ...emptyWork(), ...saved.work },
					revision: saved.revision ?? 0,
					noticeRead: storage.getItem(noticeKey) === '1',
				}
			}
			return { ...initial, noticeRead: storage.getItem(noticeKey) === '1' }
		} catch {
			return {
				...initial,
				storageError:
					'No se pudo recuperar el trabajo guardado en este navegador.',
			}
		}
	}
	snapshot = read()
	const emit = () => {
		for (const listener of listeners) listener()
	}
	const save = (next: CaseSnapshot) => {
		snapshot = { ...next, revision: snapshot.revision + 1, storageError: null }
		try {
			storage.setItem(key, JSON.stringify(snapshot))
		} catch {
			snapshot = {
				...snapshot,
				storageError:
					'No se pudo guardar el trabajo. Mantén esta sesión abierta y exporta el expediente.',
			}
		}
		emit()
	}
	const serialize = <T>(operation: () => Promise<T>): Promise<T> => {
		const next = queue.then(operation)
		queue = next.catch(() => undefined)
		return next
	}
	return {
		getSnapshot: () => snapshot,
		subscribe: (listener: () => void) => {
			listeners.add(listener)
			return () => {
				listeners.delete(listener)
			}
		},
		reload: () => {
			snapshot = read()
			emit()
		},
		markNotice: () => {
			if (snapshot.noticeRead) return
			try {
				storage.setItem(noticeKey, '1')
			} catch {
				/* save reports persistence failures. */
			}
			save({ ...snapshot, noticeRead: true })
		},
		updateWork: (work: Partial<CaseWork>) => {
			if (snapshot.state.reportSubmitted) return
			if (snapshot.state.artifactSubmitted) {
				if (work.reportDraft !== undefined)
					save({
						...snapshot,
						work: { ...snapshot.work, reportDraft: work.reportDraft },
					})
				return
			}
			save({ ...snapshot, work: { ...snapshot.work, ...work } })
		},
		run: (command: AndinaPayCommand) =>
			serialize(async () => {
				const { state, work } = snapshot
				if (state.reportSubmitted)
					throw new Error(
						'El expediente final está cerrado y no puede sobrescribirse.',
					)
				if (
					command.kind === 'submit_diagnosis' &&
					(!snapshot.noticeRead || state.evidence.length === 0)
				) {
					throw new Error(
						'Consulta el aviso e incorpora al menos una fuente antes de sellar el diagnóstico.',
					)
				}
				const intervention = ![
					'record_evidence',
					'submit_diagnosis',
					'run_check',
					'submit_artifact',
					'submit_report',
				].includes(command.kind)
				if (
					(intervention ||
						command.kind === 'run_check' ||
						command.kind === 'submit_artifact') &&
					!state.sealedDiagnosis
				) {
					throw new Error(
						'Sella tu diagnóstico inicial antes de intervenir o verificar.',
					)
				}
				if (intervention && !work.decision.trim())
					throw new Error(
						'Registra primero la decisión que justifica tu intervención.',
					)
				if (
					command.kind === 'run_check' &&
					!work.expected[command.checkId]?.trim()
				)
					throw new Error(
						'Escribe el resultado esperado antes de ejecutar esta prueba.',
					)
				if (
					command.kind === 'submit_artifact' &&
					(!work.review ||
						state.checks.length === 0 ||
						!work.interpretation.trim() ||
						!work.interventionReady)
				) {
					throw new Error(
						'Revisa la versión actual y conserva tus pruebas e interpretación antes de entregarla.',
					)
				}
				const outcome = await applyAndinaPay(state, command)
				if (!outcome.ok) throw new Error(outcome.detail)
				const nextState = intervention
					? { ...outcome.state, checks: [] }
					: outcome.state
				const nextWork = intervention
					? { ...work, review: null, interventionReady: false }
					: { ...work }
				if (command.kind === 'submit_diagnosis')
					nextWork.diagnosisEvidence = [...state.evidence]
				if (command.kind === 'run_check') {
					nextWork.testHistory = [
						...work.testHistory,
						{
							checkId: command.checkId,
							expected: work.expected[command.checkId],
							passed:
								nextState.checks.find(
									(entry) => entry.checkId === command.checkId,
								)?.passed ?? false,
							revision: snapshot.revision + 1,
							at: new Date().toISOString(),
						},
					]
				}
				if (command.kind === 'submit_artifact') {
					nextWork.submittedAt = new Date().toISOString()
					nextWork.delivery = {
						revision: snapshot.revision + 1,
						state: nextState,
						decision: work.decision,
						expected: work.expected,
						interpretation: work.interpretation,
						review: work.review,
						tests: work.testHistory,
					}
					nextWork.deliveryHash = `sha256:${await sha256Hex(JSON.stringify(nextWork.delivery))}`
				}
				if (command.kind === 'submit_report') {
					nextWork.reportDraft = command.text.trim()
					nextWork.reportAt = new Date().toISOString()
				}
				save({ ...snapshot, state: nextState, work: nextWork })
				return nextState
			}),
		review: () =>
			serialize(async () => {
				if (snapshot.state.artifactSubmitted)
					throw new Error(
						'La comprobación de la entrega congelada ya está conservada.',
					)
				if (!snapshot.state.sealedDiagnosis)
					throw new Error('Primero debes sellar el diagnóstico.')
				const report = await verifyAndinaPay(snapshot.state)
				save({ ...snapshot, work: { ...snapshot.work, review: report } })
				return report
			}),
	}
}

const stores = new Map<string, ReturnType<typeof createCaseStore>>()
export function andinaPayStore() {
	const key = andinaPayStorageKey()
	let store = stores.get(key)
	if (!store) {
		store = createCaseStore(key, {
			getItem: (storageKey) => localStorage.getItem(storageKey),
			setItem: (storageKey, value) => localStorage.setItem(storageKey, value),
		})
		stores.set(key, store)
	}
	return store
}

export function markAndinaPayNoticeRead() {
	andinaPayStore().markNotice()
}
export function isAndinaPayNoticeRead() {
	return andinaPayStore().getSnapshot().noticeRead
}
export function readAndinaPayState() {
	return andinaPayStore().getSnapshot().state
}

if (typeof window !== 'undefined') {
	window.addEventListener('storage', (event) => {
		const key = andinaPayStorageKey()
		if (
			event.key === null ||
			event.key === key ||
			event.key === andinaPayNoticeKey()
		)
			stores.get(key)?.reload()
	})
}
