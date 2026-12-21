import { describe, expect, it } from 'vitest'

import {
	base64,
	createNubeAndinaCaseState,
	createNubeAndinaState,
	evaluateNubeAndinaReview,
	ND_PROFILE_DIFFS,
	ND_PROFILE_FIXTURES,
	ND_PROFILE_FIXTURES_VERSION,
	ND_PROFILE_INITIAL_REVISION,
	ND_PROFILE_REVIEW_CONDITIONS,
	ND_PROFILE_REVIEW_VERSION,
	type NdProfileDiff,
	type NdRevision,
	restoreSession,
	verifyNubeAndina,
} from '../src/index.js'

function revision(diff: NdProfileDiff, number = 1): NdRevision {
	return {
		...ND_PROFILE_INITIAL_REVISION,
		id: `R${number}`,
		number,
		diff,
		commit: 'eager',
		dependency: '1.4.0',
		label: `Opción ${diff.replace('P', '')}`,
		savedAt: '2026-10-20T09:05:00Z',
		appliedAt: number > 0 ? '2026-10-20T09:06:00Z' : null,
	}
}

function initial(diff: NdProfileDiff) {
	return createNubeAndinaState(diff, 'eager', '1.4.0')
}

function run(diff: NdProfileDiff, payload: string | null) {
	return restoreSession(initial(diff), {
		kind: 'blob',
		payload: payload ?? '',
		tag: null,
	})
}

function fixture(name: keyof typeof ND_PROFILE_FIXTURES) {
	const value = ND_PROFILE_FIXTURES[name]
	if (!value) throw new Error(`missing fixture ${name}`)
	return value
}

function checkById(
	report: Awaited<ReturnType<typeof verifyNubeAndina>>,
	id: string,
) {
	const check = report.checks.find((entry) => entry.id === id)
	if (!check) throw new Error(`missing check ${id}`)
	return check
}

