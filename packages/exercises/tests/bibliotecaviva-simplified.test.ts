import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { describe, expect, it } from 'vitest'

import {
	type BibliotecaVivaCaseSnapshot,
	BV_CODE_INITIAL,
	BV_CODE_REFERENCE,
	BV_INITIAL_CONFIG,
	BV_REFERENCE_CONFIG,
	BV_REPORT_TITLE,
	BV_SCHEMA,
	type BvExecution,
	type BvSqlPort,
	type BvSqlPortFactory,
	buildBvHistoryQuery,
	bvClosureMessages,
	createBibliotecaVivaCaseState,
	emptyBibliotecaVivaWork,
	prepareBibliotecaVivaSnapshot,
	runBvSearch,
	verifyBibliotecaVivaSimplified,
} from '../src/index.js'

function createPort(): BvSqlPort {
	const directory = mkdtempSync(join(tmpdir(), 'bv-simple-'))
	const file = join(directory, 'bv.db')
	const writable = new DatabaseSync(file)
	writable.exec(BV_SCHEMA)
	writable.close()
	const db = new DatabaseSync(file)
	const snapshot = () =>
		JSON.stringify({
			loans: db.prepare('SELECT * FROM loans ORDER BY loan_id').all(),
			books: db.prepare('SELECT * FROM books ORDER BY book_id').all(),
			users: db.prepare('SELECT * FROM users ORDER BY student_id').all(),
		})
	return {
		query(sql, params) {
			const statement = db.prepare(sql)
			return params === undefined
				? statement.all()
				: statement.all(...(params as never[]))
		},
		snapshot,
		close() {
			db.close()
			rmSync(directory, { recursive: true, force: true })
		},
	}
}

const createPortFactory: BvSqlPortFactory = () => createPort()

function search(
	config = BV_REFERENCE_CONFIG,
	title = '',
	principal: string | null = 'S101',
) {
	const port = createPort()
	try {
		return runBvSearch(port, { config, title, principal })
	} finally {
		port.close()
	}
}

function execution(
	id: string,
	title: string,
	config = BV_REFERENCE_CONFIG,
	session = 'S101',
	revision: { id: string; number: number } = { id: 'R1', number: 1 },
): BvExecution {
	const result = search(config, title, session)
	return {
		id,
		at: '2026-10-26T10:00:00-05:00',
		session,
		title,
		revisionId: revision.id,
		revisionNumber: revision.number,
		origin: 'student',
		sql: result.sql,
		params: result.params,
		rows: result.rows,
		status: result.status,
		detail: result.detail,
	}
}

function baseSnapshot(): BibliotecaVivaCaseSnapshot {
	const state = {
		...createBibliotecaVivaCaseState(),
		noticeRead: true,
		seedReady: true,
	}
	return {
		state,
		work: emptyBibliotecaVivaWork(),
		revision: 0,
		storageError: null,
	}
}

