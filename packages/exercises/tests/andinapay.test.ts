import { describe, expect, it } from 'vitest'
import { ANDINAPAY_REPORTED_CARD_ROWS } from '../src/andinapay/card-export.js'
import { decryptEnvelope } from '../src/andinapay/crypto.js'
import {
	ANDINAPAY_ENVELOPES,
	ANDINAPAY_KEYS,
	ANDINAPAY_LEGACY_ENVELOPES,
	ANDINAPAY_LEGACY_PLAINTEXT,
	ANDINAPAY_PLAINTEXT,
	envelopeFor,
} from '../src/andinapay/fixtures.js'
import {
	ANDINAPAY_CASE_VERSIONS,
	ANDINAPAY_EVIDENCE,
	ANDINAPAY_REVIEW_CONDITIONS,
	type AndinaPayReview,
	type AndinaPayReviewConditionResult,
	type AndinaPayState,
	andinaPayConfigSignature,
	andinaPayEffectiveState,
	applyAndinaPay,
	createAndinaPayState,
	evaluateAndinaPayReview,
	isAndinaPayObservationCurrent,
	isAndinaPayReviewCurrent,
	readRecord,
	replayAndinaPayObservation,
	replayAndinaPayReview,
	runAndinaPayInstrument,
	verifyAndinaPay,
} from '../src/andinapay/model.js'
import {
	ANDINAPAY_ARTIFACTS,
	ANDINAPAY_CHECKOUT_FILES,
	ANDINAPAY_ENV_VARIABLES,
	ANDINAPAY_LEAKED_TOKEN,
	ANDINAPAY_PROPOSED_CHANGE,
	ANDINAPAY_REVISIONS,
	diffRevisionsRows,
	searchRevision,
} from '../src/andinapay/repository.js'
import {
	emptyAndinaPayDeliverables,
	emptyAndinaPayWork,
	parseAndinaPaySnapshot,
	prepareAndinaPaySnapshot,
	selectionText,
} from '../src/andinapay/submission.js'
import { assertCaseDeliverables } from '../src/caseNotes.js'

async function recovered(): Promise<AndinaPayState> {
	let state = createAndinaPayState()
	state = unwrap(
		await applyAndinaPay(state, {
			kind: 'submit_diagnosis',
			text: 'La clave de una versión anterior cifró R01 y R02.',
		}),
	)
	state = unwrap(
		await applyAndinaPay(state, { kind: 'stage_key', keyId: 'recovery-v2' }),
	)
	state = unwrap(
		await applyAndinaPay(state, {
			kind: 'set_key_source',
			source: 'restricted-key-service',
		}),
	)
	state = unwrap(
		await applyAndinaPay(state, {
			kind: 'rekey_records',
			records: ['R01', 'R02'],
		}),
	)
	state = unwrap(await applyAndinaPay(state, { kind: 'commit_recovery' }))
	return state
}

function unwrap(
	result: Awaited<ReturnType<typeof applyAndinaPay>>,
): AndinaPayState {
	if (!result.ok) throw new Error(`${result.code}: ${result.detail}`)
	return result.state
}

const ROTATED_TOKEN = 'andinapay-demo-only-k2-8f21c4a2'

function withToken(state: AndinaPayState, token: string): AndinaPayState {
	return {
		...state,
		environment: {
			...state.environment,
			SETTLEMENT_ARCHIVE_TOKEN: token,
		},
	}
}

async function rotated(): Promise<AndinaPayState> {
	let state = createAndinaPayState()
	state = unwrap(
		await applyAndinaPay(state, {
			kind: 'submit_diagnosis',
			text: 'El token de archivo se filtró y la API lo sigue usando.',
		}),
	)
	state = unwrap(
		await applyAndinaPay(state, {
			kind: 'save_environment',
			environment: withToken(state, ROTATED_TOKEN).environment,
		}),
	)
	state = unwrap(await applyAndinaPay(state, { kind: 'restart_service' }))
	return state
}

