import { TA_CASE_VERSIONS } from '@cybersim/exercises'
import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react'

import { useEscenario } from '../../../common/contexts/EscenarioContext'
import { useOptionalActivityRegistry } from '../../activity-registry/ActivityRegistryProvider'
import { scenarioRevisionId } from '../../activity-registry/core/resources'
import { CaseSubmissionClient } from '../../andinapay/state/CaseSubmissionClient'
import { talentoAndinoStore } from '../state/caseProgress'

const VERSIONS = {
	task: TA_CASE_VERSIONS.task,
	form: TA_CASE_VERSIONS.form,
	fixtures: TA_CASE_VERSIONS.fixtures,
	engine: TA_CASE_VERSIONS.engine,
	verifier: TA_CASE_VERSIONS.verifier,
	rubric: TA_CASE_VERSIONS.rubric,
	aids: TA_CASE_VERSIONS.aids,
	flow: TA_CASE_VERSIONS.flow,
} as const

function CaseConnection() {
	const registry = useOptionalActivityRegistry()
	const { escenario } = useEscenario()
	const store = talentoAndinoStore(
		escenario ? scenarioRevisionId(escenario) : 'unknown',
	)
	const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot)
	const activityId = registry?.attemptId
	const modality = registry?.modality
	const requireSignIn = registry?.requireSignIn
	const bound = useRef<string | null>(null)
	const client = useMemo(() => {
		if (!activityId || !modality) return null
		const initialToken = localStorage.getItem('authToken')
		return new CaseSubmissionClient({
			activityAttemptId: activityId,
			modality,
			storage: localStorage,
			onAuthenticationRequired: requireSignIn,
			token: () =>
				localStorage.getItem('authToken') === initialToken
					? initialToken
					: null,
			caseId: 'cwe-434-talentoandino',
			versions: VERSIONS,
			ledgerStoragePrefix: 'cybersim:talentoandino',
		})
	}, [activityId, modality, requireSignIn])

	useEffect(() => {
		store.setWritable(registry?.canWrite ?? false)
	}, [store, registry?.canWrite])

	useEffect(() => {
		if (!client || !activityId || bound.current === activityId) return
		bound.current = activityId
		void store.connect(client, activityId)
	}, [client, store, activityId])

	useEffect(() => {
		if (!client || !registry?.canWrite) return
		const retry = () => {
			void store.synchronize().catch(() => undefined)
		}
		const interval = window.setInterval(retry, 15_000)
		window.addEventListener('online', retry)
		return () => {
			window.clearInterval(interval)
			window.removeEventListener('online', retry)
		}
	}, [client, registry?.canWrite, store])

	useEffect(() => {
		if (
			!client ||
			!registry?.canWrite ||
			snapshot.persistence?.status !== 'pending'
		)
			return
		const timer = window.setTimeout(() => {
			void store.synchronize().catch(() => undefined)
		}, 1800)
		return () => window.clearTimeout(timer)
	}, [
		client,
		registry?.canWrite,
		store,
		snapshot.revision,
		snapshot.persistence?.status,
	])

	useEffect(() => {
		if (
			registry?.delivery &&
			snapshot.persistence?.receipts.some(
				(receipt) => receipt.checkpoint === 'report',
			)
		)
			store.confirmFinalReceipt(registry.delivery)
	}, [registry?.delivery, snapshot.persistence?.receipts, store])

	return null
}

export function TalentoAndinoPersistence() {
	const { escenario } = useEscenario()
	return escenario?.exercise?.caseId === 'cwe-434-talentoandino' ? (
		<CaseConnection />
	) : null
}
