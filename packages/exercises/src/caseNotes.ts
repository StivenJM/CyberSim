import type { ActivityResourceRef } from '@cybersim/scenario-contract'
import { isCaseObject } from '@cybersim/scenario-contract'

/**
 * Shared note-based deliverables for investigated cases.
 *
 * A case freezes a copy of the exact note revision the student selected. The
 * copy is evidence for recovery and human review; it never grants approval by
 * itself.
 */

export type CaseDeliverableKind =
	| 'diagnosis'
	| 'decision'
	| 'interpretation'
	| 'report'

export interface CaseNoteRevisionCopy {
	readonly noteId: string
	readonly revision: number
	readonly noteType: 'observation' | 'action'
	readonly text: string
	readonly resourceRefs: readonly ActivityResourceRef[]
}

export interface CaseDeliverableSelection {
	readonly principal: CaseNoteRevisionCopy
	readonly supporting: readonly CaseNoteRevisionCopy[]
}

export interface CaseDiagnosisSelection {
	readonly notes: readonly CaseNoteRevisionCopy[]
	readonly additionalText: string
	readonly omitNotes: boolean
}

export type CaseNoteSelection =
	| CaseDeliverableSelection
	| CaseDiagnosisSelection

export type CaseDeliverables = Readonly<{
	diagnosis: CaseNoteSelection | null
	decision: CaseNoteSelection | null
	interpretation: CaseDeliverableSelection | null
	report: CaseDeliverableSelection | null
}>

export function emptyCaseDeliverables(): CaseDeliverables {
	return {
		diagnosis: null,
		decision: null,
		interpretation: null,
		report: null,
	}
}

export function caseSelectionText(selection: CaseNoteSelection | null): string {
	if (!selection) return ''
	const notesText = caseSelectionNotes(selection)
		.map((copy) => copy.text.trim())
		.filter(Boolean)
		.join('\n\n')
		.trim()
	return [
		notesText,
		'notes' in selection ? selection.additionalText.trim() : '',
	]
		.filter(Boolean)
		.join('\n\n')
}

export function caseSelectionNotes(
	selection: CaseNoteSelection | null,
): readonly CaseNoteRevisionCopy[] {
	if (!selection) return []
	return 'notes' in selection
		? selection.notes
		: [selection.principal, ...selection.supporting]
}

export function caseDiagnosisSelectionReady(
	selection: CaseNoteSelection | null,
): boolean {
	if (!selection) return false
	return 'notes' in selection
		? selection.omitNotes
			? selection.notes.length === 0
			: selection.notes.length > 0
		: true
}

export function caseDiagnosisWithoutNotes(
	selection: CaseNoteSelection | null,
): boolean {
	return Boolean(
		selection &&
			'notes' in selection &&
			selection.omitNotes &&
			selection.notes.length === 0,
	)
}

function assert(condition: unknown, message: string): asserts condition {
	if (!condition) throw new Error(message)
}

export function assertCaseDeliverableCopy(
	value: unknown,
	label: string,
): asserts value is CaseNoteRevisionCopy {
	assert(isCaseObject(value), `${label}: selección inválida.`)
	assert(
		typeof value.noteId === 'string' &&
			value.noteId.length <= 64 &&
			Number.isSafeInteger(value.revision) &&
			Number(value.revision) >= 1 &&
			(value.noteType === 'observation' || value.noteType === 'action') &&
			typeof value.text === 'string' &&
			value.text.length <= 10_000 &&
			Array.isArray(value.resourceRefs) &&
			value.resourceRefs.length <= 30,
		`${label}: copia de nota inválida.`,
	)
	for (const ref of value.resourceRefs) {
		assert(
			isCaseObject(ref) &&
				typeof ref.resourceId === 'string' &&
				typeof ref.resourceKind === 'string' &&
				typeof ref.scenarioRevisionId === 'string' &&
				typeof ref.label === 'string',
			`${label}: referencia de nota inválida.`,
		)
	}
}

export function assertCaseDeliverableSelection(
	value: unknown,
	label: string,
	notesType?: 'observation' | 'action',
): void {
	assert(isCaseObject(value), `${label}: preparación inválida.`)
	if (notesType && 'notes' in value) {
		assert(
			Array.isArray(value.notes) &&
				value.notes.length <= 11 &&
				typeof value.additionalText === 'string' &&
				value.additionalText.length <= 5000 &&
				typeof value.omitNotes === 'boolean' &&
				(!value.omitNotes || value.notes.length === 0),
			`${label}: selección de notas inválida.`,
		)
		for (const [index, copy] of value.notes.entries()) {
			assertCaseDeliverableCopy(copy, `${label}.notes[${index}]`)
			assert(
				copy.noteType === notesType,
				`${label}: selecciona notas de ${notesType === 'action' ? 'Acciones' : 'Observaciones'}.`,
			)
		}
		assert(
			new Set(value.notes.map((copy) => copy.noteId)).size ===
				value.notes.length,
			`${label}: hay notas repetidas.`,
		)
		return
	}
	assertCaseDeliverableCopy(value.principal, `${label}.principal`)
	assert(
		Array.isArray(value.supporting) && value.supporting.length <= 10,
		`${label}: demasiadas notas de apoyo.`,
	)
	for (const [index, copy] of value.supporting.entries()) {
		assertCaseDeliverableCopy(copy, `${label}.supporting[${index}]`)
	}
}

export function assertCaseDeliverables(value: unknown, label: string): void {
	assert(isCaseObject(value), `${label}: entregables inválidos.`)
	for (const kind of [
		'diagnosis',
		'decision',
		'interpretation',
		'report',
	] as const) {
		const selection = value[kind]
		if (selection !== null)
			assertCaseDeliverableSelection(
				selection,
				`${label}.${kind}`,
				kind === 'diagnosis'
					? 'observation'
					: kind === 'decision'
						? 'action'
						: undefined,
			)
	}
}
