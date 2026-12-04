import {
	BV_REPORT_TITLE,
	type BvExecution,
	type BvQueryConfig,
	type BvSearchStatus,
	buildBvHistoryQuery,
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
	const built = buildBvHistoryQuery(config, sessionId, title)
	if (new TextEncoder().encode(built.sql).length > 4096) {
		return {
			id,
			at,
			session: sessionId,
			title,
			revisionId,
			revisionNumber,
			origin,
			sql: built.sql,
			params: built.params,
			rows: [],
			status: 'technical_error',
			detail: 'La consulta supera el límite de 4096 bytes.',
		}
	}
	try {
		const rows = await bvSqliteClient().query(
			built.sql,
			built.params ?? undefined,
		)
		return {
			id,
			at,
			session: sessionId,
			title,
			revisionId,
			revisionNumber,
			origin,
			sql: built.sql,
			params: built.params,
			rows: loanRows(rows),
			status: 'ok',
		}
	} catch (cause) {
		const technical =
			cause instanceof BvSqlExecutionError && cause.kind === 'technical'
		const status: BvSearchStatus = technical ? 'technical_error' : 'query_error'
		return {
			id,
			at,
			session: sessionId,
			title,
			revisionId,
			revisionNumber,
			origin,
			sql: built.sql,
			params: built.params,
			rows: [],
			status,
			detail: cause instanceof Error ? cause.message : String(cause),
		}
	}
}

export function nextExecutionId(count: number): string {
	return `BV-${String(15 + count).padStart(3, '0')}`
}
