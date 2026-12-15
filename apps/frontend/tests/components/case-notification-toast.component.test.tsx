// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react'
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

		render(<CaseNotificationToast record={record} onDismiss={onDismiss} />)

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

	it('renders nothing without an active notification', () => {
		const { container } = render(
			<CaseNotificationToast record={null} onDismiss={vi.fn()} />,
		)

		expect(container.firstChild).toBeNull()
	})
})
