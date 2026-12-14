// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { CaseNotificationsList } from '../../src/visual/features/case-notifications/components/CaseNotificationsList'
import type { NotificationRecord } from '../../src/visual/features/case-notifications/types'

afterEach(() => cleanup())

const at = '2026-12-14T12:00:00.000Z'
const records: readonly NotificationRecord[] = [
	{
		id: 'ap:notice',
		order: 10,
		tone: 'pending',
		title: 'Aviso de Soporte',
		text: 'Revisa el aviso en Correo.',
		occurredAt: null,
		revision: null,
		pending: true,
		status: 'pending',
		recordedAt: at,
		seenAt: null,
		attendedAt: null,
	},
	{
		id: 'ap:diagnosis-received',
		order: 50,
		tone: 'confirmed',
		title: 'Explicación registrada',
		text: 'Ya recibí tu explicación inicial.',
		occurredAt: at,
		revision: null,
		pending: false,
		status: 'attended',
		recordedAt: at,
		seenAt: at,
		attendedAt: at,
	},
]

describe('CaseNotificationsList', () => {
	it('muestra los mensajes observados con su tono y remitente', () => {
		render(
			<CaseNotificationsList records={records} sender="Soporte AndinaPay" />,
		)
		expect(screen.getByLabelText('Mensajes del caso')).toBeTruthy()
		expect(screen.getByText('Soporte AndinaPay')).toBeTruthy()
		const notice = screen.getByRole('article', { name: 'Aviso de Soporte' })
		const confirmed = screen.getByRole('article', {
			name: 'Explicación registrada',
		})
		expect(notice.getAttribute('data-tone')).toBe('pending')
		expect(confirmed.getAttribute('data-tone')).toBe('confirmed')
		expect(screen.getByText('Revisa el aviso en Correo.')).toBeTruthy()
		expect(screen.getByText('Ya recibí tu explicación inicial.')).toBeTruthy()
		expect(screen.queryByText(/Atendido|Pendiente|Confirmado/)).toBeNull()
	})

	it('no renderiza panel vacío si no hay registros', () => {
		const { container } = render(<CaseNotificationsList records={[]} />)
		expect(container.firstChild).toBeNull()
	})
})
