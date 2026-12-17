import { computeScenarioContentHash } from './index.js'

export const CASE_CHECKPOINTS = [
	'draft',
	'diagnosis',
	'technical',
	'report',
] as const
export type CaseCheckpoint = (typeof CASE_CHECKPOINTS)[number]

export interface CaseEvidenceReceipt {
	readonly operationId: string
	readonly checkpoint: CaseCheckpoint
	readonly revision: number
	readonly contentHash: string
	readonly requestHash: string
	readonly storedAt: string
}

export interface CaseEvidenceSnapshot extends CaseEvidenceReceipt {
	readonly snapshot: Readonly<Record<string, unknown>>
}

/** Full working copy and immutable checkpoints, persisted in the attempt JSON. */
export interface CaseEvidence {
	readonly schemaVersion: 1
	readonly revision: number
	readonly snapshot: Readonly<Record<string, unknown>>
	readonly contentHash: string
	readonly storedAt: string
	readonly checkpoints: readonly CaseEvidenceSnapshot[]
	readonly receipts: readonly CaseEvidenceReceipt[]
}

export function isCaseObject(value: unknown): value is Record<string, unknown> {
	return !!value && typeof value === 'object' && !Array.isArray(value)
}

export function validateCaseEvidence(value: unknown): readonly string[] {
	if (!isCaseObject(value)) return ['caseEvidence: expected object']
	const errors: string[] = []
	if (
		value.schemaVersion !== 1 ||
		!Number.isSafeInteger(value.revision) ||
		Number(value.revision) < 1
	)
		errors.push('caseEvidence: invalid version/revision')
	if (
		!isCaseObject(value.snapshot) ||
		value.contentHash !== computeScenarioContentHash(value.snapshot)
	)
		errors.push('caseEvidence: snapshot/hash mismatch')
	if (
		typeof value.storedAt !== 'string' ||
		!Number.isFinite(Date.parse(value.storedAt))
	)
		errors.push('caseEvidence: invalid server timestamp')
	if (!Array.isArray(value.receipts) || !Array.isArray(value.checkpoints))
		return [...errors, 'caseEvidence: expected receipt/checkpoint arrays']
	const ids = new Set<string>()
	for (const [index, receipt] of value.receipts.entries()) {
		if (
			!isCaseObject(receipt) ||
			typeof receipt.operationId !== 'string' ||
			!receipt.operationId ||
			ids.has(receipt.operationId) ||
			receipt.revision !== index + 1 ||
			!(CASE_CHECKPOINTS as readonly unknown[]).includes(receipt.checkpoint) ||
			!/^sha256:[a-f0-9]{64}$/.test(String(receipt.contentHash)) ||
			!/^sha256:[a-f0-9]{64}$/.test(String(receipt.requestHash)) ||
			typeof receipt.storedAt !== 'string' ||
			!Number.isFinite(Date.parse(receipt.storedAt))
		) {
			errors.push('caseEvidence: invalid or duplicate receipt')
		} else ids.add(receipt.operationId)
	}
	if (value.receipts.length !== value.revision)
		errors.push('caseEvidence: receipt sequence mismatch')
	let order = 0
	for (const checkpoint of value.checkpoints) {
		if (!isCaseObject(checkpoint)) {
			errors.push('caseEvidence: invalid checkpoint')
			continue
		}
		const currentOrder =
			['diagnosis', 'technical', 'report'].indexOf(
				String(checkpoint.checkpoint),
			) + 1
		// A case may close directly with a single final report after the
		// diagnosis (skipping the reversible technical preparation checkpoint),
		// or keep the legacy diagnosis -> technical -> report sequence.
		const validOrder =
			currentOrder > order &&
			order < 3 &&
			(currentOrder === 1
				? order === 0
				: currentOrder === 2
					? order === 1
					: order === 0 || order >= 1)
		if (
			!validOrder ||
			!ids.has(String(checkpoint.operationId)) ||
			!isCaseObject(checkpoint.snapshot) ||
			checkpoint.contentHash !== computeScenarioContentHash(checkpoint.snapshot)
		)
			errors.push('caseEvidence: invalid checkpoint order/hash')
		const receipt = value.receipts.find(
			(entry) =>
				isCaseObject(entry) && entry.operationId === checkpoint.operationId,
		)
		if (
			!isCaseObject(receipt) ||
			Object.entries(receipt).some(([key, entry]) => checkpoint[key] !== entry)
		)
			errors.push('caseEvidence: checkpoint/receipt mismatch')
		order = currentOrder
	}
	return errors
}
