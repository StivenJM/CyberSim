import { spawn, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { Client } from 'pg'
import { assertDisposableTestDatabaseUrl } from './safety.mjs'

const root = fileURLToPath(new URL('../../', import.meta.url))
const HARD_BUDGET_MS = 180_000
const CLEANUP_RESERVE_MS = 8_000
const TARGET_MS = 120_000
const requestedBudget = Number(
	process.env.INTEGRATION_BUDGET_MS || HARD_BUDGET_MS,
)
const budgetMs = Math.min(
	Number.isFinite(requestedBudget) && requestedBudget > 0
		? requestedBudget
		: HARD_BUDGET_MS,
	HARD_BUDGET_MS,
)
const id = randomBytes(12).toString('hex')
const containerName = `cybersim-test-${id}`
const databaseName = `cybersim_test_${id}`
const reportDir =
	process.env.INTEGRATION_REPORT_DIR ||
	path.join(os.tmpdir(), `cybersim-integration-${id}`)
const phases = []
const activeChildren = new Set()
let containerStarted = false
let cleanupDone = false

function log(message) {
	console.log(`[integration] ${message}`)
}

async function phase(name, work) {
	const started = Date.now()
	try {
		return await work()
	} finally {
		phases.push({ name, ms: Date.now() - started })
	}
}

async function freePort() {
	return new Promise((resolve, reject) => {
		const server = net.createServer()
		server.once('error', reject)
		server.listen(0, '127.0.0.1', () => {
			const address = server.address()
			if (!address || typeof address === 'string') {
				server.close(() => reject(new Error('sin puerto libre')))
				return
			}
			const { port } = address
			server.close(() => resolve(port))
		})
	})
}

function dockerSync(args, timeout = 30_000) {
	const result = spawnSync('docker', args, {
		cwd: root,
		encoding: 'utf8',
		timeout,
	})
	if (result.status !== 0)
		throw new Error(
			`docker ${args.slice(0, 2).join(' ')} falló: ${(result.stderr || result.stdout || '').trim()}`,
		)
	return (result.stdout || '').trim()
}

function stopProcessTree(child) {
	if (!child || child.exitCode !== null || child.killed) return
	if (process.platform === 'win32') {
		spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], {
			stdio: 'ignore',
			timeout: 5000,
		})
	} else {
		try {
			process.kill(-child.pid, 'SIGKILL')
		} catch {
			try {
				child.kill('SIGKILL')
			} catch {
				/* already exited */
			}
		}
	}
}

function killActiveChildren() {
	for (const child of activeChildren) stopProcessTree(child)
	activeChildren.clear()
}

