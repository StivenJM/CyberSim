import type { ActivityResourceRef } from '@cybersim/scenario-contract'

import type { Escenario } from '../../../shared/types/EscenarioTypes'
import { makeRef } from '../activity-registry/core/resources'

const PREFIX = 'nubeandina'

export function ndMailRef(
	scenario: Escenario,
	mailId: string,
	label: string,
): ActivityResourceRef {
	return makeRef({
		scenario,
		resourceId: `${PREFIX}:mail:${mailId}`,
		resourceKind: 'mail',
		label,
		parentResourceId: `${PREFIX}:desktop:workstation`,
	})
}

export function ndMailAttachmentRef(
	scenario: Escenario,
	mailId: string,
	reference: string,
	label: string,
): ActivityResourceRef {
	return makeRef({
		scenario,
		resourceId: `${PREFIX}:mail-attachment:${mailId}:${reference}`,
		resourceKind: 'document',
		label,
		parentResourceId: `${PREFIX}:mail:${mailId}`,
		artifactVersion: 'attachment',
	})
}

export function ndFileRef(
	scenario: Escenario,
	path: string,
	revision: string,
	label?: string,
): ActivityResourceRef {
	return makeRef({
		scenario,
		resourceId: `${PREFIX}:file:${path}`,
		resourceKind: 'file',
		label: label ?? path,
		parentResourceId: `${PREFIX}:project:NUBEANDINA`,
		artifactVersion: revision,
		locator: { filePath: path },
	})
}

export function ndBlockRef(
	scenario: Escenario,
	path: string,
	block: string,
	revision: string,
): ActivityResourceRef {
	return makeRef({
		scenario,
		resourceId: `${PREFIX}:file:${path}:block:${block}`,
		resourceKind: 'file',
		label: `${path} · ${block}`,
		parentResourceId: `${PREFIX}:file:${path}`,
		artifactVersion: revision,
		locator: { filePath: path, section: block },
	})
}

export function ndSampleRef(
	scenario: Escenario,
	sampleId: string,
	label: string,
	revision = 'v1',
): ActivityResourceRef {
	return makeRef({
		scenario,
		resourceId: `${PREFIX}:sample:${sampleId}`,
		resourceKind: 'document',
		label,
		parentResourceId: `${PREFIX}:tool:portal`,
		artifactVersion: revision,
	})
}

export function ndExecutionRef(
	scenario: Escenario,
	executionId: string,
	label: string,
	revision: string,
): ActivityResourceRef {
	return makeRef({
		scenario,
		resourceId: `${PREFIX}:execution:${executionId}`,
		resourceKind: 'test-run',
		label,
		parentResourceId: `${PREFIX}:sample:execution`,
		artifactVersion: revision,
	})
}

export function ndRevisionRef(
	scenario: Escenario,
	revisionId: string,
	label: string,
): ActivityResourceRef {
	return makeRef({
		scenario,
		resourceId: `${PREFIX}:revision:${revisionId}`,
		resourceKind: 'configuration',
		label,
		artifactVersion: revisionId,
	})
}

export function ndDependencyRef(
	scenario: Escenario,
	version: string,
): ActivityResourceRef {
	return makeRef({
		scenario,
		resourceId: `${PREFIX}:dependency:nubesession-lab`,
		resourceKind: 'configuration',
		label: `nubesession-lab ${version}`,
		artifactVersion: version,
		parentResourceId: `${PREFIX}:project:NUBEANDINA`,
	})
}

export function ndSessionRef(
	scenario: Escenario,
	sessionId: string,
	label: string,
): ActivityResourceRef {
	return makeRef({
		scenario,
		resourceId: `${PREFIX}:session:${sessionId}`,
		resourceKind: 'case-record',
		label,
		parentResourceId: `${PREFIX}:tool:portal`,
	})
}

export function ndApplicationRef(
	scenario: Escenario,
	label = 'Portal NubeAndina',
): ActivityResourceRef {
	return makeRef({
		scenario,
		resourceId: `${PREFIX}:tool:portal`,
		resourceKind: 'tool',
		label,
	})
}

export function ndServerRef(scenario: Escenario): ActivityResourceRef {
	return makeRef({
		scenario,
		resourceId: `${PREFIX}:server:service`,
		resourceKind: 'device',
		label: 'Servidor de NubeAndina',
	})
}
