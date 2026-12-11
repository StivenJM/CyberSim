import {
	createNubeAndinaCaseState,
	emptyNubeAndinaWork,
	type NdRevision,
} from '@cybersim/exercises'
import type { Page } from '@playwright/test'
import { escenarioNubeAndinaSesiones } from '../../src/data/escenarios/escenarioEjercicios'
import { expect, test } from './fixtures/test'
import { mockDatosVacios, sembrarSesion } from './helpers/auth'

test.use({ viewport: { width: 1600, height: 900 } })
test.setTimeout(300_000)

const DIAGNOSIS =
	'La petición conservada reconstruye tipos antes de validar y produce efectos.'
const AT = '2026-10-20T10:05:00Z'

const N3_REVISION: NdRevision = {
	id: 'R1',
	number: 1,
	diff: 'N3',
	commit: 'staged',
	dependency: '1.4.0',
	label: 'Restaurar campos de datos definidos · 1.4.0 · publicación preparada',
	savedAt: AT,
	appliedAt: AT,
}

async function injectScenario(page: Page) {
	await page.addInitScript(
		(scenario) => {
			;(
				window as unknown as { __E2E_ESCENARIO__?: unknown }
			).__E2E_ESCENARIO__ = scenario
		},
		escenarioNubeAndinaSesiones as unknown as object,
	)
}

async function preload(page: Page, applied: NdRevision) {
	const revision =
		escenarioNubeAndinaSesiones.contentHash ??
		`${escenarioNubeAndinaSesiones.slug}@${escenarioNubeAndinaSesiones.revision}`
	await page.addInitScript(
		({ snapshot, key }) => {
			localStorage.setItem(key, JSON.stringify(snapshot))
		},
		{
			key: `cybersim:nubeandina:1:${revision}:case`,
			snapshot: {
				state: {
					...createNubeAndinaCaseState(),
					noticeRead: true,
					noticeShown: true,
					sealedDiagnosis: DIAGNOSIS,
					appliedRevision: applied,
					revisions: applied.number >= 1 ? [applied] : [],
				},
				work: {
					...emptyNubeAndinaWork(),
					briefingAcknowledged: true,
					diagnosisDraft: DIAGNOSIS,
					decision: 'Revisión preparada para el laboratorio.',
					interventionReady: true,
				},
				revision: 1,
				storageError: null,
			},
		},
	)
}

async function clickText(page: Page, text: string, index = 0) {
	await page.evaluate(
		({ label, at }) => {
			const buttons = [...document.querySelectorAll('button')].filter(
				(button) => (button.textContent ?? '').includes(label),
			)
			const target = buttons[at]
			if (!(target instanceof HTMLElement))
				throw new Error(`No se encontró el botón «${label}» en ${at}`)
			target.click()
		},
		{ label: text, at: index },
	)
}

async function openIcon(page: Page, appId: string) {
	await page.evaluate((id) => {
		const target = document.querySelector(`button[data-app-id="${id}"]`)
		if (!(target instanceof HTMLElement))
			throw new Error(`No se encontró el icono ${id}`)
		target.click()
		target.click()
	}, appId)
}

async function openPortal(page: Page) {
	await page.goto('/')
	await expect(page.getByRole('button', { name: 'Dispositivos' })).toBeVisible({
		timeout: 30_000,
	})
	await page.getByRole('button', { name: 'Dispositivos' }).click()
	await expect(
		page.locator('button[data-app-id="nubeandinaPortal"]'),
	).toBeVisible({ timeout: 45_000 })
	await openIcon(page, 'nubeandinaPortal')
	await expect(
		page.getByRole('heading', { name: 'NubeAndina', exact: true }),
	).toBeVisible({ timeout: 20_000 })
}

test.beforeEach(async ({ page }) => {
	await mockDatosVacios(page)
	await sembrarSesion(page, { role: 'estudiante', confirmado: true })
	await page.route('**/api/attempts**', (route) =>
		route.fulfill({ status: 503, json: { code: 'OFFLINE_TEST' } }),
	)
	await page.route('**/api/registro/**', (route) =>
		route.fulfill({ status: 503, json: { code: 'OFFLINE_TEST' } }),
	)
	await injectScenario(page)
})

test('la navegación lateral entra a la oficina desde la partida', async ({
	page,
}) => {
	await page.goto('/fases-partida')
	await expect(
		page.getByRole('heading', { name: 'NubeAndina', exact: true }),
	).toBeVisible()
	await expect(
		page.getByText('Investigación de un incidente en sesiones de trabajo'),
	).toBeVisible()
	await expect(
		page.getByRole('button', { name: 'Ir a la oficina' }),
	).toHaveCount(0)
	await page.getByRole('link', { name: 'Oficina', exact: true }).click()
	await expect(page).toHaveURL(/\/$/)
	await expect(page.locator('canvas').first()).toBeVisible()
})

test('la revisión N3 contiene la muestra y conserva la sesión legítima', {
	tag: '@slow',
}, async ({ page }) => {
	await preload(page, N3_REVISION)
	await openPortal(page)

	await expect(page.getByText('Programa del encuentro').first()).toBeVisible()
	await expect
		.poll(
			() =>
				page.evaluate(() =>
					[...document.querySelectorAll('footer')].some((footer) =>
						(footer.textContent ?? '').includes('3 ejecuciones'),
					),
				),
			{ timeout: 30_000 },
		)
		.toBe(true)

	await clickText(page, 'Muestras')
	await expect(page.getByRole('row', { name: /S04/ })).toBeVisible()
	await clickText(page, 'Examinar', 3)
	await expect(page.getByRole('heading', { name: 'Muestra S04' })).toBeVisible()
	await clickText(page, 'Ejecutar comprobación')
	await expect(
		page.getByText('Tipo de extensión no admitido').first(),
	).toBeVisible({ timeout: 30_000 })
	await expect(page.getByText('Ninguno').first()).toBeVisible()

	await clickText(page, 'Examinar', 0)
	await expect(page.getByRole('heading', { name: 'Muestra S01' })).toBeVisible()
	await clickText(page, 'Ejecutar comprobación')
	await expect(page.getByText('Aceptada').first()).toBeVisible({
		timeout: 30_000,
	})
	await expect(
		page.getByText('{"track":"security","pageSize":20}').first(),
	).toBeVisible()

	await clickText(page, 'Registros')
	await expect(page.getByText('Antecedentes del incidente')).toBeVisible()
	await expect(page.getByText('NA-ANT-02').first()).toBeVisible()
	await expect(page.getByText('Comprobaciones de este intento')).toBeVisible()
	await expect(page.getByText(/revisión R1/).first()).toBeVisible()
})
