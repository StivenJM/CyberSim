import type { Escenario } from '../shared/types/EscenarioTypes'
import { ANDINAPAY_INCIDENT_NOTICE } from '../visual/features/andinapay/data/mailbox'
import { BV_NOTICE_BODY } from '../visual/features/bibliotecaviva/data/mailbox'
import type { ScenarioDefinition } from './defineScenario'
import { validateScenarioDefinition } from './validateScenario'

export function compileScenario(manifest: ScenarioDefinition): Escenario {
	const result = validateScenarioDefinition(manifest)
	if (!result.ok) {
		throw new Error(
			`Scenario "${manifest.slug}" cannot be compiled:\n- ${result.errors.join('\n- ')}`,
		)
	}
	return {
		...manifest,
		// Keep presentation copy out of the published scenario revision and its hash.
		eventos:
			manifest.exercise?.caseId === 'cwe-321-andinapay'
				? manifest.eventos.map((event) =>
						event.nombreEvento === 'Aviso recibido'
							? { ...event, descripcion: ANDINAPAY_INCIDENT_NOTICE }
							: event,
					)
				: manifest.exercise?.caseId === 'cwe-89-bibliotecaviva'
					? manifest.eventos.map((event) =>
							event.nombreEvento === 'Aviso recibido'
								? { ...event, descripcion: BV_NOTICE_BODY }
								: event,
						)
					: manifest.eventos,
		presupuestoInicial: manifest.presupuestoInicial ?? 0,
		redes: [],
	}
}