describe('NubeAndina profile P1-P4 model', () => {
	it('exposes only the four new profile identifiers', () => {
		expect(ND_PROFILE_DIFFS).toEqual(['P1', 'P2', 'P3', 'P4'])
	})

	it('recovers both valid views in P1 and P2 without effects', async () => {
		for (const diff of ['P1', 'P2'] as const) {
			for (const name of ['validOne', 'validTwo'] as const) {
				const source = fixture(name)
				const outcome = await run(diff, source.picklePayload)
				expect(outcome.status).toBe('ok')
				expect(outcome.effects).toEqual([])
				expect(outcome.after.role).toBe('organizer')
				expect(outcome.after.filters).toEqual({
					track: source.values?.area,
					pageSize: source.values?.resultados_por_pagina,
				})
				expect(outcome.after.template).toBe(source.values?.plantilla)
				expect(outcome.after.theme).toBe(source.values?.tema)
			}
		}
	})

	it('produces the simulated role change for the incident sample in P1 and P2 and keeps it after rejection', async () => {
		for (const diff of ['P1', 'P2'] as const) {
			const state = initial(diff)
			const outcome = await restoreSession(state, {
				kind: 'blob',
				payload: fixture('incident').picklePayload ?? '',
				tag: null,
			})
			expect(outcome.status).toBe('rejected')
			expect(outcome.effects).toContain('role_change')
			expect(outcome.before.role).toBe('organizer')
			expect(outcome.after.role).toBe('admin')
			expect(outcome.partial).toBe(true)
			expect(outcome.hooksInvoked).toBe(1)
			expect(state.published.role).toBe('organizer')
		}
	})

	it('does not treat an arbitrary payload mentioning the incident word as the incident sample', async () => {
		const decoy = base64(
			'ND-PICKLE-INCIDENTE pickle.loads(os) role_change admin',
		)
		for (const diff of ['P1', 'P2'] as const) {
			const outcome = await run(diff, decoy)
			expect(outcome.status).toBe('rejected')
			expect(outcome.effects).toEqual([])
			expect(outcome.after.role).toBe('organizer')
		}
	})

	it('P3 accepts JSON without validation rules but rejects pickle and malformed entries', async () => {
		for (const name of ['validOne', 'validTwo'] as const) {
			const source = fixture(name)
			const outcome = await run('P3', source.jsonPayload)
			expect(outcome.status).toBe('ok')
			expect(outcome.effects).toEqual([])
			expect(outcome.after.role).toBe('organizer')
			expect(outcome.after.filters).toEqual({
				track: source.values?.area,
				pageSize: source.values?.resultados_por_pagina,
			})
			expect(outcome.after.template).toBe(source.values?.plantilla)
			expect(outcome.after.theme).toBe(source.values?.tema)
		}

		const incident = await run('P3', fixture('incident').picklePayload)
		expect(incident.status).toBe('rejected')
		expect(incident.effects).toEqual([])
		expect(incident.hooksInvoked).toBe(0)
		expect(incident.after.role).toBe('organizer')

		const areaOutcome = await run('P3', fixture('invalidArea').jsonPayload)
		expect(areaOutcome.status).toBe('ok')
		expect(areaOutcome.effects).toEqual([])
		expect(areaOutcome.after.filters).toEqual({
			track: 'otra',
			pageSize: 20,
		})

		const rangeOutcome = await run('P3', fixture('invalidPageSize').jsonPayload)
		expect(rangeOutcome.status).toBe('ok')
		expect(rangeOutcome.after.filters).toEqual({
			track: 'security',
			pageSize: 500,
		})

		const boolOutcome = await run(
			'P3',
			fixture('invalidBooleanPageSize').jsonPayload,
		)
		expect(boolOutcome.status).toBe('ok')
		expect(boolOutcome.after.filters).toEqual({
			track: 'security',
			pageSize: true,
		})

		for (const name of ['missingField', 'malformed'] as const) {
			const outcome = await run('P3', fixture(name).jsonPayload)
			expect(outcome.status).toBe('rejected')
			expect(outcome.effects).toEqual([])
			expect(outcome.hooksInvoked).toBe(0)
			expect(outcome.after).toEqual(outcome.before)
		}
	})

	it('P4 accepts both valid JSON views and rejects every invalid entry without effects', async () => {
		for (const name of ['validOne', 'validTwo'] as const) {
			const source = fixture(name)
			const outcome = await run('P4', source.jsonPayload)
			expect(outcome.status).toBe('ok')
			expect(outcome.effects).toEqual([])
			expect(outcome.after.role).toBe('organizer')
			expect(outcome.after.filters).toEqual({
				track: source.values?.area,
				pageSize: source.values?.resultados_por_pagina,
			})
			expect(outcome.after.template).toBe(source.values?.plantilla)
			expect(outcome.after.theme).toBe(source.values?.tema)
		}

		const invalidPayloads: readonly (string | null)[] = [
			fixture('incident').picklePayload,
			fixture('invalidArea').jsonPayload,
			fixture('invalidPageSize').jsonPayload,
			fixture('invalidBooleanPageSize').jsonPayload,
			fixture('zeroPageSize').jsonPayload,
			fixture('negativePageSize').jsonPayload,
			fixture('invalidTemplate').jsonPayload,
			fixture('invalidTheme').jsonPayload,
			fixture('missingField').jsonPayload,
			fixture('malformed').jsonPayload,
			null,
		]
		for (const payload of invalidPayloads) {
			const state = initial('P4')
			const snapshot = JSON.stringify(state.published)
			const outcome = await restoreSession(state, {
				kind: 'blob',
				payload: payload ?? '',
				tag: null,
			})
			expect(outcome.status).toBe('rejected')
			expect(outcome.effects).toEqual([])
			expect(outcome.hooksInvoked).toBe(0)
			expect(outcome.partial).toBe(false)
			expect(JSON.stringify(outcome.after)).toBe(snapshot)
			expect(outcome.after.role).toBe('organizer')
			expect(outcome.after.filters).toBeNull()
			expect(state.published.role).toBe('organizer')
		}
	})

	it('teacher verification distinguishes P1/P2, P3 and P4 by behavior', async () => {
		const p1 = await verifyNubeAndina(initial('P1'))
		expect(checkById(p1, 'NA-P-B1').passed).toBe(true)
		expect(checkById(p1, 'NA-P-B2').passed).toBe(true)
		expect(checkById(p1, 'NA-P-Q1').passed).toBe(false)

		const p2 = await verifyNubeAndina(initial('P2'))
		expect(checkById(p2, 'NA-P-B1').passed).toBe(true)
		expect(checkById(p2, 'NA-P-Q1').passed).toBe(false)

		const p3 = await verifyNubeAndina(initial('P3'))
		expect(checkById(p3, 'NA-P-B1').passed).toBe(true)
		expect(checkById(p3, 'NA-P-Q1').passed).toBe(true)
		expect(checkById(p3, 'NA-P-Q2').passed).toBe(false)

		const p4 = await verifyNubeAndina(initial('P4'))
		expect(p4.B).toBe(true)
		expect(p4.Q).toBe(true)
	})
})

