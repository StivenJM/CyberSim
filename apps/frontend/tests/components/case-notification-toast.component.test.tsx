// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CaseNotificationToast } from '../../src/visual/features/case-notifications/components/CaseNotificationToast'
import type { NotificationRecord } from '../../src/visual/features/case-notifications/types'

const at = '2026-12-14T12:00:00.000Z'
const record: NotificationRecord = {
	id: 'ap:mail-read',
	order: 20,
	tone: 'confirmed',
	title: 'Aviso consultado',
	text: 'Veo que ya consultaste el aviso de Soporte.',
	occurredAt: null,
	revision: null,
	pending: false,
	status: 'attended',
	recordedAt: at,
	seenAt: null,
	attendedAt: at,
}

afterEach(() => {
	cleanup()
	vi.useRealTimers()
})

describe('CaseNotificationToast', () => {
	it('shows the notification title and text as a temporary status and dismisses it', () => {
		vi.useFakeTimers()
		const onDismiss = vi.fn()

		render(<CaseNotificationToast records={[record]} onDismiss={onDismiss} />)

		const status = screen.getByRole('status')
		expect(status.textContent).toContain('Aviso consultado')
		expect(status.textContent).toContain(
			'Veo que ya consultaste el aviso de Soporte.',
		)

		act(() => {
			vi.advanceTimersByTime(8000)
		})
		expect(onDismiss).toHaveBeenCalledWith('ap:mail-read')
	})

	it('closes the notification immediately with its X control and cancels the timed dismissal', () => {
		vi.useFakeTimers()
		const onDismiss = vi.fn()

		render(<CaseNotificationToast records={[record]} onDismiss={onDismiss} />)
		fireEvent.click(screen.getByRole('button', { name: 'Cerrar notificación' }))

		expect(onDismiss).toHaveBeenCalledTimes(1)
		expect(onDismiss).toHaveBeenCalledWith('ap:mail-read')
		act(() => {
			vi.advanceTimersByTime(8000)
		})
		expect(onDismiss).toHaveBeenCalledTimes(1)
	})

	it('stacks simultaneous notifications with the newest last and keeps independent timers', () => {
		vi.useFakeTimers()
		const onDismiss = vi.fn()
		const newer: NotificationRecord = {
			...record,
			id: 'ap:resources',
			title: 'Materiales del caso',
			text: 'En tu equipo tienes los archivos del caso.',
			tone: 'pending',
			pending: true,
		}

		render(
			<CaseNotificationToast records={[record, newer]} onDismiss={onDismiss} />,
		)

		const statuses = screen.getAllByRole('status')
		expect(statuses).toHaveLength(2)
		expect(statuses[0]?.textContent).toContain('Aviso consultado')
		expect(statuses[1]?.textContent).toContain('Materiales del caso')
		expect(
			screen.getAllByRole('button', { name: 'Cerrar notificación' }),
		).toHaveLength(2)

		fireEvent.click(
			screen.getAllByRole('button', { name: 'Cerrar notificación' })[1],
		)
		expect(onDismiss).toHaveBeenLastCalledWith('ap:resources')
		act(() => {
			vi.advanceTimersByTime(8000)
		})
		expect(onDismiss).toHaveBeenCalledWith('ap:mail-read')
		expect(onDismiss).toHaveBeenCalledTimes(2)
	})

	it('renders nothing without active notifications', () => {
		const { container } = render(
			<CaseNotificationToast records={[]} onDismiss={vi.fn()} />,
		)

		expect(container.firstChild).toBeNull()
	})
})
