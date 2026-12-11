import type { TalentoAndinoSnapshot } from './caseProgress'

export const TA_PHASES = [
	{
		name: 'Conocer el caso',
		description:
			'Consulta el mensaje de Reclutamiento y ubica los materiales del servicio. Identifica qué funcionamiento necesita TalentoAndino y qué comportamiento se ha reportado. Puedes guardar notas mientras investigas.',
		product: 'Correo del incidente consultado y materiales ubicados.',
	},
	{
		name: 'Diagnóstico inicial',
		description:
			'Explica cómo podrían relacionarse las cargas de archivos con el comportamiento reportado. Apóyate en lo que observaste y distingue lo comprobado de lo que todavía no puedes afirmar.',
		product: 'Primera explicación presentada.',
	},
	{
		name: 'Intervención',
		description:
			'Decide qué modificar en la recepción, el almacenamiento o la entrega de documentos y qué hacer con los archivos existentes. Explica tu decisión, guarda una revisión y aplica el estado que quieras comprobar.',
		product: 'Decisión, revisión aplicada y plan de inventario.',
	},
	{
		name: 'Verificación y entrega técnica',
		description:
			'Elige comprobaciones que te permitan comparar el comportamiento que quieres evitar con el uso legítimo del portal. Registra qué esperabas, qué ocurrió y qué puedes concluir. Puedes volver a intervenir antes de entregar.',
		product: 'Pruebas interpretadas y entrega técnica confirmada.',
	},
	{
		name: 'Informe y cierre',
		description:
			'Comunica qué encontraste, qué intervención entregaste y qué respaldan tus comprobaciones. Explica qué aspectos siguen pendientes y qué requisito incorporarías al diseño de una futura carga de documentos.',
		product: 'Informe final y recibo de cierre.',
	},
] as const

export function talentoAndinoPhaseIndex(
	snapshot: TalentoAndinoSnapshot,
): number {
	if (!snapshot.state.noticeRead) return 0
	if (snapshot.state.sealedDiagnosis === null) return 1
	if (!snapshot.work.interventionReady) return 2
	if (!snapshot.state.artifactSubmitted) return 3
	return 4
}

export function talentoAndinoRequirements(
	snapshot: TalentoAndinoSnapshot,
): readonly (readonly [string, boolean])[][] {
	const { state, work } = snapshot
	return [
		[
			['Correo del incidente consultado', state.noticeRead],
			['Algún material del servicio revisado', state.materialsSeen.length > 0],
		],
		[['Diagnóstico inicial presentado', state.sealedDiagnosis !== null]],
		[
			[
				'Revisión aplicada o revisión actual confirmada',
				state.appliedRevision.number >= 1 || work.continuedWithInitial,
			],
			['Decisión registrada', Boolean(work.decision.trim())],
			[
				'Paso a verificación confirmado',
				work.interventionReady || state.artifactSubmitted,
			],
		],
		[
			[
				'Comprobaciones propias u omisiones declaradas',
				work.selectedExecutionIds.length > 0 ||
					work.declaredOmissions.length > 0,
			],
			['Interpretación registrada', Boolean(work.interpretation.trim())],
			['Entrega técnica confirmada', state.artifactSubmitted],
		],
		[
			['Informe final presentado', state.reportSubmitted],
			['Recibo de cierre confirmado', Boolean(work.closureReceipt)],
		],
	]
}
