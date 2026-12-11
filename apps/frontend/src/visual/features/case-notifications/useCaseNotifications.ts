import { useCallback, useEffect, useRef, useState } from 'react'

import { useEscenario } from '../../common/contexts'
import { useOptionalActivityRegistry } from '../activity-registry/ActivityRegistryProvider'
import { scenarioRevisionId } from '../activity-registry/core/resources'
import { useAndinaPayCase } from '../andinapay/hooks/useAndinaPayCase'
import { andinaPayStorageKey } from '../andinapay/state/caseProgress'
import { useBibliotecaVivaCase } from '../bibliotecaviva/hooks/useBibliotecaVivaCase'
import { bibliotecaVivaStorageKey } from '../bibliotecaviva/state/caseProgress'
import {
	ANDINAPAY_RESOLVED_PREFIXES,
	andinaPayNotificationFacts,
} from './andinaPayNotifications'
import {
	BIBLIOTECAVIVA_RESOLVED_PREFIXES,
	bibliotecaVivaNotificationFacts,
} from './bibliotecaVivaNotifications'
import { isCaseSnapshotBoundToAttempt } from './binding'
import { hasExploredCaseResources } from './exploration'
import {
	markNotificationsSeen,
	mergeNotificationFacts,
	readNotificationLedger,
	writeNotificationLedger,
} from './ledger'
import { caseNotificationScope } from './scope'
import type { NotificationRecord } from './types'
import { visibleNotificationRecords } from './visibility'

const LEDGER_VERSION = 2 as const

export interface CaseNotifications {
	readonly records: readonly NotificationRecord[]
	readonly visibleRecords: readonly NotificationRecord[]
	readonly pendingCount: number
	readonly unseenCount: number
	readonly markSeen: () => void
}

function browserStorage(): Pick<Storage, 'getItem' | 'setItem'> | null {
	return typeof window !== 'undefined' ? window.localStorage : null
}

/**
 * Present the case messages for the active investigated case.
 *
 * The list is derived from the persisted case evidence only while the case
 * snapshot belongs to the current activity attempt, and merged into a
 * per-attempt ledger. Rendering, remounting or reloading the same state never
 * creates a new record, and changing views does not lose the history.
 */
export function useCaseNotifications(
	caseId: string | null | undefined,
): CaseNotifications {
	const registry = useOptionalActivityRegistry()
	const { escenario } = useEscenario()
	const andinaPay = useAndinaPayCase()
	const bibliotecaViva = useBibliotecaVivaCase()
	const attemptId = registry?.attemptId ?? null
	const scope = caseNotificationScope(caseId)
	const caseKey =
		scope === 'andinapay'
			? andinaPayStorageKey()
			: scope === 'bibliotecaviva' && escenario
				? bibliotecaVivaStorageKey(scenarioRevisionId(escenario))
				: null

	// The case hooks return a new wrapper on every render; keep their latest
	// snapshots in a ref and depend only on the persisted slices below.
	const latest = useRef({ andinaPay, bibliotecaViva })
	latest.current = { andinaPay, bibliotecaViva }
	const andinaPayState = andinaPay.state
	const andinaPayWork = andinaPay.work
	const andinaPayNoticeRead = andinaPay.noticeRead
	const andinaPayPersistence = andinaPay.persistence
	const bibliotecaVivaState = bibliotecaViva.state
	const bibliotecaVivaWork = bibliotecaViva.work
	const bibliotecaVivaPersistence = bibliotecaViva.persistence

	const explored = scope
		? hasExploredCaseResources(registry?.activity ?? [], scope)
		: false
	const [records, setRecords] = useState<readonly NotificationRecord[]>([])

	useEffect(() => {
		const storage = browserStorage()
		if (!scope || !attemptId || !caseKey || !storage) {
			setRecords([])
			return
		}
		const snapshot =
			scope === 'andinapay'
				? latest.current.andinaPay
				: latest.current.bibliotecaViva
		if (!isCaseSnapshotBoundToAttempt(snapshot, attemptId)) {
			setRecords([])
			return
		}
		const facts =
			scope === 'andinapay'
				? andinaPayNotificationFacts(latest.current.andinaPay, {
						attemptId,
						explored,
					})
				: bibliotecaVivaNotificationFacts(latest.current.bibliotecaViva, {
						attemptId,
						explored,
					})
		const ledger = readNotificationLedger(storage, caseKey, attemptId)
		const merged = mergeNotificationFacts(ledger?.records ?? [], facts, {
			now: new Date().toISOString(),
			// Recognizing the existing evidence on the first observation is not a
			// new announcement; only later arrivals raise the unseen indicator.
			seedAllSeen: ledger === null,
			resolvePrefixes:
				scope === 'andinapay'
					? ANDINAPAY_RESOLVED_PREFIXES
					: BIBLIOTECAVIVA_RESOLVED_PREFIXES,
			resolveIds:
				scope === 'andinapay'
					? ['ap:confirmation-pending', 'ap:notice', 'ap:initial-explanation']
					: ['bv:confirmation-pending', 'bv:notice', 'bv:initial-explanation'],
		})
		if (!ledger || merged.changed) {
			writeNotificationLedger(storage, caseKey, {
				version: LEDGER_VERSION,
				attemptId,
				records: merged.records,
			})
		}
		setRecords((current) =>
			JSON.stringify(current) === JSON.stringify(merged.records)
				? current
				: merged.records,
		)
	}, [
		scope,
		attemptId,
		caseKey,
		explored,
		andinaPayState,
		andinaPayWork,
		andinaPayNoticeRead,
		andinaPayPersistence,
		bibliotecaVivaState,
		bibliotecaVivaWork,
		bibliotecaVivaPersistence,
	])

	const markSeen = useCallback(() => {
		const storage = browserStorage()
		if (!caseKey || !attemptId || !storage) return
		const next = markNotificationsSeen(records, new Date().toISOString())
		if (!next.changed) return
		writeNotificationLedger(storage, caseKey, {
			version: LEDGER_VERSION,
			attemptId,
			records: next.records,
		})
		setRecords(next.records)
	}, [attemptId, caseKey, records])

	const visibleRecords = visibleNotificationRecords(records)
	return {
		records,
		visibleRecords,
		pendingCount: visibleRecords.filter((record) => record.status === 'pending')
			.length,
		unseenCount: records.filter((record) => record.seenAt === null).length,
		markSeen,
	}
}
