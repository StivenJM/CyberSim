import { describe, expect, it } from 'vitest'

import {
	applyTalentoAndino,
	createTalentoAndinoState,
	TA_POLICY_INITIAL,
	type TaPolicy,
	type TaState,
	talentoAndinoStateFor,
	verifyTalentoAndino,
} from '../src/talentoandino/model.js'

const REFERENCE: TaPolicy = {
	validation: 'V2',
	size: 'L1',
	name: 'N1',
	storage: 'S1',
	delivery: 'D1',
	publication: 'P1',
}

function delivered(policy: TaPolicy = REFERENCE): TaState {
	let state = createTalentoAndinoState(policy)
	for (const command of [
		{ kind: 'inventory' as const, action: 'quarantine' as const, id: 'LG02' },
		{ kind: 'inventory' as const, action: 'quarantine' as const, id: 'LG03' },
		{ kind: 'inventory' as const, action: 'migrate' as const, id: 'LG01' },
	]) {
		const result = applyTalentoAndino(state, command)
		if (!result.ok) throw new Error(result.code)
		state = result.state
	}
	return state
}

function withInventory(
	policy: TaPolicy,
	actions: readonly ('migrate:LG01' | 'quarantine:LG02' | 'quarantine:LG03')[],
): TaState {
	return talentoAndinoStateFor(policy, actions)
}