describe('simplified BibliotecaViva profile', () => {
	it('builds the visible initial query as one interpolated statement', () => {
		const built = buildBvHistoryQuery(BV_INITIAL_CONFIG, 'S101', 'redes')
		expect(built.sql).toContain(
			"WHERE l.student_id = 'S101' AND instr(lower(b.title), lower('redes')) > 0",
		)
		expect(built.params).toBeNull()
		expect(built.interpolated).toEqual(['S101', 'redes'])
		expect(built.sql).not.toContain('\n')
	})

	it('builds the reference query with bound parameters only', () => {
		const built = buildBvHistoryQuery(BV_REFERENCE_CONFIG, 'S101', 'redes')
		expect(built.sql).toBe(
			'SELECT l.loan_id, l.student_id, b.title, b.author, l.loan_date FROM loans l JOIN books b ON b.book_id = l.book_id WHERE l.student_id = ? AND instr(lower(b.title), lower(?)) > 0 ORDER BY l.loan_id',
		)
		expect(built.params).toEqual(['S101', 'redes'])
		expect(built.interpolated).toEqual([])
	})

	it('reproduces the reported entries with real SQLite', () => {
		expect(
			search(BV_INITIAL_CONFIG, 'redes').rows.map((row) => row.loan_id),
		).toEqual([1001, 1003, 1007])
		expect(
			search(BV_INITIAL_CONFIG, 'SQL sin atajos').rows.map(
				(row) => row.loan_id,
			),
		).toEqual([1002])
		expect(
			search(BV_INITIAL_CONFIG, BV_REPORT_TITLE).rows.map((row) => row.loan_id),
		).toEqual([1001, 1002, 1003, 1004, 1005, 1006, 1007])
	})

	it('preserves the routine contract for the reference revision', () => {
		expect(
			search(BV_REFERENCE_CONFIG, '').rows.map((row) => row.loan_id),
		).toEqual([1001, 1002, 1003, 1007])
		expect(
			search(BV_REFERENCE_CONFIG, 'redes').rows.map((row) => row.loan_id),
		).toEqual([1001, 1003, 1007])
		expect(
			search(BV_REFERENCE_CONFIG, 'SQL sin atajos').rows.map(
				(row) => row.loan_id,
			),
		).toEqual([1002])
		expect(
			search(BV_REFERENCE_CONFIG, '%').rows.map((row) => row.loan_id),
		).toEqual([1003])
		expect(search(BV_REFERENCE_CONFIG, 'zzz').rows).toEqual([])
		expect(search(BV_REFERENCE_CONFIG, "O'Reilly").rows).toEqual([])
		expect(
			search(BV_REFERENCE_CONFIG, '', 'S102').rows.map((row) => row.loan_id),
		).toEqual([1004, 1005])
		expect(search(BV_REFERENCE_CONFIG, BV_REPORT_TITLE).rows).toEqual([])
		expect(search(BV_REFERENCE_CONFIG, 'redes', null).status).toBe(
			'unauthenticated',
		)
	})

	it('accepts the reference revision and rejects the initial one', () => {
		const reference = verifyBibliotecaVivaSimplified(
			BV_REFERENCE_CONFIG,
			createPortFactory,
		)
		expect(reference.B).toBe(true)
		expect(reference.Q).toBe(true)
		expect(reference.residualExposure).toBe(false)

		const initial = verifyBibliotecaVivaSimplified(
			BV_INITIAL_CONFIG,
			createPortFactory,
		)
		expect(initial.Q).toBe(false)
		expect(initial.residualExposure).toBe(true)
	})

	it('does not accept stripping apostrophes or truncating as the fix', () => {
		for (const kind of ['strip_apostrophes', 'truncate'] as const) {
			const report = verifyBibliotecaVivaSimplified(
				{ constructor: kind },
				createPortFactory,
			)
			expect(report.Q).toBe(false)
		}
	})
})

