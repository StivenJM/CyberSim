import type { ActivityResourceRef } from '@cybersim/scenario-contract'

import type { Escenario } from '../../../shared/types/EscenarioTypes'
import { makeRef } from '../activity-registry/core/resources'

const PREFIX = 'bibliotecaviva'

export function bvMailRef(
	scenario: Escenario,
	mailId: string,
	label: string,
): ActivityResourceRef {
	return makeRef({
		scenario,
		resourceId: `${PREFIX}:mail:${mailId}`,
		resourceKind: 'mail',
		label,
		parentResourceId: `${PREFIX}:desktop:library`,
	})
}

export function bvFileRef(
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
		parentResourceId: `${PREFIX}:project:BIBLIOTECAVIVA`,
		artifactVersion: revision,
		locator: { filePath: path },
	})
}

export function bvBlockRef(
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

export function bvRevisionRef(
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

export function bvSearchRef(
	scenario: Escenario,
	searchId: string,
	label: string,
): ActivityResourceRef {
	return makeRef({
		scenario,
		resourceId: `${PREFIX}:search:${searchId}`,
		resourceKind: 'test-run',
		label,
		parentResourceId: `${PREFIX}:tool:portal`,
	})
}

export function bvApplicationRef(
	scenario: Escenario,
	label = 'Portal BibliotecaViva',
): ActivityResourceRef {
	return makeRef({
		scenario,
		resourceId: `${PREFIX}:tool:portal`,
		resourceKind: 'tool',
		label,
	})
}

export function bvMailAttachmentRef(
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
