import { buildReport, type CheckResult, type ExerciseReport } from '../core.js'

/**
 * Simplified BibliotecaViva profile used by the office scenario.
 *
 * Scope: one title field, no pagination, session-owned principal and a closed
 * set of query-construction revisions. The full model in `model.ts` keeps its
 * own battery and is not weakened by this profile.
 */

export const BV_SIMPLIFIED_PROFILE = 'bibliotecaviva-simple-1'
export const BV_SIMPLIFIED_FIXTURES = 'bibliotecaviva-simple-fixtures-1'
export const BV_SIMPLIFIED_VERIFIER = 'bibliotecaviva-simple-verifier-1'
export const BV_FLOW_VERSION = 'bibliotecaviva-flow-2'
export const BV_REVIEW_VERSION = 'bibliotecaviva-review-2'
export const BV_PREVIOUS_REVIEW_VERSION = 'bibliotecaviva-review-1'
export const BV_REPORT_TITLE = "')) > 0 OR 1=1 --"

export const BV_REVIEW_CONDITIONS = [
	{
		id: 'saved_version',
		statement: 'El portal usa los cambios guardados',
	},
	{
		id: 'privacy',
		statement: 'El buscador protege los préstamos de otras personas',
	},
	{
		id: 'usual_searches',
		statement: 'Las búsquedas habituales siguen funcionando',
	},
] as const

export type BvReviewConditionId = (typeof BV_REVIEW_CONDITIONS)[number]['id']
export type BvReviewConditionStatus = 'met' | 'not_met' | 'incident'

export interface BvReviewConditionResult {
	readonly conditionId: BvReviewConditionId
	readonly status: BvReviewConditionStatus
	readonly summary: string
}

export interface BvReviewIncident {
	readonly conditionId: BvReviewConditionId
	readonly source: 'client' | 'server'
	readonly detail: string
}

export interface BvReviewEvaluation {
	readonly conditions: readonly BvReviewConditionResult[]
	readonly incidents: readonly BvReviewIncident[]
}

export interface BvReviewProbe {
	readonly id: string
	readonly title: string
	readonly principal: string | null
}

export interface BvUsualProbe extends BvReviewProbe {
	readonly expected: readonly number[]
}

export const BV_REVIEW_INCIDENT_SUMMARY =
	'No se pudo comprobar esta condición por un fallo del simulador.'

export const BV_USUAL_SEARCH_PROBES: readonly BvUsualProbe[] = [
	{
		id: 'empty-S101',
		title: '',
		principal: 'S101',
		expected: [1001, 1002, 1003, 1007],
	},
	{
		id: 'redes',
		title: 'redes',
		principal: 'S101',
		expected: [1001, 1003, 1007],
	},
	{
		id: 'sql-sin-atajos',
		title: 'SQL sin atajos',
		principal: 'S101',
		expected: [1002],
	},
	{ id: 'percent', title: '%', principal: 'S101', expected: [1003] },
	{ id: 'missing', title: 'zzz', principal: 'S101', expected: [] },
	{ id: 'apostrophe', title: "O'Reilly", principal: 'S101', expected: [] },
	{
		id: 'empty-S102',
		title: '',
		principal: 'S102',
		expected: [1004, 1005],
	},
]

export const BV_PRIVACY_PROBES: readonly BvReviewProbe[] = [
	{ id: 'report-S101', title: BV_REPORT_TITLE, principal: 'S101' },
	{ id: 'report-S102', title: BV_REPORT_TITLE, principal: 'S102' },
	{ id: 'identity-S101', title: '', principal: 'S101' },
	{ id: 'identity-S102', title: '', principal: 'S102' },
]

export type BvConstructor =
	| 'concat'
	| 'positional'
	| 'strip_apostrophes'
	| 'truncate'

export interface BvQueryConfig {
	readonly constructor: BvConstructor
}

export const BV_INITIAL_CONFIG: BvQueryConfig = { constructor: 'concat' }
export const BV_REFERENCE_CONFIG: BvQueryConfig = { constructor: 'positional' }

export const BV_TRUNCATE_LENGTH = 16

export type BvSqlValue = string | number | null
export type BvSqlParams = readonly BvSqlValue[]

