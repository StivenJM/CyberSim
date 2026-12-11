import { DatabaseSync } from 'node:sqlite'
import { BV_SCHEMA, type BvSqlPort } from '@cybersim/exercises'

/**
 * Disposable in-memory SQLite fixture for the simplified BibliotecaViva case.
 * Each verifier call receives a fresh database; nothing touches the project's
 * own data or files.
 */
export function createBibliotecaVivaPort(): BvSqlPort {
	const db = new DatabaseSync(':memory:')
	db.exec(BV_SCHEMA)
	const snapshot = () =>
		JSON.stringify({
			users: db.prepare('SELECT * FROM users ORDER BY student_id').all(),
			books: db.prepare('SELECT * FROM books ORDER BY book_id').all(),
			loans: db.prepare('SELECT * FROM loans ORDER BY loan_id').all(),
		})
	return {
		query(sql, params) {
			const statement = db.prepare(sql)
			if (params === undefined) return statement.all()
			return statement.all(...(params as readonly string[]))
		},
		snapshot,
		close() {
			db.close()
		},
	}
}
