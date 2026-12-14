import { randomUUID } from 'node:crypto'
import type { Server } from 'node:http'
import { AttemptService } from '@cybersim/attempt-ledger'
import { createAndinaPayState, emptyAndinaPayWork } from '@cybersim/exercises'
import express, {
	type NextFunction,
	type Request,
	type Response,
} from 'express'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createAttemptRouter } from '../../../src/attempt/infrastructure/AttemptController.js'
import { createCaseEvidenceRouter } from '../../../src/attempt/infrastructure/CaseEvidenceController.js'
import { PrismaAttemptStore } from '../../../src/attempt/infrastructure/PrismaAttemptStore.js'
import authRouter from '../../../src/auth/infrastructure/controllers/AuthController.js'
import { authMiddleware } from '../../../src/auth/infrastructure/middlewares/authMiddleware.js'
import { ServiceError } from '../../../src/integrations/config.js'
import { versions } from '../../helpers/CaseEvidenceHarness.js'

const servers: Server[] = []

async function startServer() {
	const service = new AttemptService(new PrismaAttemptStore())
	const app = express()
	app.use(express.json({ limit: '2mb' }))
	app.use('/auth', authRouter)
	const attempts = express.Router()
	attempts.use(authMiddleware)
	attempts.use('/:attemptId/case-evidence', createCaseEvidenceRouter(service))
	attempts.use(
		'/',
		createAttemptRouter({
			service,
			actorId: (request) => request.user?.id_usuario_auth ?? null,
		}),
	)
	app.use('/attempts', attempts)
	app.use(
		(
			error: unknown,
			_request: Request,
			response: Response,
			_next: NextFunction,
		) => {
			if (error instanceof ServiceError) {
				response.status(error.status).json({
					success: false,
					error: { code: error.code, message: error.message },
				})
				return
			}
			response
				.status(500)
				.json({ success: false, error: { code: 'ERROR', message: 'Error' } })
		},
	)
	const server = app.listen(0)
	servers.push(server)
	await new Promise<void>((resolve) => server.once('listening', resolve))
	const address = server.address()
	if (!address || typeof address === 'string') throw new Error('sin puerto')
	return `http://127.0.0.1:${address.port}`
}

async function api(
	base: string,
	path: string,
	init: RequestInit & { token?: string } = {},
) {
	const headers = new Headers(init.headers)
	if (init.token) headers.set('Authorization', `Bearer ${init.token}`)
	if (init.body && !headers.has('content-type'))
		headers.set('content-type', 'application/json')
	const response = await fetch(`${base}${path}`, { ...init, headers })
	const text = await response.text()
	let body: Record<string, unknown> = {}
	try {
		body = JSON.parse(text) as Record<string, unknown>
	} catch {
		body = { raw: text }
	}
	return { status: response.status, body }
}

let base = ''

beforeAll(async () => {
	base = await startServer()
})

afterAll(async () => {
	await Promise.all(
		servers
			.splice(0)
			.map(
				(server) =>
					new Promise<void>((resolve) => server.close(() => resolve())),
			),
	)
})

async function login(email: string, password = 'password123') {
	const response = await api(base, '/auth/login', {
		method: 'POST',
		body: JSON.stringify({
			correo_electronico: email,
			contrasenia: password,
		}),
	})
	return response
}