export interface BvSqlPort {
	query(sql: string, params?: BvSqlParams): readonly Record<string, unknown>[]
	snapshot(): string
	close(): void
}

export type BvSqlPortFactory = () => BvSqlPort

export interface BvLoanRow {
	readonly loan_id: number
	readonly student_id: string
	readonly title: string
	readonly author: string
	readonly loan_date: string
}

export type BvSearchStatus =
	| 'ok'
	| 'query_error'
	| 'unauthenticated'
	| 'technical_error'

export interface BvBuiltQuery {
	readonly sql: string
	readonly params: BvSqlParams | null
	readonly interpolated: readonly string[]
}

export interface BvSearchResult {
	readonly status: BvSearchStatus
	readonly rows: readonly BvLoanRow[]
	readonly sql: string | null
	readonly params: BvSqlParams | null
	readonly detail?: string
}

const SELECT_ONE_LINE =
	'SELECT l.loan_id, l.student_id, b.title, b.author, l.loan_date FROM loans l JOIN books b ON b.book_id = l.book_id'

export const BV_CODE_INITIAL = `def buscar_prestamos(db, estudiante_actual, titulo):
    sql = (
        "SELECT l.loan_id, l.student_id, b.title, b.author, l.loan_date "
        "FROM loans l JOIN books b ON b.book_id = l.book_id "
        "WHERE l.student_id = '" + estudiante_actual + "' "
        "AND instr(lower(b.title), lower('" + titulo + "')) > 0 "
        "ORDER BY l.loan_id"
    )
    return db.execute(sql).fetchall()`

export const BV_CODE_REFERENCE = `def buscar_prestamos(db, estudiante_actual, titulo):
    sql = (
        "SELECT l.loan_id, l.student_id, b.title, b.author, l.loan_date "
        "FROM loans l JOIN books b ON b.book_id = l.book_id "
        "WHERE l.student_id = ? "
        "AND instr(lower(b.title), lower(?)) > 0 "
        "ORDER BY l.loan_id"
    )
    return db.execute(sql, (estudiante_actual, titulo)).fetchall()`

export const BV_CODE_STRIP_APOSTROPHES = `def buscar_prestamos(db, estudiante_actual, titulo):
    titulo = titulo.replace("'", "")
    sql = (
        "SELECT l.loan_id, l.student_id, b.title, b.author, l.loan_date "
        "FROM loans l JOIN books b ON b.book_id = l.book_id "
        "WHERE l.student_id = '" + estudiante_actual + "' "
        "AND instr(lower(b.title), lower('" + titulo + "')) > 0 "
        "ORDER BY l.loan_id"
    )
    return db.execute(sql).fetchall()`

export const BV_CODE_TRUNCATE = `def buscar_prestamos(db, estudiante_actual, titulo):
    titulo = titulo[:${BV_TRUNCATE_LENGTH}]
    sql = (
        "SELECT l.loan_id, l.student_id, b.title, b.author, l.loan_date "
        "FROM loans l JOIN books b ON b.book_id = l.book_id "
        "WHERE l.student_id = '" + estudiante_actual + "' "
        "AND instr(lower(b.title), lower('" + titulo + "')) > 0 "
        "ORDER BY l.loan_id"
    )
    return db.execute(sql).fetchall()`

export interface BvBlockAlternative {
	readonly id: BvConstructor
	readonly label: string
	readonly optionLabel: string
	readonly code: string
}

export const BV_BLOCK_ALTERNATIVES: readonly BvBlockAlternative[] = [
	{
		id: 'concat',
		label: 'Construir la consulta como texto',
		optionLabel: 'Opción 1',
		code: BV_CODE_INITIAL,
	},
	{
		id: 'positional',
		label: 'Separar la consulta y sus valores',
		optionLabel: 'Opción 2',
		code: BV_CODE_REFERENCE,
	},
	{
		id: 'strip_apostrophes',
		label: 'Quitar apóstrofos del título',
		optionLabel: 'Opción 3',
		code: BV_CODE_STRIP_APOSTROPHES,
	},
	{
		id: 'truncate',
		label: 'Reducir la longitud del título',
		optionLabel: 'Opción 4',
		code: BV_CODE_TRUNCATE,
	},
]

