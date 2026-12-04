import { BV_SCHEMA } from '@cybersim/exercises'
import initSqlJs, { type Database, type SqlJsStatic } from 'sql.js'
import wasmUrl from 'sql.js/dist/sql-wasm.wasm?url'

interface WorkerRequest {
	readonly id: number
	readonly type: 'query'
	readonly sql: string
	readonly params?: readonly (string | number | null)[]
}

interface WorkerResponse {
	readonly id: number
	readonly ok: boolean
	readonly kind?: 'query' | 'technical'
	readonly rows?: readonly Record<string, unknown>[]
	readonly error?: string
}

let sqlPromise: Promise<SqlJsStatic> | null = null

function loadSql(): Promise<SqlJsStatic> {
	sqlPromise ??= initSqlJs({ locateFile: () => wasmUrl })
	return sqlPromise
}

function runQuery(
	SQL: SqlJsStatic,
	request: WorkerRequest,
): readonly Record<string, unknown>[] {
	let db: Database | null = new SQL.Database()
	try {
		db.run(BV_SCHEMA)
		const statement = db.prepare(request.sql)
		try {
			if (request.params) statement.bind(request.params as never)
			const rows: Record<string, unknown>[] = []
			while (statement.step()) {
				rows.push(statement.getAsObject() as Record<string, unknown>)
			}
			return rows
		} finally {
			statement.free()
		}
	} finally {
		db?.close()
		db = null
	}
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
	const request = event.data
	if (request?.type !== 'query') return
	try {
		const SQL = await loadSql()
		try {
			const rows = runQuery(SQL, request)
			self.postMessage({
				id: request.id,
				ok: true,
				rows,
			} satisfies WorkerResponse)
		} catch (cause) {
			self.postMessage({
				id: request.id,
				ok: false,
				kind: 'query',
				error: cause instanceof Error ? cause.message : String(cause),
			} satisfies WorkerResponse)
		}
	} catch (cause) {
		self.postMessage({
			id: request.id,
			ok: false,
			kind: 'technical',
			error: cause instanceof Error ? cause.message : String(cause),
		} satisfies WorkerResponse)
	}
}
