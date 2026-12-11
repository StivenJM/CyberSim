import {
	type ActivityResourceKind,
	type ActivityResourceRef,
	computeActivityHash,
} from '@cybersim/scenario-contract'

import type { Escenario } from '../../../../shared/types/EscenarioTypes'

export function scenarioRevisionId(scenario: Escenario): string {
	return scenario.contentHash || `${scenario.slug}@${scenario.revision}`
}

export function makeRef(options: {
	readonly scenario: Escenario
	readonly resourceId: string
	readonly resourceKind: ActivityResourceKind
	readonly label: string
	readonly parentResourceId?: string
	readonly artifactVersion?: string
	readonly locator?: ActivityResourceRef['locator']
}): ActivityResourceRef {
	return {
		resourceId: options.resourceId,
		resourceKind: options.resourceKind,
		scenarioRevisionId: scenarioRevisionId(options.scenario),
		label: options.label,
		...(options.parentResourceId
			? { parentResourceId: options.parentResourceId }
			: {}),
		...(options.artifactVersion
			? { artifactVersion: options.artifactVersion }
			: {}),
		...(options.locator ? { locator: options.locator } : {}),
	}
}

export function deviceRef(
	scenario: Escenario,
	entityId: number | string,
	label: string,
) {
	return makeRef({
		scenario,
		resourceId: `scene:device:${entityId}`,
		resourceKind: 'device',
		label,
	})
}

export function sceneEntityRef(
	scenario: Escenario,
	entityId: number | string,
	label: string,
) {
	return makeRef({
		scenario,
		resourceId: `scene:entity:${entityId}`,
		resourceKind: 'scene',
		label,
	})
}

export function generalRef(scenario: Escenario): ActivityResourceRef {
	return makeRef({
		scenario,
		resourceId: `scenario:${scenario.slug}`,
		resourceKind: 'attempt',
		label: 'Caso completo',
	})
}

export function mailRef(scenario: Escenario, mailId: string, label: string) {
	return makeRef({
		scenario,
		resourceId: `andinapay:mail:${mailId}`,
		resourceKind: 'mail',
		label,
		parentResourceId: 'andinapay:desktop:analyst',
	})
}

export function mailAttachmentRef(
	scenario: Escenario,
	mailId: string,
	reference: string,
	label: string,
) {
	return makeRef({
		scenario,
		resourceId: `andinapay:mail-attachment:${mailId}:${reference}`,
		resourceKind: 'document',
		label,
		parentResourceId: `andinapay:mail:${mailId}`,
		artifactVersion: 'attachment',
	})
}

export function fileRef(
	scenario: Escenario,
	path: string,
	revision: string,
	label?: string,
	locator?: ActivityResourceRef['locator'],
) {
	return makeRef({
		scenario,
		resourceId: `andinapay:file:${path}`,
		resourceKind: 'file',
		label: label ?? path,
		parentResourceId: `andinapay:repository:${revision}`,
		artifactVersion: revision,
		locator: locator ?? { filePath: path },
	})
}

export function repositoryRef(scenario: Escenario, revision: string) {
	return makeRef({
		scenario,
		resourceId: `andinapay:repository:${revision}`,
		resourceKind: 'repository-revision',
		label: `Repositorio ${revision}`,
		artifactVersion: revision,
	})
}

export function testRunRef(
	scenario: Escenario,
	envelope: string,
	keyId: string,
) {
	return makeRef({
		scenario,
		resourceId: `andinapay:test:${envelope}:${keyId}`,
		resourceKind: 'test-run',
		label: `Prueba ${envelope} con ${keyId}`,
		parentResourceId: 'andinapay:tool:crypto-bench',
		artifactVersion: keyId,
	})
}

export function toolRef(scenario: Escenario, toolId: string, label: string) {
	return makeRef({
		scenario,
		resourceId: `desktop:tool:${toolId}`,
		resourceKind: 'tool',
		label,
	})
}

export function scopeKeyOf(refs: readonly ActivityResourceRef[]): string {
	if (refs.length === 0) return 'general'
	const key = `resource:${refs
		.map(
			(ref) =>
				`${ref.resourceKind}:${ref.resourceId}:${ref.artifactVersion ?? ''}`,
		)
		.join('|')}`
	return key.length <= 300
		? key
		: `hashed:${computeActivityHash(refs).slice('sha256:'.length, 55)}`
}