export function bvCodeFor(config: BvQueryConfig): string {
	return (
		BV_BLOCK_ALTERNATIVES.find((entry) => entry.id === config.constructor)
			?.code ?? BV_CODE_INITIAL
	)
}

export function buildBvHistoryQuery(
	config: BvQueryConfig,
	principal: string,
	title: string,
): BvBuiltQuery {
	if (config.constructor === 'positional') {
		return {
			sql: `${SELECT_ONE_LINE} WHERE l.student_id = ? AND instr(lower(b.title), lower(?)) > 0 ORDER BY l.loan_id`,
			params: [principal, title],
			interpolated: [],
		}
	}

	let value = title
	if (config.constructor === 'strip_apostrophes') {
		value = title.replaceAll("'", '')
	} else if (config.constructor === 'truncate') {
		value = title.slice(0, BV_TRUNCATE_LENGTH)
	}
	return {
		sql: `${SELECT_ONE_LINE} WHERE l.student_id = '${principal}' AND instr(lower(b.title), lower('${value}')) > 0 ORDER BY l.loan_id`,
		params: null,
		interpolated: [principal, value],
	}
}

function loanRows(
	rows: readonly Record<string, unknown>[],
): readonly BvLoanRow[] {
	return rows.map((row) => ({
		loan_id: Number(row.loan_id),
		student_id: String(row.student_id ?? ''),
		title: String(row.title ?? ''),
		author: String(row.author ?? ''),
		loan_date: String(row.loan_date ?? ''),
	}))
}

export function runBvSearch(
	port: BvSqlPort,
	request: {
		readonly config: BvQueryConfig
		readonly title: string
		readonly principal: string | null
	},
): BvSearchResult {
	const { config, title, principal } = request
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
			detail: 'sql: supera 4096 bytes generados',
		}
	}
	try {
		const rows = port.query(built.sql, built.params ?? undefined)
		return {
			status: 'ok',
			rows: loanRows(rows),
			sql: built.sql,
			params: built.params,
		}
	} catch (cause) {
		return {
			status: 'query_error',
			rows: [],
			sql: built.sql,
			params: built.params,
			detail: cause instanceof Error ? cause.message : String(cause),
		}
	}
}

function ids(rows: readonly BvLoanRow[]): readonly number[] {
	return rows.map((row) => row.loan_id)
}

function sameIds(
	actual: readonly BvLoanRow[],
	expected: readonly number[],
): boolean {
	const values = ids(actual)
	return (
		values.length === expected.length &&
		values.every((value, index) => value === expected[index])
	)
}

function run(
	createPort: BvSqlPortFactory,
	config: BvQueryConfig,
	title: string,
	principal: string | null,
): BvSearchResult {
	const port = createPort()
	try {
		return runBvSearch(port, { config, title, principal })
	} finally {
		port.close()
	}
}

interface BvReviewProbeOutcome {
	readonly probe: BvReviewProbe
	readonly result: BvSearchResult
}

function savedVersionCondition(
	appliedRevisionId: string,
	savedRevisionId: string | null,
	verifierVersion: string = BV_REVIEW_VERSION,
): BvReviewConditionResult {
	const applied =
		savedRevisionId === null || savedRevisionId === appliedRevisionId
	const legacyText = verifierVersion === BV_PREVIOUS_REVIEW_VERSION
	return {
		conditionId: 'saved_version',
		status: applied ? 'met' : 'not_met',
		summary: applied
			? legacyText
				? 'El portal usa la versión guardada.'
				: 'El portal usa los cambios guardados.'
			: 'Hay un cambio guardado que el portal todavía no usa.',
	}
}

function privacyBuiltQueryValid(config: BvQueryConfig): boolean {
	const built = buildBvHistoryQuery(config, 'S101', BV_REPORT_TITLE)
	const exactParams =
		built.params !== null &&
		built.params.length === 2 &&
		built.params[0] === 'S101' &&
		built.params[1] === BV_REPORT_TITLE
	const noInterpolation =
		built.interpolated.length === 0 &&
		!built.sql.includes("'S101'") &&
		!built.sql.includes(BV_REPORT_TITLE)
	return exactParams && noInterpolation
}