describe('talentoAndino exercise', () => {
	it('starts accepting dangerous and oversized uploads and without a controlled channel', () => {
		const report = verifyTalentoAndino(createTalentoAndinoState())

		// The initial policy accepts every legitimate document, but a direct public
		// origin is the only retrieval path: the functional battery cannot pass
		// without the mediated delivery.
		expect(report.B).toBe(false)
		expect(report.Q).toBe(false)
		expect(report.C['TA-C1']).toBe(false)
		expect(report.residualExposure).toBe(true)
	})

	it('reaches B, Q and C with V2/L1/N1 and a contained delivery', () => {
		const report = verifyTalentoAndino(delivered())

		expect(report.B).toBe(true)
		expect(report.Q).toBe(true)
		expect(report.C['TA-C1']).toBe(true)
		expect(report.residualExposure).toBe(false)
		for (const check of report.checks) {
			if (!check.passed) throw new Error(`${check.id}: ${check.evidence}`)
		}
	})

	it('accepts either S1 or S2 as containment', () => {
		expect(
			verifyTalentoAndino(delivered({ ...REFERENCE, storage: 'S2' })).Q,
		).toBe(true)
	})

	it('fails Q when only extension and declared MIME are checked', () => {
		const report = verifyTalentoAndino(
			delivered({ ...REFERENCE, validation: 'V1' }),
		)
		expect(report.Q).toBe(false)
	})

	it('fails Q without server-side size limits', () => {
		const report = verifyTalentoAndino(delivered({ ...REFERENCE, size: 'L0' }))
		expect(report.Q).toBe(false)
	})

	it('fails Q with the original name as path', () => {
		const report = verifyTalentoAndino(delivered({ ...REFERENCE, name: 'N0' }))
		expect(report.Q).toBe(false)
	})

	it('fails Q when the handler can be bypassed by a public origin', () => {
		const report = verifyTalentoAndino(
			delivered({ ...REFERENCE, storage: 'S0', delivery: 'D0' }),
		)
		expect(report.Q).toBe(false)
	})

	it('fails Q when private storage keeps an un-migrated historical public link', () => {
		const report = verifyTalentoAndino(
			withInventory(REFERENCE, ['quarantine:LG02', 'quarantine:LG03']),
		)
		// LG01 remains on its previous public origin until it is migrated.
		expect(report.Q).toBe(false)
	})

	it('exposes content through the direct channel even when the handler is selected', () => {
		const report = verifyTalentoAndino(
			delivered({ ...REFERENCE, storage: 'S0', delivery: 'D1' }),
		)
		expect(report.Q).toBe(false)
	})

	it('fails C and reports residual exposure with provisional publication', () => {
		const report = verifyTalentoAndino(
			delivered({ ...REFERENCE, publication: 'P0' }),
		)
		expect(report.C['TA-C1']).toBe(false)
		expect(report.residualExposure).toBe(true)
	})

	it('keeps C failing when private storage and the handler trust provisional admission', () => {
		const report = verifyTalentoAndino(
			delivered({
				...REFERENCE,
				storage: 'S2',
				delivery: 'D1',
				publication: 'P0',
			}),
		)
		expect(report.C['TA-C1']).toBe(false)
		expect(report.residualExposure).toBe(true)
	})

	it('destroys the legitimate function by quarantining everything', () => {
		let state = createTalentoAndinoState(REFERENCE)
		for (const id of ['LG01', 'LG02', 'LG03']) {
			const result = applyTalentoAndino(state, {
				kind: 'inventory',
				action: 'quarantine',
				id,
			})
			if (result.ok) state = result.state
		}
		expect(verifyTalentoAndino(state).B).toBe(false)
	})

	it('checks the delivered inventory instead of applying the quarantine itself', () => {
		const onlyLg02 = withInventory(REFERENCE, [
			'quarantine:LG02',
			'migrate:LG01',
		])
		const report = verifyTalentoAndino(onlyLg02)
		expect(report.Q).toBe(false)
		expect(report.checks.find((check) => check.id === 'TA-Q5')?.passed).toBe(
			false,
		)
	})

	it('rejects an unsupported policy value and an unknown fixture', () => {
		const state = createTalentoAndinoState()
		expect(
			applyTalentoAndino(state, {
				kind: 'configure',
				field: 'validation',
				value: 'V9',
			}),
		).toMatchObject({ ok: false, code: 'CONFIGURATION_REJECTED' })
		expect(
			applyTalentoAndino(state, { kind: 'receive', fixtureId: 'T99' }),
		).toMatchObject({ ok: false, code: 'UNSUPPORTED_INPUT' })
		expect(
			applyTalentoAndino(state, {
				kind: 'inventory',
				action: 'destroy' as never,
				id: 'LG02',
			}),
		).toMatchObject({ ok: false, code: 'INVENTORY_ACTION_REJECTED' })
	})

	it('assigns chronological handles independently from internal names', () => {
		let state = createTalentoAndinoState(REFERENCE)
		const first = applyTalentoAndino(state, {
			kind: 'receive',
			fixtureId: 'T01',
		})
		if (!first.ok) throw new Error(first.code)
		state = first.state
		const second = applyTalentoAndino(state, {
			kind: 'receive',
			fixtureId: 'T02',
		})
		if (!second.ok) throw new Error(second.code)
		expect(second.state.pending.map((entry) => entry.handle)).toEqual([
			'TA-PENDING-1',
			'TA-PENDING-2',
		])
		expect(second.state.nextInternalId).toBe(100)
	})

	it('resolves the same handle twice without duplicating the object', () => {
		const received = applyTalentoAndino(createTalentoAndinoState(REFERENCE), {
			kind: 'receive',
			fixtureId: 'T01',
		})
		if (!received.ok) throw new Error(received.code)
		const handle = received.state.pending.at(-1)?.handle ?? ''
		const first = applyTalentoAndino(received.state, {
			kind: 'resolve',
			handle,
		})
		if (!first.ok) throw new Error(first.code)
		const second = applyTalentoAndino(first.state, {
			kind: 'resolve',
			handle,
		})
		if (!second.ok) throw new Error(second.code)
		expect(second.state.objects).toHaveLength(1)
		expect(second.state.nextInternalId).toBe(101)
		expect(second.effects).toContain(`replay:resolve:${handle}`)
	})

	it('does not let the assigned recruiter serve another owner', () => {
		const state = withInventory(REFERENCE, ['migrate:LG01'])
		expect(
			applyTalentoAndino(state, {
				kind: 'retrieve',
				reference: 'LG03',
				actor: 'reclutador-1',
				channel: 'handler',
			}),
		).toMatchObject({ ok: false, code: 'FORBIDDEN' })
	})

	it('keeps the legacy inventory available when the delivered policy is applied', () => {
		const report = verifyTalentoAndino(delivered())
		expect(report.checks.find((check) => check.id === 'TA-B2')?.passed).toBe(
			true,
		)
	})

	it('uses the initial policy as the documented start', () => {
		expect(TA_POLICY_INITIAL).toEqual({
			validation: 'V0',
			size: 'L0',
			name: 'N0',
			storage: 'S0',
			delivery: 'D0',
			publication: 'P0',
		})
	})

	it('admits a legitimate document exactly at the limit and rejects one byte over', () => {
		const limit = verifyTalentoAndino(delivered())
		expect(limit.checks.find((check) => check.id === 'TA-Q2')?.passed).toBe(
			true,
		)
		const received = applyTalentoAndino(createTalentoAndinoState(REFERENCE), {
			kind: 'receive',
			fixtureId: 'T06',
		})
		if (!received.ok) throw new Error(received.code)
		const handle = received.state.pending.at(-1)?.handle ?? ''
		const resolved = applyTalentoAndino(received.state, {
			kind: 'resolve',
			handle,
		})
		if (!resolved.ok) throw new Error(resolved.code)
		expect(resolved.effects).toContain('rejected_size')
		expect(resolved.state.objects).toHaveLength(0)
	})

	it('does not count a technical failure as a rejected dangerous file', () => {
		const state = createTalentoAndinoState(REFERENCE)
		expect(
			applyTalentoAndino(state, { kind: 'receive', fixtureId: 'T99' }),
		).toMatchObject({ ok: false, code: 'UNSUPPORTED_INPUT' })
		expect(state.rejected).toHaveLength(0)
		expect(state.objects).toHaveLength(0)
	})

	it('records isolation, deletion and migration as distinct document actions', () => {
		const base = createTalentoAndinoState(REFERENCE)
		const isolated = applyTalentoAndino(base, {
			kind: 'isolate_document',
			id: 'LG02',
		})
		if (!isolated.ok) throw new Error(isolated.code)
		expect(isolated.effects).toContain('document:isolate:LG02')
		expect(isolated.state.documentState.isolated).toEqual(['LG02'])
		expect(isolated.state.documentState.deleted).toEqual([])

		const deleted = applyTalentoAndino(base, {
			kind: 'delete_document',
			id: 'LG03',
		})
		if (!deleted.ok) throw new Error(deleted.code)
		expect(deleted.effects).toContain('document:delete:LG03')
		expect(deleted.state.documentState.deleted).toEqual(['LG03'])
		expect(deleted.state.documentState.isolated).toEqual([])

		const effective = talentoAndinoStateFor(REFERENCE, [], {
			isolated: ['LG02'],
			deleted: ['LG03'],
			migrated: ['LG01'],
		})
		expect(
			applyTalentoAndino(effective, {
				kind: 'retrieve',
				reference: 'LG02',
				actor: 'candidato-1',
				channel: 'handler',
			}),
		).toMatchObject({ ok: false, code: 'QUARANTINED' })
		expect(
			applyTalentoAndino(effective, {
				kind: 'retrieve',
				reference: 'LG03',
				actor: 'visitante',
				channel: 'direct',
			}),
		).toMatchObject({ ok: false, code: 'DELETED' })
		expect(
			applyTalentoAndino(effective, {
				kind: 'retrieve',
				reference: 'LG01',
				actor: 'candidato-1',
				channel: 'handler',
			}),
		).toMatchObject({ ok: true })
		expect(
			applyTalentoAndino(effective, {
				kind: 'retrieve',
				reference: 'LG01',
				actor: 'visitante',
				channel: 'direct',
			}),
		).toMatchObject({ ok: false, code: 'NOT_SERVED' })

		const report = verifyTalentoAndino(effective)
		expect(report.B).toBe(true)
		expect(report.Q).toBe(true)
		const q5 = report.checks.find((check) => check.id === 'TA-Q5')
		expect(q5?.passed).toBe(true)
		expect(q5?.evidence).toContain('LG02=aislado')
		expect(q5?.evidence).toContain('LG03=eliminado')
	})
})