describe('simplified BibliotecaViva checkpoints', () => {
	it('freezes diagnosis, technical delivery and report in order', () => {
		const diagnosis = baseSnapshot()
		diagnosis.state = {
			...diagnosis.state,
			sealedDiagnosis: 'El título se inserta dentro de la consulta.',
		}
		diagnosis.work = {
			...diagnosis.work,
			diagnosisDraft: 'El título se inserta dentro de la consulta.',
		}
		const preparedDiagnosis = prepareBibliotecaVivaSnapshot({
			snapshot: diagnosis,
			checkpoint: 'diagnosis',
			serverRevision: 1,
			storedAt: '2026-10-26T10:00:00-05:00',
			createPort: createPortFactory,
		})
		expect(preparedDiagnosis.snapshot.state.sealedDiagnosis).toContain(
			'consulta',
		)

		const routine = execution('BV-018', 'redes')
		const reported = execution('BV-019', BV_REPORT_TITLE)
		const technical = {
			...preparedDiagnosis.snapshot,
			state: {
				...preparedDiagnosis.snapshot.state,
				executions: [routine, reported],
				appliedRevision: {
					id: 'R1',
					number: 1,
					config: BV_REFERENCE_CONFIG,
					code: BV_CODE_REFERENCE,
					label: 'Separar la consulta y sus valores',
					savedAt: '2026-10-26T09:30:00-05:00',
					appliedAt: '2026-10-26T09:31:00-05:00',
				},
				revisions: [],
			},
			work: {
				...preparedDiagnosis.snapshot.work,
				decision: 'Separé la consulta de sus valores.',
				interpretation:
					'La búsqueda habitual y la del reporte conservan su función.',
				interventionReady: true,
				selectedRoutineExecutionId: routine.id,
				selectedReportExecutionId: reported.id,
			},
		}
		const preparedTechnical = prepareBibliotecaVivaSnapshot({
			snapshot: technical,
			previous: preparedDiagnosis.snapshot,
			checkpoint: 'technical',
			serverRevision: 2,
			storedAt: '2026-10-26T10:10:00-05:00',
			createPort: createPortFactory,
		})
		expect(preparedTechnical.snapshot.state.artifactSubmitted).toBe(true)
		expect(preparedTechnical.report?.B).toBe(true)
		expect(preparedTechnical.report?.Q).toBe(true)
		expect(preparedTechnical.snapshot.work.verification?.residualExposure).toBe(
			false,
		)

		const report = {
			...preparedTechnical.snapshot,
			work: {
				...preparedTechnical.snapshot.work,
				reportDraft:
					'El historial volvió a mostrar únicamente los préstamos propios.',
			},
		}
		const preparedReport = prepareBibliotecaVivaSnapshot({
			snapshot: report,
			previous: preparedTechnical.snapshot,
			checkpoint: 'report',
			serverRevision: 3,
			storedAt: '2026-10-26T10:20:00-05:00',
			createPort: createPortFactory,
		})
		expect(preparedReport.snapshot.state.reportSubmitted).toBe(true)
		expect(preparedReport.snapshot.work.reportAt).toBe(
			'2026-10-26T10:20:00-05:00',
		)
	})

	it('rejects tests that do not belong to the applied revision', () => {
		const diagnosis = baseSnapshot()
		diagnosis.state = {
			...diagnosis.state,
			sealedDiagnosis: 'Diagnóstico',
		}
		diagnosis.work = { ...diagnosis.work, diagnosisDraft: 'Diagnóstico' }
		const preparedDiagnosis = prepareBibliotecaVivaSnapshot({
			snapshot: diagnosis,
			checkpoint: 'diagnosis',
			serverRevision: 1,
			storedAt: '2026-10-26T10:00:00-05:00',
			createPort: createPortFactory,
		})
		const routine = execution('BV-020', 'redes', BV_REFERENCE_CONFIG, 'S101', {
			id: 'R0',
			number: 0,
		})
		const reported = execution(
			'BV-021',
			BV_REPORT_TITLE,
			BV_REFERENCE_CONFIG,
			'S101',
			{
				id: 'R0',
				number: 0,
			},
		)
		const technical = {
			...preparedDiagnosis.snapshot,
			state: {
				...preparedDiagnosis.snapshot.state,
				executions: [routine, reported],
				appliedRevision: {
					id: 'R1',
					number: 1,
					config: BV_REFERENCE_CONFIG,
					code: BV_CODE_REFERENCE,
					label: 'Separar la consulta y sus valores',
					savedAt: '2026-10-26T09:30:00-05:00',
					appliedAt: '2026-10-26T09:31:00-05:00',
				},
			},
			work: {
				...preparedDiagnosis.snapshot.work,
				decision: 'Decisión',
				interpretation: 'Interpretación',
				interventionReady: true,
				selectedRoutineExecutionId: routine.id,
				selectedReportExecutionId: reported.id,
			},
		}
		expect(() =>
			prepareBibliotecaVivaSnapshot({
				snapshot: technical,
				previous: preparedDiagnosis.snapshot,
				checkpoint: 'technical',
				serverRevision: 2,
				storedAt: '2026-10-26T10:10:00-05:00',
				createPort: createPortFactory,
			}),
		).toThrow(/revisión aplicada/)
	})

	it('allows an unfavorable technical delivery and explains it with facts', () => {
		const diagnosis = baseSnapshot()
		diagnosis.state = { ...diagnosis.state, sealedDiagnosis: 'Diagnóstico' }
		diagnosis.work = { ...diagnosis.work, diagnosisDraft: 'Diagnóstico' }
		const preparedDiagnosis = prepareBibliotecaVivaSnapshot({
			snapshot: diagnosis,
			checkpoint: 'diagnosis',
			serverRevision: 1,
			storedAt: '2026-10-26T10:00:00-05:00',
			createPort: createPortFactory,
		})
		const routine = execution('BV-022', 'redes', BV_INITIAL_CONFIG)
		const reported = execution('BV-023', BV_REPORT_TITLE, BV_INITIAL_CONFIG)
		const technical = {
			...preparedDiagnosis.snapshot,
			state: {
				...preparedDiagnosis.snapshot.state,
				executions: [routine, reported],
				appliedRevision: {
					id: 'R1',
					number: 1,
					config: BV_INITIAL_CONFIG,
					code: BV_CODE_INITIAL,
					label: 'Construir la consulta como texto',
					savedAt: '2026-10-26T09:30:00-05:00',
					appliedAt: '2026-10-26T09:31:00-05:00',
				},
			},
			work: {
				...preparedDiagnosis.snapshot.work,
				decision: 'Mantener la consulta',
				interpretation: 'Observé préstamos ajenos.',
				interventionReady: true,
				selectedRoutineExecutionId: routine.id,
				selectedReportExecutionId: reported.id,
			},
		}
		const prepared = prepareBibliotecaVivaSnapshot({
			snapshot: technical,
			previous: preparedDiagnosis.snapshot,
			checkpoint: 'technical',
			serverRevision: 2,
			storedAt: '2026-10-26T10:10:00-05:00',
			createPort: createPortFactory,
		})
		expect(prepared.snapshot.state.artifactSubmitted).toBe(true)
		expect(prepared.report?.residualExposure).toBe(true)
		const messages = bvClosureMessages(prepared.report)
		expect(messages.join(' ')).toMatch(/todavía permitió consultar préstamos/)
	})
})
