import {
	AL_CONFIG_INITIAL,
	AL_OPERATION_TARGET,
	createAndeanLogixState,
	dispatchAndeanLogix,
} from '@cybersim/exercises'
import { describe, expect, it } from 'vitest'

import { alRoutesCode } from '../src/visual/features/andeanlogix/data/project'

describe('AndeanLogix administrative routes', () => {
	it.each([
		{
			guard: 'ui_only',
			session: [false, false, true],
			permission: [false, false, false],
			anonymous: [200, 200, 401],
			support: [200, 200, 200],
		},
		{
			guard: 'session_only',
			session: [true, true, true],
			permission: [false, false, false],
			anonymous: [401, 401, 401],
			support: [200, 200, 200],
		},
		{
			guard: 'server_roles',
			session: [true, true, true],
			permission: [true, true, true],
			anonymous: [401, 401, 401],
			support: [403, 403, 200],
		},
		{
			guard: 'cancel_only',
			session: [true, false, true],
			permission: [true, false, false],
			anonymous: [401, 200, 401],
			support: [403, 200, 200],
		},
		{
			guard: 'request_roles',
			session: [true, true, true],
			permission: [true, true, true],
			anonymous: [401, 401, 401],
			support: [403, 403, 200],
		},
	] as const)(
		'matches the displayed controls and simulated behavior for $guard',
		({ guard, session, permission, anonymous, support }) => {
			const config = { ...AL_CONFIG_INITIAL, guard }
			const code = alRoutesCode(config)
			const chunks = code.split('router.post(').slice(1)
			const actions = ['cancel', 'reassign', 'reset'] as const
			expect(chunks).toHaveLength(3)
			for (const [index, action] of actions.entries()) {
				expect(chunks[index].includes('  exigirSesion,')).toBe(session[index])
				expect(chunks[index].includes(`('${action}'),`)).toBe(permission[index])
				for (const [actor, expected] of [
					['anonymous', anonymous[index]],
					['support', support[index]],
				] as const) {
					const result = dispatchAndeanLogix(createAndeanLogixState(config), {
						action,
						actor,
						method: 'POST',
						network: 'ops',
						target: AL_OPERATION_TARGET[action],
						payload:
							action === 'reassign'
								? { route: 'R3' }
								: { reason: 'Prueba autorizada' },
					})
					expect(result.status).toBe(expected)
				}
			}
			expect(code).not.toMatch(/\bGUARD\b|ui_only|cancel_only|server_roles/)
		},
	)
})