describe('andinaPay fixtures', () => {
	it('preserves old fixture bytes for replay and uses new nonces for the corrected dataset', async () => {
		for (const envelope of ANDINAPAY_LEGACY_ENVELOPES) {
			expect(
				await decryptEnvelope(envelope, ANDINAPAY_KEYS[envelope.keyId]),
			).toEqual({
				ok: true,
				plaintext: ANDINAPAY_LEGACY_PLAINTEXT[envelope.recordId],
			})
		}
		const pairs = [...ANDINAPAY_LEGACY_ENVELOPES, ...ANDINAPAY_ENVELOPES].map(
			(entry) => `${entry.keyId}:${entry.ivHex}`,
		)
		expect(new Set(pairs).size).toBe(pairs.length)
	})

	it('replays a prior instrument with its original dataset without marking it current', async () => {
		const state = unwrap(
			await applyAndinaPay(createAndinaPayState(), {
				kind: 'run_check',
				instrumentId: 'read_record',
				input: { target: 'R01' },
			}),
		)
		const prior = {
			...state.observations[0],
			instrumentVersion: 'andinapay-instruments-1',
			summary: 'La aplicación devolvió el registro R01.',
		}
		expect(await replayAndinaPayObservation(prior)).toEqual({
			outcome: 'completed',
			result: 'read_ok',
			summary: prior.summary,
		})
		expect(isAndinaPayObservationCurrent(prior, state)).toBe(false)
		expect(
			await runAndinaPayInstrument(state, {
				instrumentId: 'read_record',
				input: { target: 'R01' },
			}),
		).toMatchObject({
			result: 'read_ok',
			summary: expect.stringContaining(
				ANDINAPAY_REPORTED_CARD_ROWS[0].cardNumber,
			),
		})
	})

	it('uses the same customer ids and card numbers as the incident mail', () => {
		for (const [index, record] of ['R01', 'R02', 'R03'].entries()) {
			const row = ANDINAPAY_REPORTED_CARD_ROWS[index]
			expect(
				JSON.parse(ANDINAPAY_PLAINTEXT[record as 'R01' | 'R02' | 'R03']),
			).toEqual({
				id: row.id,
				nombre_cliente: row.customerName,
				num_tarjeta: row.cardNumber,
				fecha_vencimiento: row.expiry,
			})
		}
	})

	it('decrypts the seven published envelopes with ciphertext||tag', async () => {
		expect(ANDINAPAY_ENVELOPES).toHaveLength(7)
		for (const envelope of ANDINAPAY_ENVELOPES) {
			const decision = await decryptEnvelope(
				envelope,
				ANDINAPAY_KEYS[envelope.keyId],
			)
			expect(decision).toEqual({
				ok: true,
				plaintext: ANDINAPAY_PLAINTEXT[envelope.recordId],
			})
		}
	})

	it('rejects a wrong key without returning partial plaintext', async () => {
		const envelope = envelopeFor('R01', 'legacy-demo', 1)
		if (!envelope) throw new Error('missing fixture')
		const decision = await decryptEnvelope(
			envelope,
			ANDINAPAY_KEYS['recovery-v2'],
		)
		expect(decision).toEqual({
			ok: false,
			code: 'AUTHENTICATION_FAILED',
			detail: 'AUTHENTICATION_FAILED',
		})
	})

	it('rejects an altered tag and a malformed envelope', async () => {
		const envelope = envelopeFor('R01', 'legacy-demo', 1)
		if (!envelope) throw new Error('missing fixture')
		const flipped = {
			...envelope,
			tagHex: `00${envelope.tagHex.slice(2)}`,
		}
		expect(
			(await decryptEnvelope(flipped, ANDINAPAY_KEYS['legacy-demo'])).ok,
		).toBe(false)
		expect(
			await decryptEnvelope(
				{ ...envelope, ivHex: 'x' },
				ANDINAPAY_KEYS['legacy-demo'],
			),
		).toMatchObject({ ok: false, code: 'INVALID_ENVELOPE' })
	})
})

const LEAKED_TOKEN = 'andinapay-demo-only-k1-7d13b59f'

describe('andinaPay repository fixtures', () => {
	it('keeps the bootstrap tree in AP-H2 and the fix in HEAD', () => {
		const [base, bootstrap, fix] = ANDINAPAY_REVISIONS
		expect(base.files).toEqual([])
		expect(bootstrap.files).toHaveLength(29)
		expect(fix.files).toHaveLength(29)
		for (const revision of [bootstrap, fix]) {
			const paths = revision.files.map((file) => file.path)
			expect(paths).toEqual(
				expect.arrayContaining([
					'app/config.py',
					'app/main.py',
					'app/api/routes/payments.py',
					'app/services/payment_service.py',
					'app/data/settlement_archive.json',
					'docs/service-notes.md',
				]),
			)
			expect(paths.some((path) => /\.venv|__pycache__/.test(path))).toBe(false)
			expect(paths).not.toContain('.env')
			expect(paths).toContain('.env.example')
		}
		expect(ANDINAPAY_CHECKOUT_FILES.map((file) => file.path)).toEqual(['.env'])
	})

	it('moves the hardcoded token from history to a lazy credential', () => {
		expect(searchRevision('AP-H2', LEAKED_TOKEN).length).toBeGreaterThan(0)
		expect(searchRevision('AP-H3', LEAKED_TOKEN)).toEqual([])
		expect(
			searchRevision('AP-H3', 'get_settlement_archive_token').length,
		).toBeGreaterThan(0)
	})

	it('diffs only app/config.py between the bootstrap and HEAD', () => {
		const changes = diffRevisionsRows('AP-H2', 'AP-H3')
		expect(changes.map((change) => change.path)).toEqual(['app/config.py'])
		const rows = changes[0].rows
		expect(
			rows
				.filter((row) => row.kind === 'removed')
				.map((row) => row.text)
				.join('\n'),
		).toContain(LEAKED_TOKEN)
		expect(
			rows
				.filter((row) => row.kind === 'added')
				.map((row) => row.text)
				.join('\n'),
		).toContain('get_settlement_archive_token')
	})

	it('keeps the A0 artifacts and the candidate change available', () => {
		const paths = ANDINAPAY_ARTIFACTS.map((artifact) => artifact.path)
		expect(paths).toEqual(
			expect.arrayContaining([
				'keys/inventory.csv',
				'data/exportacion_bd_tarjetas.json',
				'logs/application.log',
				'recovery/policy.txt',
			]),
		)
		expect(ANDINAPAY_REVISIONS.map((revision) => revision.id)).toEqual([
			'AP-H1',
			'AP-H2',
			'AP-H3',
		])
		expect(ANDINAPAY_PROPOSED_CHANGE.lines.join('\n')).toContain(LEAKED_TOKEN)
	})

	it('exposes the environment variables shown in the desktop app', () => {
		expect(ANDINAPAY_ENV_VARIABLES).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ name: 'APP_NAME', value: 'andinapay' }),
				expect.objectContaining({
					name: 'SETTLEMENT_ARCHIVE_TOKEN',
					value: 'andinapay-demo-only-k1-7d13b59f',
				}),
			]),
		)
		expect(
			ANDINAPAY_ENV_VARIABLES.some((entry) => entry.name.startsWith('#')),
		).toBe(false)
	})

	it('lets the student cite repository artifacts and every envelope', () => {
		expect(ANDINAPAY_EVIDENCE).toEqual(
			expect.arrayContaining([
				'AP-H1',
				'AP-H2',
				'AP-H3',
				'logs/application.log',
				'keys/inventory.csv',
				'data/partial-v1.json',
				'R01/K1/v1',
				'R02/K1/v1',
				'R03/KI/v1',
				'R04/K1/v1',
				'R01/K2/v2',
				'R02/K2/v2',
				'R04/K2/v2',
			]),
		)
	})
})

