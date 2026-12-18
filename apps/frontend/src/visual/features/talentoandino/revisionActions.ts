import type { Escenario } from '../../../shared/types/EscenarioTypes'
import type { ActivityRegistry } from '../activity-registry/ActivityRegistryProvider'
import { taRevisionRef } from './activity'
import type { TaCommand, TalentoAndinoSnapshot } from './state/caseProgress'

export interface TaRevisionStore {
	readonly run: (command: TaCommand) => Promise<unknown>
	readonly getSnapshot: () => TalentoAndinoSnapshot
}

export interface TaRevisionActionOptions {
	readonly store: TaRevisionStore
	readonly registry?: Pick<ActivityRegistry, 'record'> | null
	readonly escenario?: Escenario | null
}

export type TaServiceAction =
	| 'start_service'
	| 'stop_service'
	| 'restart_service'

function recordAppliedRevision(
	options: TaRevisionActionOptions,
	snapshot: TalentoAndinoSnapshot,
) {
	const revision = snapshot.state.appliedRevision
	if (!options.registry || !options.escenario) return
	const ref = taRevisionRef(options.escenario, revision.id, 'Cambios aplicados')
	void options.registry.record('revision.applied', [ref], {
		revisionId: revision.id,
		detail: 'Cambios aplicados',
	})
	void options.registry.record('change.applied', [ref], {
		changeId: revision.id,
		revision: revision.id,
	})
}

/** Shared save operation used by Visual Studio Code. */
export async function saveTalentoAndinoRevision(
	options: TaRevisionActionOptions,
): Promise<TalentoAndinoSnapshot> {
	await options.store.run({ kind: 'save_revision' })
	const latest = options.store.getSnapshot()
	const revision = latest.state.savedRevision
	if (revision && options.registry && options.escenario) {
		const ref = taRevisionRef(
			options.escenario,
			revision.id,
			'Cambios guardados',
		)
		void options.registry.record('revision.saved', [ref], {
			revisionId: revision.id,
			detail: 'Cambios guardados',
		})
	}
	return latest
}

/**
 * Legacy direct apply operation. The desktop flow loads saved changes from
 * Despliegue when the service starts or restarts.
 */
export async function applyTalentoAndinoRevision(
	options: TaRevisionActionOptions,
): Promise<TalentoAndinoSnapshot> {
	await options.store.run({ kind: 'apply_revision' })
	const latest = options.store.getSnapshot()
	recordAppliedRevision(options, latest)
	return latest
}

/**
 * Shared service control used by Despliegue. Starting or restarting loads the
 * saved revision while preserving any unsaved draft.
 */
export async function controlTalentoAndinoService(
	options: TaRevisionActionOptions,
	action: TaServiceAction,
): Promise<{
	readonly snapshot: TalentoAndinoSnapshot
	readonly appliedChanged: boolean
}> {
	const before = options.store.getSnapshot().state.appliedRevision
	await options.store.run({ kind: action })
	const latest = options.store.getSnapshot()
	const appliedChanged =
		latest.state.appliedRevision.id !== before.id ||
		latest.state.appliedRevision.appliedAt !== before.appliedAt
	if (appliedChanged) recordAppliedRevision(options, latest)
	return { snapshot: latest, appliedChanged }
}

export async function discardTalentoAndinoDraft(
	store: Pick<TaRevisionStore, 'run' | 'getSnapshot'>,
): Promise<TalentoAndinoSnapshot> {
	await store.run({ kind: 'discard_draft' })
	return store.getSnapshot()
}
