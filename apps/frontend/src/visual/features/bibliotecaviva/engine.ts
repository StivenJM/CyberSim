import {
	BV_REPORT_TITLE,
	type BvExecution,
	type BvQueryConfig,
	type BvReviewEvaluation,
	type BvSearchResult,
	type BvSearchStatus,
	buildBvHistoryQuery,
	evaluateBibliotecaVivaReviewAsync,
} from '@cybersim/exercises'

import { BvSqlExecutionError, bvSqliteClient } from './db/sqliteClient'

export const BV_SEED_TITLES = [
	'redes',
	'SQL sin atajos',
	BV_REPORT_TITLE,
] as const
export const BV_SEED_TIMES = ['09:08', '09:09', '09:10'] as const

function loanRows(
	rows: readonly Record<string, unknown>[],
): BvExecution['rows'] {
	return rows.map((row) => ({
		loan_id: Number(row.loan_id),
		student_id: String(row.student_id ?? ''),
		title: String(row.title ?? ''),
		author: String(row.author ?? ''),
		loan_date: String(row.loan_date ?? ''),
	}))
}

export async function runBvSearchInBrowser(
	config: BvQueryConfig,
	title: string,
	principal: string | null,
): Promise<BvSearchResult> {
	if (principal === null || principal === '') {
		return {
			status: 'unauthenticated',
			rows: [],
			sql: null,
			params: null,
		}
	}
	const built = buildBvHistoryQuery(config, principal, title)
	if (new TextEncoder().encode(built.sql).length > 4096) {
		return {
			status: 'technical_error',
			rows: [],
			sql: built.sql,
			params: built.params,
			detail: 'La consulta supera el límite de 4096 bytes.',
		}
	}
	try {
		const rows = await bvSqliteClient().query(
			built.sql,
			built.params ?? undefined,
		)
		return {
			status: 'ok',
			rows: loanRows(rows),
			sql: built.sql,
			params: built.params,
		}
	} catch (cause) {
		const technical =
			!(cause instanceof BvSqlExecutionError) || cause.kind === 'technical'
		const status: BvSearchStatus = technical ? 'technical_error' : 'query_error'
		return {
			status,
			rows: [],
			sql: built.sql,
			params: built.params,
			detail: cause instanceof Error ? cause.message : String(cause),
		}
	}
}

export function evaluateBvReviewInBrowser(
	config: BvQueryConfig,
	appliedRevisionId: string,
	savedRevisionId: string | null,
): Promise<BvReviewEvaluation> {
	return evaluateBibliotecaVivaReviewAsync(
		config,
		appliedRevisionId,
		savedRevisionId,
		(currentConfig, title, principal) =>
			runBvSearchInBrowser(currentConfig, title, principal),
		'client',
	)
}

export async function executeBvSearch(input: {
	readonly id: string
	readonly at: string
	readonly config: BvQueryConfig
	readonly title: string
	readonly sessionId: string | null
	readonly revisionId: string
	readonly revisionNumber: number
	readonly origin: BvExecution['origin']
}): Promise<BvExecution> {
	const {
		id,
		at,
		config,
		title,
		sessionId,
		revisionId,
		revisionNumber,
		origin,
	} = input
	if (sessionId === null) {
		return {
			id,
			at,
			session: null,
			title,
			revisionId,
			revisionNumber,
			origin,
			sql: null,
			params: null,
			rows: [],
			status: 'unauthenticated',
			detail: 'La consulta se rechazó antes de acceder a la base.',
		}
	}
	const result = await runBvSearchInBrowser(config, title, sessionId)
	return {
		id,
		at,
		session: sessionId,
		title,
		revisionId,
		revisionNumber,
		origin,
		sql: result.sql,
		params: result.params,
		rows: result.rows,
		status: result.status,
		detail: result.detail,
	}
}

export function nextExecutionId(count: number): string {
	return `BV-${String(15 + count).padStart(3, '0')}`
}