describe('andinaPay exercise', () => {
	it('starts with the legitimate function working and the protection failing', async () => {
		const report = await verifyAndinaPay(createAndinaPayState())

		expect(report.B).toBe(true)
		expect(report.Q).toBe(false)
		expect(report.C.C1).toBe(true)
		expect(report.C.C2).toBe(true)
		expect(report.C.C3).toBe(true)
		expect(report.C.C4).toBe(false)
	})

	it('reaches B and Q by rotating the token and restarting the service without claiming historical recovery', async () => {
		const state = await rotated()
		const report = await verifyAndinaPay(state)

		expect(report.B).toBe(true)
		expect(report.Q).toBe(true)
		// Changing the token is the student's visible intervention; it must not
		// credit prevention policy, key retirement or record rekeying.
		expect(report.C.C4).toBe(false)
		expect(state.index.R01).toEqual({ keyId: 'legacy-demo', version: 1 })
		expect(state.index.R02).toEqual({ keyId: 'legacy-demo', version: 1 })
		expect(state.writerKey).toBe('legacy-demo')
		expect(state.keySource).toBeNull()
		expect(state.retiredKeys).toEqual([])
		expect(state.prevention).toEqual({
			scope: 'head-only',
			exceptionPolicy: 'silent-bypass',
		})
		expect(report.C.C1).toBe(true)
		expect(report.operationalExposure).toBe(false)
		expect(report.historicalExposure).toBe(true)
		expect(report.residualExposure).toBe(true)
	})

	it('keeps the leaked credential in operation until the restart applies it', async () => {
		let state = unwrap(
			await applyAndinaPay(createAndinaPayState(), {
				kind: 'submit_diagnosis',
				text: 'El token de archivo se filtró.',
			}),
		)
		state = unwrap(
			await applyAndinaPay(state, {
				kind: 'save_environment',
				environment: withToken(state, ROTATED_TOKEN).environment,
			}),
		)

		expect(state.environment.SETTLEMENT_ARCHIVE_TOKEN).toBe(ROTATED_TOKEN)
		expect(state.serviceToken).toBe(ANDINAPAY_LEAKED_TOKEN)
		expect((await verifyAndinaPay(state)).Q).toBe(false)
		expect((await verifyAndinaPay(state)).operationalExposure).toBe(true)

		state = unwrap(await applyAndinaPay(state, { kind: 'restart_service' }))
		expect(state.serviceToken).toBe(ROTATED_TOKEN)
		expect(state.index.R01).toEqual({ keyId: 'legacy-demo', version: 1 })
		expect(state.index.R02).toEqual({ keyId: 'legacy-demo', version: 1 })
		expect(state.retiredKeys).not.toContain('legacy-demo')
		expect((await verifyAndinaPay(state)).Q).toBe(true)
		expect((await verifyAndinaPay(state)).operationalExposure).toBe(false)
	})

	it('does not rotate while the leaked token stays configured', async () => {
		let state = unwrap(
			await applyAndinaPay(createAndinaPayState(), {
				kind: 'submit_diagnosis',
				text: 'El token de archivo se filtró.',
			}),
		)
		state = unwrap(
			await applyAndinaPay(state, {
				kind: 'save_environment',
				environment: withToken(state, ANDINAPAY_LEAKED_TOKEN).environment,
			}),
		)
		state = unwrap(await applyAndinaPay(state, { kind: 'restart_service' }))

		expect(state.writerKey).toBe('legacy-demo')
		expect(state.index.R01).toEqual({ keyId: 'legacy-demo', version: 1 })
		expect((await verifyAndinaPay(state)).Q).toBe(false)
	})

	it('refuses to start the service without a token', async () => {
		const state = withToken(createAndinaPayState(), '')
		const stopped = unwrap(
			await applyAndinaPay(state, { kind: 'stop_service' }),
		)
		const outcome = await applyAndinaPay(stopped, { kind: 'start_service' })

		expect(outcome).toMatchObject({ ok: false, code: 'TOKEN_REQUIRED' })
		const stoppedReport = await verifyAndinaPay(stopped)
		expect(stoppedReport.B).toBe(false)
		expect(
			stoppedReport.checks.find((check) => check.id === 'B1')?.passed,
		).toBe(false)
		expect(
			stoppedReport.checks.find((check) => check.id === 'B2')?.passed,
		).toBe(false)
	})

	it('rejects environment values that the case does not declare', async () => {
		const state = createAndinaPayState()
		expect(
			await applyAndinaPay(state, {
				kind: 'save_environment',
				environment: { PATH: '/usr/bin' },
			}),
		).toMatchObject({ ok: false, code: 'CONFIGURATION_REJECTED' })
	})

	it('fails the legitimate function when K1 is retired before migrating', async () => {
		const state = unwrap(
			await applyAndinaPay(createAndinaPayState(), {
				kind: 'retire_key_early',
				keyId: 'legacy-demo',
			}),
		)
		const read = await readRecord(state, 'R01')
		expect(read).toEqual({ ok: false, code: 'KEY_RETIRED' })
		expect((await verifyAndinaPay(state)).B).toBe(false)
	})

	it('restores K1 only while the recovery is unpublished', async () => {
		const retired = unwrap(
			await applyAndinaPay(createAndinaPayState(), {
				kind: 'retire_key_early',
				keyId: 'legacy-demo',
			}),
		)
		const restored = unwrap(
			await applyAndinaPay(retired, {
				kind: 'restore_key_for_recovery',
				keyId: 'legacy-demo',
			}),
		)
		expect((await readRecord(restored, 'R01')).ok).toBe(true)

		const commit = await applyAndinaPay(await recovered(), {
			kind: 'restore_key_for_recovery',
			keyId: 'legacy-demo',
		})
		expect(commit).toMatchObject({
			ok: false,
			code: 'RECOVERY_ALREADY_COMMITTED',
		})
	})

	it('does not publish an incomplete recovery', async () => {
		const before = createAndinaPayState()
		const outcome = await applyAndinaPay(before, { kind: 'commit_recovery' })

		expect(outcome).toMatchObject({ ok: false, code: 'MIGRATION_INCOMPLETE' })
		expect(JSON.stringify(before)).toBe(JSON.stringify(createAndinaPayState()))
	})

	it('rejects an unknown key, an internal battery id as instrument and an empty diagnosis', async () => {
		const state = createAndinaPayState()
		expect(
			await applyAndinaPay(state, { kind: 'stage_key', keyId: 'invented' }),
		).toMatchObject({ ok: false, code: 'UNKNOWN_KEY' })
		expect(
			await applyAndinaPay(state, { kind: 'run_check', checkId: 'Z9' }),
		).toMatchObject({ ok: false, code: 'UNKNOWN_INSTRUMENT' })
		expect(
			await applyAndinaPay(state, { kind: 'run_check', checkId: 'B1' }),
		).toMatchObject({ ok: false, code: 'UNKNOWN_INSTRUMENT' })
		expect(
			await applyAndinaPay(state, { kind: 'submit_diagnosis', text: '   ' }),
		).toMatchObject({ ok: false, code: 'DIAGNOSIS_REQUIRED' })
	})

	it('prepares without freezing and freezes only the final combined delivery', async () => {
		const state = createAndinaPayState()
		expect(
			await applyAndinaPay(state, { kind: 'submit_report', text: 'Informe.' }),
		).toMatchObject({ ok: false, code: 'ARTIFACT_NOT_SUBMITTED' })

		const diagnosed = unwrap(
			await applyAndinaPay(state, {
				kind: 'submit_diagnosis',
				text: 'Diagnóstico provisional.',
			}),
		)
		const prepared = unwrap(
			await applyAndinaPay(diagnosed, { kind: 'submit_artifact' }),
		)
		expect(prepared.artifactSubmitted).toBe(false)
		expect(
			await applyAndinaPay(prepared, {
				kind: 'configure_prevention',
				scope: 'history-and-new-diff',
				exceptionPolicy: 'review-required',
			}),
		).toMatchObject({ ok: true })
		const delivered = unwrap(
			await applyAndinaPay(diagnosed, {
				kind: 'submit_delivery',
				text: 'Informe final con lo conseguido y lo pendiente.',
			}),
		)
		expect(delivered.artifactSubmitted).toBe(true)
		expect(delivered.reportSubmitted).toBe(true)
		expect(
			await applyAndinaPay(delivered, {
				kind: 'configure_prevention',
				scope: 'history-and-new-diff',
				exceptionPolicy: 'review-required',
			}),
		).toMatchObject({ ok: false, code: 'ARTIFACT_FROZEN' })
	})

	it('runs a neutral student instrument and records its own identity, input, result and effective version', async () => {
		const state = unwrap(
			await applyAndinaPay(createAndinaPayState(), {
				kind: 'run_check',
				instrumentId: 'read_record',
				input: { target: 'R01' },
				plan: {
					planId: 'plan-1',
					version: 1,
					question: '¿La aplicación lee el registro?',
					expectation: '',
					uncertainty: true,
				},
				observationId: 'obs-1',
				at: '2026-12-15T10:00:00.000Z',
			}),
		)
		expect(state.checks).toEqual([])
		expect(state.observations).toHaveLength(1)
		expect(state.observations[0]).toMatchObject({
			observationId: 'obs-1',
			instrumentId: 'read_record',
			input: { target: 'R01' },
			outcome: 'completed',
			result: 'read_ok',
			at: '2026-12-15T10:00:00.000Z',
			plan: {
				planId: 'plan-1',
				version: 1,
				uncertainty: true,
			},
		})
		expect(state.observations[0]?.effectiveVersion).toBeTruthy()
	})

	it('distinguishes an unavailable service from an instrument failure', async () => {
		let state = unwrap(
			await applyAndinaPay(createAndinaPayState(), {
				kind: 'stop_service',
			}),
		)
		state = unwrap(
			await applyAndinaPay(state, {
				kind: 'run_check',
				instrumentId: 'read_record',
				input: { target: 'R01' },
			}),
		)
		expect(state.observations[0]).toMatchObject({
			outcome: 'completed',
			result: 'service_unavailable',
		})
		const broken = {
			...createAndinaPayState(),
			index: {
				...createAndinaPayState().index,
				R01: { keyId: 'recovery-v2' as const, version: 1 },
			},
		}
		const failure = unwrap(
			await applyAndinaPay(broken, {
				kind: 'run_check',
				instrumentId: 'check_current_copy',
				input: { target: 'R01' },
			}),
		)
		expect(failure.observations[0]).toMatchObject({
			outcome: 'instrument_failure',
			result: 'fixture_unavailable',
		})
	})

	it('retains the plan snapshot used before a result even if the plan changes later', async () => {
		let state = unwrap(
			await applyAndinaPay(createAndinaPayState(), {
				kind: 'run_check',
				instrumentId: 'service_state',
				plan: {
					planId: 'plan-1',
					version: 1,
					question: '¿Qué estado tiene el servicio?',
					expectation: 'En ejecución.',
					uncertainty: false,
				},
			}),
		)
		state = unwrap(
			await applyAndinaPay(state, {
				kind: 'run_check',
				instrumentId: 'service_state',
				plan: {
					planId: 'plan-1',
					version: 2,
					question: '¿Cambió la credencial efectiva?',
					expectation: '',
					uncertainty: true,
				},
			}),
		)
		expect(state.observations[0]?.plan).toMatchObject({
			version: 1,
			question: '¿Qué estado tiene el servicio?',
		})
		expect(state.observations[1]?.plan).toMatchObject({
			version: 2,
			uncertainty: true,
		})
	})

	it('keeps observations historical when service state changes and edits no text into results', async () => {
		let state = unwrap(
			await applyAndinaPay(createAndinaPayState(), {
				kind: 'run_check',
				instrumentId: 'service_state',
			}),
		)
		const before = state.observations[0]?.effectiveVersion
		state = unwrap(await applyAndinaPay(state, { kind: 'stop_service' }))
		expect(state.observations).toHaveLength(1)
		expect(state.observations[0]?.effectiveVersion).toBe(before)
		expect(state.observations[0]?.effectiveVersion).not.toBe(
			andinaPayConfigSignature(state),
		)
	})

	it('keeps the running key until the service restarts', async () => {
		let state = await recovered()
		expect(state.writerKey).toBe('recovery-v2')
		expect(state.serviceKey).toBe('legacy-demo')
		expect(state.serviceStatus).toBe('running')
		state = unwrap(await applyAndinaPay(state, { kind: 'restart_service' }))
		expect(state.serviceKey).toBe('recovery-v2')
		expect(state.serviceStatus).toBe('running')
		state = unwrap(await applyAndinaPay(state, { kind: 'stop_service' }))
		expect(state.serviceStatus).toBe('stopped')
		state = unwrap(await applyAndinaPay(state, { kind: 'start_service' }))
		expect(state.serviceStatus).toBe('running')
		expect(state.serviceKey).toBe('recovery-v2')
	})

	it('freezes the selected note revision as the diagnosis copy', async () => {
		const principal = {
			noteId: 'note-1',
			revision: 3,
			noteType: 'observation' as const,
			text: 'La clave de una versión anterior cifró R01 y R02.',
			resourceRefs: [
				{
					resourceId: 'andinapay:file:app/config.py',
					resourceKind: 'file' as const,
					scenarioRevisionId: 'sha256:test',
					label: 'app/config.py',
				},
			],
		}
		const snapshot = {
			state: {
				...createAndinaPayState(),
				evidence: ['AP-H2'],
			},
			work: {
				...emptyAndinaPayWork(),
				diagnosisDraft: principal.text,
				deliverableDrafts: {
					...emptyAndinaPayDeliverables(),
					diagnosis: { principal, supporting: [] },
				},
			},
			noticeRead: true,
			revision: 0,
			storageError: null,
		}
		const prepared = await prepareAndinaPaySnapshot({
			snapshot,
			checkpoint: 'diagnosis',
			serverRevision: 1,
			storedAt: '2026-12-04T00:00:00.000Z',
		})
		expect(prepared.snapshot.state.sealedDiagnosis).toBe(principal.text)
		expect(prepared.snapshot.work.deliverables.diagnosis).toEqual({
			principal,
			supporting: [],
		})
		expect(selectionText(prepared.snapshot.work.deliverables.diagnosis)).toBe(
			principal.text,
		)
		await expect(
			prepareAndinaPaySnapshot({
				snapshot: {
					...snapshot,
					work: {
						...snapshot.work,
						diagnosisDraft: 'Otro texto distinto.',
					},
				},
				checkpoint: 'diagnosis',
				serverRevision: 1,
				storedAt: '2026-12-04T00:00:00.000Z',
			}),
		).rejects.toThrow('no coincide')
	})

	it('accepts action notes and an optional comment for the decision deliverable', () => {
		const actionCopy = {
			noteId: 'note-action',
			revision: 2,
			noteType: 'action' as const,
			text: 'Roté el token del archivo de liquidaciones y reinicié la API.',
			resourceRefs: [],
		}
		const snapshot = {
			state: createAndinaPayState(),
			work: {
				...emptyAndinaPayWork(),
				decision: actionCopy.text,
				deliverableDrafts: {
					...emptyAndinaPayDeliverables(),
					decision: {
						notes: [actionCopy],
						additionalText:
							'Reinicié el servicio para que tome el token nuevo.',
						omitNotes: false,
					},
				},
			},
			noticeRead: true,
			revision: 0,
			storageError: null,
		}
		const parsed = parseAndinaPaySnapshot(snapshot)

		expect(parsed.work.deliverableDrafts.decision).toMatchObject({
			notes: [actionCopy],
			additionalText: 'Reinicié el servicio para que tome el token nuevo.',
		})
		expect(() =>
			parseAndinaPaySnapshot({
				...snapshot,
				work: {
					...snapshot.work,
					deliverableDrafts: {
						...snapshot.work.deliverableDrafts,
						decision: {
							notes: [{ ...actionCopy, noteType: 'observation' }],
							additionalText: '',
							omitNotes: false,
						},
					},
				},
			}),
		).toThrow('Acciones')
	})

	it('accepts legacy work without note labels as observations', () => {
		const snapshot = {
			state: { ...createAndinaPayState(), evidence: ['AP-H2'] },
			work: {
				briefingAcknowledged: true,
				diagnosisDraft: 'Borrador antiguo.',
				diagnosisEvidence: [],
				decision: '',
				expected: {},
				interpretation: '',
				reportDraft: '',
				interventionReady: false,
				review: null,
				submittedAt: null,
				reportAt: null,
				testHistory: [],
				delivery: null,
				deliveryHash: null,
			},
			noticeRead: true,
			revision: 0,
			storageError: null,
		}
		const parsed = parseAndinaPaySnapshot(snapshot)
		expect(parsed.work.deliverableDrafts).toEqual(emptyAndinaPayDeliverables())
		expect(parsed.work.deliverables).toEqual(emptyAndinaPayDeliverables())
	})
})

