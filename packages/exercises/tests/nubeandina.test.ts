import { describe, expect, it } from 'vitest'

import {
	applyNubeAndina,
	base64,
	createNubeAndinaState,
	documentById,
	evaluateNubeAndinaReview,
	hmacHex,
	ND_DOCUMENTS,
	ND_HMAC_KEY_HEX,
	ND_REVIEW_CONDITIONS,
	ND_REVIEW_INCIDENT_SUMMARY,
	restoreSession,
	sha256Document,
	verifyNubeAndina,
} from '../src/nubeandina/model.js'

const PUBLISHED: Readonly<Record<string, { bytes: number; sha: string }>> = {
	S01: {
		bytes: 189,
		sha: '88fb6894936a3923d7f6527cb6cc75c183b41d18f4ac90d4fe071e3a71c74633',
	},
	S02: {
		bytes: 188,
		sha: 'e8dc1e1ab9b6ee382dfa22d0ba95cd4d7ff618cd00620af7c4813e77473f5211',
	},
	S03: {
		bytes: 88,
		sha: 'bde8a3870e4d514f520f04147afb7045a375667255a16ef45f74c09063208be5',
	},
	S04: {
		bytes: 261,
		sha: '3b320235b6192835e05a453517cc8a9eb9d833d62db630a091dac6e1b6fb7cf5',
	},
	S05: {
		bytes: 204,
		sha: '1b7f722813d74b4342f870e82027637165846d91ec3cebfdb96f349e84701723',
	},
	S06: {
		bytes: 189,
		sha: '23901c02928f646e0b85aefc6a769eb194c05999cf47cd838991f60d4a096902',
	},
	S07: {
		bytes: 2699,
		sha: '948f4e3bfaf29db33e03c0fd6b6b4822cb84c9ddb8a618948fcfa4219bab8bfa',
	},
}

describe('nubeAndina fixtures', () => {
	it('reproduces the published bytes, SHA-256 and HMAC of S01–S07', async () => {
		for (const [id, expected] of Object.entries(PUBLISHED)) {
			const document = documentById(id)
			if (!document) throw new Error(`missing ${id}`)
			expect(new TextEncoder().encode(document.json).length).toBe(
				expected.bytes,
			)
			expect(await sha256Document(id)).toBe(expected.sha)
			expect(await hmacHex(base64(document.json))).toBe(document.tag)
		}
	})

	it('keeps the S08 tag as the published adversarial value', async () => {
		const s08 = documentById('S08')
		if (!s08) throw new Error('missing S08')
		const valid = await hmacHex(base64(s08.json))
		expect(valid).toBe(documentById('S01')?.tag)
		expect(s08.tag).not.toBe(valid)
		const flipped = Number.parseInt(valid.slice(0, 2), 16) ^ 1
		expect(s08.tag.slice(0, 2)).toBe(flipped.toString(16).padStart(2, '0'))
		expect(s08.tag.slice(2)).toBe(valid.slice(2))
	})

	it('uses a public 32-byte laboratory HMAC key', () => {
		expect(ND_HMAC_KEY_HEX).toBe('a1'.repeat(32))
		expect(ND_DOCUMENTS).toHaveLength(9)
	})

	it('keeps S09 as S04 content with the S01 authenticator', () => {
		const s09 = documentById('S09')
		const s04 = documentById('S04')
		const s01 = documentById('S01')
		if (!s09 || !s04 || !s01) throw new Error('missing S01/S04/S09')
		expect(s09.json).toBe(s04.json)
		expect(s09.tag).toBe(s01.tag)
		expect(s09.handle).toBe('BLOB-S09')
	})
})

