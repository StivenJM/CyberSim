import type { BibliotecaVivaSnapshot } from './caseProgress'

export const BIBLIOTECAVIVA_PHASES = [
	{
		name: 'Conocer el caso',
		description:
			'Lee el mensaje de la biblioteca y consulta los materiales disponibles. Identifica qué funcionamiento se esperaba y qué comportamiento se reportó. Puedes guardar notas sobre lo que observes.',
		product: 'Aviso del incidente consultado.',
	},
	{
		name: 'Diagnóstico inicial',
		description:
			'Explica qué crees que está ocurriendo y en qué observaciones te apoyas. Distingue lo que has comprobado de lo que todavía necesitas verificar.',
		product: 'Diagnóstico inicial presentado.',
	},
	{
		name: 'Intervención',
		description:
			'Decide qué cambio realizar en el servicio y explica por qué lo eliges. Aplica la modificación desde Visual Studio Code y conserva el funcionamiento que necesita la biblioteca.',
		product: 'Cambio aplicado y decisión registrada.',
	},
	{
		name: 'Verificación',
		description:
			'Comprueba el comportamiento de la versión aplicada. Compara una búsqueda habitual con la búsqueda del reporte y explica qué muestran los resultados. Puedes volver a intervenir antes de entregar.',
		product: 'Pruebas interpretadas y versión entregada.',
	},
	{
		name: 'Informe y cierre',
		description:
			'Resume qué ocurrió, qué cambiaste y qué pudiste comprobar. Indica el alcance de tu intervención y cualquier aspecto que siga pendiente.',
		product: 'Informe final presentado.',
	},
] as const

export function bibliotecaVivaPhaseIndex(
	snapshot: BibliotecaVivaSnapshot,
): number {
	if (!snapshot.state.noticeRead) return 0
	if (snapshot.state.sealedDiagnosis === null) return 1
	if (!snapshot.state.artifactSubmitted)
		return snapshot.work.interventionReady ? 3 : 2
	return 4
}

export function bibliotecaVivaRequirements(
	snapshot: BibliotecaVivaSnapshot,
): readonly (readonly [string, boolean])[][] {
	const { state, work } = snapshot
	const execution = (id: string | null) =>
		id === null ? undefined : state.executions.find((entry) => entry.id === id)
	const routine = execution(work.selectedRoutineExecutionId)
	const reported = execution(work.selectedReportExecutionId)
	const sameRevision = (value: typeof routine) =>
		value?.revisionId === state.appliedRevision.id
	return [
		[['Aviso del incidente consultado', state.noticeRead]],
		[['Diagnóstico inicial presentado', state.sealedDiagnosis !== null]],
		[
			['Revisión del bloque aplicada', state.appliedRevision.number >= 1],
			['Decisión registrada', Boolean(work.decision.trim())],
			[
				'Paso a verificación confirmado',
				work.interventionReady || state.artifactSubmitted,
			],
		],
		[
			[
				'Búsqueda habitual ejecutada en la revisión entregada',
				Boolean(routine && sameRevision(routine)),
			],
			[
				'Búsqueda del reporte ejecutada en la revisión entregada',
				Boolean(reported && sameRevision(reported)),
			],
			['Interpretación registrada', Boolean(work.interpretation.trim())],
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
