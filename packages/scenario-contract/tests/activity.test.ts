import { describe, expect, it } from 'vitest'

import {
	ACTIVITY_INTERPRETATION_NOTES,
	ACTIVITY_LIMITS,
	ACTIVITY_SCHEMA_VERSION,
	computeActivityHash,
	validateActivityEvent,
	validateActivityEventBatch,
	validateActivityExportDocument,
	validateActivityResourceRef,
	validateNoteText,
} from '../src/activity.js'

const scenarioRevisionId = `sha256:${'a'.repeat(64)}`

const ref = {
	resourceId: 'mail/incident-1',
	resourceKind: 'mail' as const,
	scenarioRevisionId,
	label: 'Aviso de soporte',
}

function event(overrides: Record<string, unknown> = {}) {
	return {
		eventId: 'evt-1',
		sessionId: 'session-1',
		clientSequence: 0,
		type: 'material.shown',
		schemaVersion: ACTIVITY_SCHEMA_VERSION,
		resourceRefs: [ref],
		occurredAtClient: '2026-11-27T10:00:00.000Z',
		elapsedMonotonicMs: 1200,
		origin: 'client-observation',
		outcome: 'success',
		payload: { materialId: 'mail/incident-1', revision: 'v1' },
		...overrides,
	}
}

describe('activity contracts', () => {
	it('accepts a well formed event and rejects unknown payload fields', () => {
		expect(validateActivityEvent(event()).ok).toBe(true)
		const invalid = validateActivityEvent(
			event({ payload: { materialId: 'x', solution: 'hidden' } }),
		)
		expect(invalid.ok).toBe(false)
		expect(invalid.errors.join(' ')).toContain('payload.solution')
	})

	it('records interface navigation and semantic control activation', () => {
		expect(
			validateActivityEvent(
				event({
					type: 'interface.screen.entered',
					resourceRefs: [],
					payload: { route: '/escenarios/andinapay' },
				}),
			).ok,
		).toBe(true)
		expect(
			validateActivityEvent(
				event({
					type: 'interface.zone.entered',
					payload: { zoneId: 3, detail: 'Sala de servidores' },
				}),
			).ok,
		).toBe(true)
		expect(
			validateActivityEvent(
				event({
					type: 'interface.desktop.entered',
					payload: { deviceId: 7, detail: 'PC analista' },
				}),
			).ok,
		).toBe(true)
		expect(
			validateActivityEvent(
				event({
					type: 'interface.control.activated',
					payload: { controlId: 'desktop:deploy', label: 'Desplegar' },
				}),
			).ok,
		).toBe(true)
		expect(
			validateActivityEvent(
				event({ type: 'interface.screen.entered', payload: {} }),
			).ok,
		).toBe(false)
		expect(
			validateActivityEvent(
				event({
					type: 'interface.control.activated',
					payload: { controlId: 'x', label: 'y', answer: 'secret' },
				}),
			).ok,
		).toBe(false)
	})

	it('rejects events with a non-UTC clock, bad sequences and oversized payloads', () => {
		expect(
			validateActivityEvent(
				event({ occurredAtClient: '2026-11-27T10:00:00-05:00' }),
			).ok,
		).toBe(false)
		expect(validateActivityEvent(event({ clientSequence: -1 })).ok).toBe(false)
		expect(
			validateActivityEvent(
				event({
					payload: { materialId: 'x'.repeat(5_000) },
				}),
			).ok,
		).toBe(false)
	})

	it('enforces the stable resource reference shape', () => {
		expect(validateActivityResourceRef(ref)).toEqual([])
		expect(
			validateActivityResourceRef({ ...ref, resourceKind: 'decorative' }),
		).toContain('resourceRef.resourceKind: unsupported kind')
		expect(
			validateActivityResourceRef({
				...ref,
				locator: { startLine: 5, endLine: 2 },
			}),
		).toContain('resourceRef.locator: endLine precedes startLine')
	})

	it('enforces the batch limits by count', () => {
		const tooMany = Array.from(
			{ length: ACTIVITY_LIMITS.maxEventsPerBatch + 1 },
			(_, index) => event({ eventId: `evt-${index}`, clientSequence: index }),
		)
		expect(validateActivityEventBatch(tooMany).ok).toBe(false)
		expect(validateActivityEventBatch([event()]).ok).toBe(true)
		expect(validateActivityEventBatch([]).ok).toBe(false)
	})

	it('validates note length without a word minimum', () => {
		expect(validateNoteText('ok')).toEqual([])
		expect(
			validateNoteText('x'.repeat(ACTIVITY_LIMITS.maxNoteChars + 1))[0],
		).toContain('exceeds')
	})

	it('hashes stable content regardless of object key order', () => {
		expect(computeActivityHash({ a: 1, b: 2 })).toBe(
			computeActivityHash({ b: 2, a: 1 }),
		)
		expect(computeActivityHash({ a: 1 })).toMatch(/^sha256:[a-f0-9]{64}$/)
	})

	it('validates the export envelope and rejects secret-like keys', () => {
		const document = {
			export: {
				schemaVersion: 1,
				exportId: 'export-1',
				generatedAtServer: '2026-11-27T10:00:00.000Z',
				exportKind: 'in-progress',
				consistencyCutoff: {
					serverSequence: 10,
					noteRevision: 3,
					deliveredSnapshotVersion: null,
				},
				hash: `sha256:${'b'.repeat(64)}`,
				hashMethod: 'sha256-stable-json',
				limitations: ['parcial'],
			},
			context: {},
			coverage: {},
			resources: [],
			sessions: [],
			events: [],
			notes: [],
			diagnosis: [],
			technicalActions: [],
			delivery: null,
			lateSupplement: {},
			interpretation: [...ACTIVITY_INTERPRETATION_NOTES],
		}
		expect(validateActivityExportDocument(document).ok).toBe(true)
		expect(
			validateActivityExportDocument({
				...document,
				notes: [{ title: 'x', token: 'real-secret' }],
			}).ok,
		).toBe(false)
	})
})