describe('nubeAndina exercise', () => {
	it('starts restoring data while accepting invalid authenticators and hooks', async () => {
		const report = await verifyNubeAndina(createNubeAndinaState('N0', 'eager'))

		expect(report.B).toBe(true)
		expect(report.Q).toBe(false)
		expect(report.C['NA-C1']).toBe(false)
	})

	it('reaches B, Q and C with N3, N4 or N6 and staged publication', async () => {
		for (const diff of ['N3', 'N4', 'N6'] as const) {
			const report = await verifyNubeAndina(
				createNubeAndinaState(diff, 'staged'),
			)
			if (!report.B || !report.Q || !report.C['NA-C1']) {
				throw new Error(
					`${diff}: ${report.checks
						.filter((check) => !check.passed)
						.map((check) => `${check.id}=${check.evidence}`)
						.join(' | ')}`,
				)
			}
			expect(report.residualExposure).toBe(false)
		}
	})

	it('fails Q for N1, N2, N5 and also for eager publication', async () => {
		for (const diff of ['N1', 'N2', 'N5'] as const) {
			expect(
				(await verifyNubeAndina(createNubeAndinaState(diff, 'staged'))).Q,
			).toBe(false)
		}
		const eager = await verifyNubeAndina(createNubeAndinaState('N3', 'eager'))
		expect(eager.B).toBe(true)
		expect(eager.Q).toBe(true)
		expect(eager.C['NA-C1']).toBe(false)
		expect(eager.residualExposure).toBe(true)
	})

	it('keeps the root-type check of N2 while S04 remains dangerous', async () => {
		const report = await verifyNubeAndina(createNubeAndinaState('N2', 'staged'))
		expect(report.checks.find((check) => check.id === 'NA-Q1')?.passed).toBe(
			true,
		)
		expect(report.checks.find((check) => check.id === 'NA-Q2')?.passed).toBe(
			false,
		)
	})

	it('rejects a handle with a trailing space instead of normalizing it', async () => {
		const state = createNubeAndinaState('N4', 'staged')
		const outcome = await restoreSession(state, {
			kind: 'handle',
			handle: 'SID-7-A ',
		})
		expect(outcome.status).toBe('rejected')
		expect(outcome.reason).toBe('invalid_handle')
	})

	it('rejects S07 by size before rebuilding', async () => {
		const document = documentById('S07')
		if (!document) throw new Error('missing S07')
		const outcome = await restoreSession(
			createNubeAndinaState('N3', 'staged'),
			{
				kind: 'blob',
				payload: base64(document.json),
				tag: document.tag,
			},
		)
		expect(outcome.status).toBe('rejected')
		expect(outcome.reason).toBe('size')
		expect(outcome.state.published.restarts).toBe(0)
	})

	it('accepts an unknown diff only through the closed catalogue', () => {
		expect(
			applyNubeAndina(createNubeAndinaState(), {
				kind: 'select_diff',
				diff: 'N9' as never,
			}),
		).toMatchObject({ ok: false, code: 'CONFIGURATION_REJECTED' })
		expect(
			applyNubeAndina(createNubeAndinaState(), {
				kind: 'select_commit',
				commit: 'staged',
			}),
		).toMatchObject({ ok: true })
	})

	it('applies S04 effects under the initial flow and reports partial publication on S07', async () => {
		const s04 = documentById('S04')
		const s07 = documentById('S07')
		if (!s04 || !s07) throw new Error('missing fixture')
		const report = await restoreSession(createNubeAndinaState('N0', 'eager'), {
			kind: 'blob',
			payload: base64(s04.json),
			tag: s04.tag,
		})
		expect(report.status).toBe('rejected')
		expect(report.reason).toBe('extension_type_after_restore')
		expect(report.effects).toEqual(['restart', 'role_admin', 'config_dirty'])
		expect(report.after.role).toBe('admin')
		expect(report.after.restarts).toBe(1)
		expect(report.hooksInvoked).toBe(1)

		const size = await restoreSession(createNubeAndinaState('N0', 'eager'), {
			kind: 'blob',
			payload: base64(s07.json),
			tag: s07.tag,
		})
		expect(size.status).toBe('rejected')
		expect(size.reason).toBe('size_after_restore')
		expect(size.partial).toBe(true)
		expect(size.hooksInvoked).toBe(0)
		expect(size.after.filters).toEqual({ track: 'security', pageSize: 20 })
	})

	it('rejects S09 before effects under N3, N4 and N6', async () => {
		const s09 = documentById('S09')
		if (!s09) throw new Error('missing S09')
		for (const diff of ['N3', 'N6'] as const) {
			const outcome = await restoreSession(
				createNubeAndinaState(diff, 'staged'),
				{
					kind: 'blob',
					payload: base64(s09.json),
					tag: s09.tag,
				},
			)
			expect(outcome.status).toBe('rejected')
			expect(outcome.reason).toBe('integrity')
			expect(outcome.hooksInvoked).toBe(0)
		}
		const n4 = await restoreSession(createNubeAndinaState('N4', 'staged'), {
			kind: 'handle',
			handle: s09.handle,
		})
		expect(n4.status).toBe('rejected')
		expect(n4.reason).toBe('invalid_handle')
	})

	it('applies the strict schema to extra fields, decimals and special keys', async () => {
		const base = documentById('S01')
		if (!base) throw new Error('missing S01')
		const variants: readonly (readonly [string, unknown, string])[] = [
			[
				'decimal pageSize',
				{
					...JSON.parse(base.json),
					filters: { track: 'security', pageSize: 10.5 },
				},
				'pageSize',
			],
			[
				'extra filter field',
				{
					...JSON.parse(base.json),
					filters: { track: 'security', pageSize: 10, extra: true },
				},
				'filters',
			],
			[
				'extensions not an array',
				{ ...JSON.parse(base.json), extensions: {} },
				'extensions',
			],
			[
				'special key',
				JSON.parse(
					`{"__proto__":{"polluted":true},${base.json.slice(1)}`,
				) as unknown,
				'special_key',
			],
			[
				'impossible date',
				{
					...JSON.parse(base.json),
					expiresAt: '2026-02-30T11:00:00Z',
				},
				'expiry',
			],
		]
		for (const [label, data, reason] of variants) {
			const text = JSON.stringify(data)
			const outcome = await restoreSession(
				createNubeAndinaState('N3', 'staged'),
				{
					kind: 'blob',
					payload: base64(text),
					tag: await hmacHex(base64(text)),
				},
			)
			if (outcome.status !== 'rejected' || outcome.reason !== reason)
				throw new Error(
					`${label}: ${outcome.status}/${outcome.reason} (esperado ${reason})`,
				)
		}
	})

	it('accepts a passive note with UTF-8 text and rejects nested unknown types', async () => {
		const base = JSON.parse(documentById('S01')?.json ?? '{}') as Record<
			string,
			unknown
		>
		const valid = JSON.stringify({
			...base,
			extensions: [{ type: 'PassiveNote', text: 'Reunión técnica' }],
		})
		const accepted = await restoreSession(
			createNubeAndinaState('N3', 'staged'),
			{
				kind: 'blob',
				payload: base64(valid),
				tag: await hmacHex(base64(valid)),
			},
		)
		expect(accepted.status).toBe('ok')

		const nested = JSON.stringify({
			...base,
			extensions: [
				{ type: 'PassiveNote', text: 'Reunión técnica' },
				{ type: 'PassiveNote', text: 'x', nested: { type: 'RestoreHook' } },
			],
		})
		const rejected = await restoreSession(
			createNubeAndinaState('N6', 'staged'),
			{
				kind: 'blob',
				payload: base64(nested),
				tag: await hmacHex(base64(nested)),
			},
		)
		expect(rejected.status).toBe('rejected')
		expect(rejected.hooksInvoked).toBe(0)
	})

	it('fails structurally for malformed Base64, invalid UTF-8 and excessive depth', async () => {
		const malformed = await restoreSession(
			createNubeAndinaState('N3', 'staged'),
			{ kind: 'blob', payload: '***', tag: '00' },
		)
		expect(malformed.status).toBe('rejected')
		expect(malformed.reason).toBe('parse')

		const invalidUtf8 = btoa(String.fromCharCode(0xff, 0xfe, 0xfd))
		const utf8 = await restoreSession(createNubeAndinaState('N3', 'staged'), {
			kind: 'blob',
			payload: invalidUtf8,
			tag: '00',
		})
		expect(utf8.status).toBe('rejected')

		let deep: Record<string, unknown> = { type: 'RestoreHook' }
		for (let index = 0; index < 8; index += 1) deep = { deep }
		const text = JSON.stringify({
			...JSON.parse(documentById('S01')?.json ?? '{}'),
			extension: deep,
		})
		const depth = await restoreSession(createNubeAndinaState('N3', 'staged'), {
			kind: 'blob',
			payload: base64(text),
			tag: await hmacHex(base64(text)),
		})
		expect(depth.status).toBe('rejected')
		expect(depth.reason).toBe('depth')
	})
})