describe('HTTP real, autenticación, autorización y persistencia', () => {
	it('autentica con JWT real, rechaza credenciales incorrectas y autoriza por rol', async () => {
		const invalid = await login('estudiante1@test.com', 'incorrecta')
		expect(invalid.status).toBe(401)

		const studentLogin = await login('estudiante1@test.com')
		expect(studentLogin.status).toBe(200)
		const studentData = studentLogin.body.data as {
			token: string
			role: string
			confirmado: boolean
			user: { id_estudiante?: number }
		}
		expect(studentData).toMatchObject({
			role: 'estudiante',
			confirmado: true,
		})
		expect(studentData.token).toBeTruthy()
		expect(studentData.user.id_estudiante).toEqual(expect.any(Number))

		const unprotected = await api(base, '/auth/me')
		expect(unprotected.status).toBe(401)
		const me = await api(base, '/auth/me', { token: studentData.token })
		expect(me.status).toBe(200)
		expect(me.body).toMatchObject({
			success: true,
			data: { role: 'estudiante', email: 'estudiante1@test.com' },
		})

		const teacherLogin = await login('profesor@test.com')
		expect(teacherLogin.status).toBe(200)
		const teacherData = teacherLogin.body.data as {
			token: string
			role: string
			user: { id_profesor?: number }
		}
		expect(teacherData.role).toBe('profesor')
		const teacherId = teacherData.user.id_profesor
		expect(teacherId).toEqual(expect.any(Number))

		const forbidden = await api(
			base,
			`/auth/profesor/${teacherId}/estudiantes`,
			{ token: studentData.token },
		)
		expect(forbidden.status).toBe(403)
		const allowed = await api(base, `/auth/profesor/${teacherId}/estudiantes`, {
			token: teacherData.token,
		})
		expect(allowed.status).toBe(200)
		expect(Array.isArray(allowed.body.data)).toBe(true)
	})

	it('crea intentos por HTTP, persiste en PostgreSQL, aplica comandos y protege al propietario', async () => {
		const studentOne = await login('estudiante1@test.com')
		const studentTwo = await login('estudiante2@test.com')
		const tokenOne = (studentOne.body.data as { token: string }).token
		const tokenTwo = (studentTwo.body.data as { token: string }).token

		const created = await api(base, '/attempts', {
			method: 'POST',
			token: tokenOne,
			body: JSON.stringify({ caseId: 'cwe-321-andinapay', versions }),
		})
		expect(created.status).toBe(201)
		expect(created.body.status).toBe('applied')
		const createdRecord = created.body.record as {
			attemptId: string
			actor: { pseudonym: string }
		}
		expect(createdRecord.attemptId).toBeTruthy()

		const own = await api(base, `/attempts/${createdRecord.attemptId}`, {
			token: tokenOne,
		})
		expect(own.status).toBe(200)
		const other = await api(base, `/attempts/${createdRecord.attemptId}`, {
			token: tokenTwo,
		})
		expect(other.status).toBe(403)
		const anonymous = await api(base, `/attempts/${createdRecord.attemptId}`)
		expect(anonymous.status).toBe(401)

		const operationId = `pg-http-pause-${randomUUID()}`
		const command = {
			kind: 'pause',
			operationId,
			expectedRevision: 0,
		}
		const paused = await api(
			base,
			`/attempts/${createdRecord.attemptId}/commands`,
			{
				method: 'POST',
				token: tokenOne,
				body: JSON.stringify(command),
			},
		)
		expect(paused.status).toBe(200)
		expect(paused.body.status).toBe('applied')
		const replayed = await api(
			base,
			`/attempts/${createdRecord.attemptId}/commands`,
			{
				method: 'POST',
				token: tokenOne,
				body: JSON.stringify(command),
			},
		)
		expect(replayed.status).toBe(200)
		expect(replayed.body.status).toBe('replayed')

		const snapshot = {
			state: createAndinaPayState(),
			work: {
				...emptyAndinaPayWork(),
				deliverableDrafts: {
					...emptyAndinaPayWork().deliverableDrafts,
					diagnosis: { notes: [], additionalText: '', omitNotes: true },
				},
			},
			noticeRead: true,
			revision: 0,
			storageError: null,
		}
		const evidenceBody = {
			operationId: `pg-http-evidence-${randomUUID()}`,
			expectedCaseRevision: 0,
			checkpoint: 'diagnosis',
			snapshot,
		}
		const evidence = await api(
			base,
			`/attempts/${createdRecord.attemptId}/case-evidence`,
			{
				method: 'POST',
				token: tokenOne,
				body: JSON.stringify(evidenceBody),
			},
		)
		expect(evidence.status).toBe(200)
		expect(evidence.body.status).toBe('applied')
		expect(
			(evidence.body.record as { caseEvidence?: { revision: number } })
				.caseEvidence?.revision,
		).toBe(1)

		const evidenceReplay = await api(
			base,
			`/attempts/${createdRecord.attemptId}/case-evidence`,
			{
				method: 'POST',
				token: tokenOne,
				body: JSON.stringify(evidenceBody),
			},
		)
		expect(evidenceReplay.status).toBe(200)
		expect(evidenceReplay.body.status).toBe('replayed')

		const evidenceOther = await api(
			base,
			`/attempts/${createdRecord.attemptId}/case-evidence`,
			{
				method: 'POST',
				token: tokenTwo,
				body: JSON.stringify(evidenceBody),
			},
		)
		expect(evidenceOther.status).toBe(403)

		const persisted = await api(base, `/attempts/${createdRecord.attemptId}`, {
			token: tokenOne,
		})
		expect(persisted.status).toBe(200)
		expect(
			(persisted.body.record as { caseEvidence?: { revision: number } })
				.caseEvidence?.revision,
		).toBe(1)
	})
})
