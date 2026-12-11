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

async function mockActivityRegistry(
	page: import('@playwright/test').Page,
	caseId: string,
) {
	const attempt = {
		id: 'activity-notifications',
		modality: 'practice',
		status: 'active',
		caseId,
		ledgerAttemptId: null,
	}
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
		return route.fulfill({
			json: { attempt, events: [], notes: [], diagnosis: [], nextCursor: null },
		})
	})
	await page.route('**/api/attempts**', (route) =>
		route.fulfill({ status: 503, json: { code: 'OFFLINE_TEST' } }),
	)
}

test.describe('Avisos de caso', () => {
	test.use({ viewport: { width: 1600, height: 900 } })
	test.setTimeout(180_000)

	test('AndinaPay shows the full history of responsibilities and confirmed facts', async ({
		page,
	}) => {
		await mockDatosVacios(page)
		await sembrarSesion(page)
		await mockActivityRegistry(page, 'cwe-321-andinapay')
		await page.addInitScript((scenario) => {
			;(window as unknown as { __E2E_ESCENARIO__: unknown }).__E2E_ESCENARIO__ =
				scenario
		}, escenarioAndinapayClaveExpuesta)
		await page.addInitScript(
			({ state, work, persistence }) => {
				if (!localStorage.getItem('cybersim:andinapay:1:case')) {
					localStorage.setItem(
						'cybersim:andinapay:1:case',
						JSON.stringify({
							state,
							work,
							noticeRead: true,
							revision: 12,
							persistence,
						}),
					)
					localStorage.setItem('cybersim:andinapay:1:notice', '1')
				}
			},
			{
				state: {
					...createAndinaPayState(),
					sealedDiagnosis:
						'Una clave del repositorio permite leer registros concretos.',
					artifactSubmitted: true,
					reportSubmitted: true,
					evidence: ['AP-H1'],
				},
				work: {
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
				},
				persistence: {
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
				},
			},
		)
		await page.goto('/fases-partida')
		await page.getByRole('button', { name: 'Abrir panel de registros' }).click()
		const panel = page.getByRole('complementary', {
			name: 'Panel de registros de eventos',
		})
		await expect(panel.getByText('Avisos del caso')).toBeVisible()
		await expect
			.poll(async () => (await panel.boundingBox())?.x ?? 0)
			.toBeLessThanOrEqual(1250.5)
		await expect(
			panel.getByRole('article', { name: 'Aviso por revisar' }),
		).toBeVisible()
		await expect(
			panel.getByRole('article', { name: 'Diagnóstico recibido' }),
		).toBeVisible()
		await expect(
			panel.getByRole('article', { name: 'Intervención registrada' }),
		).toBeVisible()
		await expect(
			panel.getByRole('article', { name: 'Versión técnica recibida' }),
		).toBeVisible()
		await expect(
			panel.getByRole('article', { name: 'Entrega completa' }),
		).toBeVisible()
		await expect(
			panel.getByText(
				'Soporte te reenvió un mensaje para revisar. Abre Correo en el PC del analista; los materiales recibidos también se pueden consultar en Visual Studio Code.',
			),
		).toHaveCount(0)
		await page.screenshot({
			path: 'test-results/case-notifications/andinapay.png',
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
		await mockActivityRegistry(page, 'cwe-89-bibliotecaviva')
		await page.addInitScript((scenario) => {
			;(window as unknown as { __E2E_ESCENARIO__: unknown }).__E2E_ESCENARIO__ =
				scenario
		}, escenarioBibliotecaVivaConsultas)
		await page.addInitScript(
			({ key, state, work, persistence }) => {
				if (!localStorage.getItem(key)) {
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
				}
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
		await page.getByRole('button', { name: 'Abrir panel de registros' }).click()
		const panel = page.getByRole('complementary', {
			name: 'Panel de registros de eventos',
		})
		await expect(panel.getByText('Avisos del caso')).toBeVisible()
		await expect
			.poll(async () => (await panel.boundingBox())?.x ?? 0)
			.toBeLessThanOrEqual(1250.5)
		await expect(
			panel.getByRole('article', { name: 'Reporte por revisar' }),
		).toBeVisible()
		await expect(
			panel.getByRole('article', { name: 'Intervención registrada' }),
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
		await page.screenshot({
			path: 'test-results/case-notifications/bibliotecaviva.png',
			fullPage: true,
		})
	})
})
