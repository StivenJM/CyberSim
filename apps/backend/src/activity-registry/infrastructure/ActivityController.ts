import type {
	ActivityModality,
	ActivityNoteType,
	ActivityResourceRef,
} from '@cybersim/scenario-contract'
import type { Router as ExpressRouter, Request, Response } from 'express'
import { Router } from 'express'

import {
	authMiddleware,
	requireEstudiante,
	requireProfesor,
} from '../../auth/infrastructure/middlewares/authMiddleware.js'
import { ServiceError } from '../../integrations/config.js'
import type {
	ActivityRegistryService,
	CreateAttemptInput,
	SaveDiagnosisInput,
	SaveNoteInput,
} from '../application/ActivityRegistryService.js'

export interface ActivityRouterOptions {
	readonly service: ActivityRegistryService
}

function param(request: Request, name: string): string {
	const value = request.params[name]
	if (typeof value !== 'string' || !value) {
		throw new ServiceError('INVALID_PARAM', 400)
	}
	return value
}

function record(body: unknown): Record<string, unknown> {
	if (!body || typeof body !== 'object' || Array.isArray(body)) {
		throw new ServiceError('INVALID_BODY', 400)
	}
	return body as Record<string, unknown>
}

function stringField(
	value: Record<string, unknown>,
	key: string,
	options: { readonly required?: boolean; readonly max?: number } = {},
): string | undefined {
	const entry = value[key]
	if (entry === undefined || entry === null) {
		if (options.required)
			throw new ServiceError(`INVALID_${key.toUpperCase()}`, 400)
		return undefined
	}
	if (typeof entry !== 'string' || !entry.trim()) {
		throw new ServiceError(`INVALID_${key.toUpperCase()}`, 400)
	}
	if (options.max && entry.length > options.max) {
		throw new ServiceError(`INVALID_${key.toUpperCase()}`, 400)
	}
	return entry
}

function numberField(
	value: Record<string, unknown>,
	key: string,
	options: { readonly required?: boolean } = {},
): number | undefined {
	const entry = value[key]
	if (entry === undefined || entry === null) {
		if (options.required)
			throw new ServiceError(`INVALID_${key.toUpperCase()}`, 400)
		return undefined
	}
	if (typeof entry !== 'number' || !Number.isFinite(entry)) {
		throw new ServiceError(`INVALID_${key.toUpperCase()}`, 400)
	}
	return entry
}

function refsField(
	value: Record<string, unknown>,
): readonly ActivityResourceRef[] {
	const entry = value.resourceRefs
	if (entry === undefined) return []
	if (!Array.isArray(entry)) throw new ServiceError('INVALID_REFERENCES', 400)
	return entry as readonly ActivityResourceRef[]
}

function writerOf(
	request: Request,
	body: Record<string, unknown>,
): { sessionId: string; generation: number } | undefined {
	const sessionId =
		(typeof body.sessionId === 'string' && body.sessionId) ||
		request.get('x-writer-session')
	const generation = body.generation ?? request.get('x-writer-generation')
	if (!sessionId && generation === undefined) return undefined
	const numeric =
		typeof generation === 'number' ? generation : Number(generation)
	if (
		typeof sessionId !== 'string' ||
		!sessionId ||
		!Number.isInteger(numeric) ||
		numeric < 1
	) {
		throw new ServiceError('INVALID_WRITER_SESSION', 400)
	}
	return { sessionId, generation: numeric }
}

function studentIdOf(request: Request): number {
	const id = request.user?.id_estudiante
	if (request.user?.role !== 'estudiante' || id === undefined) {
		throw new ServiceError('FORBIDDEN', 403)
	}
	return id
}

function authUserIdOf(request: Request): number {
	const id = request.user?.id_usuario_auth
	if (id === undefined) {
		throw new ServiceError('INVALID_TOKEN', 401)
	}
	return id
}

function teacherIdOf(request: Request): number {
	const id = request.user?.id_profesor
	if (request.user?.role !== 'profesor' || id === undefined) {
		throw new ServiceError('FORBIDDEN', 403)
	}
	return id
}

