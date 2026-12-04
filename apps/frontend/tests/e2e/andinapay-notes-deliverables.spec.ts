import {
	type AndinaPayCaseSnapshot,
	createAndinaPayState,
	emptyAndinaPayWork,
} from '@cybersim/exercises'
import type { Page } from '@playwright/test'
import { escenarioAndinapayClaveExpuesta } from '../../src/data/escenarios/escenarioEjercicios'
import { expect, test } from './fixtures/test'
import { mockDatosVacios, sembrarSesion } from './helpers/auth'

const attempt = {
	id: 'activity-notes-deliverables',
	modality: 'practice',
	status: 'active',
	caseId: 'cwe-321-andinapay',
	ledgerAttemptId: 'ledger-notes-deliverables',
}

const timestamp = '2026-12-04T00:00:00.000Z'
const note = {
	id: 'note-1',
	attemptId: attempt.id,
	scopeKey: 'resource:scene:device:1',
	title: 'Observación de PC Analista',
	state: 'active',
	currentRevision: 1,
	createdAt: timestamp,
	updatedAt: timestamp,
	archivedAt: null,
	revisions: [
		{
			id: 'revision-1',
			noteId: 'note-1',
			revision: 1,
			text: 'La clave puede provenir de una revisión anterior del repositorio.',
			noteType: 'observation',
			resourceRefs: [
				{
					resourceId: 'scene:device:1',
					resourceKind: 'device',
					scenarioRevisionId: `sha256:${'a'.repeat(64)}`,
					label: 'PC Analista',
				},
			],
			authorRole: 'student',
			operationId: 'note-operation-1',
			clientCreatedAt: timestamp,
			createdAtServer: timestamp,
			previousRevision: null,
		},
	],
}

const secondNote = {
	...note,
	id: 'note-2',
	title: 'Otra observación',
	revisions: [
		{
			...note.revisions[0],
			id: 'revision-2',
			noteId: 'note-2',
			text: 'Todavía desconozco el origen de la copia.',
		},
	],
}

let caseRequests: { checkpoint: string; snapshot: AndinaPayCaseSnapshot }[] = []

test.beforeEach(async ({ page }) => {
	caseRequests = []
	await mockDatosVacios(page)
	await sembrarSesion(page, { role: 'estudiante', confirmado: true })
	await page.addInitScript(
		({ state, work }) => {
			localStorage.setItem(
				'cybersim:andinapay:1:case',
				JSON.stringify({
					state,
					work,
					noticeRead: true,
					revision: 5,
				}),
			)
			localStorage.setItem('cybersim:andinapay:1:notice', '1')
		},
		{ state: createAndinaPayState(), work: emptyAndinaPayWork() },
	)
	await page.addInitScript((scenario) => {
		;(window as unknown as { __E2E_ESCENARIO__: unknown }).__E2E_ESCENARIO__ =
			scenario
	}, escenarioAndinapayClaveExpuesta)
	await page.route('**/api/attempts/**', (route) => {
		const request = route.request()
		if (request.method() === 'POST') {
			const body = request.postDataJSON() as {
				operationId: string
				checkpoint: string
				snapshot: Record<string, unknown>
			}
			caseRequests.push(body as never)
			const evidence = {
				schemaVersion: 1,
				revision: 1,
				snapshot: body.snapshot,
				contentHash: `sha256:${'b'.repeat(64)}`,
				storedAt: timestamp,
				receipts: [
					{
						operationId: body.operationId,
						checkpoint: body.checkpoint,
						revision: 1,
						contentHash: `sha256:${'b'.repeat(64)}`,
						requestHash: `sha256:${'c'.repeat(64)}`,
						storedAt: timestamp,
					},
				],
				checkpoints: [
					{
						operationId: body.operationId,
						checkpoint: body.checkpoint,
						revision: 1,
						contentHash: `sha256:${'b'.repeat(64)}`,
						requestHash: `sha256:${'c'.repeat(64)}`,
						storedAt: timestamp,
						snapshot: body.snapshot,
					},
				],
			}
			return route.fulfill({
				json: {
					status: 'applied',
					record: {
						attemptId: attempt.ledgerAttemptId,
						caseId: attempt.caseId,
						status: 'in-progress',
						caseEvidence: evidence,
					},
				},
			})
		}
		return route.fulfill({
			json: {
				record: {
					attemptId: attempt.ledgerAttemptId,
					caseId: attempt.caseId,
					status: 'in-progress',
					versions: {},
				},
			},
		})
	})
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
		if (path.endsWith('/notes')) {
			return route.fulfill({
				json: { status: 'ok', notes: [note, secondNote] },
			})
		}
		if (path.endsWith('/drafts')) {
			return route.fulfill({ json: { status: 'ok', drafts: [] } })
		}
		if (path.endsWith('/diagnosis') && request.method() === 'POST') {
			const body = request.postDataJSON() as { text: string }
			return route.fulfill({
				json: {
					status: 'ok',
					diagnosis: {
						id: 'diagnosis-1',
						attemptId: attempt.id,
						kind: 'initial',
						revision: 1,
						text: body.text,
						citedRefs: note.revisions[0].resourceRefs,
						context: {},
						operationId: 'diagnosis-operation-1',
						sealedAtServer: timestamp,
						previousDiagnosisId: null,
					},
				},
			})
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
				notes: [note, secondNote],
				diagnosis: [],
				nextCursor: null,
			},
		})
	})
})

