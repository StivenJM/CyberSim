import { describe, expect, it } from 'vitest'
import { Sessions } from '../src/integrations/sessions.js'

describe('Historial temporal y propiedad', () => {
	it('aísla usuarios y avisa al perder el epoch', () => {
		const sessions = new Sessions()
		const first = sessions.create(1)
		expect(() => sessions.get(first.sessionId, first.memoryEpoch, 2)).toThrow()
		expect(() =>
			new Sessions().get(first.sessionId, first.memoryEpoch, 1),
		).toThrow('Se perdió el contexto')
	})
	it('caduca al acceder y no expulsa una sesión activa', () => {
		let now = 0
		const sessions = new Sessions(() => now)
		const first = sessions.create(1)
		sessions.get(first.sessionId, first.memoryEpoch, 1).busy = true
		now = 3600001
		expect(sessions.get(first.sessionId, first.memoryEpoch, 1)).toBeDefined()
		sessions.get(first.sessionId, first.memoryEpoch, 1).busy = false
		now += 3600001
		expect(() => sessions.get(first.sessionId, first.memoryEpoch, 1)).toThrow()
	})
})