function parseCreate(body: unknown): CreateAttemptInput {
	const value = record(body)
	const modality = stringField(value, 'modality', { required: true })
	if (modality !== 'evaluation' && modality !== 'practice') {
		throw new ServiceError('INVALID_MODALITY', 400)
	}
	return {
		creationKey: stringField(value, 'creationKey', {
			required: true,
			max: 128,
		}) as string,
		scenarioSlug: stringField(value, 'scenarioSlug', {
			required: true,
			max: 120,
		}) as string,
		scenarioRevisionId: stringField(value, 'scenarioRevisionId'),
		scenarioContentHash: stringField(value, 'scenarioContentHash'),
		caseId: stringField(value, 'caseId', { max: 64 }),
		caseLedgerAttemptId: stringField(value, 'caseLedgerAttemptId', {
			max: 64,
		}),
		progressId: numberField(value, 'progressId'),
		courseId: numberField(value, 'courseId'),
		modality: modality as ActivityModality,
		appVersion:
			stringField(value, 'appVersion', { required: true, max: 64 }) ??
			'unknown',
		instrumentationVersion:
			stringField(value, 'instrumentationVersion', {
				required: true,
				max: 64,
			}) ?? 'unknown',
		storageVersion: numberField(value, 'storageVersion', {
			required: true,
		}) as number,
		previousAttemptId: stringField(value, 'previousAttemptId'),
	}
}

