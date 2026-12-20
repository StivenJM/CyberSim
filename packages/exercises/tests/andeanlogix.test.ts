import { describe, expect, it } from 'vitest'

import {
	AL_CONFIG_INITIAL,
	AL_OPERATION_PATH,
	AL_OPERATION_TARGET,
	AL_REVIEW_CONDITIONS,
	AL_REVIEW_INCIDENT_SUMMARY,
	type AlConfig,
	alBusinessEqual,
	alChangedFields,
	alEffectMatches,
	applyAndeanLogix,
	createAndeanLogixState,
	dispatchAndeanLogix,
	evaluateAndeanLogixReview,
	verifyAndeanLogix,
} from '../src/andeanlogix/model.js'

const REFERENCE: AlConfig = {
	guard: 'server_roles',
	maintenanceBypass: false,
	adminIngress: 'ops_only',
	adminService: true,
	publicTracking: true,
}

function unwrap<T extends { ok: boolean }>(result: T): T {
	if (!result.ok) throw new Error('rejected')
	return result
}

describe('andeanLogix exercise', () => {
	it('starts with the legitimate function working and the matrix broken', () => {
		const report = verifyAndeanLogix(createAndeanLogixState())

		expect(report.B).toBe(true)
		expect(report.Q).toBe(false)
		expect(report.C.C306).toBe(true)
	})

	it('identifies drivers with realistic full names instead of codes', () => {
		const state = createAndeanLogixState()

		expect(state.shipments.map((shipment) => shipment.driver)).toEqual([
			'Mateo Herrera',
			'Camila Salazar',
		])
		expect(state.drivers.map((driver) => driver.id)).toEqual([
			'Mateo Herrera',
			'Camila Salazar',
		])
		expect(AL_OPERATION_TARGET.reset).toBe('Mateo Herrera')
	})

	it('reaches B, Q and C with server_roles and the mandated configuration', () => {
		const report = verifyAndeanLogix(createAndeanLogixState(REFERENCE))

		expect(report.B).toBe(true)
		expect(report.Q).toBe(true)
		expect(report.C.C306).toBe(true)
		expect(report.residualExposure).toBe(false)
		for (const check of report.checks) {
			if (!check.passed) throw new Error(`${check.id}: ${check.evidence}`)
		}
	})

	it('accepts public ingress for B and Q but reports residual exposure', () => {
		const report = verifyAndeanLogix(
			createAndeanLogixState({ ...REFERENCE, adminIngress: 'public_and_ops' }),
		)
		expect(report.B).toBe(true)
		expect(report.Q).toBe(true)
		expect(report.C.C306).toBe(false)
		expect(report.residualExposure).toBe(true)
	})

	it('fails Q for ui_only, cancel_only, session_only and request_roles', () => {
		for (const guard of [
			'ui_only',
			'cancel_only',
			'session_only',
			'request_roles',
		] as const) {
			expect(
				verifyAndeanLogix(createAndeanLogixState({ ...REFERENCE, guard })).Q,
			).toBe(false)
		}
	})

	it('fails Q when the maintenance bypass stays enabled', () => {
		const report = verifyAndeanLogix(
			createAndeanLogixState({ ...REFERENCE, maintenanceBypass: true }),
		)
		expect(report.Q).toBe(false)
	})

	it('fails B when the legitimate operator is locked out', () => {
		for (const config of [
			{ ...REFERENCE, adminIngress: 'closed' as const },
			{ ...REFERENCE, adminService: false },
			{ ...REFERENCE, publicTracking: false },
		]) {
			expect(verifyAndeanLogix(createAndeanLogixState(config)).B).toBe(false)
		}
	})

	it('returns 405 for GET on administrative functions without mutating', () => {
		const state = createAndeanLogixState(REFERENCE)
		const decision = dispatchAndeanLogix(state, {
			action: 'cancel',
			method: 'GET',
			network: 'ops',
			actor: 'dispatcher',
		})
		expect(decision.status).toBe(405)
		expect(decision.changed).toBe(false)
		expect(decision.state.shipments[0].status).toBe('in_transit')
	})

	it('tracks current and historical shipments by their declared number', () => {
		const state = createAndeanLogixState(REFERENCE)
		for (const [target, status] of [
			['SH-301', 'in_transit'],
			['SH-302', 'pending'],
			['SH-299', 'cancelled'],
			['SH-300', 'cancelled'],
		] as const) {
			const decision = dispatchAndeanLogix(state, {
				action: 'tracking',
				method: 'GET',
				network: 'public',
				actor: 'anonymous',
				target,
			})
			expect(decision).toMatchObject({
				status: 200,
				reason: `tracking:${status}`,
				changed: false,
			})
		}
		const missing = dispatchAndeanLogix(state, {
			action: 'tracking',
			method: 'GET',
			network: 'public',
			actor: 'anonymous',
			target: 'SH-999',
		})
		expect(missing.status).toBe(404)
		expect(missing.reason).toBe('not_found')
	})

	it('keeps a rejection free of business mutation', () => {
		const state = createAndeanLogixState(REFERENCE)
		const before = JSON.stringify({
			shipments: state.shipments,
			drivers: state.drivers,
		})
		const decision = dispatchAndeanLogix(state, {
			action: 'cancel',
			method: 'POST',
			network: 'ops',
			actor: 'customer',
			payload: { reason: 'Prueba autorizada' },
		})
		expect(decision.status).toBe(403)
		expect(
			JSON.stringify({
				shipments: decision.state.shipments,
				drivers: decision.state.drivers,
			}),
		).toBe(before)
	})

	it('returns 409 when cancel or reassign repeats an already settled state', () => {
		let state = createAndeanLogixState(REFERENCE)
		state = unwrap(
			applyAndeanLogix(state, { kind: 'set_maintenance', value: false }),
		).state
		const first = dispatchAndeanLogix(state, {
			action: 'cancel',
			method: 'POST',
			network: 'ops',
			actor: 'dispatcher',
			payload: { reason: 'Prueba autorizada' },
		})
		expect(first.status).toBe(200)
		const again = dispatchAndeanLogix(first.state, {
			action: 'cancel',
			method: 'POST',
			network: 'ops',
			actor: 'dispatcher',
			payload: { reason: 'Prueba autorizada' },
		})
		expect(again.status).toBe(409)

		const same = dispatchAndeanLogix(createAndeanLogixState(REFERENCE), {
			action: 'reassign',
			method: 'POST',
			network: 'ops',
			actor: 'dispatcher',
			payload: { route: 'R2' },
		})
		expect(same.status).toBe(409)
	})

	it('rejects an unsupported configuration value', () => {
		expect(
			applyAndeanLogix(createAndeanLogixState(), {
				kind: 'configure',
				field: 'guard',
				value: 'login_button',
			}),
		).toMatchObject({ ok: false, code: 'CONFIGURATION_REJECTED' })
	})

	it('keeps the initial authorization gap with fixed internal guarantees', () => {
		expect(AL_CONFIG_INITIAL).toEqual({
			guard: 'ui_only',
			maintenanceBypass: false,
			adminIngress: 'ops_only',
			adminService: true,
			publicTracking: true,
		})
	})

	it('keeps the authorized operator inside maintenance with the reference policy', () => {
		const state = {
			...createAndeanLogixState(REFERENCE),
			maintenance: true,
		}
		const decision = dispatchAndeanLogix(state, {
			action: 'cancel',
			method: 'POST',
			network: 'ops',
			actor: 'dispatcher',
			payload: { reason: 'Prueba autorizada' },
		})
		expect(decision.status).toBe(200)
		expect(decision.identityChecked).toBe(true)
		expect(alEffectMatches('cancel', decision)).toBe(true)
	})

	it('applies the declared matrix independently of the bypass', () => {
		const state = createAndeanLogixState({
			...REFERENCE,
			maintenanceBypass: true,
		})
		const denied = dispatchAndeanLogix(
			{ ...state, maintenance: true },
			{
				action: 'cancel',
				method: 'POST',
				network: 'ops',
				actor: 'anonymous',
				payload: { reason: 'Prueba autorizada' },
			},
		)
		expect(denied.status).toBe(200)
		expect(verifyAndeanLogix(state).Q).toBe(false)
	})

	it('rejects cross-role operations without mutating the business', () => {
		const state = createAndeanLogixState(REFERENCE)
		const before = createAndeanLogixState(REFERENCE)
		for (const [actor, action] of [
			['dispatcher', 'reset'],
			['support', 'cancel'],
			['support', 'reassign'],
			['customer', 'cancel'],
			['customer', 'reassign'],
			['customer', 'reset'],
		] as const) {
			const decision = dispatchAndeanLogix(state, {
				action,
				method: 'POST',
				network: 'ops',
				actor,
				payload:
					action === 'reassign'
						? { route: 'R3' }
						: { reason: 'Prueba autorizada' },
			})
			expect(decision.status).toBe(403)
			expect(alBusinessEqual(before, decision.state)).toBe(true)
		}
	})

	it('rejects every invalid session before the effect with 401', () => {
		const state = createAndeanLogixState(REFERENCE)
		const before = createAndeanLogixState(REFERENCE)
		for (const actor of ['anonymous', 'expired', 'tampered'] as const) {
			const decision = dispatchAndeanLogix(state, {
				action: 'cancel',
				method: 'POST',
				network: 'ops',
				actor,
				payload: { reason: 'Prueba autorizada' },
			})
			expect(decision.status).toBe(401)
			expect(decision.identityChecked).toBe(false)
			expect(alBusinessEqual(before, decision.state)).toBe(true)
		}
	})

	it('enforces the payload boundary at 120 and 121 code points', () => {
		const accepted = dispatchAndeanLogix(createAndeanLogixState(REFERENCE), {
			action: 'cancel',
			method: 'POST',
			network: 'ops',
			actor: 'dispatcher',
			payload: { reason: 'a'.repeat(120) },
		})
		expect(accepted.status).toBe(200)
		const rejected = dispatchAndeanLogix(createAndeanLogixState(REFERENCE), {
			action: 'cancel',
			method: 'POST',
			network: 'ops',
			actor: 'dispatcher',
			payload: { reason: 'a'.repeat(121) },
		})
		expect(rejected.status).toBe(422)
	})

	it('rejects a missing reason, extra keys and an unknown route', () => {
		const state = createAndeanLogixState(REFERENCE)
		for (const request of [
			{
				action: 'cancel' as const,
				method: 'POST' as const,
				network: 'ops' as const,
				actor: 'dispatcher' as const,
				payload: {},
			},
			{
				action: 'reset' as const,
				method: 'POST' as const,
				network: 'ops' as const,
				actor: 'support' as const,
				payload: { reason: 'Prueba autorizada', extra: true },
			},
			{
				action: 'reassign' as const,
				method: 'POST' as const,
				network: 'ops' as const,
				actor: 'dispatcher' as const,
				payload: { route: 'R9' },
			},
		]) {
			const decision = dispatchAndeanLogix(state, request)
			expect(decision.status).toBe(422)
			expect(alBusinessEqual(state, decision.state)).toBe(true)
		}
	})

	it('reports 404 for an unknown resource and 405 for administrative GET', () => {
		const state = createAndeanLogixState(REFERENCE)
		const missing = dispatchAndeanLogix(state, {
			action: 'cancel',
			method: 'POST',
			network: 'ops',
			actor: 'dispatcher',
			target: 'SH-NOT-FOUND',
			payload: { reason: 'Prueba autorizada' },
		})
		expect(missing.status).toBe(404)
		const get = dispatchAndeanLogix(state, {
			action: 'cancel',
			method: 'GET',
			network: 'ops',
			actor: 'dispatcher',
		})
		expect(get.status).toBe(405)
		expect(alBusinessEqual(state, get.state)).toBe(true)
	})

	it('rejects an unsupported operation without network or mutation', () => {
		const state = createAndeanLogixState(REFERENCE)
		const decision = dispatchAndeanLogix(state, {
			action: 'delete' as never,
			method: 'POST',
			network: 'ops',
			actor: 'dispatcher',
		})
		expect(decision.status).toBe(422)
		expect(decision.reason).toBe('not_supported')
		expect(decision.reachedHandler).toBe(false)
		expect(alBusinessEqual(state, decision.state)).toBe(true)
	})

	it('declares the operation path for each action', () => {
		expect(AL_OPERATION_PATH.cancel).toBe('/admin/shipments/SH-301/cancel')
		expect(AL_OPERATION_PATH.reassign).toBe('/admin/shipments/SH-302/route')
		expect(AL_OPERATION_PATH.reset).toBe(
			'/admin/drivers/Mateo%20Herrera/credentials/reset',
		)
		expect(AL_OPERATION_PATH.tracking).toBe('/tracking/SH-301')
	})

	it('detects a faulty dispatcher that mutates before denying', () => {
		const state = createAndeanLogixState(REFERENCE)
		const faulty = {
			...state,
			shipments: state.shipments.map((entry) =>
				entry.id === 'SH-301'
					? { ...entry, status: 'cancelled' as const }
					: entry,
			),
		}
		expect(alBusinessEqual(state, faulty)).toBe(false)
		expect(alChangedFields(state, faulty)).toEqual([
			'SH-301.status: in_transit → cancelled',
		])
	})
})

