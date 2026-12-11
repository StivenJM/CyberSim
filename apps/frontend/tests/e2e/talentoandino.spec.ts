import {
	createTalentoAndinoCaseState,
	emptyTalentoAndinoCaseWork,
} from '@cybersim/exercises'
import { escenarioTalentoAndinoCargas } from '../../src/data/escenarios/escenarioEjercicios'
import { expect, test } from './fixtures/test'
import { sembrarSesion } from './helpers/auth'
import { mockActivityRegistry } from './helpers/registry'

test.use({ viewport: { width: 1600, height: 900 } })
test.setTimeout(300_000)

const revision =
	escenarioTalentoAndinoCargas.contentHash ??
	`${escenarioTalentoAndinoCargas.slug}@${escenarioTalentoAndinoCargas.revision}`
const storageKey = `cybersim:talentoandino:1:${revision}:case`

const storedNotes: Record<string, unknown>[] = []

test.beforeEach(async ({ page }) => {
	storedNotes.length = 0
	await sembrarSesion(page, { role: 'estudiante', confirmado: true })
	await mockActivityRegistry(page, 'cwe-434-talentoandino', [
		'talentoandinoPortal',
		'talentoandinoVsCode',
	])
	await page.route('**/api/registro/**/notes**', (route) => {
		const request = route.request()
		if (request.method() === 'POST') {
			const body = request.postDataJSON() as {
				operationId: string
				scopeKey: string
				title?: string
				text: string
				noteType?: 'observation' | 'action'
				resourceRefs?: unknown[]
			}
			const timestamp = new Date().toISOString()
			const note = {
				id: `note-ta-${storedNotes.length + 1}`,
				attemptId: 'activity-notifications',
				scopeKey: body.scopeKey,
				title: body.title ?? null,
				state: 'active',
				currentRevision: 1,
				createdAt: timestamp,
				updatedAt: timestamp,
				archivedAt: null,
				revisions: [
					{
						id: `revision-ta-${storedNotes.length + 1}`,
						noteId: `note-ta-${storedNotes.length + 1}`,
						revision: 1,
						text: body.text,
						noteType: body.noteType ?? 'observation',
						resourceRefs: body.resourceRefs ?? [],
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
		return route.fulfill({ json: { status: 'ok', notes: storedNotes } })
	})
	await page.addInitScript((scenario) => {
		;(window as unknown as { __E2E_ESCENARIO__: unknown }).__E2E_ESCENARIO__ =
			scenario
	}, escenarioTalentoAndinoCargas)
	await page.addInitScript(
		({ key, snapshot }) => {
			if (!localStorage.getItem(key)) {
				localStorage.setItem(key, JSON.stringify(snapshot))
			}
		},
		{
			key: storageKey,
			snapshot: {
				state: {
					...createTalentoAndinoCaseState(),
					noticeRead: true,
					noticeShown: true,
					materialsSeen: ['portal:applications'],
					sealedDiagnosis:
						'El receptor admite contenido por el filtro del navegador y conserva el nombre original en una carpeta pública.',
				},
				work: {
					...emptyTalentoAndinoCaseWork(),
					diagnosisDraft:
						'El receptor admite contenido por el filtro del navegador y conserva el nombre original en una carpeta pública.',
				},
				revision: 1,
				storageError: null,
			},
		},
	)
})

async function openDesktop(page: import('@playwright/test').Page) {
	await page.goto('/')
	await expect(page.locator('canvas').first()).toBeVisible({ timeout: 60_000 })
	await page.getByRole('button', { name: 'Dispositivos' }).click()
}

async function openPortal(page: import('@playwright/test').Page) {
	await openDesktop(page)
	const portal = page.getByRole('button', { name: 'Portal TalentoAndino' })
	await expect(portal).toBeVisible({ timeout: 60_000 })
	const box = await portal.boundingBox()
	if (!box) throw new Error('El icono del portal no tiene caja visible')
	await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2)
	await expect(
		page.getByRole('heading', { name: 'Portal TalentoAndino' }),
	).toBeVisible({ timeout: 30_000 })
}

test('abre en Partida y la barra lateral permite volver a Oficina sin bucle', async ({
	page,
}) => {
	await page.goto('/fases-partida')
	await expect(
		page.getByRole('heading', {
			name: 'TalentoAndino: archivos inesperados',
			exact: true,
		}),
	).toBeVisible()
	await expect(
		page.getByText(
			'TalentoAndino es una bolsa de empleo donde los postulantes cargan su hoja de vida',
		),
	).toBeVisible()
	await expect(
		page.getByRole('button', { name: 'Ir a la oficina' }),
	).toHaveCount(0)
	await page.getByRole('link', { name: 'Oficina', exact: true }).click()
	await expect(page).toHaveURL(/\/$/)
	await expect(page.locator('canvas').first()).toBeVisible()
})

test('recorre postulaciones, archivos, registros y servicio', {
	tag: '@slow',
}, async ({ page }) => {
	await openPortal(page)
	await expect(
		page.getByRole('button', { name: 'Postulaciones', exact: true }),
	).toBeVisible()
	await expect(
		page.getByText('Solo PDF o JPG', { exact: true }).first(),
	).toBeVisible()
	await expect(
		page.getByText(/server_validation=not_performed/).first(),
	).toBeVisible()

	await page.getByRole('button', { name: 'Archivos', exact: true }).click()
	await expect(page.getByText('LG01', { exact: true }).first()).toBeVisible()
	await expect(page.getByText('LG02', { exact: true }).first()).toBeVisible()
	await expect(page.getByText('LG03', { exact: true }).first()).toBeVisible()
	const lg02Buttons = page.getByRole('button', { name: 'Inspeccionar' })
	await expect(lg02Buttons).toHaveCount(3)
	await lg02Buttons.nth(1).click()
	await expect(page.getByText('Script almacenado').first()).toBeVisible()

	await page.getByRole('button', { name: 'Registros', exact: true }).click()
	await expect(
		page.locator('pre').filter({ hasText: 'resource_alarm' }).first(),
	).toBeVisible()
	await expect(
		page
			.locator('pre')
			.filter({ hasText: 'server_validation=not_performed' })
			.first(),
	).toBeVisible()

	await page.getByRole('button', { name: 'Servicio', exact: true }).click()
	await expect(
		page.getByText('Revisión aplicada', { exact: true }).first(),
	).toBeVisible()
	await expect(
		page.getByText('Estado del inventario', { exact: true }),
	).toBeVisible()
	await expect(page.getByText('R0 · Revisión inicial')).toBeVisible()
})

test('anota un objeto del inventario con la infraestructura compartida', {
	tag: '@slow',
}, async ({ page }) => {
	await openPortal(page)
	await page.getByRole('button', { name: 'Archivos', exact: true }).click()
	const annotationButton = page.getByRole('button', {
		name: 'Activar modo anotación',
	})
	await expect(annotationButton).toBeVisible({ timeout: 20_000 })
	await annotationButton.click()
	await expect(page.getByText('Modo anotación', { exact: true })).toBeVisible()

	const lg02 = page.getByText('LG02', { exact: true }).first()
	await lg02.click()
	await expect(page.getByText('Elemento de esta nota')).toBeVisible({
		timeout: 20_000,
	})
	await expect(page.getByText(/LG02 · pagina\.php/).first()).toBeVisible()
	await expect(page.locator('#annotation-text')).toBeEnabled()
	await page
		.locator('#annotation-text')
		.fill('Archivo con perfil de script en el inventario inicial.')
	await expect(page.locator('#annotation-text')).toHaveValue(
		'Archivo con perfil de script en el inventario inicial.',
	)
	await page.getByRole('button', { name: 'Guardar nota', exact: true }).click()
	await expect(
		page.getByText('Anotación guardada en el servidor.', { exact: true }),
	).toBeVisible({ timeout: 20_000 })
	await page.getByRole('button', { name: 'Cerrar anotación' }).first().click()

	await page.getByRole('button', { name: 'Abrir bitácora' }).click()
	const guardada = page.getByRole('button', { name: /Anotación · LG02/ })
	await expect(guardada).toBeVisible({ timeout: 20_000 })
	await guardada.click()
	await expect(page.locator('#annotation-text')).toHaveValue(
		'Archivo con perfil de script en el inventario inicial.',
	)
})

test('guarda y aplica una revisión desde Visual Studio Code', {
	tag: '@slow',
}, async ({ page }) => {
	await openDesktop(page)
	const vscode = page.getByRole('button', { name: 'Visual Studio Code' })
	await expect(vscode).toBeVisible({ timeout: 60_000 })
	const box = await vscode.boundingBox()
	if (!box) throw new Error('El icono de VS Code no tiene caja visible')
	await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2)
	await expect(
		page.getByText('# Servicio de documentos de TalentoAndino').first(),
	).toBeVisible({ timeout: 30_000 })

	await page.locator('[data-path="servicio/recepcion.policy"]').click()
	await expect(page.getByText('validacion = navegador').first()).toBeVisible()
	const validation = page.getByRole('radio', {
		name: /Contenido y destino del documento/,
	})
	await validation.click()
	await expect(validation).toBeChecked()
	const limits = page.getByRole('radio', { name: /Límites por documento/ })
	await limits.click()
	await expect(limits).toBeChecked()
	await page.getByRole('button', { name: 'Guardar cambios' }).click()
	await expect(
		page.getByText(
			'Revisión guardada. El portal continúa usando la revisión aplicada.',
		),
	).toBeVisible()
	await page.getByRole('button', { name: 'Aplicar revisión guardada' }).click()
	await expect(page.getByText(/Revisión aplicada R1/).first()).toBeVisible()
})

test('ejecuta y guarda una comprobación propia desde el portal', {
	tag: '@slow',
}, async ({ page }) => {
	await openPortal(page)
	await page
		.getByRole('button', { name: 'Comprobaciones', exact: true })
		.click()
	await page.getByLabel('Operación').selectOption('upload_direct')
	const fileSelect = page
		.locator('select')
		.filter({ has: page.locator('option[value="T04"]') })
		.first()
	await expect(fileSelect).toBeVisible()
	await fileSelect.selectOption('T04')
	await page.getByLabel('Resultado esperado').selectOption('reject')
	await page.getByRole('button', { name: 'Preparar comprobación' }).click()
	await page.getByRole('button', { name: 'Ejecutar', exact: true }).click()
	await expect(page.getByText('Resultado observado')).toBeVisible()
	await expect(page.getByText('Admitido').first()).toBeVisible()
	await page
		.getByLabel('Interpretación', { exact: true })
		.fill(
			'La configuración inicial admitió un archivo con contenido de script.',
		)
	await page.getByRole('button', { name: 'Guardar comprobación' }).click()
	await expect(page.getByText('TA-TEST-001').first()).toBeVisible()
	await expect(
		page.getByText(
			'La configuración inicial admitió un archivo con contenido de script.',
		),
	).toBeVisible()
})
