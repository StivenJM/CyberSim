// @vitest-environment happy-dom

import {
	ANDINAPAY_CASE_VERSIONS,
	type AndinaPayCaseWork,
	type AndinaPayReview,
	type AndinaPayState,
	andinaPayConfigSignature,
	andinaPayEffectiveState,
	applyAndinaPay,
	createAndinaPayState,
	emptyAndinaPayWork,
} from '@cybersim/exercises'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

const runtime = vi.hoisted(() => ({
	state: null as AndinaPayState | null,
	work: null as AndinaPayCaseWork | null,
	store: {
		run: vi.fn(async () => ({})),
		updateWork: vi.fn(),
		review: vi.fn(),
		confirmFinalReceipt: vi.fn(),
	},
}))

vi.mock('../../src/visual/features/andinapay/hooks/useAndinaPayCase', () => ({
	useAndinaPayCase: () => ({
		state: runtime.state ?? createAndinaPayState(),
		work: runtime.work ?? emptyAndinaPayWork(),
		noticeRead: true,
		revision: 1,
		storageError: null,
		store: runtime.store,
	}),
}))

import AndinaPayPartida from '../../src/visual/features/andinapay/components/AndinaPayPartida'

const ROTATED_TOKEN = 'andinapay-demo-only-k2-8f21c4a2'

async function reviewedAllMet(): Promise<AndinaPayState> {
	let state = createAndinaPayState()
	const saved = await applyAndinaPay(state, {
		kind: 'save_environment',
		environment: { SETTLEMENT_ARCHIVE_TOKEN: ROTATED_TOKEN },
	})
	if (!saved.ok) throw new Error(saved.detail)
	state = saved.state
	const restarted = await applyAndinaPay(state, { kind: 'restart_service' })
	if (!restarted.ok) throw new Error(restarted.detail)
	state = restarted.state
	const reviewed = await applyAndinaPay(state, {
		kind: 'run_intervention_review',
		at: '2026-12-16T10:00:00.000Z',
		reviewId: 'review-1',
	})
	if (!reviewed.ok) throw new Error(reviewed.detail)
	return reviewed.state
}

afterEach(() => {
	cleanup()
	runtime.state = null
	runtime.work = null
	vi.clearAllMocks()
})