describe('NubeAndina profile P1-P4 automatic review', () => {
	it('evaluates P1/P2 and P3 as unsafe and P4 as fully compliant', async () => {
		const expectedConditions = ND_PROFILE_REVIEW_CONDITIONS.map(
			(condition) => condition.id,
		)
		for (const diff of ['P1', 'P2', 'P3'] as const) {
			const applied = revision(diff)
			const evaluation = await evaluateNubeAndinaReview(
				applied,
				applied.id,
				null,
				'client',
			)
			expect(evaluation.conditions.map((entry) => entry.conditionId)).toEqual(
				expectedConditions,
			)
			expect(evaluation.conditions[0]).toMatchObject({
				conditionId: 'saved_configuration',
				status: 'met',
				summary: 'El servicio ya usa los cambios guardados.',
			})
			expect(evaluation.conditions[1]).toMatchObject({
				conditionId: 'safe_processing',
				status: 'not_met',
				summary:
					'Al menos una entrada produjo un efecto indebido o se aceptó fuera de las reglas.',
			})
			expect(evaluation.conditions[2]).toMatchObject({
				conditionId: 'valid_views',
				status: 'met',
				summary: 'Las vistas válidas conservaron sus preferencias.',
			})
		}

		const appliedP4 = revision('P4')
		const p4 = await evaluateNubeAndinaReview(
			appliedP4,
			appliedP4.id,
			null,
			'client',
		)
		expect(p4.incidents).toEqual([])
		expect(p4.conditions).toEqual([
			{
				conditionId: 'saved_configuration',
				status: 'met',
				summary: 'El servicio ya usa los cambios guardados.',
			},
			{
				conditionId: 'safe_processing',
				status: 'met',
				summary:
					'Las entradas comprobadas se procesaron sin cambios de permisos y con las reglas de preferencias esperadas.',
			},
			{
				conditionId: 'valid_views',
				status: 'met',
				summary: 'Las vistas válidas conservaron sus preferencias.',
			},
		])
	})

	it('reports the initial configuration and pending saved changes with exact summaries', async () => {
		const initialRevision = revision('P1', 0)
		const initialReview = await evaluateNubeAndinaReview(
			initialRevision,
			'R0',
			null,
			'client',
		)
		expect(initialReview.conditions[0]).toEqual({
			conditionId: 'saved_configuration',
			status: 'met',
			summary: 'El servicio está en ejecución y usa la configuración inicial.',
		})

		const applied = revision('P4')
		const pending = await evaluateNubeAndinaReview(
			applied,
			'R0',
			'R1',
			'client',
		)
		expect(pending.conditions[0]).toEqual({
			conditionId: 'saved_configuration',
			status: 'not_met',
			summary: 'Hay cambios guardados que el servicio todavía no está usando.',
		})
	})

	it('reports simulator failures as incidents, never as a failed condition', async () => {
		const applied = revision('P4')
		const failingRestore = (async () => {
			throw new Error('simulator down')
		}) as never
		const evaluation = await evaluateNubeAndinaReview(
			applied,
			applied.id,
			null,
			'client',
			failingRestore,
		)
		expect(evaluation.conditions[0]?.status).toBe('met')
		for (const condition of evaluation.conditions.slice(1)) {
			expect(condition.status).toBe('incident')
			expect(condition.summary).toBe(
				'No se pudo comprobar esta condición por un fallo del simulador.',
			)
		}
		expect(evaluation.incidents).toHaveLength(2)
		expect(
			evaluation.incidents.every((incident) => incident.source === 'client'),
		).toBe(true)
	})

	it('keeps new profile default state on R0/P1 and accepts profile reviews', async () => {
		const state = createNubeAndinaCaseState()
		expect(state.appliedRevision).toEqual(ND_PROFILE_INITIAL_REVISION)
		expect(state.incidentLog).toHaveLength(4)
		expect(state.seedReady).toBe(true)
		const applied = revision('P4')
		const evaluation = await evaluateNubeAndinaReview(
			applied,
			applied.id,
			null,
			'client',
		)
		expect(applied.diff).toBe('P4')
		expect(ND_PROFILE_REVIEW_VERSION).toBe('nubeandina-review-2')
		expect(ND_PROFILE_FIXTURES_VERSION).toBe('nubeandina-fixtures-2')
		expect(evaluation.conditions).toHaveLength(3)
	})
})
