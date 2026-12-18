import type { ActivityResourceRef } from '@cybersim/scenario-contract'

import type { Escenario } from '../../../shared/types/EscenarioTypes'
import { makeRef } from '../activity-registry/core/resources'
import { taResolveEditorTarget } from './data/project'

const PREFIX = 'talentoandino'

export function taMailRef(
	scenario: Escenario,
	mailId: string,
	label: string,
): ActivityResourceRef {
	return makeRef({
		scenario,
		resourceId: `${PREFIX}:mail:${mailId}`,
		resourceKind: 'mail',
		label,
		parentResourceId: `${PREFIX}:desktop:pc`,
	})
}

export function taMailAttachmentRef(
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

export function taFileRef(
	scenario: Escenario,
	path: string,
	revision: string,
	label?: string,
): ActivityResourceRef {
	const target = taResolveEditorTarget(path)
	return makeRef({
		scenario,
		resourceId: `${PREFIX}:file:${path}`,
		resourceKind: 'file',
		label: label ?? target.path,
		parentResourceId: `${PREFIX}:project:TALENTOANDINO`,
		artifactVersion: revision,
		locator: {
			filePath: target.path,
			...(target.section ? { section: target.section } : {}),
		},
	})
}

export function taBlockRef(
	scenario: Escenario,
	path: string,
	block: string,
	revision: string,
): ActivityResourceRef {
	const target = taResolveEditorTarget(path, block)
	const section = target.section ?? block
	return makeRef({
		scenario,
		resourceId: `${PREFIX}:file:${path}:block:${block}`,
		resourceKind: 'file',
		label: `${target.path} · ${section}`,
		parentResourceId: `${PREFIX}:file:${path}`,
		artifactVersion: revision,
		locator: { filePath: target.path, section },
	})
}

export function taPortalRef(scenario: Escenario): ActivityResourceRef {
	return makeRef({
		scenario,
		resourceId: `${PREFIX}:tool:portal`,
		resourceKind: 'tool',
		label: 'Portal TalentoAndino',
		parentResourceId: `${PREFIX}:desktop:pc`,
	})
}

export function taAdministracionRef(scenario: Escenario): ActivityResourceRef {
	return makeRef({
		scenario,
		resourceId: `${PREFIX}:tool:administracion`,
		resourceKind: 'tool',
		label: 'Administración TalentoAndino',
		parentResourceId: `${PREFIX}:desktop:pc`,
	})
}

export function taRevisionRef(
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

export function taObjectRef(
	scenario: Escenario,
	objectId: string,
	revision: string,
	label: string,
): ActivityResourceRef {
	return makeRef({
		scenario,
		resourceId: `${PREFIX}:object:${objectId}`,
		resourceKind: 'case-record',
		label,
		parentResourceId: `${PREFIX}:tool:portal`,
		artifactVersion: revision,
	})
}

export function taUploadRef(
	scenario: Escenario,
	executionId: string,
	label: string,
): ActivityResourceRef {
	return makeRef({
		scenario,
		resourceId: `${PREFIX}:upload:${executionId}`,
		resourceKind: 'case-record',
		label,
		parentResourceId: `${PREFIX}:tool:portal`,
	})
}

export function taLogRef(
	scenario: Escenario,
	logId: string,
	label: string,
	revision = 'historico',
): ActivityResourceRef {
	return makeRef({
		scenario,
		resourceId: `${PREFIX}:log:${logId}`,
		resourceKind: 'case-record',
		label,
		parentResourceId: `${PREFIX}:tool:portal`,
		artifactVersion: revision,
	})
}

export function taExecutionRef(
	scenario: Escenario,
	executionId: string,
	label: string,
): ActivityResourceRef {
	return makeRef({
		scenario,
		resourceId: `${PREFIX}:test:${executionId}`,
		resourceKind: 'test-run',
		label,
		parentResourceId: `${PREFIX}:tool:portal`,
	})
}

export function taRetrievalRef(
	scenario: Escenario,
	executionId: string,
	label: string,
): ActivityResourceRef {
	return makeRef({
		scenario,
		resourceId: `${PREFIX}:retrieval:${executionId}`,
		resourceKind: 'case-record',
		label,
		parentResourceId: `${PREFIX}:test:${executionId}`,
	})
}

export function taAnalysisRef(
	scenario: Escenario,
	executionId: string,
	label: string,
): ActivityResourceRef {
	return makeRef({
		scenario,
		resourceId: `${PREFIX}:analysis:${executionId}`,
		resourceKind: 'test-run',
		label,
		parentResourceId: `${PREFIX}:tool:portal`,
	})
}

export function taDeliveryRef(
	scenario: Escenario,
	label = 'Entrega técnica',
): ActivityResourceRef {
	return makeRef({
		scenario,
		resourceId: `${PREFIX}:delivery:technical`,
		resourceKind: 'attempt',
		label,
	})
}