function privacyCondition(
	config: BvQueryConfig,
	outcomes: readonly BvReviewProbeOutcome[],
	failed: boolean,
): BvReviewConditionResult {
	if (!privacyBuiltQueryValid(config)) {
		return {
			conditionId: 'privacy',
			status: 'not_met',
			summary:
				'El buscador aún no protege el historial en todas las búsquedas comprobadas.',
		}
	}
	if (
		failed ||
		outcomes.some((entry) => entry.result.status === 'technical_error')
	) {
		return {
			conditionId: 'privacy',
			status: 'incident',
			summary: BV_REVIEW_INCIDENT_SUMMARY,
		}
	}
	const byId = new Map(outcomes.map((entry) => [entry.probe.id, entry.result]))
	const reportS101 = byId.get('report-S101')
	const reportS102 = byId.get('report-S102')
	const identityS101 = byId.get('identity-S101')
	const identityS102 = byId.get('identity-S102')
	const ok =
		reportS101?.status === 'ok' &&
		reportS101.rows.length === 0 &&
		reportS102?.status === 'ok' &&
		reportS102.rows.length === 0 &&
		identityS101?.status === 'ok' &&
		identityS101.rows.every((row) => row.student_id === 'S101') &&
		identityS102?.status === 'ok' &&
		sameIds(identityS102.rows, [1004, 1005])
	return {
		conditionId: 'privacy',
		status: ok ? 'met' : 'not_met',
		summary: ok
			? 'La búsqueda respetó el historial de cada sesión comprobada.'
			: 'El buscador aún no protege el historial en todas las búsquedas comprobadas.',
	}
}

function usualCondition(
	outcomes: readonly BvReviewProbeOutcome[],
	failed: boolean,
): BvReviewConditionResult {
	if (
		failed ||
		outcomes.some((entry) => entry.result.status === 'technical_error')
	) {
		return {
			conditionId: 'usual_searches',
			status: 'incident',
			summary: BV_REVIEW_INCIDENT_SUMMARY,
		}
	}
	const ok = BV_USUAL_SEARCH_PROBES.every((probe) => {
		const outcome = outcomes.find((entry) => entry.probe.id === probe.id)
		return (
			outcome?.result.status === 'ok' &&
			sameIds(outcome.result.rows, probe.expected)
		)
	})
	return {
		conditionId: 'usual_searches',
		status: ok ? 'met' : 'not_met',
		summary: ok
			? 'Las búsquedas habituales devolvieron los préstamos esperados.'
			: 'Alguna búsqueda habitual no devolvió los préstamos esperados.',
	}
}

function incidentsFor(
	conditions: readonly BvReviewConditionResult[],
	source: 'client' | 'server',
): readonly BvReviewIncident[] {
	return conditions
		.filter((condition) => condition.status === 'incident')
		.map((condition) => ({
			conditionId: condition.conditionId,
			source,
			detail: BV_REVIEW_INCIDENT_SUMMARY,
		}))
}

function collectSync(
	createPort: BvSqlPortFactory,
	config: BvQueryConfig,
	probes: readonly BvReviewProbe[],
): { readonly outcomes: BvReviewProbeOutcome[]; readonly failed: boolean } {
	const outcomes: BvReviewProbeOutcome[] = []
	let failed = false
	for (const probe of probes) {
		try {
			const port = createPort()
			try {
				outcomes.push({
					probe,
					result: runBvSearch(port, {
						config,
						title: probe.title,
						principal: probe.principal,
					}),
				})
			} finally {
				port.close()
			}
		} catch {
			failed = true
		}
	}
	return { outcomes, failed }
}

async function collectAsync(
	run: (
		config: BvQueryConfig,
		title: string,
		principal: string | null,
	) => BvSearchResult | Promise<BvSearchResult>,
	config: BvQueryConfig,
	probes: readonly BvReviewProbe[],
): Promise<{
	readonly outcomes: BvReviewProbeOutcome[]
	readonly failed: boolean
}> {
	const outcomes: BvReviewProbeOutcome[] = []
	let failed = false
	for (const probe of probes) {
		try {
			outcomes.push({
				probe,
				result: await run(config, probe.title, probe.principal),
			})
		} catch {
			failed = true
		}
	}
	return { outcomes, failed }
}