function conditionStatuses(
	conditions: readonly AndinaPayReviewConditionResult[],
): Record<string, string> {
	return Object.fromEntries(
		conditions.map((condition) => [condition.conditionId, condition.status]),
	)
}

async function reviewState(
	state: AndinaPayState,
	at = '2026-12-16T10:00:00.000Z',
): Promise<AndinaPayState> {
	return unwrap(
		await applyAndinaPay(state, {
			kind: 'run_intervention_review',
			at,
			reviewId: 'review-1',
		}),
	)
}

describe('andinaPay revisión automática de la intervención', () => {
	it('starts without reviews and evaluates the three conditions independently', async () => {
		const state = createAndinaPayState()
		expect(state.reviews).toEqual([])
		const evaluation = await evaluateAndinaPayReview(state)
		expect(
			evaluation.conditions.map((condition) => condition.conditionId),
		).toEqual(ANDINAPAY_REVIEW_CONDITIONS.map((condition) => condition.id))
		expect(conditionStatuses(evaluation.conditions)).toEqual({
			api_running: 'met',
			service_credential: 'not_met',
			saved_configuration: 'met',
		})
		expect(evaluation.incidents).toEqual([])
	})

	it('uses the saved variables wording in current reviews and preserves older version wording for replay', async () => {
		expect(
			ANDINAPAY_REVIEW_CONDITIONS.find(
				(condition) => condition.id === 'saved_configuration',
			)?.statement,
		).toBe('El servicio usa las variables guardadas')
		const initial = await evaluateAndinaPayReview(createAndinaPayState())
		expect(
			initial.conditions.find(
				(condition) => condition.conditionId === 'saved_configuration',
			),
		).toMatchObject({
			status: 'met',
			summary: 'El servicio usa todos los valores que guardaste.',
		})
		const pendingState = unwrap(
			await applyAndinaPay(createAndinaPayState(), {
				kind: 'save_environment',
				environment: { APP_NAME: 'andinapay2' },
			}),
		)
		expect(
			(await evaluateAndinaPayReview(pendingState)).conditions.find(
				(condition) => condition.conditionId === 'saved_configuration',
			),
		).toMatchObject({
			status: 'not_met',
			summary: 'El servicio todavía no usa todos los valores que guardaste.',
		})
		const stopped = unwrap(
			await applyAndinaPay(await rotated(), { kind: 'stop_service' }),
		)
		expect(
			(await evaluateAndinaPayReview(stopped)).conditions.find(
				(condition) => condition.conditionId === 'saved_configuration',
			),
		).toMatchObject({
			status: 'not_met',
			summary: 'El servicio está detenido.',
		})
		const withoutLoadedValues = { ...createAndinaPayState() }
		delete withoutLoadedValues.serviceEnvironment
		expect(
			(await evaluateAndinaPayReview(withoutLoadedValues)).conditions.find(
				(condition) => condition.conditionId === 'saved_configuration',
			),
		).toMatchObject({
			status: 'incident',
			summary: 'Todavía no se sabe qué valores está usando el servicio.',
		})

		const state = await rotated()
		const previousVersion = await evaluateAndinaPayReview(state, {
			verifierVersion: 'andinapay-review-3',
		})
		expect(
			previousVersion.conditions.find(
				(condition) => condition.conditionId === 'saved_configuration',
			)?.summary,
		).toBe('El servicio usa la configuración guardada.')
		const previousReview: AndinaPayReview = {
			reviewId: 'review-previous',
			kind: 'automatic',
			requestedBy: 'student',
			at: '2026-12-16T10:00:00.000Z',
			verifierVersion: 'andinapay-review-3',
			dataVersion: ANDINAPAY_CASE_VERSIONS.fixtures,
			effectiveVersion: andinaPayConfigSignature(state),
			effective: andinaPayEffectiveState(state),
			conditions: previousVersion.conditions,
			incidents: previousVersion.incidents,
			revision: 1,
		}
		expect(await replayAndinaPayReview(previousReview)).toEqual(previousVersion)
		const currentVersion = await evaluateAndinaPayReview(state)
		expect(
			currentVersion.conditions.find(
				(condition) => condition.conditionId === 'saved_configuration',
			)?.summary,
		).toBe('El servicio usa todos los valores que guardaste.')
	})

	it('reports all conditions met after rotating the credential and restarting', async () => {
		const state = await rotated()
		const reviewed = await reviewState(state)
		expect(reviewed.reviews).toHaveLength(1)
		const review = reviewed.reviews[0]
		expect(review).toMatchObject({
			reviewId: 'review-1',
			kind: 'automatic',
			requestedBy: 'student',
			at: '2026-12-16T10:00:00.000Z',
			verifierVersion: ANDINAPAY_CASE_VERSIONS.review,
			dataVersion: ANDINAPAY_CASE_VERSIONS.fixtures,
			revision: 1,
			incidents: [],
		})
		expect(review?.effectiveVersion).toBe(andinaPayConfigSignature(state))
		expect(conditionStatuses(review?.conditions ?? [])).toEqual({
			api_running: 'met',
			service_credential: 'met',
			saved_configuration: 'met',
		})
		expect(isAndinaPayReviewCurrent(review as AndinaPayReview, reviewed)).toBe(
			true,
		)
		const replayed = await replayAndinaPayReview(review as AndinaPayReview)
		expect(replayed.conditions).toEqual(review?.conditions)
	})

	it('marks the stopped service and a still-exposed credential as unmet conditions', async () => {
		const stopped = unwrap(
			await applyAndinaPay(createAndinaPayState(), { kind: 'stop_service' }),
		)
		const stoppedEvaluation = await evaluateAndinaPayReview(stopped)
		expect(conditionStatuses(stoppedEvaluation.conditions)).toEqual({
			api_running: 'not_met',
			service_credential: 'not_met',
			saved_configuration: 'not_met',
		})
		const exposed = await evaluateAndinaPayReview(await rotated())
		expect(conditionStatuses(exposed.conditions).service_credential).toBe('met')
		const initial = await evaluateAndinaPayReview(createAndinaPayState())
		expect(conditionStatuses(initial.conditions).service_credential).toBe(
			'not_met',
		)
	})

	it.each([
		['APP_NAME', 'andinapay2'],
		['APP_ENV', 'staging'],
		['APP_PORT', '8080'],
		['LOG_LEVEL', 'INFO'],
		['SETTLEMENT_ARCHIVE_TOKEN', ROTATED_TOKEN],
	])(
		'applies a saved change to %s only after restarting',
		async (name, value) => {
			let state = createAndinaPayState()
			state = unwrap(
				await applyAndinaPay(state, {
					kind: 'save_environment',
					environment: { [name]: value },
				}),
			)
			const evaluation = await evaluateAndinaPayReview(state)
			expect(conditionStatuses(evaluation.conditions)).toEqual({
				api_running: 'met',
				service_credential: 'not_met',
				saved_configuration: 'not_met',
			})
			state = unwrap(await applyAndinaPay(state, { kind: 'restart_service' }))
			expect(
				conditionStatuses((await evaluateAndinaPayReview(state)).conditions)
					.saved_configuration,
			).toBe('met')
		},
	)

	it('keeps the old query failure reproducible outside the current requirements', async () => {
		const state = unwrap(
			await applyAndinaPay(await rotated(), {
				kind: 'retire_key_early',
				keyId: 'legacy-demo',
			}),
		)
		const evaluation = await evaluateAndinaPayReview(state, {
			verifierVersion: 'andinapay-review-1',
		})
		expect(conditionStatuses(evaluation.conditions)).toEqual({
			api_running: 'met',
			service_credential: 'met',
			saved_configuration: 'met',
			usual_queries: 'not_met',
		})
		expect(evaluation.incidents).toEqual([])
		const current = await evaluateAndinaPayReview(state)
		expect(conditionStatuses(current.conditions)).toEqual({
			api_running: 'met',
			service_credential: 'met',
			saved_configuration: 'met',
		})
	})

	it('separates verifier incidents from unmet requirements', async () => {
		const evaluation = await evaluateAndinaPayReview(await rotated(), {
			verifierVersion: 'andinapay-review-1',
			readRecord: async () => {
				throw new Error('verifier unavailable')
			},
		})
		expect(conditionStatuses(evaluation.conditions)).toEqual({
			api_running: 'met',
			service_credential: 'met',
			saved_configuration: 'met',
			usual_queries: 'incident',
		})
		expect(evaluation.incidents).toHaveLength(1)
		expect(evaluation.incidents[0]).toContain('incidencia del verificador')
	})

	it('persists reviews with their capture and rejects tampered persisted results on the server', async () => {
		const reviewed = await reviewState(createAndinaPayState())
		const snapshot = {
			state: reviewed,
			work: emptyAndinaPayWork(),
			noticeRead: true,
			revision: 0,
			storageError: null,
		}
		const parsed = parseAndinaPaySnapshot(snapshot)
		expect(parsed.state.reviews).toHaveLength(1)
		const prepared = await prepareAndinaPaySnapshot({
			snapshot: parsed,
			checkpoint: 'draft',
			serverRevision: 1,
			storedAt: '2026-12-16T10:01:00.000Z',
		})
		expect(prepared.snapshot.state.reviews).toHaveLength(1)
		const review = parsed.state.reviews[0] as AndinaPayReview
		const tamperedReview: AndinaPayReview = {
			...review,
			conditions: review.conditions.map((condition, index) =>
				index === 1 ? { ...condition, status: 'met' as const } : condition,
			),
		}
		await expect(
			prepareAndinaPaySnapshot({
				snapshot: {
					...parsed,
					state: { ...parsed.state, reviews: [tamperedReview] },
				},
				checkpoint: 'draft',
				serverRevision: 1,
				storedAt: '2026-12-16T10:01:00.000Z',
			}),
		).rejects.toThrow('no coinciden')
	})

	it('keeps historical attempts without reviews readable without fabricating results', () => {
		const state = { ...createAndinaPayState() } as Partial<AndinaPayState>
		delete state.reviews
		const legacyObservation = {
			...createAndinaPayState(),
			observations: [],
		}
		const parsed = parseAndinaPaySnapshot({
			state: {
				...state,
				observations: legacyObservation.observations,
			},
			work: emptyAndinaPayWork(),
			noticeRead: true,
			revision: 2,
			storageError: null,
		})
		expect(parsed.state.reviews).toEqual([])
		expect(parsed.state.observations).toEqual([])
	})
})

