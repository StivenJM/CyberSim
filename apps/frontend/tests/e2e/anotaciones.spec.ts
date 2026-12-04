import { escenarioMock } from './fixtures/escenarioMock'
import { expect, test } from './fixtures/test'
import { mockDatosVacios, sembrarSesion } from './helpers/auth'

const attempt = {
	id: 'activity-annotations',
	modality: 'practice',
	status: 'active',
	caseId: 'cwe-321-andinapay',
	ledgerAttemptId: 'ledger-annotations',
}

const savedNotes: {
	text: string
	scopeKey: string
	noteType: 'observation' | 'action'
}[] = []
const storedNotes: Record<string, unknown>[] = []

async function mockRegistro(page: Parameters<typeof mockDatosVacios>[0]) {
	savedNotes.length = 0
	storedNotes.length = 0
	await page.route('**/api/attempts/**', (route) =>
		route.fulfill({
			json: {
				record: { attemptId: attempt.ledgerAttemptId, caseId: attempt.caseId },
			},
		}),
	)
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
		if (path.endsWith('/notes') && request.method() === 'POST') {
			const body = request.postDataJSON() as {
				operationId: string
				scopeKey: string
				title?: string
				text: string
				noteType?: 'observation' | 'action'
				resourceRefs: unknown[]
			}
			const noteType = body.noteType ?? 'observation'
			savedNotes.push({ text: body.text, scopeKey: body.scopeKey, noteType })
			const timestamp = new Date().toISOString()
			const note = {
				id: `note-${savedNotes.length}`,
				attemptId: attempt.id,
				scopeKey: body.scopeKey,
				title: body.title ?? null,
				state: 'active',
				currentRevision: 1,
				createdAt: timestamp,
				updatedAt: timestamp,
				archivedAt: null,
				revisions: [
					{
						id: `revision-${savedNotes.length}`,
						noteId: `note-${savedNotes.length}`,
						revision: 1,
						text: body.text,
						noteType,
						resourceRefs: body.resourceRefs,
						authorRole: 'student',
						operationId: body.operationId,
						clientCreatedAt: timestamp,
						createdAtServer: timestamp,
						previousRevision: null,
					},
				],
			}
			storedNotes.unshift(note)
			return route.fulfill({
				json: { note, replayed: false, revisionCreated: true },
			})
		}
		if (path.endsWith('/notes') && request.method() === 'GET') {
			return route.fulfill({ json: { status: 'ok', notes: storedNotes } })
		}
		return route.fulfill({
			json: {
				attempt,
				events: [],
				notes: storedNotes,
				diagnosis: [],
				nextCursor: null,
			},
		})
	})
}

async function cerrarAvisoRegistro(
	page: Parameters<typeof mockDatosVacios>[0],
) {
	const entendido = page.getByRole('button', {
		name: 'Entendido',
		exact: true,
	})
	await expect(entendido).toBeVisible({ timeout: 15_000 })
	await entendido.click()
}

test.describe('Anotaciones con un único modo de selección', () => {
	test.beforeEach(async ({ page }) => {
		await mockDatosVacios(page)
		await sembrarSesion(page, { role: 'estudiante', confirmado: true })
		await mockRegistro(page)
		await page.addInitScript((esc) => {
			;(
				window as unknown as { __E2E_ESCENARIO__?: unknown }
			).__E2E_ESCENARIO__ = esc
		}, escenarioMock as object)
	})

	test('el modo anotación permite anotar un nodo de la topología', {
		tag: '@slow',
	}, async ({ page }) => {
		await page.goto('/redes')

		const nodo = page.getByText('PC Director').first()
		await expect(nodo).toBeVisible({ timeout: 15_000 })
		await cerrarAvisoRegistro(page)

		await page
			.getByRole('button', { name: 'Activar modo anotación', exact: true })
			.click()
		await expect(
			page.getByText('Modo anotación', { exact: true }),
		).toBeVisible()

		const nodoAnotable = page
			.locator('[data-node-annotatable="true"]')
			.filter({ hasText: 'PC Director' })
			.first()
		await expect(nodoAnotable).toBeVisible()
		await expect(
			nodoAnotable.evaluate(
				(element) => getComputedStyle(element).outlineStyle,
			),
		).resolves.toBe('dashed')

		await nodo.click()
		await expect(
			page.getByRole('dialog', { name: 'Anotación', exact: true }),
		).toBeVisible()
		await expect(
			page.getByRole('heading', { name: 'Anotación · PC Director' }),
		).toBeVisible()

		const texto = page.locator('#annotation-text')
		await expect(
			page.getByRole('radio', { name: 'Observaciones', exact: true }),
		).toBeChecked()
		await page.getByRole('radio', { name: 'Acciones', exact: true }).check()
		await texto.fill('Hola mundo')
		await expect(
			page.getByRole('button', { name: 'Archivar', exact: true }),
		).toHaveCount(0)
		await page
			.getByRole('button', { name: 'Guardar nota', exact: true })
			.click()

		await expect(
			page.getByText('Anotación guardada en el servidor.', { exact: true }),
		).toBeVisible()
		await expect(texto).toHaveValue('')
		expect(savedNotes).toEqual([
			expect.objectContaining({ text: 'Hola mundo', noteType: 'action' }),
		])

		await page.reload()
		await page.getByRole('button', { name: 'Abrir bitácora' }).click()
		const guardada = page.getByRole('button', {
			name: /Anotación · PC Director/,
		})
		await expect(guardada.getByText('Acciones', { exact: true })).toBeVisible()
		await guardada.click()
		await expect(
			page.getByRole('radio', { name: 'Acciones', exact: true }),
		).toBeChecked()
	})

	test('el escritorio permite anotar el icono de una aplicación', async ({
		page,
	}) => {
		await page.goto('/dispositivos')

		const icono = page
			.getByRole('button', { name: 'Este PC', exact: true })
			.first()
		await expect(icono).toBeVisible({ timeout: 15_000 })
		await cerrarAvisoRegistro(page)

		await page
			.getByRole('button', { name: 'Activar modo anotación', exact: true })
			.click()
		await icono.click()

		await expect(
			page.getByRole('dialog', { name: 'Anotación', exact: true }),
		).toBeVisible()
		await expect(
			page.getByRole('heading', { name: 'Anotación · Este PC' }),
		).toBeVisible()
	})

	test('Escape desactiva el modo anotación sin abrir el panel', async ({
		page,
	}) => {
		await page.goto('/redes')
		await cerrarAvisoRegistro(page)

		const toggle = page.getByRole('button', { name: /modo anotación/i })
		await expect(toggle).toBeVisible({ timeout: 15_000 })
		await toggle.click()
		await expect(toggle).toHaveAttribute('aria-pressed', 'true')

		await page.keyboard.press('Escape')
		await expect(
			page.getByRole('button', {
				name: 'Activar modo anotación',
				exact: true,
			}),
		).toHaveAttribute('aria-pressed', 'false')
		await expect(
			page.getByRole('dialog', { name: 'Anotación', exact: true }),
		).toHaveCount(0)
	})
})