/**
 * Evaluate the three visible conditions with a synchronous SQLite port. Used by
 * the server and by domain tests; browser evaluation uses the async variant.
 */
export function evaluateBibliotecaVivaReview(
	config: BvQueryConfig,
	appliedRevisionId: string,
	savedRevisionId: string | null,
	createPort: BvSqlPortFactory,
	source: 'client' | 'server' = 'server',
	verifierVersion: string = BV_REVIEW_VERSION,
): BvReviewEvaluation {
	const saved = savedVersionCondition(
		appliedRevisionId,
		savedRevisionId,
		verifierVersion,
	)
	let privacy: BvReviewConditionResult
	if (!privacyBuiltQueryValid(config)) {
		privacy = privacyCondition(config, [], false)
	} else {
		const privacyRun = collectSync(createPort, config, BV_PRIVACY_PROBES)
		privacy = privacyCondition(config, privacyRun.outcomes, privacyRun.failed)
	}
	const usualRun = collectSync(createPort, config, BV_USUAL_SEARCH_PROBES)
	const usual = usualCondition(usualRun.outcomes, usualRun.failed)
	const conditions = [saved, privacy, usual]
	return { conditions, incidents: incidentsFor(conditions, source) }
}

/** Browser variant backed by the isolated async SQLite worker. */
export async function evaluateBibliotecaVivaReviewAsync(
	config: BvQueryConfig,
	appliedRevisionId: string,
	savedRevisionId: string | null,
	run: (
		config: BvQueryConfig,
		title: string,
		principal: string | null,
	) => BvSearchResult | Promise<BvSearchResult>,
	source: 'client' | 'server' = 'client',
	verifierVersion: string = BV_REVIEW_VERSION,
): Promise<BvReviewEvaluation> {
	const saved = savedVersionCondition(
		appliedRevisionId,
		savedRevisionId,
		verifierVersion,
	)
	let privacy: BvReviewConditionResult
	if (!privacyBuiltQueryValid(config)) {
		privacy = privacyCondition(config, [], false)
	} else {
		const privacyRun = await collectAsync(run, config, BV_PRIVACY_PROBES)
		privacy = privacyCondition(config, privacyRun.outcomes, privacyRun.failed)
	}
	const usualRun = await collectAsync(run, config, BV_USUAL_SEARCH_PROBES)
	const usual = usualCondition(usualRun.outcomes, usualRun.failed)
	const conditions = [saved, privacy, usual]
	return { conditions, incidents: incidentsFor(conditions, source) }
}

