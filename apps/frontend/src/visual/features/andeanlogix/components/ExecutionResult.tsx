import type { AlExecution } from '@cybersim/exercises'

import { useEscenario } from '../../../common/contexts'
import { useAnnotationTarget } from '../../activity-registry/annotationTarget'
import { alBusinessDiffRef, alExecutionRef, alResultRef } from '../activity'
import {
	AL_OPERATION_LABELS,
	alMutationNote,
	alRequestSummary,
	alResultReason,
	alResultTitle,
	alVersionLabel,
} from '../engine'
import styles from '../styles/AndeanLogix.module.css'

function businessJson(value: AlExecution['outcome']['before']): string {
	return JSON.stringify(value, null, 2)
}

export function ExecutionResult({
	execution,
	appliedRevisionId,
	label = 'resultado',
}: {
	readonly execution: AlExecution
	readonly appliedRevisionId: string
	readonly label?: string
}) {
	const { escenario } = useEscenario()
	const executionTarget = useAnnotationTarget(
		escenario
			? [alExecutionRef(escenario, execution.id, `Solicitud ${execution.id}`)]
			: [],
		`Anotación · solicitud ${execution.id}`,
	)
	const resultTarget = useAnnotationTarget(
		escenario
			? [alResultRef(escenario, execution.id, `Resultado ${execution.id}`)]
			: [],
		`Anotación · resultado ${execution.id}`,
	)
	const diffTarget = useAnnotationTarget(
		escenario ? [alBusinessDiffRef(escenario, execution.id)] : [],
		`Anotación · diferencia ${execution.id}`,
	)
	const otherRevision = execution.revisionId !== appliedRevisionId
	const mutation = alMutationNote(execution)

	return (
		<article className={styles.resultCard} aria-label={`Resultado ${label}`}>
			{otherRevision ? (
				<p className={styles.resultOtherRevision}>Resultado de otra revisión</p>
			) : null}
			<header className={styles.resultHeader} {...executionTarget}>
				<strong>{AL_OPERATION_LABELS[execution.action]}</strong>
				<span>{alRequestSummary(execution)}</span>
				<span>
					{execution.id} ·{' '}
					{alVersionLabel({ number: execution.revisionNumber })} ·{' '}
					{execution.origin === 'panel' ? 'Panel interno' : 'Inspector'}
				</span>
			</header>
			<dl className={styles.resultFacts} {...resultTarget}>
				<dt>Resultado</dt>
				<dd>{alResultTitle(execution)}</dd>
				<dt>Motivo técnico</dt>
				<dd>{alResultReason(execution)}</dd>
				<dt>Llegada al servicio</dt>
				<dd>
					{execution.outcome.reachedService
						? 'La petición llegó al servicio.'
						: 'La petición no llegó al servicio.'}
				</dd>
				<dt>Identidad comprobada</dt>
				<dd>
					{execution.outcome.identityChecked
						? 'Sí: el servicio aceptó una sesión vigente del registro.'
						: 'No se comprobó una identidad válida.'}
				</dd>
				<dt>Modo</dt>
				<dd>{execution.maintenance ? 'Mantenimiento' : 'Normal'}</dd>
			</dl>
			{execution.expectation ? (
				<p className={styles.resultExpectation}>
					<strong>Expectativa</strong>{' '}
					{execution.expectationRecordedAfterRun
						? '(registrada después de ejecutar) '
						: ''}
					{execution.expectation}
				</p>
			) : null}
			<div className={styles.resultStates} {...diffTarget}>
				<div>
					<span>Estado anterior</span>
					<pre>{businessJson(execution.outcome.before)}</pre>
				</div>
				<div>
					<span>Estado posterior</span>
					<pre>{businessJson(execution.outcome.after)}</pre>
				</div>
			</div>
			<p className={styles.resultChanges}>
				<strong>Campos cambiados:</strong>{' '}
				{execution.outcome.changedFields.length === 0
					? 'ninguno'
					: execution.outcome.changedFields.join('; ')}
			</p>
			{mutation ? (
				<p
					className={
						execution.outcome.changedFields.length > 0 &&
						execution.outcome.status !== 200
							? styles.resultAlarm
							: styles.resultMuted
					}
				>
					{mutation}
				</p>
			) : null}
			{execution.interpretation ? (
				<p className={styles.resultExpectation}>
					<strong>Interpretación guardada</strong> {execution.interpretation}
				</p>
			) : null}
		</article>
	)
}