export function createActivityRouter(
	options: ActivityRouterOptions,
): ExpressRouter {
	const router = Router()
	const { service } = options

	router.use(authMiddleware)
	router.get(
		'/:attemptId/delivery',
		requireEstudiante,
		async (request, response) => {
			const delivery = await service.getDeliveryForStudent(
				studentIdOf(request),
				param(request, 'attemptId'),
			)
			response.json({ status: 'ok', delivery })
		},
	)

	router.post('/', requireEstudiante, async (request, response) => {
		const result = await service.createOrResume(
			studentIdOf(request),
			parseCreate(request.body),
			authUserIdOf(request),
		)
		response.status(result.replayed ? 200 : 201).json({
			status: 'ok',
			attempt: result.attempt,
			course: result.course,
			replayed: result.replayed,
		})
	})

	router.get('/', requireEstudiante, async (request, response) => {
		const attempts = await service.listForStudent(studentIdOf(request))
		response.json({ status: 'ok', attempts })
	})

	router.get('/:attemptId', requireEstudiante, async (request, response) => {
		const attempt = await service.getForStudent(
			studentIdOf(request),
			param(request, 'attemptId'),
		)
		response.json({ status: 'ok', attempt })
	})

	router.post(
		'/:attemptId/sessions',
		requireEstudiante,
		async (request, response) => {
			const body = record(request.body)
			const result = await service.openSession(
				studentIdOf(request),
				param(request, 'attemptId'),
				{
					sessionId: stringField(body, 'sessionId', {
						required: true,
						max: 64,
					}) as string,
					clientKind: stringField(body, 'clientKind', { max: 32 }),
					userAgent: request.get('user-agent') ?? undefined,
					force: body.force === true,
				},
			)
			response.status(201).json({ status: 'ok', ...result })
		},
	)

	router.post(
		'/:attemptId/sessions/:sessionId/heartbeat',
		requireEstudiante,
		async (request, response) => {
			const body = record(request.body)
			const attempt = await service.heartbeat(
				studentIdOf(request),
				param(request, 'attemptId'),
				{
					sessionId: param(request, 'sessionId'),
					generation: numberField(body, 'generation', {
						required: true,
					}) as number,
				},
			)
			response.json({ status: 'ok', attempt })
		},
	)

	router.post(
		'/:attemptId/sessions/:sessionId/close',
		requireEstudiante,
		async (request, response) => {
			const body = record(request.body)
			const attempt = await service.closeSession(
				studentIdOf(request),
				param(request, 'attemptId'),
				{
					sessionId: param(request, 'sessionId'),
					generation: numberField(body, 'generation', {
						required: true,
					}) as number,
					reason: stringField(body, 'reason', { max: 120 }),
				},
			)
			response.json({ status: 'ok', attempt })
		},
	)

	router.post(
		'/:attemptId/abandon',
		requireEstudiante,
		async (request, response) => {
			const body = record(request.body)
			const writer = writerOf(request, body)
			if (!writer) throw new ServiceError('INVALID_WRITER_SESSION', 400)
			const attempt = await service.abandon(
				studentIdOf(request),
				param(request, 'attemptId'),
				{
					...writer,
					reason: stringField(body, 'reason', { max: 200 }) ?? 'replaced',
				},
			)
			response.json({ status: 'ok', attempt })
		},
	)

	router.post(
		'/:attemptId/link-ledger',
		requireEstudiante,
		async (request, response) => {
			const body = record(request.body)
			const attempt = await service.linkLedger(
				studentIdOf(request),
				param(request, 'attemptId'),
				stringField(body, 'ledgerAttemptId', {
					required: true,
					max: 64,
				}) as string,
				authUserIdOf(request),
			)
			response.json({ status: 'ok', attempt })
		},
	)

	router.post(
		'/:attemptId/events',
		requireEstudiante,
		async (request, response) => {
			const body = record(request.body)
			const result = await service.appendEvents(
				studentIdOf(request),
				param(request, 'attemptId'),
				{
					sessionId: stringField(body, 'sessionId', {
						required: true,
						max: 64,
					}) as string,
					generation: numberField(body, 'generation', {
						required: true,
					}) as number,
					events: Array.isArray(body.events)
						? body.events
						: (() => {
								throw new ServiceError('INVALID_BATCH', 400)
							})(),
				},
			)
			response.status(200).json({ status: 'ok', ...result })
		},
	)

	router.get(
		'/:attemptId/events',
		requireEstudiante,
		async (request, response) => {
			const cursor = Number(request.query.cursor ?? 0)
			const limit = Number(request.query.limit ?? 50)
			const page = await service.listActivity(
				studentIdOf(request),
				param(request, 'attemptId'),
				Number.isFinite(cursor) ? cursor : 0,
				Number.isFinite(limit) ? limit : 50,
			)
			response.json({ status: 'ok', ...page })
		},
	)

	router.get(
		'/:attemptId/notes',
		requireEstudiante,
		async (request, response) => {
			const includeArchived = request.query.includeArchived === '1'
			const notes = await service.listNotes(
				studentIdOf(request),
				param(request, 'attemptId'),
				includeArchived,
			)
			response.json({ status: 'ok', notes })
		},
	)

	router.get(
		'/:attemptId/notes/:noteId',
		requireEstudiante,
		async (request, response) => {
			const note = await service.getNote(
				studentIdOf(request),
				param(request, 'attemptId'),
				param(request, 'noteId'),
			)
			response.json({ status: 'ok', note })
		},
	)

	router.post(
		'/:attemptId/notes',
		requireEstudiante,
		async (request, response) => {
			const body = record(request.body)
			const input: SaveNoteInput = {
				operationId: stringField(body, 'operationId', {
					required: true,
					max: 64,
				}) as string,
				noteId: stringField(body, 'noteId'),
				scopeKey:
					stringField(body, 'scopeKey', { required: true, max: 300 }) ??
					'general',
				title: stringField(body, 'title', { max: 300 }),
				text: typeof body.text === 'string' ? body.text : '',
				noteType:
					typeof body.noteType === 'string'
						? (body.noteType as ActivityNoteType)
						: undefined,
				resourceRefs: refsField(body),
				expectedRevision: numberField(body, 'expectedRevision'),
				clientCreatedAt: stringField(body, 'clientCreatedAt'),
				session: writerOf(request, body),
			}
			const result = await service.saveNote(
				studentIdOf(request),
				param(request, 'attemptId'),
				input,
			)
			response.status(result.replayed ? 200 : 201).json({
				status: 'ok',
				...result,
			})
		},
	)

	for (const [action, state] of [
		['archive', 'archived'],
		['restore', 'active'],
	] as const) {
		router.post(
			`/:attemptId/notes/:noteId/${action}`,
			requireEstudiante,
			async (request, response) => {
				const body = record(request.body)
				const note = await service.setNoteState(
					studentIdOf(request),
					param(request, 'attemptId'),
					param(request, 'noteId'),
					state,
					{
						operationId: stringField(body, 'operationId', {
							required: true,
							max: 64,
						}) as string,
						expectedRevision: numberField(body, 'expectedRevision', {
							required: true,
						}) as number,
						session: writerOf(request, body),
					},
				)
				response.json({ status: 'ok', note })
			},
		)
	}

	router.get(
		'/:attemptId/drafts',
		requireEstudiante,
		async (request, response) => {
			const drafts = await service.listDrafts(
				studentIdOf(request),
				param(request, 'attemptId'),
			)
			response.json({ status: 'ok', drafts })
		},
	)

	router.put(
		'/:attemptId/drafts/:scopeKey',
		requireEstudiante,
		async (request, response) => {
			const body = record(request.body)
			const draft = await service.putDraft(
				studentIdOf(request),
				param(request, 'attemptId'),
				param(request, 'scopeKey'),
				{
					text: typeof body.text === 'string' ? body.text : '',
					noteType:
						typeof body.noteType === 'string'
							? (body.noteType as ActivityNoteType)
							: undefined,
					resourceRefs: refsField(body),
				},
			)
			response.json({ status: 'ok', draft })
		},
	)

	router.delete(
		'/:attemptId/drafts/:scopeKey',
		requireEstudiante,
		async (request, response) => {
			await service.deleteDraft(
				studentIdOf(request),
				param(request, 'attemptId'),
				param(request, 'scopeKey'),
			)
			response.status(204).send()
		},
	)

	router.get(
		'/:attemptId/diagnosis',
		requireEstudiante,
		async (request, response) => {
			const diagnosis = await service.listDiagnosis(
				studentIdOf(request),
				param(request, 'attemptId'),
			)
			response.json({ status: 'ok', diagnosis })
		},
	)

	router.post(
		'/:attemptId/diagnosis',
		requireEstudiante,
		async (request, response) => {
			const body = record(request.body)
			const kind = stringField(body, 'kind', { required: true })
			if (
				kind !== 'initial' &&
				kind !== 'amendment' &&
				kind !== 'explanation'
			) {
				throw new ServiceError('INVALID_DIAGNOSIS_KIND', 400)
			}
			const input: SaveDiagnosisInput = {
				operationId: stringField(body, 'operationId', {
					required: true,
					max: 64,
				}) as string,
				kind,
				text: typeof body.text === 'string' ? body.text : '',
				citedRefs: refsField(body),
				context:
					body.context && typeof body.context === 'object'
						? (body.context as Record<string, unknown>)
						: {},
				session: writerOf(request, body),
			}
			const diagnosis = await service.saveDiagnosis(
				studentIdOf(request),
				param(request, 'attemptId'),
				input,
			)
			response.status(201).json({ status: 'ok', diagnosis })
		},
	)

	router.post(
		'/:attemptId/delivery/prepare',
		requireEstudiante,
		async (request, response) => {
			const preparation = await service.prepareDelivery(
				studentIdOf(request),
				param(request, 'attemptId'),
			)
			response.json({ status: 'ok', preparation })
		},
	)

	router.post(
		'/:attemptId/delivery/cancel',
		requireEstudiante,
		async (request, response) => {
			const attempt = await service.cancelFinalize(
				studentIdOf(request),
				param(request, 'attemptId'),
			)
			response.json({ status: 'ok', attempt })
		},
	)

	router.post(
		'/:attemptId/delivery/confirm',
		requireEstudiante,
		async (request, response) => {
			const body = record(request.body)
			const declaredLimits = Array.isArray(body.declaredLimits)
				? body.declaredLimits.filter(
						(entry): entry is string => typeof entry === 'string',
					)
				: undefined
			const result = await service.confirmDelivery(
				studentIdOf(request),
				param(request, 'attemptId'),
				{
					operationId: stringField(body, 'operationId', {
						required: true,
						max: 64,
					}) as string,
					session: writerOf(request, body),
					declaredLimits,
				},
			)
			response.status(result.replayed ? 200 : 201).json({
				status: 'ok',
				...result,
			})
		},
	)

	router.get(
		'/docente/estudiante/:studentId',
		requireProfesor,
		async (request, response) => {
			const studentId = Number(param(request, 'studentId'))
			if (!Number.isInteger(studentId) || studentId <= 0) {
				throw new ServiceError('INVALID_STUDENT', 400)
			}
			const attempts = await service.listForTeacherStudent(
				teacherIdOf(request),
				studentId,
			)
			response.json({ status: 'ok', attempts })
		},
	)

	router.get(
		'/docente/:attemptId/export',
		requireProfesor,
		async (request, response) => {
			const file = await service.exportForTeacher(
				teacherIdOf(request),
				param(request, 'attemptId'),
			)
			response.setHeader('Content-Type', 'application/json; charset=utf-8')
			response.setHeader(
				'Content-Disposition',
				`attachment; filename="${file.filename}"`,
			)
			response.setHeader('Cache-Control', 'no-store')
			response.status(200).send(JSON.stringify(file.document, null, 2))
		},
	)

	router.use(
		(
			error: unknown,
			_request: Request,
			response: Response,
			_next: (error?: unknown) => void,
		) => {
			if (error instanceof ServiceError) {
				response.status(error.status).json({
					success: false,
					error: {
						code: error.code,
						message: error.message,
						details: error.details ?? null,
					},
				})
				return
			}
			console.error('[activity-registry]', error)
			response.status(500).json({
				success: false,
				error: { code: 'INTERNAL_ERROR', message: 'Error interno' },
			})
		},
	)

	return router
}
