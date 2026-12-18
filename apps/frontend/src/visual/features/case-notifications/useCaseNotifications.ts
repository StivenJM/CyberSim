import { useCallback, useEffect, useRef, useState } from 'react'

import { useEscenario } from '../../common/contexts'
import { useOptionalActivityRegistry } from '../activity-registry/ActivityRegistryProvider'
import { scenarioRevisionId } from '../activity-registry/core/resources'
import { useAndeanLogixCase } from '../andeanlogix/hooks/useAndeanLogixCase'
import { andeanLogixStorageKey } from '../andeanlogix/state/caseProgress'
import { useAndinaPayCase } from '../andinapay/hooks/useAndinaPayCase'
import { andinaPayStorageKey } from '../andinapay/state/caseProgress'
import { useBibliotecaVivaCase } from '../bibliotecaviva/hooks/useBibliotecaVivaCase'
import { bibliotecaVivaStorageKey } from '../bibliotecaviva/state/caseProgress'
import { useNubeAndinaCase } from '../nubeandina/hooks/useNubeAndinaCase'
import { nubeAndinaStorageKey } from '../nubeandina/state/caseProgress'
import { useTalentoAndinoCase } from '../talentoandino/hooks/useTalentoAndinoCase'
import { talentoAndinoStorageKey } from '../talentoandino/state/caseProgress'
import {
	ANDEANLOGIX_RESOLVED_IDS,
	ANDEANLOGIX_RESOLVED_PREFIXES,
	andeanLogixNotificationFacts,
} from './andeanLogixNotifications'
import {
	ANDINAPAY_RESOLVED_PREFIXES,
	andinaPayNotificationFacts,
} from './andinaPayNotifications'
import {
	BIBLIOTECAVIVA_MILESTONE_IDS,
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
import {
	NUBEANDINA_RESOLVED_IDS,
	NUBEANDINA_RESOLVED_PREFIXES,
	nubeAndinaNotificationFacts,
} from './nubeAndinaNotifications'
import { caseNotificationScope } from './scope'
import {
	TALENTOANDINO_RESOLVED_PREFIXES,
	talentoAndinoNotificationFacts,
} from './talentoAndinoNotifications'
import type { NotificationRecord } from './types'
import { visibleNotificationRecords } from './visibility'

const LEDGER_VERSION = 2 as const

export interface CaseNotifications {
	readonly records: readonly NotificationRecord[]
	readonly visibleRecords: readonly NotificationRecord[]
	readonly pendingCount: number
	readonly unseenCount: number
	readonly announcements: readonly NotificationRecord[]
	readonly markSeen: () => void
	readonly dismissAnnouncement: (id: string) => void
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
	const talentoAndino = useTalentoAndinoCase()
	const andeanLogix = useAndeanLogixCase()
	const nubeAndina = useNubeAndinaCase()
	const attemptId = registry?.attemptId ?? null
	const scope = caseNotificationScope(caseId)
	const caseKey =
		scope === 'andinapay'
			? andinaPayStorageKey()
			: scope === 'bibliotecaviva' && escenario
				? bibliotecaVivaStorageKey(scenarioRevisionId(escenario))
				: scope === 'talentoandino' && escenario
					? talentoAndinoStorageKey(scenarioRevisionId(escenario))
					: scope === 'andeanlogix' && escenario
						? andeanLogixStorageKey(scenarioRevisionId(escenario))
						: scope === 'nubeandina' && escenario
							? nubeAndinaStorageKey(scenarioRevisionId(escenario))
							: null

	// The case hooks return a new wrapper on every render; keep their latest
	// snapshots in a ref and depend only on the persisted slices below.
	const latest = useRef({
		andinaPay,
		bibliotecaViva,
		talentoAndino,
		andeanLogix,
		nubeAndina,
	})
	latest.current = {
		andinaPay,
		bibliotecaViva,
		talentoAndino,
		andeanLogix,
		nubeAndina,
	}
	const andinaPayState = andinaPay.state
	const andinaPayWork = andinaPay.work
	const andinaPayNoticeRead = andinaPay.noticeRead
	const andinaPayPersistence = andinaPay.persistence
	const bibliotecaVivaState = bibliotecaViva.state
	const bibliotecaVivaWork = bibliotecaViva.work
	const bibliotecaVivaPersistence = bibliotecaViva.persistence
	const talentoAndinoState = talentoAndino.state
	const talentoAndinoWork = talentoAndino.work
	const talentoAndinoPersistence = talentoAndino.persistence
	const talentoAndinoStorageError = talentoAndino.storageError
	const andeanLogixState = andeanLogix.state
	const andeanLogixWork = andeanLogix.work
	const andeanLogixPersistence = andeanLogix.persistence
	const nubeAndinaState = nubeAndina.state
	const nubeAndinaWork = nubeAndina.work
	const nubeAndinaPersistence = nubeAndina.persistence

	const explored = scope
		? hasExploredCaseResources(registry?.activity ?? [], scope)
		: false
	const hasNotes = (registry?.notes?.length ?? 0) > 0
	const [records, setRecords] = useState<readonly NotificationRecord[]>([])
	const [announcements, setAnnouncements] = useState<
		readonly NotificationRecord[]
	>([])
	const announcedIdsRef = useRef<Set<string>>(new Set())
	const announcementScopeRef = useRef<string | null>(null)
	const announcementScope = `${scope ?? ''}:${caseKey ?? ''}:${attemptId ?? ''}`

	useEffect(() => {
		if (announcementScopeRef.current === announcementScope) return
		announcementScopeRef.current = announcementScope
		announcedIdsRef.current = new Set()
		setAnnouncements([])
	}, [announcementScope])

	useEffect(() => {
		const storage = browserStorage()
		if (!scope || !attemptId || !caseKey || !storage) {
			setRecords([])
			return
		}
		const snapshot =
			scope === 'andinapay'
				? latest.current.andinaPay
				: scope === 'bibliotecaviva'
					? latest.current.bibliotecaViva
					: scope === 'talentoandino'
						? latest.current.talentoAndino
						: scope === 'andeanlogix'
							? latest.current.andeanLogix
							: latest.current.nubeAndina
		if (!isCaseSnapshotBoundToAttempt(snapshot, attemptId)) {
			setRecords([])
			return
		}
		const facts =
			scope === 'andinapay'
				? andinaPayNotificationFacts(latest.current.andinaPay, {
						attemptId,
						explored,
						hasNotes,
					})
				: scope === 'bibliotecaviva'
					? bibliotecaVivaNotificationFacts(latest.current.bibliotecaViva, {
							attemptId,
							explored,
						})
					: scope === 'talentoandino'
						? talentoAndinoNotificationFacts(latest.current.talentoAndino, {
								attemptId,
								explored,
							})
						: scope === 'andeanlogix'
							? andeanLogixNotificationFacts(latest.current.andeanLogix, {
									attemptId,
									explored,
								})
							: nubeAndinaNotificationFacts(latest.current.nubeAndina, {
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
					: scope === 'bibliotecaviva'
						? BIBLIOTECAVIVA_RESOLVED_PREFIXES
						: scope === 'talentoandino'
							? TALENTOANDINO_RESOLVED_PREFIXES
							: scope === 'andeanlogix'
								? ANDEANLOGIX_RESOLVED_PREFIXES
								: NUBEANDINA_RESOLVED_PREFIXES,
			resolveIds:
				scope === 'andinapay'
					? ['ap:confirmation-pending', 'ap:notice', 'ap:initial-explanation']
					: scope === 'bibliotecaviva'
						? [
								'bv:confirmation-pending',
								'bv:notice',
								'bv:initial-explanation',
								'bv:resources',
								'bv:diagnosis-received',
								'bv:intervention-requested',
								'bv:technical-received',
								'bv:report-requested',
								'bv:closure-pending',
								'bv:complete',
							]
						: scope === 'talentoandino'
							? [
									'ta:confirmation-pending',
									'ta:notice',
									'ta:initial-explanation',
									'ta:resources',
									'ta:exploration',
									'ta:diagnosis-received',
									'ta:intervention',
									'ta:intervention-registered',
									'ta:stale-evidence',
									'ta:delivery-request',
									'ta:incomplete-delivery',
									'ta:technical-received',
									'ta:report-requested',
									'ta:report-received',
									'ta:storage-error',
									'ta:session-conflict',
									'ta:saved-change',
								]
							: scope === 'andeanlogix'
								? [...ANDEANLOGIX_RESOLVED_IDS]
								: [...NUBEANDINA_RESOLVED_IDS],
		})
		if (!ledger || merged.changed) {
			writeNotificationLedger(storage, caseKey, {
				version: LEDGER_VERSION,
				attemptId,
				records: merged.records,
			})
		}
		const previousIds = new Set(
			(ledger?.records ?? []).map((record) => record.id),
		)
		// Evidence already present when an attempt is first observed belongs to
		// its history in «Mensajes»; only later events raise a floating notice.
		const historicalMilestones =
			ledger === null && scope === 'bibliotecaviva'
				? new Set<string>(BIBLIOTECAVIVA_MILESTONE_IDS)
				: null
		const newlyObserved = merged.records.filter(
			(record) =>
				!previousIds.has(record.id) &&
				!announcedIdsRef.current.has(record.id) &&
				historicalMilestones?.has(record.id) !== true,
		)
		if (newlyObserved.length > 0) {
			for (const record of newlyObserved) {
				announcedIdsRef.current.add(record.id)
			}
			setAnnouncements((current) => [
				...current,
				...newlyObserved.filter(
					(record) => !current.some((entry) => entry.id === record.id),
				),
			])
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
		hasNotes,
		andinaPayState,
		andinaPayWork,
		andinaPayNoticeRead,
		andinaPayPersistence,
		bibliotecaVivaState,
		bibliotecaVivaWork,
		bibliotecaVivaPersistence,
		talentoAndinoState,
		talentoAndinoWork,
		talentoAndinoPersistence,
		talentoAndinoStorageError,
		andeanLogixState,
		andeanLogixWork,
		andeanLogixPersistence,
		nubeAndinaState,
		nubeAndinaWork,
		nubeAndinaPersistence,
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

	const dismissAnnouncement = useCallback((id: string) => {
		setAnnouncements((current) => current.filter((record) => record.id !== id))
	}, [])

	const visibleRecords = visibleNotificationRecords(records)
	return {
		records,
		visibleRecords,
		pendingCount: visibleRecords.filter((record) => record.status === 'pending')
			.length,
		unseenCount: records.filter((record) => record.seenAt === null).length,
		announcements,
		markSeen,
		dismissAnnouncement,
	}
}
