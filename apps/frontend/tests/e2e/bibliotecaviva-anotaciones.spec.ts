import {
	createBibliotecaVivaCaseState,
	emptyBibliotecaVivaWork,
} from '@cybersim/exercises'
import { escenarioBibliotecaVivaConsultas } from '../../src/data/escenarios/escenarioEjercicios'
import { expect, test } from './fixtures/test'
import { mockDatosVacios, sembrarSesion } from './helpers/auth'

const attempt = {
	id: 'activity-bv-notes',
	modality: 'practice',
	status: 'active',
	caseId: 'cwe-89-bibliotecaviva',
	ledgerAttemptId: 'ledger-bv-notes',
}

const timestamp = '2026-12-04T00:00:00.000Z'

test.use({ viewport: { width: 1600, height: 900 } })
test.setTimeout(240_000)

test.beforeEach(async ({ page }) => {
	await mockDatosVacios(page)
	await sembrarSesion(page, { role: 'estudiante', confirmado: true })
	await page.addInitScript((scenario) => {
		;(window as unknown as { __E2E_ESCENARIO__: unknown }).__E2E_ESCENARIO__ =
			scenario
	}, escenarioBibliotecaVivaConsultas)
	await page.route('**/api/attempts**', (route) =>
		route.fulfill({ status: 503, json: { code: 'OFFLINE_TEST' } }),
	)
	await page.route('**/api/registro**', (route) => {
		const request = route.request()
		const path = new URL(request.url()).pathname
		if (path.endsWith('/sessions')) {
			return route.fulfill({
				json: {
					session: { id: 'session-bv', generation: 1 },
					lastClientSequence: 0,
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
		if (path.endsWith('/notes') && request.method() === 'POST') {
			const body = request.postDataJSON() as {
				text?: string
				noteType?: string
				resourceRefs?: unknown
			}
			return route.fulfill({
				json: {
					status: 'ok',
					note: {
						id: 'note-bv-1',
						attemptId: attempt.id,
						scopeKey: 'resource:test',
						title: 'Anotación de prueba',
						state: 'active',
						currentRevision: 1,
						createdAt: timestamp,
						updatedAt: timestamp,
						archivedAt: null,
						revisions: [
							{
								id: 'revision-bv-1',
								noteId: 'note-bv-1',
								revision: 1,
								text: body.text ?? '',
								noteType: body.noteType ?? 'observation',
								resourceRefs: body.resourceRefs ?? [],
								authorRole: 'student',
								operationId: 'operation-bv-1',
								clientCreatedAt: timestamp,
								createdAtServer: timestamp,
								previousRevision: null,
							},
						],
					},
				},
			})
		}
		if (path.endsWith('/notes')) {
			return route.fulfill({ json: { status: 'ok', notes: [] } })
		}
		if (path.endsWith('/drafts')) {
			return route.fulfill({ json: { status: 'ok', drafts: [] } })
		}
		if (path.endsWith('/diagnosis')) {
			return route.fulfill({ json: { status: 'ok', diagnosis: [] } })
		}
		return route.fulfill({
			json: {
				status: 'ok',
				attempt: {
					id: attempt.id,
					ledgerAttemptId: attempt.ledgerAttemptId,
					caseId: attempt.caseId,
					status: 'active',
					modality: 'practice',
				},
				events: [],
				notes: [],
				diagnosis: [],
				nextCursor: null,
			},
		})
	})
	await page.addInitScript(
		({ key, snapshot }) => {
			if (!localStorage.getItem(key)) {
				localStorage.setItem(key, JSON.stringify(snapshot))
			}
		},
		{
			key: `cybersim:bibliotecaviva:1:${escenarioBibliotecaVivaConsultas.contentHash}:case`,
			snapshot: {
				state: {
					...createBibliotecaVivaCaseState(),
					noticeRead: true,
					noticeShown: true,
					sealedDiagnosis: 'El título se inserta en la consulta.',
				},
				work: {
					...emptyBibliotecaVivaWork(),
					briefingAcknowledged: true,
					diagnosisDraft: 'El título se inserta en la consulta.',
				},
				revision: 1,
				storageError: null,
			},
		},
	)
})

async function openPortal(page: import('@playwright/test').Page) {
	await page.goto('/')
	await page
		.getByRole('button', { name: 'Entendido', exact: true })
		.click({ timeout: 30_000 })
		.catch(() => undefined)
	await page.getByRole('button', { name: 'Dispositivos' }).click()
	const portal = page.getByRole('button', { name: 'BibliotecaViva' })
	await expect(portal).toBeVisible({ timeout: 40_000 })
	const box = await portal.boundingBox()
	if (!box) throw new Error('El icono del portal no tiene caja visible')
	await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2)
	await expect(page.getByText('Ana Demo · S101')).toBeVisible({
		timeout: 20_000,
	})
}

test('permite anotar un resultado con el mismo modo de anotación de AndinaPay', {
	tag: '@slow',
}, async ({ page }) => {
	await openPortal(page)
	await page.getByLabel('Título').fill('redes')
	await page.getByRole('button', { name: 'Buscar' }).click()
	await expect(page.getByRole('row', { name: /1001/ })).toBeVisible()

	const annotationButton = page.getByRole('button', {
		name: 'Activar modo anotación',
	})
	await expect(annotationButton).toBeVisible({ timeout: 20_000 })
	await annotationButton.click()
	await expect(page.getByText('Modo anotación', { exact: true })).toBeVisible()

	await page.getByRole('cell', { name: '1001' }).click()
	await expect(page.getByText('Elemento de esta nota')).toBeVisible({
		timeout: 20_000,
	})
	await expect(page.getByText(/Consulta BV-018/).first()).toBeVisible()

	await expect(page.locator('#annotation-text')).toBeEnabled()
	await page
		.locator('#annotation-text')
		.fill('La sesión S101 recibió préstamos de otras personas.')
	await expect(page.locator('#annotation-text')).toHaveValue(
		'La sesión S101 recibió préstamos de otras personas.',
	)
	await page.getByRole('button', { name: 'Cerrar anotación' }).first().click()
})