async function openDiagnosis(page: Page) {
	await page.goto('/fases-partida')
	const entendido = page.getByRole('button', { name: 'Entendido', exact: true })
	await expect(entendido).toBeVisible({ timeout: 15_000 })
	await entendido.click()

	await page.getByRole('button', { name: /Diagnóstico fundamentado/ }).click()
	await expect(page.getByText('Al menos una fuente conservada')).toHaveCount(0)
}

test('presenta el diagnóstico desde varias notas y un comentario opcional', async ({
	page,
}) => {
	await openDiagnosis(page)
	const submit = page.getByRole('button', { name: 'Presentar diagnóstico' })
	await page
		.getByLabel(/Conservar esta versión como diagnóstico inicial/)
		.check()
	await expect(submit).toBeDisabled()
	await expect(page.getByRole('radio')).toHaveCount(0)
	const nota = page.getByRole('checkbox', {
		name: /Observación de PC Analista/,
	})
	await expect(nota).toBeVisible({ timeout: 15_000 })
	await nota.check()
	await page.getByRole('checkbox', { name: /Otra observación/ }).check()
	await page
		.getByLabel('Comentario adicional (opcional)')
		.fill('Esta es mi explicación inicial.')
	await expect(
		page
			.getByText(
				'La clave puede provenir de una revisión anterior del repositorio.',
			)
			.last(),
	).toBeVisible()
	await page
		.getByLabel(/Conservar esta versión como diagnóstico inicial/)
		.check()
	await page.getByRole('button', { name: 'Presentar diagnóstico' }).click()
	await page.getByRole('button', { name: /Diagnóstico fundamentado/ }).click()

	await expect(
		page.getByText('Diagnóstico presentado', { exact: true }),
	).toBeVisible()
	const requests = caseRequests.filter(
		(entry) => entry.checkpoint === 'diagnosis',
	)
	expect(requests).toHaveLength(1)
	expect(requests[0].snapshot.work.deliverableDrafts.diagnosis).toMatchObject({
		notes: [
			{ noteId: 'note-1', revision: 1 },
			{ noteId: 'note-2', revision: 1 },
		],
		additionalText: 'Esta es mi explicación inicial.',
		omitNotes: false,
	})
})

test('permite presentar sin notas ni comentario mediante una elección explícita', async ({
	page,
}) => {
	await openDiagnosis(page)
	const first = page.getByRole('checkbox', {
		name: /Observación de PC Analista/,
	})
	await first.check()
	await page.getByLabel('No usar ninguna nota en este diagnóstico').check()
	await expect(first).not.toBeChecked()
	await expect(first).toBeDisabled()
	await page
		.getByLabel(/Conservar esta versión como diagnóstico inicial/)
		.check()
	await page.getByRole('button', { name: 'Presentar diagnóstico' }).click()
	await page.getByRole('button', { name: /Diagnóstico fundamentado/ }).click()
	await expect(
		page.getByText('Presentado sin notas ni comentario adicional.', {
			exact: true,
		}),
	).toBeVisible()
	const requests = caseRequests.filter(
		(entry) => entry.checkpoint === 'diagnosis',
	)
	expect(requests).toHaveLength(1)
	expect(requests[0].snapshot.work.deliverableDrafts.diagnosis).toEqual({
		notes: [],
		additionalText: '',
		omitNotes: true,
	})
})

test('el comentario no sustituye la selección y se conserva al alternar la omisión', async ({
	page,
}) => {
	await openDiagnosis(page)
	const comment = page.getByLabel('Comentario adicional (opcional)')
	const submit = page.getByRole('button', { name: 'Presentar diagnóstico' })
	await comment.fill('Una explicación sin seleccionar todavía.')
	await page
		.getByLabel(/Conservar esta versión como diagnóstico inicial/)
		.check()
	await expect(submit).toBeDisabled()
	const omit = page.getByLabel('No usar ninguna nota en este diagnóstico')
	await omit.check()
	await page
		.getByLabel(/Conservar esta versión como diagnóstico inicial/)
		.check()
	await expect(submit).toBeEnabled()
	await omit.uncheck()
	await expect(comment).toHaveValue('Una explicación sin seleccionar todavía.')
	await expect(submit).toBeDisabled()
	const first = page.getByRole('checkbox', {
		name: /Observación de PC Analista/,
	})
	await first.check()
	await expect(first).toBeEnabled()
	await page
		.getByLabel(/Conservar esta versión como diagnóstico inicial/)
		.check()
	await submit.click()
	const requests = caseRequests.filter(
		(entry) => entry.checkpoint === 'diagnosis',
	)
	expect(requests[0].snapshot.work.diagnosisDraft).toContain(
		'Una explicación sin seleccionar todavía.',
	)
})