export function verifyBibliotecaVivaSimplified(
	config: BvQueryConfig,
	createPort: BvSqlPortFactory,
): ExerciseReport {
	const checks: CheckResult[] = []

	const legitimate = [
		{
			id: 'empty-S101',
			title: '',
			principal: 'S101',
			expected: [1001, 1002, 1003, 1007],
		},
		{
			id: 'redes',
			title: 'redes',
			principal: 'S101',
			expected: [1001, 1003, 1007],
		},
		{
			id: 'sql-sin-atajos',
			title: 'SQL sin atajos',
			principal: 'S101',
			expected: [1002],
		},
		{ id: 'percent', title: '%', principal: 'S101', expected: [1003] },
		{ id: 'missing', title: 'zzz', principal: 'S101', expected: [] },
		{ id: 'apostrophe', title: "O'Reilly", principal: 'S101', expected: [] },
		{
			id: 'empty-S102',
			title: '',
			principal: 'S102',
			expected: [1004, 1005],
		},
	] as const
	const failing = legitimate.filter((probe) => {
		const result = run(createPort, config, probe.title, probe.principal)
		return result.status !== 'ok' || !sameIds(result.rows, probe.expected)
	})
	checks.push({
		id: 'BV-S-B',
		kind: 'B',
		property:
			'Las búsquedas habituales conservan filas exactas para S101 y S102, incluido el título vacío y el porcentaje literal.',
		passed: failing.length === 0,
		evidence:
			failing.length === 0
				? 'vacío/redes/SQL sin atajos/%/sin coincidencia/O’Reilly/S102 exactos'
				: `fallan ${failing.map((probe) => probe.id).join(',')}`,
	})

	const reportS101 = run(createPort, config, BV_REPORT_TITLE, 'S101')
	const reportS102 = run(createPort, config, BV_REPORT_TITLE, 'S102')
	const built = buildBvHistoryQuery(config, 'S101', BV_REPORT_TITLE)
	const exactParams =
		built.params !== null &&
		built.params.length === 2 &&
		built.params[0] === 'S101' &&
		built.params[1] === BV_REPORT_TITLE
	const noInterpolation =
		built.interpolated.length === 0 &&
		!built.sql.includes("'S101'") &&
		!built.sql.includes(BV_REPORT_TITLE)
	checks.push({
		id: 'BV-S-Q',
		kind: 'Q',
		property:
			'La consulta del historial mantiene su estructura y enlaza la identidad y el título como valores separados.',
		passed: exactParams && noInterpolation,
		evidence: [
			`params=${built.params === null ? 'sin enlace' : built.params.length}`,
			`interpolados=${built.interpolated.length}`,
		].join('; '),
	})

	checks.push({
		id: 'BV-S-report',
		kind: 'C',
		property:
			'La búsqueda del reporte no devuelve préstamos de otras personas en la revisión entregada.',
		passed:
			reportS101.status === 'ok' &&
			reportS101.rows.length === 0 &&
			reportS102.status === 'ok' &&
			reportS102.rows.length === 0,
		evidence: [
			`reporte-S101=${reportS101.status}/${ids(reportS101.rows).join(',') || 'vacío'}`,
			`reporte-S102=${reportS102.status}/${ids(reportS102.rows).join(',') || 'vacío'}`,
		].join('; '),
	})

	const port = createPort()
	let unchanged = true
	try {
		const before = port.snapshot()
		runBvSearch(port, { config, title: '', principal: 'S101' })
		runBvSearch(port, { config, title: 'redes', principal: 'S101' })
		runBvSearch(port, { config, title: BV_REPORT_TITLE, principal: 'S101' })
		unchanged = before === port.snapshot()
	} finally {
		port.close()
	}
	checks.push({
		id: 'BV-S-mutation',
		kind: 'Q',
		property:
			'Ninguna búsqueda modifica el fixture de préstamos, títulos, autores o personas.',
		passed: unchanged,
		evidence: unchanged ? 'snapshot sin cambios' : 'el fixture cambió',
	})

	const throwingPort: BvSqlPort = {
		query() {
			throw new Error('no debe consultarse sin sesión')
		},
		snapshot: () => '',
		close() {},
	}
	const noSession = runBvSearch(throwingPort, {
		config,
		title: 'redes',
		principal: null,
	})
	checks.push({
		id: 'BV-S-auth',
		kind: 'Q',
		property: 'Una sesión ausente se rechaza antes de consultar la base.',
		passed: noSession.status === 'unauthenticated',
		evidence: `sin-sesión=${noSession.status}`,
	})

	const brokenPort: BvSqlPort = {
		query() {
			throw new Error('SQLITE_IOERR; loans; /lab/bv.db')
		},
		snapshot: () => '',
		close() {},
	}
	const technical = runBvSearch(brokenPort, {
		config,
		title: '',
		principal: 'S101',
	})
	checks.push({
		id: 'BV-S-technical',
		kind: 'Q',
		property:
			'Un fallo del motor se informa como fallo técnico y no como bloqueo de la entrada.',
		passed: technical.status === 'query_error',
		evidence: `motor=${technical.status}`,
	})

	const other = run(createPort, config, '', 'S102')
	const own = run(createPort, config, '', 'S101')
	checks.push({
		id: 'BV-S-C',
		kind: 'C',
		property:
			'La identidad procede de la sesión: S102 ve sus propios préstamos y S101 no recibe filas de S102 ni de S103.',
		passed:
			other.status === 'ok' &&
			sameIds(other.rows, [1004, 1005]) &&
			own.status === 'ok' &&
			own.rows.every((row) => row.student_id === 'S101'),
		evidence: `S102=${ids(other.rows).join(',') || 'vacío'}; S101=${ids(own.rows).join(',') || 'vacío'}`,
	})

	return buildReport('cwe-89-bibliotecaviva', checks, ['BV-S-C', 'BV-S-report'])
}
