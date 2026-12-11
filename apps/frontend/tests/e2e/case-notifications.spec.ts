import {
	BV_CODE_REFERENCE,
	BV_REFERENCE_CONFIG,
	BV_REPORT_TITLE,
	createAndinaPayState,
	createBibliotecaVivaCaseState,
	emptyAndinaPayWork,
	emptyBibliotecaVivaWork,
} from '@cybersim/exercises'
import {
	escenarioAndinapayClaveExpuesta,
	escenarioBibliotecaVivaConsultas,
} from '../../src/data/escenarios/escenarioEjercicios'
import { scenarioRevisionId } from '../../src/visual/features/activity-registry/core/resources'
import { expect, test } from './fixtures/test'
import { mockDatosVacios, sembrarSesion } from './helpers/auth'

const AT = '2026-11-30T15:00:00.000Z'

function receipt(
	checkpoint: 'diagnosis' | 'technical' | 'report',
	revision: number,
	operationId: string,
) {
	return {
		operationId,
		checkpoint,
		revision,
		contentHash:
			'sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
		requestHash:
			'sha256:bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
		storedAt: AT,
	}
}

async function openMessages(page: import('@playwright/test').Page) {
	await page.getByRole('button', { name: 'Abrir mensajes del caso' }).click()
	const panel = page.getByRole('complementary', { name: 'Mensajes del caso' })
	await expect
		.poll(async () => (await panel.boundingBox())?.x ?? 0)
		.toBeLessThanOrEqual(1250.5)
	return panel
}

async function mockActivityRegistry(
	page: import('@playwright/test').Page,
	caseId: string,
	openedTools: readonly string[] = [],
) {
	const attempt = {
		id: 'activity-notifications',
		modality: 'practice',
		status: 'active',
		caseId,
		ledgerAttemptId: null,
	}
	const openedEvents = openedTools.map((toolId) => ({
		type: 'tool.opened',
		payload: { toolId },
	}))
	await page.route('**/api/registro**', (route) => {
		const request = route.request()
		const path = new URL(request.url()).pathname
		if (path.endsWith('/sessions')) {
			return route.fulfill({
				json: {
					session: { id: request.postDataJSON().sessionId, generation: 1 },
				},
			})
		}
		if (path.endsWith('/events') && request.method() === 'POST') {
			const { events } = request.postDataJSON() as {
				events: { eventId: string }[]
			}
			return route.fulfill({
				json: { accepted: events.map((event) => event.eventId), rejected: [] },
			})
		}
		if (path.endsWith('/events') && request.method() === 'GET') {
			return route.fulfill({
				json: { events: openedEvents, nextCursor: null },
			})
		}
		return route.fulfill({
			json: { attempt, events: [], notes: [], diagnosis: [], nextCursor: null },
		})
	})
	await page.route('**/api/attempts**', (route) =>
		route.fulfill({ status: 503, json: { code: 'OFFLINE_TEST' } }),
	)
}

const apPersistence = {
	activityAttemptId: 'activity-notifications',
	attemptId: 'ledger-1',
	serverRevision: 9,
	contentHash: null,
	status: 'synchronized',
	message: null,
	receipts: [
		receipt('diagnosis', 1, 'op-diagnosis'),
		receipt('technical', 2, 'op-technical'),
		receipt('report', 3, 'op-report'),
	],
	pendingCheckpoint: null,
	finalReceipt: { id: 'delivery-1', contentHash: 'sha256:final' },
}

const apInitialWork = {
	...emptyAndinaPayWork(),
	decision: 'Rotaré la clave y conservaré las operaciones legítimas.',
	interventionReady: true,
	submittedAt: AT,
	reportDraft: 'Informe final con exposición residual.',
	testHistory: [
		{
			checkId: 'B1',
			expected: 'La aplicación lee los registros evaluados.',
			passed: true,
			revision: 6,
			at: AT,
			state: createAndinaPayState(),
		},
	],
	delivery: null,
	deliveryHash: null,
}

async function seedAndinaPay(
	page: import('@playwright/test').Page,
	stateOverrides: Record<string, unknown>,
	workOverrides: Record<string, unknown>,
	noticeRead: boolean,
	persistence: Record<string, unknown> = apPersistence,
) {
	await page.addInitScript(
		({ state, work, persistence, noticeRead }) => {
			if (localStorage.getItem('cybersim:andinapay:1:case')) return
			localStorage.setItem(
				'cybersim:andinapay:1:case',
				JSON.stringify({
					state,
					work,
					noticeRead,
					revision: 12,
					persistence,
				}),
			)
			localStorage.setItem(
				'cybersim:andinapay:1:notice',
				noticeRead ? '1' : '0',
			)
		},
		{
			state: { ...createAndinaPayState(), ...stateOverrides },
			work: { ...apInitialWork, ...workOverrides },
			persistence,
			noticeRead,
		},
	)
}

