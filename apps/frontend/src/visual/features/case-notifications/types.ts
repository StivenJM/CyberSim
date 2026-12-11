export type NotificationTone = 'pending' | 'confirmed'

export type NotificationStatus = 'pending' | 'attended'

export interface NotificationFact {
	readonly id: string
	readonly order: number
	readonly tone: NotificationTone
	readonly title: string
	readonly text: string
	/** Moment of the evidenced fact, only when a stored record provides it. */
	readonly occurredAt: string | null
	/** Configuration or revision that supports a check, when it applies. */
	readonly revision: string | null
	/** Whether the responsibility is still open. */
	readonly pending: boolean
}

export interface NotificationRecord extends NotificationFact {
	readonly status: NotificationStatus
	/** Client time when this client first observed the fact. */
	readonly recordedAt: string
	/** Client time when the panel last presented it; null means unseen. */
	readonly seenAt: string | null
	readonly attendedAt: string | null
}

export interface NotificationLedger {
	readonly version: 1
	readonly attemptId: string
	readonly records: readonly NotificationRecord[]
}
