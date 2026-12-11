import type {
	NotificationFact,
	NotificationLedger,
	NotificationRecord,
	NotificationStatus,
	NotificationTone,
} from './types'

// Version 2 replaced the administrative feed (status chips and counters) with
// natural guidance messages. Version 1 ledgers only held presentation metadata;
// they are rebuilt from the case evidence instead of being migrated.
const LEDGER_VERSION = 2 as const

type LedgerStorage = Pick<Storage, 'getItem' | 'setItem'>

export function notificationLedgerKey(caseKey: string): string {
	return `${caseKey}:notifications`
}

function isTone(value: unknown): value is NotificationTone {
	return value === 'pending' || value === 'confirmed'
}

function isStatus(value: unknown): value is NotificationStatus {
	return value === 'pending' || value === 'attended'
}

function isStoredRecord(value: unknown): value is NotificationRecord {
	if (!value || typeof value !== 'object') return false
	const record = value as Partial<NotificationRecord>
	return (
		typeof record.id === 'string' &&
		record.id.length > 0 &&
		typeof record.title === 'string' &&
		typeof record.text === 'string' &&
		typeof record.order === 'number' &&
		Number.isFinite(record.order) &&
		isTone(record.tone) &&
		isStatus(record.status) &&
		typeof record.pending === 'boolean' &&
		(record.occurredAt === null || typeof record.occurredAt === 'string') &&
		(record.revision === null || typeof record.revision === 'string') &&
		typeof record.recordedAt === 'string' &&
		(record.seenAt === null || typeof record.seenAt === 'string') &&
		(record.attendedAt === null || typeof record.attendedAt === 'string')
	)
}

export function readNotificationLedger(
	storage: LedgerStorage,
	caseKey: string,
	attemptId: string,
): NotificationLedger | null {
	try {
		const raw = storage.getItem(notificationLedgerKey(caseKey))
		if (!raw) return null
		const parsed = JSON.parse(raw) as Partial<NotificationLedger>
		if (
			parsed?.version !== LEDGER_VERSION ||
			parsed.attemptId !== attemptId ||
			!Array.isArray(parsed.records)
		)
			return null
		return {
			version: LEDGER_VERSION,
			attemptId,
			records: parsed.records.filter(isStoredRecord),
		}
	} catch {
		return null
	}
}

export function writeNotificationLedger(
	storage: LedgerStorage,
	caseKey: string,
	ledger: NotificationLedger,
): void {
	const key = notificationLedgerKey(caseKey)
	try {
		const raw = storage.getItem(key)
		if (raw) {
			const previous = JSON.parse(raw) as Partial<NotificationLedger>
			if (
				previous?.attemptId &&
				previous.attemptId !== ledger.attemptId &&
				Array.isArray(previous.records)
			)
				storage.setItem(`${key}:archive:${previous.attemptId}`, raw)
		}
		storage.setItem(key, JSON.stringify(ledger))
	} catch {
		// The in-memory list still works for this session.
	}
}

function timeOf(record: NotificationRecord): string {
	return record.occurredAt ?? record.recordedAt
}

export function sortNotificationRecords(
	records: readonly NotificationRecord[],
): NotificationRecord[] {
	return [...records].sort(
		(left, right) =>
			left.order - right.order ||
			timeOf(left).localeCompare(timeOf(right)) ||
			left.id.localeCompare(right.id),
	)
}

/**
 * Merge the current facts into the stored history. Facts never overwrite the
 * identity, first-observation time or seen marker of an existing record; an
 * attended pending notice does not reopen by receiving the same state again.
 */
export function mergeNotificationFacts(
	previous: readonly NotificationRecord[],
	facts: readonly NotificationFact[],
	options: {
		readonly now: string
		readonly seedAllSeen: boolean
		/** Version-scoped families whose current fact is absent are superseded. */
		readonly resolvePrefixes?: readonly string[]
		/** Situational notices that disappear once their transient state ends. */
		readonly resolveIds?: readonly string[]
	},
): {
	readonly records: readonly NotificationRecord[]
	readonly changed: boolean
} {
	const byId = new Map<string, NotificationRecord>()
	for (const record of previous) {
		if (!byId.has(record.id)) byId.set(record.id, record)
	}
	for (const fact of facts) {
		const existing = byId.get(fact.id)
		if (!existing) {
			byId.set(fact.id, {
				...fact,
				status: fact.pending ? 'pending' : 'attended',
				recordedAt: options.now,
				seenAt: options.seedAllSeen ? options.now : null,
				attendedAt: fact.pending ? null : options.now,
			})
			continue
		}
		const status: NotificationStatus =
			existing.status === 'attended'
				? 'attended'
				: fact.pending
					? 'pending'
					: 'attended'
		byId.set(fact.id, {
			...existing,
			order: fact.order,
			tone: fact.tone,
			title: fact.title,
			text: fact.text,
			pending: fact.pending,
			occurredAt: existing.occurredAt ?? fact.occurredAt,
			revision: fact.revision ?? existing.revision,
			status,
			attendedAt:
				status === 'attended' ? (existing.attendedAt ?? options.now) : null,
		})
	}
	const current = new Set(facts.map((fact) => fact.id))
	for (const [id, record] of byId) {
		if (current.has(id) || record.status !== 'pending') continue
		const superseded =
			options.resolveIds?.includes(id) === true ||
			options.resolvePrefixes?.some((prefix) => id.startsWith(prefix)) === true
		if (!superseded) continue
		byId.set(id, {
			...record,
			pending: false,
			status: 'attended',
			attendedAt: record.attendedAt ?? options.now,
		})
	}
	const records = sortNotificationRecords([...byId.values()])
	const changed =
		JSON.stringify(records) !==
		JSON.stringify(sortNotificationRecords(previous))
	return { records, changed }
}

export function markNotificationsSeen(
	records: readonly NotificationRecord[],
	now: string,
): {
	readonly records: readonly NotificationRecord[]
	readonly changed: boolean
} {
	let changed = false
	const next = records.map((record) => {
		if (record.seenAt) return record
		changed = true
		return { ...record, seenAt: now }
	})
	return { records: changed ? next : records, changed }
}