describe('andinaPay formato persistido anterior', () => {
	const legacyState = () => {
		const state: Partial<AndinaPayState> = {
			...createAndinaPayState(),
			sealedDiagnosis: 'Diagnóstico previo.',
			artifactSubmitted: true,
		}
		delete state.environment
		delete state.serviceToken
		delete state.serviceEnvironment
		return state as AndinaPayState
	}

	it('conserva la configuración en uso como desconocida hasta reiniciar un expediente antiguo', async () => {
		const parsed = parseAndinaPaySnapshot({
			state: { ...legacyState(), artifactSubmitted: false },
			work: emptyAndinaPayWork(),
			noticeRead: true,
			revision: 3,
			storageError: null,
		})

		expect(parsed.state.environment.SETTLEMENT_ARCHIVE_TOKEN).toBe(
			ANDINAPAY_LEAKED_TOKEN,
		)
		expect(parsed.state.serviceToken).toBe(ANDINAPAY_LEAKED_TOKEN)
		expect(parsed.state.serviceEnvironment).toBeUndefined()
		const review = await evaluateAndinaPayReview(parsed.state)
		expect(conditionStatuses(review.conditions).saved_configuration).toBe(
			'incident',
		)
		const restarted = unwrap(
			await applyAndinaPay(parsed.state, { kind: 'restart_service' }),
		)
		const afterRestart = await evaluateAndinaPayReview(restarted)
		expect(conditionStatuses(afterRestart.conditions).saved_configuration).toBe(
			'met',
		)
	})

	it('permite presentar el informe de una entrega congelada antes del cambio', async () => {
		const previous = {
			state: legacyState(),
			work: {
				...emptyAndinaPayWork(),
				decision: 'Decisión previa.',
				interpretation: 'Interpretación previa.',
				interventionReady: true,
			},
			noticeRead: true,
			revision: 4,
			storageError: null,
		}
		const candidate = {
			...previous,
			work: { ...previous.work, reportDraft: 'Informe final.' },
		}

		const prepared = await prepareAndinaPaySnapshot({
			snapshot: candidate,
			previous,
			checkpoint: 'report',
			serverRevision: 5,
			storedAt: '2026-12-05T00:00:00.000Z',
		})

		expect(prepared.snapshot.work.reportDraft).toBe('Informe final.')
		expect(prepared.snapshot.state.artifactSubmitted).toBe(true)
	})

	it('acepta el entregable decision con notas de Acciones y conserva el formato anterior', () => {
		const copy = (noteType: 'observation' | 'action', noteId = 'n-1') => ({
			noteId,
			revision: 2,
			noteType,
			text: 'texto',
			resourceRefs: [],
		})
		const decision = {
			notes: [copy('action')],
			additionalText: '',
			omitNotes: false,
		}
		const deliverables = (value: unknown) => ({
			diagnosis: null,
			decision: value,
			interpretation: null,
			report: null,
		})

		expect(() =>
			assertCaseDeliverables(deliverables(decision), 'work'),
		).not.toThrow()
		expect(() =>
			assertCaseDeliverables(
				deliverables({ ...decision, notes: [copy('observation')] }),
				'work',
			),
		).toThrow('selecciona notas de Acciones')
		expect(() =>
			assertCaseDeliverables(
				deliverables({ principal: copy('action'), supporting: [] }),
				'work',
			),
		).not.toThrow()
	})
})