async function runCommand(command, args, options = {}) {
	const {
		env,
		cwd = root,
		deadline,
		logName,
		reserveMs = CLEANUP_RESERVE_MS,
	} = options
	const remaining = deadline - reserveMs - Date.now()
	if (remaining <= 0)
		throw Object.assign(
			new Error(`INTEGRATION_TIME_BUDGET_EXCEEDED antes de ${logName}`),
			{ code: 'INTEGRATION_TIME_BUDGET_EXCEEDED' },
		)
	const isWindows = process.platform === 'win32'
	const executable = isWindows ? `${command}.cmd` : command
	const logPath = path.join(reportDir, `${logName}.log`)
	const output = []
	const quote = (value) =>
		/[\s"]/u.test(value) ? `"${value.replace(/"/g, '\\"')}"` : value
	const child = isWindows
		? spawn(
				process.env.ComSpec || 'cmd.exe',
				['/d', '/s', '/c', [executable, ...args.map(quote)].join(' ')],
				{
					cwd,
					env,
					detached: false,
					stdio: ['ignore', 'pipe', 'pipe'],
				},
			)
		: spawn(command, args, {
				cwd,
				env,
				detached: true,
				stdio: ['ignore', 'pipe', 'pipe'],
			})
	activeChildren.add(child)
	let timedOut = false
	const timer = setTimeout(() => {
		timedOut = true
		stopProcessTree(child)
	}, remaining)
	const collect = (chunk) => {
		const text = chunk.toString()
		output.push(text)
		if (output.length > 400) output.shift()
	}
	child.stdout?.on('data', collect)
	child.stderr?.on('data', collect)
	const exitCode = await new Promise((resolve, reject) => {
		child.once('error', reject)
		child.once('close', (code, signal) => resolve(code ?? (signal ? 1 : 0)))
	})
	clearTimeout(timer)
	activeChildren.delete(child)
	await writeFile(logPath, output.join(''), 'utf8')
	if (timedOut)
		throw Object.assign(
			new Error(`INTEGRATION_TIME_BUDGET_EXCEEDED ejecutando ${logName}`),
			{ code: 'INTEGRATION_TIME_BUDGET_EXCEEDED', logPath },
		)
	if (exitCode !== 0) {
		const tail = output.join('').trim().split(/\r?\n/).slice(-60).join('\n')
		throw Object.assign(
			new Error(
				`${logName} terminó con código ${exitCode}.\n${tail}\nDiagnóstico: ${logPath}`,
			),
			{ code: 'INTEGRATION_COMMAND_FAILED', logPath },
		)
	}
	return logPath
}

async function assertReport(file, label) {
	let report
	try {
		report = JSON.parse(await readFile(file, 'utf8'))
	} catch {
		throw new Error(
			`${label}: reporte JSON inválido o ausente (${file}). La suite no puede considerarse válida.`,
		)
	}
	const total = Number(report.numTotalTests ?? 0)
	const passed = Number(report.numPassedTests ?? 0)
	const failed = Number(report.numFailedTests ?? 0)
	const pending = Number(report.numPendingTests ?? 0)
	const todo = Number(report.numTodoTests ?? 0)
	const suites = Array.isArray(report.testResults)
		? report.testResults.length
		: 0
	if (total === 0 || suites === 0)
		throw new Error(`${label}: suite vacía (0 pruebas o 0 archivos).`)
	if (report.success !== true || failed > 0)
		throw new Error(`${label}: pruebas fallidas (${failed}/${total}).`)
	if (pending > 0 || todo > 0)
		throw new Error(
			`${label}: skips inesperados (pending=${pending}, todo=${todo}).`,
		)
	if (passed !== total)
		throw new Error(
			`${label}: ejecución incompleta (${passed}/${total} aprobadas).`,
		)
	return {
		files: suites,
		total,
		passed,
		failed,
		pending,
		todo,
	}
}

async function provisionDatabase() {
	if (process.env.CYBERSIM_TEST_DATABASE_URL) {
		const url = assertDisposableTestDatabaseUrl(
			process.env.CYBERSIM_TEST_DATABASE_URL,
		)
		return { url: url.toString(), external: true, provisionMs: 0 }
	}
	const image = process.env.INTEGRATION_POSTGRES_IMAGE || 'postgres:16-alpine'
	const password = randomBytes(24).toString('hex')
	const port = await freePort()
	dockerSync([
		'run',
		'-d',
		'--rm',
		'--name',
		containerName,
		'-e',
		'POSTGRES_USER=postgres',
		'-e',
		`POSTGRES_PASSWORD=${password}`,
		'-e',
		`POSTGRES_DB=${databaseName}`,
		'-p',
		`127.0.0.1:${port}:5432`,
		image,
	])
	containerStarted = true
	const deadline = Date.now() + 60_000
	for (;;) {
		const ready = spawnSync(
			'docker',
			[
				'exec',
				containerName,
				'pg_isready',
				'-U',
				'postgres',
				'-d',
				databaseName,
			],
			{ encoding: 'utf8', timeout: 5000 },
		)
		if (ready.status === 0) break
		if (Date.now() > deadline)
			throw new Error('PostgreSQL desechable no estuvo listo a tiempo.')
		await sleep(500)
	}
	return {
		url: `postgresql://postgres:${password}@127.0.0.1:${port}/${databaseName}`,
		external: false,
		provisionMs: 0,
	}
}

async function cleanup() {
	if (cleanupDone) return 0
	cleanupDone = true
	killActiveChildren()
	const started = Date.now()
	if (containerStarted) {
		spawnSync('docker', ['rm', '-f', containerName], {
			encoding: 'utf8',
			timeout: 10_000,
		})
	}
	return Date.now() - started
}

process.once('SIGINT', async () => {
	await cleanup()
	process.exit(130)
})
process.once('SIGTERM', async () => {
	await cleanup()
	process.exit(143)
})

let exitCode = 1
let failure = null
let summary = null
const runStarted = Date.now()
try {
	await mkdir(reportDir, { recursive: true })
	const provisionStart = Date.now()
	const database = await provisionDatabase()
	const provisionMs = Date.now() - provisionStart
	const budgetStart = Date.now()
	const deadline = budgetStart + budgetMs
	const emptyEnv = path.join(reportDir, 'empty.env')
	await writeFile(emptyEnv, '')
	const secrets = {
		JWT_SECRET: randomBytes(32).toString('hex'),
		INTERNAL_SIGNING_KEY: randomBytes(32).toString('hex'),
		MAINTENANCE_TOKEN: randomBytes(32).toString('hex'),
	}
	const env = {
		...process.env,
		DOTENV_CONFIG_PATH: emptyEnv,
		DATABASE_URL: database.url,
		DIRECT_URL: database.url,
		CYBERSIM_TEST_DATABASE_URL: database.url,
		CYBERSIM_TEST_DATABASE: '1',
		NODE_ENV: 'test',
		JWT_SECRET: secrets.JWT_SECRET,
		INTERNAL_SIGNING_KEY: secrets.INTERNAL_SIGNING_KEY,
		MAINTENANCE_TOKEN: secrets.MAINTENANCE_TOKEN,
		FRONTEND_URL: 'http://127.0.0.1:5173',
		FROM_EMAIL: 'integration@example.invalid',
		OPENAI_API_KEY: '',
		SMTP_HOST: '',
		SMTP_USER: '',
		SMTP_PASS: '',
		SMTP_PORT: '',
		SMTP_SECURE: '',
		VERIFY_RECIPIENT: '',
		QDRANT_URL: '',
		GOOGLE_CLIENT_ID: '',
		GOOGLE_CLIENT_SECRET: '',
		GOOGLE_DRIVE_FOLDER_ID: '',
		N8N_ADMIN_API_KEY: '',
		PYTHONWARNINGS: 'ignore',
	}

	const backendReport = path.join(reportDir, 'backend-integration.json')
	const frontendReport = path.join(reportDir, 'frontend-integration.json')

	await phase('prepare', async () => {
		await runCommand(
			'pnpm',
			['--filter', '@cybersim/backend', 'exec', 'prisma', 'generate'],
			{ env, deadline, logName: 'prisma-generate' },
		)
	})
	await phase('migrate', async () => {
		await runCommand(
			'pnpm',
			[
				'--filter',
				'@cybersim/backend',
				'exec',
				'prisma',
				'migrate',
				'reset',
				'--force',
			],
			{ env, deadline, logName: 'prisma-migrate-reset' },
		)
	})
	await phase('seed', async () => {
		await runCommand(
			'pnpm',
			['--filter', '@cybersim/backend', 'exec', 'tsx', 'prisma/seed.ts'],
			{ env, deadline, logName: 'prisma-seed' },
		)
		const client = new Client({ connectionString: database.url })
		await client.connect()
		try {
			await client.query(
				'INSERT INTO coordinacion_integracion(id) VALUES (1) ON CONFLICT (id) DO NOTHING',
			)
		} finally {
			await client.end()
		}
	})
	await phase('backend-integration', async () => {
		await runCommand(
			'pnpm',
			[
				'--filter',
				'@cybersim/backend',
				'exec',
				'vitest',
				'--run',
				'--config',
				'vitest.integration.config.ts',
				'--reporter=json',
				`--outputFile=${backendReport}`,
			],
			{ env, deadline, logName: 'backend-integration' },
		)
	})
	await phase('frontend-integration', async () => {
		await runCommand(
			'pnpm',
			[
				'--filter',
				'@cybersim/frontend',
				'exec',
				'vitest',
				'--run',
				'tests/integration',
				'--reporter=json',
				`--outputFile=${frontendReport}`,
			],
			{ env, deadline, logName: 'frontend-integration' },
		)
	})
	await phase('validate-results', async () => {
		const backend = await assertReport(backendReport, 'Backend integration')
		const frontend = await assertReport(frontendReport, 'Frontend integration')
		summary = { backend, frontend }
	})
	await phase('cleanup', async () => {
		await cleanup()
	})
	const reportStarted = Date.now()
	const provisional = {
		status: 'passed',
		budgetMs,
		targetMs: TARGET_MS,
		totalMs: 0,
		provisionMs,
		provisionExternal: database.external,
		phases: [...phases, { name: 'report', ms: 0 }],
		suites: summary,
		reportDir,
	}
	await writeFile(
		path.join(reportDir, 'summary.json'),
		JSON.stringify(provisional, null, 2),
		'utf8',
	)
	const reportMs = Date.now() - reportStarted
	phases.push({ name: 'report', ms: reportMs })
	const totalMs = Date.now() - budgetStart
	if (totalMs > budgetMs)
		throw Object.assign(
			new Error(
				`INTEGRATION_TIME_BUDGET_EXCEEDED: ${totalMs} ms > ${budgetMs} ms`,
			),
			{ code: 'INTEGRATION_TIME_BUDGET_EXCEEDED' },
		)
	const report = {
		status: 'passed',
		budgetMs,
		targetMs: TARGET_MS,
		withinTarget: totalMs <= TARGET_MS,
		totalMs,
		provisionMs,
		provisionExternal: database.external,
		phases,
		suites: summary,
		reportDir,
	}
	await writeFile(
		path.join(reportDir, 'summary.json'),
		JSON.stringify(report, null, 2),
		'utf8',
	)
	console.log(JSON.stringify(report, null, 2))
	if (totalMs > TARGET_MS)
		log(
			`Aviso: la suite terminó en ${totalMs} ms; el objetivo habitual es <${TARGET_MS} ms (límite ${budgetMs} ms).`,
		)
	exitCode = 0
} catch (error) {
	failure = {
		code: error?.code ?? 'INTEGRATION_FAILED',
		message: error instanceof Error ? error.message : String(error),
	}
	const cleanupMs = await cleanup()
	const totalMs = Date.now() - runStarted
	const report = {
		status: 'failed',
		budgetMs,
		targetMs: TARGET_MS,
		error: failure,
		totalMs,
		phases,
		cleanupMs,
		reportDir,
	}
	try {
		await mkdir(reportDir, { recursive: true })
		await writeFile(
			path.join(reportDir, 'summary.json'),
			JSON.stringify(report, null, 2),
			'utf8',
		)
	} catch {
		/* diagnostics best effort */
	}
	console.error(JSON.stringify(report, null, 2))
	console.error(`[integration] FALLÓ: ${failure.message}`)
	exitCode = 1
} finally {
	await cleanup()
}
process.exit(exitCode)
