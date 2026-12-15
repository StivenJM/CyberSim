// @vitest-environment happy-dom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const scenario = {
	slug: 'andinapay-clave-expuesta',
	contentHash: 'sha256:current',
	exercise: { caseId: 'cwe-321-andinapay' },
}

vi.mock('../../src/visual/common/contexts', () => ({
	useEscenario: () => ({
		escenario: scenario,
		setEscenario: vi.fn(),
		dispositivoSeleccionado: null,
		setDispositivoSeleccionado: vi.fn(),
		entidadSeleccionadaId: null,
	}),
}))

import {
	ActivityRegistryProvider,
	useActivityRegistry,
} from '../../src/visual/features/activity-registry/ActivityRegistryProvider'

function Probe() {
	const registry = useActivityRegistry()
	return (
		<>
			<div data-testid="attempt">{registry.attemptId ?? 'none'}</div>
			<div data-testid="status">{registry.status}</div>
			<div data-testid="modality">{registry.modality ?? 'none'}</div>
			<div data-testid="error">{registry.error ?? ''}</div>
		</>
	)
}

afterEach(() => {
	cleanup()
	localStorage.clear()
	vi.unstubAllGlobals()
})

describe('ActivityRegistryProvider server-first bootstrap', () => {
	it('queries the server first, adopts its attempt and overwrites stale browser references', async () => {
		localStorage.setItem('authToken', 'token')
		localStorage.setItem('user', JSON.stringify({ id_estudiante: 1 }))
		localStorage.setItem(
			'cybersim:registro:1:attempt:andinapay-clave-expuesta',
			'local-old-attempt',
		)
		localStorage.setItem(
			'cybersim:registro:1:creation:andinapay-clave-expuesta',
			'old-creation-key',
		)
		localStorage.setItem(
			'cybersim:registro:1:modality:andinapay-clave-expuesta',
			'evaluation',
		)
		localStorage.setItem(
			'cybersim:registro:1:course:andinapay-clave-expuesta',
			'99',
		)
		const requests: string[] = []
		const serverAttempt = {
			id: 'server-attempt',
			scenarioSlug: 'andinapay-clave-expuesta',
			scenarioRevisionId: 'sha256:current',
			scenarioContentHash: 'sha256:current',
			caseId: 'cwe-321-andinapay',
			courseId: null,
			modality: 'practice',
			status: 'active',
			creationKey: 'server-creation-key',
		}
		const fetchMock = vi.fn(
			async (input: RequestInfo | URL, init?: RequestInit) => {
				const url = new URL(String(input), 'http://localhost')
				const path = url.pathname.replace(/^\/api/, '')
				const method = init?.method ?? 'GET'
				requests.push(`${method} ${path}`)
				if (method === 'GET' && path === '/registro/')
					return Response.json({
						status: 'ok',
						attempts: [
							{
								attemptId: 'server-attempt',
								scenarioSlug: 'andinapay-clave-expuesta',
								status: 'active',
								modality: 'practice',
								courseId: null,
							},
						],
					})
				if (method === 'GET' && path === '/registro/server-attempt')
					return Response.json({ status: 'ok', attempt: serverAttempt })
				if (method === 'POST' && path === '/registro/server-attempt/sessions')
					return Response.json({
						status: 'ok',
						attempt: serverAttempt,
						session: { id: 'session-1', generation: 0 },
						lastClientSequence: null,
					})
				if (method === 'GET' && path === '/registro/server-attempt/notes')
					return Response.json({ notes: [] })
				if (method === 'GET' && path === '/registro/server-attempt/events')
					return Response.json({ events: [], nextCursor: null })
				if (method === 'GET' && path === '/registro/server-attempt/diagnosis')
					return Response.json({ diagnosis: [] })
				if (method === 'POST' && path === '/registro/server-attempt/events')
					return Response.json({ accepted: [], rejected: [] })
				throw new Error(`Unexpected request ${method} ${path}`)
			},
		)
		vi.stubGlobal('fetch', fetchMock)

		render(
			<ActivityRegistryProvider>
				<Probe />
			</ActivityRegistryProvider>,
		)

		await waitFor(() => {
			expect(screen.getByTestId('status').textContent).toBe('ready')
		})
		expect(screen.getByTestId('attempt').textContent).toBe('server-attempt')
		expect(screen.getByTestId('modality').textContent).toBe('practice')
		expect(requests[0]).toBe('GET /registro/')
		expect(
			requests.some((request) => request.includes('local-old-attempt')),
		).toBe(false)
		expect(
			localStorage.getItem(
				'cybersim:registro:1:attempt:andinapay-clave-expuesta',
			),
		).toBe('server-attempt')
		expect(
			localStorage.getItem(
				'cybersim:registro:1:creation:andinapay-clave-expuesta',
			),
		).toBe('server-creation-key')
		expect(
			localStorage.getItem(
				'cybersim:registro:1:modality:andinapay-clave-expuesta',
			),
		).toBe('practice')
		expect(
			localStorage.getItem(
				'cybersim:registro:1:course:andinapay-clave-expuesta',
			),
		).toBe('')
	})

	it('shows a friendly message instead of the raw scenario revision code', async () => {
		localStorage.setItem('authToken', 'token')
		localStorage.setItem('user', JSON.stringify({ id_estudiante: 1 }))
		const fetchMock = vi.fn(
			async (input: RequestInfo | URL, init?: RequestInit) => {
				const url = new URL(String(input), 'http://localhost')
				const path = url.pathname.replace(/^\/api/, '')
				const method = init?.method ?? 'GET'
				if (method === 'GET' && path === '/registro/')
					return Response.json({ status: 'ok', attempts: [] })
				if (method === 'POST' && path === '/registro/')
					return Response.json(
						{
							success: false,
							error: {
								code: 'SCENARIO_REVISION_NOT_FOUND',
								message: 'SCENARIO_REVISION_NOT_FOUND',
								details: null,
							},
						},
						{ status: 422 },
					)
				throw new Error(`Unexpected request ${method} ${path}`)
			},
		)
		vi.stubGlobal('fetch', fetchMock)

		render(
			<ActivityRegistryProvider>
				<Probe />
			</ActivityRegistryProvider>,
		)

		await waitFor(() => {
			expect(screen.getByTestId('status').textContent).toBe('error')
		})
		const error = screen.getByTestId('error').textContent ?? ''
		expect(error).toContain('escenario')
		expect(error).toContain('servidor')
		expect(error).not.toContain('SCENARIO_REVISION_NOT_FOUND')
	})
})