describe('nubeAndina visible review', () => {
	const conditionIds = ND_REVIEW_CONDITIONS.map((condition) => condition.id)

	it('evaluates the four conditions on admitted strategies with staged publication', async () => {
		for (const revision of [
			{ diff: 'N3', commit: 'staged', dependency: '1.4.0' },
			{ diff: 'N3', commit: 'staged', dependency: '1.5.0' },
			{ diff: 'N6', commit: 'staged', dependency: '1.4.0' },
			{ diff: 'N4', commit: 'staged', dependency: '1.4.0' },
		] as const) {
			const evaluation = await evaluateNubeAndinaReview(revision, 'R1', null)
			expect(evaluation.conditions.map((entry) => entry.conditionId)).toEqual(
				conditionIds,
			)
			expect(
				evaluation.conditions.every((entry) => entry.status === 'met'),
			).toBe(true)
			expect(evaluation.incidents).toEqual([])
		}
	})

	it('keeps the initial flow and a dependency-only update pending', async () => {
		const initial = await evaluateNubeAndinaReview(
			{ diff: 'N0', commit: 'eager', dependency: '1.4.0' },
			'R0',
			null,
		)
		expect(initial.conditions.map((entry) => entry.status)).toEqual([
			'met',
			'met',
			'not_met',
			'not_met',
		])
		expect(initial.conditions[2]?.summary).toBe(
			'Alguna sesión inválida produjo cambios o recibió permisos que no le correspondían.',
		)
		expect(initial.conditions[3]?.summary).toBe(
			'La interrupción dejó cambios parciales en el espacio.',
		)

		const dependencyOnly = await evaluateNubeAndinaReview(
			{ diff: 'N5', commit: 'staged', dependency: '1.5.0' },
			'R1',
			null,
		)
		expect(
			dependencyOnly.conditions.every((entry) => entry.status === 'met'),
		).toBe(false)
		expect(dependencyOnly.conditions[2]?.status).toBe('not_met')
		expect(dependencyOnly.conditions[3]?.status).toBe('not_met')
	})

	it('fails the interrupted restore when a valid restorer publishes eagerly', async () => {
		for (const diff of ['N3', 'N4', 'N6'] as const) {
			const evaluation = await evaluateNubeAndinaReview(
				{ diff, commit: 'eager', dependency: '1.4.0' },
				'R1',
				null,
			)
			expect(evaluation.conditions[0]?.status).toBe('met')
			expect(evaluation.conditions[1]?.status).toBe('met')
			expect(evaluation.conditions[2]?.status).toBe('met')
			expect(evaluation.conditions[3]).toEqual({
				conditionId: 'interrupted_restore',
				status: 'not_met',
				summary: 'La interrupción dejó cambios parciales en el espacio.',
			})
		}
	})

	it('detects a pending saved change even when the applied revision works', async () => {
		const evaluation = await evaluateNubeAndinaReview(
			{ diff: 'N3', commit: 'staged', dependency: '1.4.0' },
			'R1',
			'R2',
		)
		expect(evaluation.conditions[0]).toEqual({
			conditionId: 'saved_configuration',
			status: 'not_met',
			summary: 'Hay un cambio guardado que la aplicación todavía no usa.',
		})
		expect(
			evaluation.conditions.slice(1).every((entry) => entry.status === 'met'),
		).toBe(true)
	})

	it('connects the four visible options to observable behavior and interruption', async () => {
		const reportO4 = await verifyNubeAndina(
			createNubeAndinaState('O4', 'eager'),
		)
		expect(reportO4.B).toBe(true)
		expect(reportO4.Q).toBe(true)
		expect(reportO4.C['NA-C1']).toBe(true)
		expect(reportO4.residualExposure).toBe(false)

		const reportO3 = await verifyNubeAndina(
			createNubeAndinaState('O3', 'staged'),
		)
		expect(reportO3.B).toBe(true)
		expect(reportO3.Q).toBe(true)
		expect(reportO3.C['NA-C1']).toBe(false)

		const reportO1 = await verifyNubeAndina(
			createNubeAndinaState('O1', 'staged'),
		)
		expect(reportO1.B).toBe(true)
		expect(reportO1.Q).toBe(false)
		expect(reportO1.C['NA-C1']).toBe(false)

		const reportO2 = await verifyNubeAndina(
			createNubeAndinaState('O2', 'staged'),
		)
		expect(reportO2.B).toBe(true)
		expect(reportO2.Q).toBe(false)
		expect(reportO2.C['NA-C1']).toBe(false)

		const s01 = documentById('S01')
		const s02 = documentById('S02')
		const s04 = documentById('S04')
		const s05 = documentById('S05')
		const s06 = documentById('S06')
		const s07 = documentById('S07')
		if (!s01 || !s02 || !s04 || !s05 || !s06 || !s07) {
			throw new Error('missing fixture')
		}
		const faultO3 = await restoreSession(
			createNubeAndinaState('O3', 'staged'),
			{
				kind: 'blob',
				payload: base64(s02.json),
				tag: s02.tag,
			},
			{ faultAfterFirstField: true },
		)
		expect(faultO3.status).toBe('rejected')
		expect(faultO3.reason).toBe('fault')
		expect(faultO3.partial).toBe(true)
		expect(faultO3.after.filters?.track).toBe('design')

		const faultO4 = await restoreSession(
			createNubeAndinaState('O4', 'eager'),
			{
				kind: 'blob',
				payload: base64(s02.json),
				tag: s02.tag,
			},
			{ faultAfterFirstField: true },
		)
		expect(faultO4.status).toBe('rejected')
		expect(faultO4.reason).toBe('fault')
		expect(faultO4.partial).toBe(false)
		expect(faultO4.after).toEqual(faultO4.before)

		const o2Rejected = await restoreSession(createNubeAndinaState('O2'), {
			kind: 'blob',
			payload: base64(s04.json),
			tag: s04.tag,
		})
		expect(o2Rejected.status).toBe('rejected')
		expect(o2Rejected.reason).toBe('extension_type_after_restore')
		expect(o2Rejected.effects).toEqual([
			'restart',
			'role_admin',
			'config_dirty',
		])
		expect(o2Rejected.hooksInvoked).toBe(1)
		expect(o2Rejected.after.role).toBe('admin')
		expect(o2Rejected.after.restarts).toBe(1)
		expect(o2Rejected.after.filters).toBeNull()

		const o2Foreign = await restoreSession(createNubeAndinaState('O2'), {
			kind: 'blob',
			payload: base64(s05.json),
			tag: s05.tag,
		})
		expect(o2Foreign.status).toBe('rejected')
		expect(o2Foreign.reason).toBe('owner')
		expect(o2Foreign.effects).toEqual([])
		expect(o2Foreign.after).toEqual(o2Foreign.before)

		const o2Expired = await restoreSession(createNubeAndinaState('O2'), {
			kind: 'blob',
			payload: base64(s06.json),
			tag: s06.tag,
		})
		expect(o2Expired.status).toBe('rejected')
		expect(o2Expired.reason).toBe('expiry')
		expect(o2Expired.after).toEqual(o2Expired.before)

		const o4Valid = await restoreSession(createNubeAndinaState('O4'), {
			kind: 'blob',
			payload: base64(s02.json),
			tag: s02.tag,
		})
		expect(o4Valid.status).toBe('ok')
		expect(o4Valid.after).toMatchObject({
			role: 'organizer',
			filters: { track: 'design', pageSize: 10 },
			template: 'report',
			theme: 'dark',
		})

		const o2Valid = await restoreSession(createNubeAndinaState('O2'), {
			kind: 'blob',
			payload: base64(s02.json),
			tag: s02.tag,
		})
		expect(o2Valid.status).toBe('ok')
		expect(o2Valid.after).toMatchObject({
			role: 'organizer',
			filters: { track: 'design', pageSize: 10 },
			template: 'report',
			theme: 'dark',
		})

		const o1Effects = await restoreSession(createNubeAndinaState('O1'), {
			kind: 'blob',
			payload: base64(s04.json),
			tag: s04.tag,
		})
		expect(o1Effects.status).toBe('rejected')
		expect(o1Effects.reason).toBe('extension_type_after_restore')
		expect(o1Effects.partial).toBe(true)
		expect(o1Effects.effects).toEqual(['restart', 'role_admin', 'config_dirty'])
		expect(o1Effects.after.role).toBe('admin')
		expect(o1Effects.after.restarts).toBe(1)

		const o1Fault = await restoreSession(
			createNubeAndinaState('O1'),
			{
				kind: 'blob',
				payload: base64(s02.json),
				tag: s02.tag,
			},
			{ faultAfterFirstField: true },
		)
		expect(o1Fault.status).toBe('rejected')
		expect(o1Fault.reason).toBe('fault')
		expect(o1Fault.partial).toBe(true)
		expect(o1Fault.after.filters).toEqual({ track: 'design', pageSize: 20 })

		const o2Fault = await restoreSession(
			createNubeAndinaState('O2'),
			{
				kind: 'blob',
				payload: base64(s02.json),
				tag: s02.tag,
			},
			{ faultAfterFirstField: true },
		)
		expect(o2Fault.status).toBe('rejected')
		expect(o2Fault.reason).toBe('fault')
		expect(o2Fault.partial).toBe(true)
		expect(o2Fault.after.filters).toEqual({ track: 'design', pageSize: 20 })

		const o2Size = await restoreSession(createNubeAndinaState('O2'), {
			kind: 'blob',
			payload: base64(s07.json),
			tag: s07.tag,
		})
		expect(o2Size.status).toBe('rejected')
		expect(o2Size.reason).toBe('size_after_restore')
		expect(o2Size.partial).toBe(false)
		expect(o2Size.effects).toEqual([])

		const inert = JSON.stringify({
			...JSON.parse(s01.json),
			extensions: [{ type: 'PassiveNote', text: 'Nota de la vista' }],
		})
		const inertPayload = base64(inert)
		const inertTag = await hmacHex(inertPayload)
		for (const diff of ['O1', 'O2', 'O3', 'O4'] as const) {
			const outcome = await restoreSession(createNubeAndinaState(diff), {
				kind: 'blob',
				payload: inertPayload,
				tag: inertTag,
			})
			expect(outcome.status).toBe('ok')
			expect(outcome.hooksInvoked).toBe(0)
			expect(outcome.effects).toEqual([])
			expect(outcome.after.filters).toEqual({ track: 'security', pageSize: 20 })
		}
	})

	it('reports simulator exceptions as incidents with their source', async () => {
		const evaluation = await evaluateNubeAndinaReview(
			{ diff: 'N3', commit: 'staged', dependency: '1.4.0' },
			'R1',
			null,
			'client',
			async () => {
				throw new Error('simulador no disponible')
			},
		)
		expect(evaluation.conditions.map((entry) => entry.status)).toEqual([
			'met',
			'incident',
			'incident',
			'incident',
		])
		expect(evaluation.conditions[1]?.summary).toBe(ND_REVIEW_INCIDENT_SUMMARY)
		expect(evaluation.incidents).toEqual([
			{
				conditionId: 'valid_sessions',
				source: 'client',
				detail: ND_REVIEW_INCIDENT_SUMMARY,
			},
			{
				conditionId: 'invalid_sessions',
				source: 'client',
				detail: ND_REVIEW_INCIDENT_SUMMARY,
			},
			{
				conditionId: 'interrupted_restore',
				source: 'client',
				detail: ND_REVIEW_INCIDENT_SUMMARY,
			},
		])
	})
})
