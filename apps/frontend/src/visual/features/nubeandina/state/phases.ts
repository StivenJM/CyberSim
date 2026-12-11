import type { NubeAndinaSnapshot } from './caseProgress'

export const NUBEANDINA_PHASES = [
	{
		name: 'Conocer el caso',
		description:
			'Consulta el aviso de Operaciones y ubica los materiales disponibles. Identifica qué comportamiento se reportó y qué funcionamiento necesita conservar la organización.',
		product: 'Aviso del incidente consultado y materiales revisados.',
	},
	{
		name: 'Diagnóstico inicial',
		description:
			'Explica qué crees que está ocurriendo y qué observaciones respaldan esa explicación. Distingue lo comprobado de lo que todavía necesitas investigar.',
		product: 'Diagnóstico inicial presentado.',
	},
	{
		name: 'Intervención',
		description:
			'Prepara una intervención sobre el flujo de restauración y explica por qué la eliges. Puedes comparar las alternativas disponibles y revisar la dependencia del proyecto.',
		product:
			'Revisión guardada y aplicada, o intervención pendiente declarada.',
	},
	{
		name: 'Verificación y entrega técnica',
		description:
			'Comprueba cómo responde la revisión aplicada a las sesiones que elijas. Contrasta el funcionamiento habitual con el comportamiento investigado y explica qué muestran los resultados.',
		product: 'Versión y comprobaciones entregadas.',
	},
	{
		name: 'Informe y cierre',
		description:
			'Comunica qué ocurrió, qué intervención entregaste y qué pudiste comprobar. Explica el alcance de tus conclusiones y los asuntos que siguen pendientes.',
		product: 'Informe presentado y recibo de cierre.',
	},
] as const

export function nubeAndinaPhaseIndex(snapshot: NubeAndinaSnapshot): number {
	if (!snapshot.state.noticeRead) return 0
	if (snapshot.state.sealedDiagnosis === null) return 1
	if (!snapshot.state.artifactSubmitted) {
		return snapshot.work.interventionReady || snapshot.work.pendingIntervention
			? 3
			: 2
	}
	return 4
}

export function nubeAndinaRequirements(
	snapshot: NubeAndinaSnapshot,
): readonly (readonly [string, boolean])[][] {
	const { state, work } = snapshot
	const execution = (id: string | null) =>
		id === null ? undefined : state.executions.find((entry) => entry.id === id)
	const routine = execution(work.selectedRoutineExecutionId)
	const contrast = execution(work.selectedContrastExecutionId)
	const sameRevision = (value: typeof routine) =>
		value?.revisionId === state.appliedRevision.id
	return [
		[['Aviso del incidente consultado', state.noticeRead]],
		[['Diagnóstico inicial presentado', state.sealedDiagnosis !== null]],
		[
			['Revisión del restaurador aplicada', state.appliedRevision.number >= 1],
			[
				'Decisión registrada',
				Boolean(work.decision.trim()) || work.requiresReview,
			],
			[
				'Paso a verificación confirmado',
				work.interventionReady ||
					work.pendingIntervention ||
					state.artifactSubmitted,
			],
		],
		[
			[
				'Comprobación legítima en la revisión entregada',
				Boolean(routine && sameRevision(routine)),
			],
			[
				'Comprobación de contraste en la revisión entregada',
				Boolean(contrast && sameRevision(contrast)),
			],
			['Interpretación registrada', Boolean(work.interpretation.trim())],
			[
				'Pruebas pendientes declaradas',
				work.pendingChecks !== null || state.artifactSubmitted,
			],
			['Entrega técnica confirmada', state.artifactSubmitted],
		],
		[
			['Informe final presentado', state.reportSubmitted],
			[
				'Recibo de cierre confirmado',
				Boolean(snapshot.persistence?.finalReceipt),
			],
		],
	]
}
