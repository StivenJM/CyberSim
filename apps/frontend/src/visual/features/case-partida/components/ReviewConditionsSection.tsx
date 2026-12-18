import styles from '../styles/CasePartida.module.css'

export type PartidaReviewStatus = 'unchecked' | 'met' | 'not_met' | 'incident'

export interface PartidaReviewConditionResult {
	readonly conditionId: string
	readonly status: 'unchecked' | 'met' | 'not_met' | 'incident'
	readonly summary: string
}

export interface PartidaReviewLike {
	readonly conditions: readonly PartidaReviewConditionResult[]
	readonly incidents?: readonly unknown[]
}

function reviewStatusLabel(status: PartidaReviewStatus): string {
	if (status === 'met') return 'Cumple'
	if (status === 'not_met') return 'No cumple'
	return 'Sin comprobar'
}

function reviewStatusSymbol(status: PartidaReviewStatus): string {
	if (status === 'met') return '✓'
	if (status === 'not_met') return '✕'
	if (status === 'incident') return '!'
	return '○'
}

export function ReviewConditionsSection({
	definitions,
	review,
	summaryFor,
	emptyHint,
	incidentNotice,
	successNote,
}: {
	readonly definitions: readonly {
		readonly id: string
		readonly statement: string
	}[]
	readonly review: PartidaReviewLike | null
	readonly summaryFor?: (result: PartidaReviewConditionResult) => string
	readonly emptyHint?: string
	readonly incidentNotice?: string
	readonly successNote?: string
}) {
	return (
		<section aria-label="Resultados de la revisión">
			<h3>Condiciones de la intervención</h3>
			<ul className={styles.reviewConditions}>
				{definitions.map((definition) => {
					const result = review
						? review.conditions.find(
								(condition) => condition.conditionId === definition.id,
							)
						: undefined
					const status: PartidaReviewStatus = !review
						? 'unchecked'
						: (result?.status ?? 'incident')
					const statusClass =
						status === 'met'
							? styles.done
							: status === 'not_met'
								? styles.failed
								: styles.pending
					return (
						<li key={definition.id} data-status={status}>
							<span className={statusClass} aria-hidden="true">
								{reviewStatusSymbol(status)}
							</span>
							<div className={styles.reviewConditionText}>
								<strong>{definition.statement}</strong>
								<span
									className={`${styles.reviewConditionStatus} ${statusClass}`}
									data-status={status}
								>
									{reviewStatusLabel(status)}
								</span>
								{review && result?.summary ? (
									<p className={styles.muted}>
										{summaryFor ? summaryFor(result) : result.summary}
									</p>
								) : null}
							</div>
						</li>
					)
				})}
			</ul>
			{emptyHint ? <p className={styles.muted}>{emptyHint}</p> : null}
			{review && (review.incidents?.length ?? 0) > 0 && incidentNotice ? (
				<p role="status" className={styles.notice}>
					{incidentNotice}
				</p>
			) : null}
			{review?.conditions.every((condition) => condition.status === 'met') ? (
				<>
					<p role="status" className={styles.reviewSuccess}>
						<strong>Objetivo técnico de la intervención cumplido.</strong>
					</p>
					{successNote ? <p className={styles.muted}>{successNote}</p> : null}
				</>
			) : null}
		</section>
	)
}