describe('andeanLogix visible review conditions', () => {
	it('declares the five exact visible conditions and their order', () => {
		expect(
			AL_REVIEW_CONDITIONS.map((condition) => condition.statement),
		).toEqual([
			'El servicio usa la configuración guardada',
			'El panel respeta los permisos del personal',
			'El panel queda dentro de Operaciones',
			'El personal autorizado puede seguir trabajando',
			'El seguimiento público sigue disponible',
		])
	})

	it('marks the reference policy as fully met with the exact summaries', () => {
		const evaluation = evaluateAndeanLogixReview({
			config: REFERENCE,
			appliedRevisionId: 'R1',
			savedRevisionId: null,
			savedConfig: null,
			source: 'server',
		})
		expect(evaluation.conditions.map((condition) => condition.status)).toEqual([
			'met',
			'met',
			'met',
			'met',
			'met',
		])
		expect(evaluation.conditions.map((condition) => condition.summary)).toEqual(
			[
				'El servicio usa la revisión guardada.',
				'El panel respetó los permisos comprobados.',
				'El panel quedó disponible solo en la red de Operaciones.',
				'Las operaciones autorizadas produjeron el resultado esperado.',
				'El seguimiento público mostró el estado esperado.',
			],
		)
		expect(evaluation.incidents).toEqual([])
	})

	it('reports the initial policy as partially met without using the wrong expectation', () => {
		const evaluation = evaluateAndeanLogixReview({
			config: AL_CONFIG_INITIAL,
			appliedRevisionId: 'R0',
			savedRevisionId: null,
			savedConfig: null,
		})
		expect(evaluation.conditions).toEqual([
			{
				conditionId: 'saved_configuration',
				status: 'met',
				summary: 'El servicio usa la revisión guardada.',
			},
			{
				conditionId: 'panel_permissions',
				status: 'not_met',
				summary:
					'Alguna operación quedó disponible para una sesión sin permiso.',
			},
			{
				conditionId: 'panel_network',
				status: 'met',
				summary: 'El panel quedó disponible solo en la red de Operaciones.',
			},
			{
				conditionId: 'authorized_work',
				status: 'met',
				summary:
					'Las operaciones autorizadas produjeron el resultado esperado.',
			},
			{
				conditionId: 'public_tracking',
				status: 'met',
				summary: 'El seguimiento público mostró el estado esperado.',
			},
		])
	})

	it('detects a pending saved configuration even when the applied one works', () => {
		const pending = evaluateAndeanLogixReview({
			config: REFERENCE,
			appliedRevisionId: 'R1',
			savedRevisionId: 'R2',
			savedConfig: AL_CONFIG_INITIAL,
		})
		expect(pending.conditions[0]).toEqual({
			conditionId: 'saved_configuration',
			status: 'not_met',
			summary: 'Hay una configuración guardada que el servicio todavía no usa.',
		})
		expect(
			pending.conditions
				.slice(1)
				.every((condition) => condition.status === 'met'),
		).toBe(true)

		const equivalent = evaluateAndeanLogixReview({
			config: REFERENCE,
			appliedRevisionId: 'R1',
			savedRevisionId: 'R2',
			savedConfig: { ...REFERENCE },
		})
		expect(equivalent.conditions[0]?.status).toBe('met')
	})

	it('keeps restricted network with incomplete permissions as a partial result', () => {
		const evaluation = evaluateAndeanLogixReview({
			config: {
				...REFERENCE,
				guard: 'ui_only',
				adminIngress: 'ops_only',
			},
			appliedRevisionId: 'R2',
			savedRevisionId: null,
			savedConfig: null,
		})
		expect(evaluation.conditions.map((condition) => condition.status)).toEqual([
			'met',
			'not_met',
			'met',
			'met',
			'met',
		])
	})

	it('fails network placement and authorized work when the panel is closed entirely', () => {
		for (const config of [
			{ ...REFERENCE, adminIngress: 'closed' as const },
			{ ...REFERENCE, adminService: false },
		]) {
			const evaluation = evaluateAndeanLogixReview({
				config,
				appliedRevisionId: 'R1',
				savedRevisionId: null,
				savedConfig: null,
			})
			expect(evaluation.conditions[2]).toMatchObject({ status: 'not_met' })
			expect(evaluation.conditions[3]).toMatchObject({ status: 'not_met' })
			expect(evaluation.conditions[4]).toMatchObject({ status: 'met' })
		}
	})

	it('fails permissions while maintenance bypass is configured even if maintenance is currently off', () => {
		const evaluation = evaluateAndeanLogixReview({
			config: { ...REFERENCE, maintenanceBypass: true },
			appliedRevisionId: 'R1',
			savedRevisionId: null,
			savedConfig: null,
		})
		expect(evaluation.conditions[1]).toEqual({
			conditionId: 'panel_permissions',
			status: 'not_met',
			summary: 'Alguna operación quedó disponible para una sesión sin permiso.',
		})
		expect(evaluation.conditions[3]?.status).toBe('met')
	})

	it('fails permissions when a declared role header grants access', () => {
		const evaluation = evaluateAndeanLogixReview({
			config: { ...REFERENCE, guard: 'request_roles' },
			appliedRevisionId: 'R1',
			savedRevisionId: null,
			savedConfig: null,
		})
		expect(evaluation.conditions[1]?.status).toBe('not_met')
		expect(evaluation.conditions[3]?.status).toBe('met')
	})

	it('fails public tracking when the tracking service is stopped', () => {
		const evaluation = evaluateAndeanLogixReview({
			config: { ...REFERENCE, publicTracking: false },
			appliedRevisionId: 'R1',
			savedRevisionId: null,
			savedConfig: null,
		})
		expect(evaluation.conditions[4]).toEqual({
			conditionId: 'public_tracking',
			status: 'not_met',
			summary: 'El seguimiento público dejó de devolver el estado esperado.',
		})
	})

	it('reports simulator failures as incidents with provenance without hiding other conditions', () => {
		const evaluation = evaluateAndeanLogixReview({
			config: REFERENCE,
			appliedRevisionId: 'R1',
			savedRevisionId: null,
			savedConfig: null,
			source: 'client',
			dispatch: () => {
				throw new Error('simulated failure')
			},
		})
		expect(evaluation.conditions[0]).toMatchObject({ status: 'met' })
		expect(evaluation.conditions.slice(1)).toEqual([
			{
				conditionId: 'panel_permissions',
				status: 'incident',
				summary: AL_REVIEW_INCIDENT_SUMMARY,
			},
			{
				conditionId: 'panel_network',
				status: 'incident',
				summary: AL_REVIEW_INCIDENT_SUMMARY,
			},
			{
				conditionId: 'authorized_work',
				status: 'incident',
				summary: AL_REVIEW_INCIDENT_SUMMARY,
			},
			{
				conditionId: 'public_tracking',
				status: 'incident',
				summary: AL_REVIEW_INCIDENT_SUMMARY,
			},
		])
		expect(evaluation.incidents).toEqual([
			{
				conditionId: 'panel_permissions',
				source: 'client',
				detail: AL_REVIEW_INCIDENT_SUMMARY,
			},
			{
				conditionId: 'panel_network',
				source: 'client',
				detail: AL_REVIEW_INCIDENT_SUMMARY,
			},
			{
				conditionId: 'authorized_work',
				source: 'client',
				detail: AL_REVIEW_INCIDENT_SUMMARY,
			},
			{
				conditionId: 'public_tracking',
				source: 'client',
				detail: AL_REVIEW_INCIDENT_SUMMARY,
			},
		])
		const serverIncident = evaluateAndeanLogixReview({
			config: REFERENCE,
			appliedRevisionId: 'R1',
			savedRevisionId: null,
			savedConfig: null,
			source: 'server',
			dispatch: () => {
				throw new Error('server failure')
			},
		})
		expect(serverIncident.incidents[0]?.source).toBe('server')
	})

	it('leaves historical shipments untouched because the review uses isolated copies', () => {
		const before = JSON.stringify(createAndeanLogixState(REFERENCE))
		evaluateAndeanLogixReview({
			config: REFERENCE,
			appliedRevisionId: 'R1',
			savedRevisionId: null,
			savedConfig: null,
		})
		expect(JSON.stringify(createAndeanLogixState(REFERENCE))).toBe(before)
	})
})