test.describe('Mensajes naturales del caso', () => {
	test.use({ viewport: { width: 1600, height: 900 } })
	test.setTimeout(180_000)

	test('AndinaPay starts with the notice and only asks for an explanation after the materials', async ({
		page,
	}) => {
		await mockDatosVacios(page)
		await sembrarSesion(page)
		await mockActivityRegistry(page, 'cwe-321-andinapay', [
			'andinapayExpediente',
		])
		await page.addInitScript((scenario) => {
			;(window as unknown as { __E2E_ESCENARIO__: unknown }).__E2E_ESCENARIO__ =
				scenario
		}, escenarioAndinapayClaveExpuesta)
		await seedAndinaPay(
			page,
			{},
			{
				briefingAcknowledged: false,
				decision: '',
				interventionReady: false,
				submittedAt: null,
				reportDraft: '',
				testHistory: [],
			},
			false,
			{ ...apPersistence, receipts: [], finalReceipt: null },
		)
		await page.addInitScript(() => {
			const key = 'cybersim:andinapay:1:case:notifications'
			if (localStorage.getItem(key)) return
			localStorage.setItem(
				key,
				JSON.stringify({
					version: 1,
					attemptId: 'activity-notifications',
					records: [
						{
							id: 'ap:notice',
							order: 10,
							tone: 'pending',
							title: 'Aviso por revisar',
							text: 'Soporte de AndinaPay te reenvió un aviso sobre una posible exposición de datos.',
							occurredAt: null,
							revision: null,
							pending: true,
							status: 'attended',
							recordedAt: '2026-11-30T15:00:00.000Z',
							seenAt: '2026-11-30T15:00:00.000Z',
							attendedAt: '2026-11-30T15:00:00.000Z',
						},
					],
				}),
			)
		})
		await page.goto('/fases-partida')
		const panel = await openMessages(page)
		await expect(panel.getByRole('heading', { name: 'Mensajes' })).toBeVisible()
		await expect(
			panel.getByRole('article', { name: 'Aviso de Soporte' }),
		).toBeVisible()
		await expect(panel.getByText('Materiales del caso')).toHaveCount(0)
		await expect(panel.getByText('Avisos del caso')).toHaveCount(0)
		await expect(panel.getByText('Atendido', { exact: true })).toHaveCount(0)
		await expect(panel.getByText('Pendiente', { exact: true })).toHaveCount(0)
		await expect(panel.getByText('Confirmado', { exact: true })).toHaveCount(0)
		await expect(panel.getByText('Aviso por revisar')).toHaveCount(0)
		await expect(panel.getByText('Causa y alcance por establecer')).toHaveCount(
			0,
		)
		await page.screenshot({
			path: 'test-results/case-notifications/andinapay-notice.png',
			fullPage: true,
		})
		await expect(
			panel.getByText(/presenta tu diagnóstico en Partida/i),
		).toHaveCount(0)

		await page.evaluate(() => {
			const key = 'cybersim:andinapay:1:case'
			const raw = JSON.parse(localStorage.getItem(key) ?? 'null')
			raw.noticeRead = true
			raw.work.briefingAcknowledged = false
			localStorage.setItem(key, JSON.stringify(raw))
			localStorage.setItem('cybersim:andinapay:1:notice', '1')
		})
		await page.reload()
		await openMessages(page)
		await expect(
			panel.getByRole('article', { name: 'Aviso consultado' }),
		).toBeVisible()
		await expect(
			panel.getByRole('article', { name: 'Materiales del caso' }),
		).toBeVisible()
		await expect(panel.getByText('Explicación inicial')).toHaveCount(0)
		await expect(
			panel.getByText(
				'Soporte nos reenvió un aviso sobre una posible exposición',
			),
		).toHaveCount(0)

		await page.evaluate(() => {
			const key = 'cybersim:andinapay:1:case'
			const raw = JSON.parse(localStorage.getItem(key) ?? 'null')
			raw.work.briefingAcknowledged = true
			localStorage.setItem(key, JSON.stringify(raw))
		})
		await page.reload()
		await openMessages(page)
		await expect(
			panel.getByRole('article', { name: 'Explicación inicial' }),
		).toBeVisible()
		await expect(
			panel.getByRole('article', { name: 'Aviso consultado' }),
		).toBeVisible()
		await page.screenshot({
			path: 'test-results/case-notifications/andinapay-inicio.png',
			fullPage: true,
		})
	})

	test('AndinaPay shows observed facts without administrative status chips', async ({
		page,
	}) => {
		await mockDatosVacios(page)
		await sembrarSesion(page)
		await mockActivityRegistry(page, 'cwe-321-andinapay', [
			'andinapayExpediente',
		])
		await page.addInitScript((scenario) => {
			;(window as unknown as { __E2E_ESCENARIO__: unknown }).__E2E_ESCENARIO__ =
				scenario
		}, escenarioAndinapayClaveExpuesta)
		await seedAndinaPay(
			page,
			{
				sealedDiagnosis:
					'Una clave del repositorio permite leer registros concretos.',
				artifactSubmitted: true,
				reportSubmitted: true,
				evidence: ['AP-H1'],
			},
			{},
			true,
		)
		await page.goto('/fases-partida')
		const panel = await openMessages(page)
		await expect(
			panel.getByRole('article', { name: 'Aviso consultado' }),
		).toBeVisible()
		await expect(
			panel.getByRole('article', { name: 'Explicación registrada' }),
		).toBeVisible()
		await expect(
			panel.getByRole('article', { name: 'Intervención preparada' }),
		).toBeVisible()
		await expect(
			panel.getByRole('article', { name: 'Lectura comprobada' }),
		).toBeVisible()
		await expect(
			panel.getByRole('article', { name: 'Versión técnica recibida' }),
		).toBeVisible()
		await expect(
			panel.getByRole('article', { name: 'Entrega completa' }),
		).toBeVisible()
		await expect(panel.getByText('Logs', { exact: true })).toHaveCount(0)
		await expect(panel.getByText('Avisos del caso')).toHaveCount(0)
		await expect(panel.getByText('Atendido', { exact: true })).toHaveCount(0)
		await expect(panel.getByText('Pendiente', { exact: true })).toHaveCount(0)
		await expect(panel.getByText('Confirmado', { exact: true })).toHaveCount(0)
		await expect(
			panel.getByText('No hay eventos de la escena registrados'),
		).toHaveCount(0)
		await page.screenshot({
			path: 'test-results/case-notifications/andinapay.png',
			fullPage: true,
		})
	})

	test('BibliotecaViva starts with the report and asks for an explanation after the materials', async ({
		page,
	}) => {
		const revisionId = scenarioRevisionId(escenarioBibliotecaVivaConsultas)
		const key = `cybersim:bibliotecaviva:1:${revisionId}:case`
		await mockDatosVacios(page)
		await sembrarSesion(page)
		await mockActivityRegistry(page, 'cwe-89-bibliotecaviva', [
			'bibliotecavivaPortal',
		])
		await page.addInitScript((scenario) => {
			;(window as unknown as { __E2E_ESCENARIO__: unknown }).__E2E_ESCENARIO__ =
				scenario
		}, escenarioBibliotecaVivaConsultas)
		await page.addInitScript(
			({ key, state, work, persistence }) => {
				if (localStorage.getItem(key)) return
				localStorage.setItem(
					key,
					JSON.stringify({
						state,
						work,
						revision: 1,
						storageError: null,
						persistence,
					}),
				)
			},
			{
				key,
				state: { ...createBibliotecaVivaCaseState(), noticeRead: false },
				work: { ...emptyBibliotecaVivaWork(), briefingAcknowledged: false },
				persistence: {
					activityAttemptId: 'activity-notifications',
					attemptId: 'ledger-1',
					serverRevision: 1,
					contentHash: null,
					status: 'synchronized',
					message: null,
					receipts: [],
					pendingCheckpoint: null,
					finalReceipt: null,
				},
			},
		)
		await page.goto('/fases-partida')
		const panel = await openMessages(page)
		await expect(
			panel.getByRole('article', { name: 'Reporte de la biblioteca' }),
		).toBeVisible()
		await expect(panel.getByText('Materiales del caso')).toHaveCount(0)

		await page.evaluate((key) => {
			const raw = JSON.parse(localStorage.getItem(key) ?? 'null')
			raw.state.noticeRead = true
			raw.work.briefingAcknowledged = false
			localStorage.setItem(key, JSON.stringify(raw))
		}, key)
		await page.reload()
		await openMessages(page)
		await expect(
			panel.getByRole('article', { name: 'Reporte consultado' }),
		).toBeVisible()
		await expect(
			panel.getByRole('article', { name: 'Materiales del caso' }),
		).toBeVisible()
		await expect(panel.getByText('Explicación inicial')).toHaveCount(0)

		await page.evaluate((key) => {
			const raw = JSON.parse(localStorage.getItem(key) ?? 'null')
			raw.work.briefingAcknowledged = true
			localStorage.setItem(key, JSON.stringify(raw))
		}, key)
		await page.reload()
		await openMessages(page)
		await expect(
			panel.getByRole('article', { name: 'Explicación inicial' }),
		).toBeVisible()
		await page.screenshot({
			path: 'test-results/case-notifications/bibliotecaviva-inicio.png',
			fullPage: true,
		})
	})

	test('BibliotecaViva confirms only the evaluated applied revision', async ({
		page,
	}) => {
		const applied = {
			id: 'R1',
			number: 1,
			config: BV_REFERENCE_CONFIG,
			code: BV_CODE_REFERENCE,
			label: 'Separar la consulta y sus valores',
			savedAt: AT,
			appliedAt: AT,
		}
		const routine = {
			id: 'BV-018',
			at: AT,
			session: 'S101',
			title: 'redes',
			revisionId: 'R1',
			revisionNumber: 1,
			origin: 'student' as const,
			sql: 'SELECT 1',
			params: null,
			rows: [
				{
					loan_id: 1001,
					student_id: 'S101',
					title: 'Redes practicas',
					author: 'Luz Vega',
					loan_date: '2026-10-20',
				},
			],
			status: 'ok' as const,
		}
		const reported = {
			id: 'BV-019',
			at: AT,
			session: 'S101',
			title: BV_REPORT_TITLE,
			revisionId: 'R1',
			revisionNumber: 1,
			origin: 'student' as const,
			sql: 'SELECT 1',
			params: null,
			rows: [],
			status: 'ok' as const,
		}
		const revisionId = scenarioRevisionId(escenarioBibliotecaVivaConsultas)
		await mockDatosVacios(page)
		await sembrarSesion(page)
		await mockActivityRegistry(page, 'cwe-89-bibliotecaviva', [
			'bibliotecavivaPortal',
		])
		await page.addInitScript((scenario) => {
			;(window as unknown as { __E2E_ESCENARIO__: unknown }).__E2E_ESCENARIO__ =
				scenario
		}, escenarioBibliotecaVivaConsultas)
		await page.addInitScript(
			({ key, state, work, persistence }) => {
				localStorage.setItem(
					key,
					JSON.stringify({
						state,
						work,
						revision: 8,
						storageError: null,
						persistence,
					}),
				)
			},
			{
				key: `cybersim:bibliotecaviva:1:${revisionId}:case`,
				state: {
					...createBibliotecaVivaCaseState(),
					noticeRead: true,
					sealedDiagnosis: 'El texto del título altera la consulta.',
					appliedRevision: applied,
					artifactSubmitted: true,
					reportSubmitted: true,
					executions: [routine, reported],
				},
				work: {
					...emptyBibliotecaVivaWork(),
					decision: 'Separaré la consulta de sus valores.',
					interventionReady: true,
					interpretation: 'La búsqueda habitual conserva sus resultados.',
					submittedAt: AT,
					reportDraft: 'Informe final del incidente.',
					selectedRoutineExecutionId: routine.id,
					selectedReportExecutionId: reported.id,
				},
				persistence: {
					activityAttemptId: 'activity-notifications',
					attemptId: 'ledger-1',
					serverRevision: 7,
					contentHash: null,
					status: 'synchronized',
					message: null,
					receipts: [
						receipt('diagnosis', 1, 'op-diagnosis'),
						receipt('technical', 2, 'op-technical'),
						receipt('report', 3, 'op-report'),
					],
					pendingCheckpoint: null,
					finalReceipt: { id: 'delivery-1', contentHash: 'sha256:final' },
				},
			},
		)
		await page.goto('/fases-partida')
		const panel = await openMessages(page)
		await expect(
			panel.getByRole('article', { name: 'Reporte consultado' }),
		).toBeVisible()
		await expect(
			panel.getByRole('article', { name: 'Intervención preparada' }),
		).toBeVisible()
		await expect(
			panel.getByRole('article', { name: 'Búsqueda sin préstamos ajenos' }),
		).toBeVisible()
		await expect(
			panel.getByRole('article', { name: 'Comportamiento comprobado' }),
		).toBeVisible()
		await expect(
			panel.getByRole('article', { name: 'Entrega completa' }),
		).toBeVisible()
		await expect(
			panel.getByRole('article', { name: 'Préstamos ajenos en el resultado' }),
		).toHaveCount(0)
		await expect(panel.getByText('Avisos del caso')).toHaveCount(0)
		await expect(panel.getByText('Atendido', { exact: true })).toHaveCount(0)
		await expect(panel.getByText('Pendiente', { exact: true })).toHaveCount(0)
		await expect(panel.getByText('Confirmado', { exact: true })).toHaveCount(0)
		await page.screenshot({
			path: 'test-results/case-notifications/bibliotecaviva.png',
			fullPage: true,
		})
	})
})