describe('AndinaPayPartida evaluation experience', () => {
	it('offers neutral instruments and baseline checks without publishing the internal battery, orientation section or phase locks', async () => {
		const user = userEvent.setup()
		render(<AndinaPayPartida />)

		expect(screen.queryByText(/Revisar versión actual/)).toBeNull()
		expect(screen.queryByText(/Pasar a verificación/)).toBeNull()
		expect(screen.queryByText(/Se cumple/)).toBeNull()
		expect(screen.queryByText(/\b(C1|C5|B1|Q1)\b/)).toBeNull()
		expect(screen.queryByText(/sus herramientas se habilitarán/i)).toBeNull()
		expect(
			screen.queryByRole('heading', { name: 'Orientación y ayudas' }),
		).toBeNull()
		expect(screen.queryByRole('button', { name: /orientación/i })).toBeNull()

		await user.click(screen.getByRole('button', { name: /Investigación/ }))
		expect(screen.getByRole('heading', { name: 'Diagnóstico' })).toBeTruthy()
		expect(
			screen.getByLabelText('Diagnóstico', { selector: 'textarea' }),
		).toBeTruthy()
		expect(screen.queryByText(/Conclusión actual/i)).toBeNull()
		expect(screen.queryByText(/Diagnóstico inicial/i)).toBeNull()
		expect(
			screen.queryByRole('button', { name: /Conservar diagnóstico/i }),
		).toBeNull()

		await user.click(screen.getByRole('button', { name: /Comprobación/ }))
		expect(
			screen.queryByRole('heading', { name: 'Antes de comprobar (opcional)' }),
		).toBeNull()
		expect(screen.queryByText('Qué queda registrado')).toBeNull()
		expect(
			screen.queryByRole('list', { name: 'Lo que llevas registrado' }),
		).toBeNull()
		expect(
			screen.queryByText('Revisión con la configuración actual'),
		).toBeNull()
		expect(screen.queryByRole('button', { name: 'Guardar plan' })).toBeNull()
		expect(
			screen.queryByRole('heading', { name: 'Tu interpretación' }),
		).toBeNull()
		expect(
			screen.queryByText('Resultado esperado y motivo de esta prueba'),
		).toBeNull()
		expect(
			screen.getByText(
				'Comprueba si tu intervención cumple los requisitos del ejercicio y si el servicio sigue funcionando.',
			),
		).toBeTruthy()
		expect(
			screen.queryByRole('button', { name: /Realizar comprobación/ }),
		).toBeNull()
		expect(screen.queryByRole('combobox')).toBeNull()
		expect(screen.queryByText('Consultar estado del servicio')).toBeNull()
		expect(screen.queryByText('10481 — Ana Ejemplo')).toBeNull()
		expect(
			screen.getByText('La API de AndinaPay está en ejecución'),
		).toBeTruthy()
		expect(
			screen.getByText('El servicio ya no utiliza la credencial expuesta'),
		).toBeTruthy()
		expect(
			screen.getByText('El servicio usa las variables guardadas'),
		).toBeTruthy()
		expect(
			screen.queryByText('Las consultas habituales siguen funcionando'),
		).toBeNull()
		expect(
			within(
				screen.getByRole('region', { name: 'Resultados de la revisión' }),
			).getAllByText('Sin comprobar'),
		).toHaveLength(3)
		await user.click(
			screen.getByRole('button', { name: 'Comprobar intervención' }),
		)
		expect(runtime.store.run).toHaveBeenCalledWith({
			kind: 'run_intervention_review',
		})
		expect(runtime.store.run).not.toHaveBeenCalledWith(
			expect.objectContaining({ kind: 'run_check' }),
		)

		await user.click(screen.getByRole('button', { name: /Intervención/ }))
		expect(screen.getByText('Decisión registrada')).toBeTruthy()
		expect(
			screen.queryByText(
				'El servicio en ejecución coincide con la configuración guardada',
			),
		).toBeNull()
		expect(screen.queryByText('Estados separados')).toBeNull()
		expect(screen.queryByText(/Configuración guardada/)).toBeNull()
		expect(screen.queryByText(/cambia el token/i)).toBeNull()
	})

	it('shows all met conditions with text indicators and the joint technical result', async () => {
		runtime.state = await reviewedAllMet()
		const user = userEvent.setup()
		render(<AndinaPayPartida />)
		await user.click(screen.getByRole('button', { name: /Comprobación/ }))
		expect(screen.getAllByText('Cumple')).toHaveLength(3)
		expect(
			screen.getByText('Objetivo técnico de la intervención cumplido.'),
		).toBeTruthy()
		expect(
			screen.getByText('El servicio usa todos los valores que guardaste.'),
		).toBeTruthy()
		expect(screen.queryByText(/Entrega recibida/)).toBeNull()
		expect(screen.queryByText(/\b(B1|Q1|C1|C4)\b/)).toBeNull()
	})

	it('shows invalidation after a relevant change without presenting old results as current', async () => {
		const reviewed = await reviewedAllMet()
		runtime.state = { ...reviewed, serviceStatus: 'stopped' }
		const user = userEvent.setup()
		render(<AndinaPayPartida />)
		await user.click(screen.getByRole('button', { name: /Comprobación/ }))
		expect(
			screen.getByText(
				'Has realizado cambios; vuelve a comprobar tu intervención.',
			),
		).toBeTruthy()
		expect(screen.getAllByText('Sin comprobar')).toHaveLength(3)
		expect(screen.queryByText('Cumple')).toBeNull()
		expect(
			screen.queryByText('Objetivo técnico de la intervención cumplido.'),
		).toBeNull()
	})

	it('shows a neutral verifier incident without turning it into an unmet requirement', async () => {
		const state = createAndinaPayState()
		const review: AndinaPayReview = {
			reviewId: 'review-incident',
			kind: 'automatic',
			requestedBy: 'student',
			at: '2026-12-16T10:00:00.000Z',
			verifierVersion: ANDINAPAY_CASE_VERSIONS.review,
			dataVersion: ANDINAPAY_CASE_VERSIONS.fixtures,
			effectiveVersion: andinaPayConfigSignature(state),
			effective: andinaPayEffectiveState(state),
			conditions: [
				{
					conditionId: 'api_running',
					status: 'met',
					summary: 'La API está en ejecución.',
				},
				{
					conditionId: 'service_credential',
					status: 'not_met',
					summary: 'El servicio todavía utiliza la credencial expuesta.',
				},
				{
					conditionId: 'saved_configuration',
					status: 'incident',
					summary:
						'No se pudo realizar la comprobación por una incidencia del verificador.',
				},
			],
			incidents: [
				'No se pudo realizar la comprobación de «El servicio usa las variables guardadas» por una incidencia del verificador.',
			],
			revision: 1,
		}
		runtime.state = { ...state, reviews: [review] }
		const user = userEvent.setup()
		render(<AndinaPayPartida />)
		await user.click(screen.getByRole('button', { name: /Comprobación/ }))
		expect(screen.getAllByText('Cumple')).toHaveLength(1)
		expect(screen.getAllByText('No cumple')).toHaveLength(1)
		expect(
			screen.getByText(
				/No se pudo completar la comprobación por una incidencia/,
			),
		).toBeTruthy()
		const incidentCondition = screen
			.getByText('El servicio usa las variables guardadas')
			.closest('li')
		expect(incidentCondition).toBeTruthy()
		if (incidentCondition) {
			expect(within(incidentCondition).getByText('Sin comprobar')).toBeTruthy()
			expect(within(incidentCondition).queryByText('No cumple')).toBeNull()
		}
		expect(
			screen.queryByText('Objetivo técnico de la intervención cumplido.'),
		).toBeNull()
	})

	it('presents the final report first and labels attached diagnosis and action notes', async () => {
		runtime.state = {
			...createAndinaPayState(),
			artifactSubmitted: true,
			reportSubmitted: true,
		}
		const copy = (
			noteId: string,
			noteType: 'observation' | 'action',
			text: string,
		) => ({
			noteId,
			revision: 1,
			noteType,
			text,
			resourceRefs: [],
		})
		runtime.work = {
			...emptyAndinaPayWork(),
			reportDraft:
				'Informe final primero\n\nNota de acción\n\nNota de diagnóstico',
			deliverables: {
				...emptyAndinaPayWork().deliverables,
				report: {
					notes: [
						copy('note-action', 'action', 'Nota de acción'),
						copy('note-diagnosis', 'observation', 'Nota de diagnóstico'),
					],
					additionalText: 'Informe final primero',
					omitNotes: false,
				},
			},
		}
		const user = userEvent.setup()
		render(<AndinaPayPartida />)
		await user.click(screen.getByRole('button', { name: /Entrega/ }))
		const panel = screen.getByText('Trabajo presentado').parentElement
		expect(panel).toBeTruthy()
		if (!panel) return
		const content = panel.textContent ?? ''
		expect(content.indexOf('Informe final primero')).toBeGreaterThanOrEqual(0)
		expect(content.indexOf('Informe final primero')).toBeLessThan(
			content.indexOf('Nota de diagnóstico'),
		)
		expect(content.indexOf('Nota de diagnóstico')).toBeLessThan(
			content.indexOf('Nota de acción'),
		)
		expect(within(panel).getByText('Diagnóstico')).toBeTruthy()
		expect(within(panel).getByText('Acción')).toBeTruthy()
		expect(screen.queryByText(/Diagnóstico presentado:/)).toBeNull()
		expect(screen.queryByText(/Versiones del ejercicio:/)).toBeNull()
		expect(screen.queryByText(/Credencial expuesta:/)).toBeNull()
		expect(screen.queryByText(/Entrega confirmada y cerrada/)).toBeNull()
	})

	it('delivers with a single button and warns that the work becomes read-only', async () => {
		runtime.work = {
			...emptyAndinaPayWork(),
			diagnosisDraft: 'Diagnóstico revisable guardado antes de presentar.',
			decision: 'Una decisión registrada.',
			reportDraft:
				'Conseguí describir el estado; queda pendiente comprobar la aplicación.',
			interpretation: 'La lectura legítima funciona.',
		}
		const user = userEvent.setup()
		render(<AndinaPayPartida />)
		await user.click(screen.getByRole('button', { name: /Entrega/ }))
		expect(
			screen.getByText('Entrega tu informe final del ejercicio realizado.'),
		).toBeTruthy()
		expect(screen.queryByText('Qué queda registrado')).toBeNull()
		expect(
			screen.queryByRole('list', { name: 'Lo que llevas registrado' }),
		).toBeNull()
		expect(screen.queryByText('Explicación final guardada')).toBeNull()
		expect(screen.queryByText(/Escribe directamente tu informe/)).toBeNull()
		expect(
			screen.getByText(/no podrás editar el diagnóstico, la intervención/),
		).toBeTruthy()
		expect(
			screen.queryByRole('button', {
				name: 'Usar mi diagnóstico en la explicación final',
			}),
		).toBeNull()
		expect(
			screen.queryByRole('button', { name: 'Preparar entrega' }),
		).toBeNull()
		expect(
			screen.queryByRole('button', { name: 'Presentar trabajo' }),
		).toBeNull()
		expect(
			screen.queryByRole('button', { name: 'Volver al trabajo' }),
		).toBeNull()
		await user.click(screen.getByRole('button', { name: 'Entregar' }))
		expect(runtime.store.run).toHaveBeenCalledWith({
			kind: 'submit_delivery',
			text: 'Conseguí describir el estado; queda pendiente comprobar la aplicación.',
		})
		expect(runtime.store.run).not.toHaveBeenCalledWith(
			expect.objectContaining({ kind: 'submit_artifact' }),
		)
	})
})
