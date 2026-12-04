import type {
	AndinaPayDeliverableKind,
	AndinaPayDeliverables,
	AndinaPayNoteRevisionCopy,
} from '@cybersim/exercises'
import type { ActivityNoteType } from '@cybersim/scenario-contract'
import { computeActivityHash } from '@cybersim/scenario-contract'

import { prisma } from '../../auth/infrastructure/db/prisma.js'
import { ServiceError } from '../../integrations/config.js'

const ALLOWED_TYPES: Readonly<
	Record<AndinaPayDeliverableKind, readonly ActivityNoteType[]>
> = {
	diagnosis: ['observation'],
	decision: ['action'],
	interpretation: ['observation', 'action'],
	report: ['observation', 'action'],
}

type RegistryAttempt = { id: string }

type RevisionRow = {
	id: string
	note_id: string
	revision: number
	text: string
	note_type: string
	resource_refs: unknown
}

function copiesOf(
	selection: AndinaPayDeliverables[AndinaPayDeliverableKind],
): readonly AndinaPayNoteRevisionCopy[] {
	if (!selection) return []
	return 'notes' in selection
		? selection.notes
		: [selection.principal, ...selection.supporting]
}

/**
 * Verifies that every note copy frozen in a deliverable belongs to the linked
 * registry attempt and corresponds to the exact stored revision. The client
 * sends a copy for recoverability; this check prevents substituting text or
 * attributing revisions the student never wrote.
 */
export async function validateDeliverableNoteSelections(
	ledgerAttemptId: string,
	deliverables: AndinaPayDeliverables,
): Promise<void> {
	const requested = new Map<string, AndinaPayNoteRevisionCopy>()
	for (const kind of [
		'diagnosis',
		'decision',
		'interpretation',
		'report',
	] as const) {
		for (const copy of copiesOf(deliverables[kind])) {
			if (!ALLOWED_TYPES[kind].includes(copy.noteType)) {
				throw new ServiceError(
					'DELIVERABLE_NOTE_TYPE_MISMATCH',
					422,
					`La nota ${copy.noteId} no corresponde al tipo del entregable ${kind}.`,
				)
			}
			requested.set(`${copy.noteId}:${copy.revision}`, copy)
		}
	}
	if (requested.size === 0) return

	const attempt = (await prisma.registro_intento.findFirst({
		where: { id_intento_ledger: ledgerAttemptId },
		select: { id: true },
	})) as RegistryAttempt | null
	if (!attempt) {
		throw new ServiceError(
			'DELIVERABLE_NOTES_NOT_LINKED',
			409,
			'Los entregables referencian notas que no pertenecen a este intento.',
		)
	}

	const noteIds = [
		...new Set([...requested.values()].map((copy) => copy.noteId)),
	]
	const revisions = (await prisma.registro_nota_revision.findMany({
		where: {
			attempt_id: attempt.id,
			note_id: { in: noteIds },
		},
		select: {
			id: true,
			note_id: true,
			revision: true,
			text: true,
			note_type: true,
			resource_refs: true,
		},
	})) as RevisionRow[]
	const byKey = new Map(
		revisions.map((row) => [`${row.note_id}:${row.revision}`, row]),
	)

	for (const [key, copy] of requested) {
		const row = byKey.get(key)
		if (!row) {
			throw new ServiceError(
				'DELIVERABLE_NOTE_REVISION_NOT_FOUND',
				409,
				'Una de las revisiones seleccionadas ya no existe. Vuelve a preparar la entrega.',
			)
		}
		if (
			row.text !== copy.text ||
			(row.note_type ?? 'observation') !== copy.noteType ||
			computeActivityHash((row.resource_refs as readonly unknown[]) ?? []) !==
				computeActivityHash(copy.resourceRefs)
		) {
			throw new ServiceError(
				'DELIVERABLE_NOTE_REVISION_MISMATCH',
				409,
				'El contenido de una nota seleccionada cambió. Revisa la presentación antes de confirmarla.',
			)
		}
	}
}
