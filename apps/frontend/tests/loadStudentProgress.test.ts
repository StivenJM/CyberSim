import { describe, expect, it, vi } from 'vitest'
import { loadStudentProgress } from '../src/visual/features/escenarios-simulados/utils/loadStudentProgress'

describe('progress recovery during backend restarts', () => {
	it('recovers from the real proxy failure shape, an empty text/plain 500, without inventing progress', async () => {
		const rows = [
			{ id_progreso: 1, slug_escenario: 'tutorial', terminado: true },
		]
		const request = vi
			.fn()
			.mockResolvedValueOnce(
				new Response('', {
					status: 500,
					headers: { 'content-type': 'text/plain' },
				}),
			)
			.mockResolvedValueOnce(Response.json({ success: true, data: rows }))
		await expect(
			loadStudentProgress(1, {
				signal: new AbortController().signal,
				request,
				retryDelays: [0],
			}),
		).resolves.toEqual(rows)
		expect(request).toHaveBeenCalledTimes(2)
	})
	it('keeps a persistent failure visible after bounded retries', async () => {
		const request = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'))
		await expect(
			loadStudentProgress(1, {
				signal: new AbortController().signal,
				request,
				retryDelays: [0, 0],
			}),
		).rejects.toThrow('No se pudo cargar tu progreso')
		expect(request).toHaveBeenCalledTimes(3)
	})
	it.each([401, 403, 404])(
		'does not hide HTTP %s with repeated retries',
		async (status) => {
			const request = vi.fn().mockResolvedValue(new Response('', { status }))
			await expect(
				loadStudentProgress(1, {
					signal: new AbortController().signal,
					request,
					retryDelays: [0],
				}),
			).rejects.toThrow()
			expect(request).toHaveBeenCalledTimes(1)
		},
	)
	it('treats no attempts as a successful empty list', async () => {
		const request = vi
			.fn()
			.mockResolvedValue(Response.json({ success: true, data: [] }))
		await expect(
			loadStudentProgress(1, { signal: new AbortController().signal, request }),
		).resolves.toEqual([])
	})
	it('does not treat a malformed successful response as zero completed levels', async () => {
		const request = vi
			.fn()
			.mockResolvedValue(Response.json({ success: true, data: {} }))
		await expect(
			loadStudentProgress(1, { signal: new AbortController().signal, request }),
		).rejects.toThrow()
	})
	it('cancels pending retries when leaving the screen', async () => {
		const controller = new AbortController()
		const request = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'))
		const pending = loadStudentProgress(1, {
			signal: controller.signal,
			request,
			retryDelays: [30_000],
		})
		const result = expect(pending).rejects.toThrow()
		await Promise.resolve()
		controller.abort()
		await result
		expect(request).toHaveBeenCalledTimes(1)
	})
})
