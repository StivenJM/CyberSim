import type { AndeanLogixSnapshot } from './caseProgress'

export const ANDEANLOGIX_PHASES = [
	{
		name: 'Conocer el caso',
		description:
			'Consulta el aviso de Soporte y ubica los materiales disponibles. Identifica qué comportamiento se reportó y qué necesita seguir funcionando.',
		product: 'Aviso del incidente consultado.',
	},
	{
		name: 'Diagnóstico inicial',
		description:
			'Explica qué crees que ocurrió y en qué observaciones te apoyas. Distingue lo comprobado de lo que todavía necesitas verificar.',
		product: 'Diagnóstico inicial presentado.',
	},
	{
		name: 'Intervención',
		description:
			'Decide qué cambiar en el servicio y justifica tu elección. Guarda y aplica la revisión que quieras comprobar, procurando conservar el trabajo autorizado.',
		product: 'Decisión registrada y revisión aplicada.',
	},
	{
		name: 'Verificación',
		description:
			'Elige comprobaciones para contrastar la protección y el funcionamiento legítimo de la revisión aplicada. Explica los resultados y decide si necesitas intervenir otra vez antes de entregar.',
		product: 'Pruebas interpretadas y revisión entregada.',
	},
	{
		name: 'Informe y cierre',
		description:
			'Comunica qué ocurrió, qué intervención entregaste, qué pudiste comprobar y qué queda pendiente. Separa los hechos de las suposiciones.',
		product: 'Informe final presentado y cierre confirmado.',
	},
] as const

export function andeanLogixPhaseIndex(snapshot: AndeanLogixSnapshot): number {
	const { state, work } = snapshot
	if (!state.noticeRead) return 0
	if (state.sealedDiagnosis === null) return 1
	if (!state.artifactSubmitted) return work.interventionReady ? 3 : 2
	return 4
}

export function andeanLogixRequirements(
	snapshot: AndeanLogixSnapshot,
): readonly (readonly [string, boolean])[][] {
	const { state, work } = snapshot
	const selected = state.executions.filter((execution) =>
		work.selectedExecutionIds.includes(execution.id),
	)
	const onApplied = selected.every(
		(execution) => execution.revisionId === state.appliedRevision.id,
	)
	return [
		[['Aviso del incidente consultado', state.noticeRead]],
		[['Diagnóstico inicial presentado', state.sealedDiagnosis !== null]],
		[
			[
				'Decisión registrada',
				Boolean(work.decision.trim()) || work.decisionRecord.declaredEmpty,
			],
			[
				'Revisión aplicada',
				state.appliedRevision.number >= 1 || work.keepInitialRevision,
			],
			['Paso a verificación confirmado', work.interventionReady],
		],
		[
			[
				'Pruebas de la revisión seleccionadas',
				(selected.length > 0 && onApplied) || work.evidencePendingDeclared,
			],
			[
				'Interpretación registrada',
				Boolean(work.interpretation.trim()) || work.evidencePendingDeclared,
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
