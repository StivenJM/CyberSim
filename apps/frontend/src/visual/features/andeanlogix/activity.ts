import type { ActivityResourceRef } from '@cybersim/scenario-contract'

import type { Escenario } from '../../../shared/types/EscenarioTypes'
import { makeRef } from '../activity-registry/core/resources'

const PREFIX = 'andeanlogix'

export function alServerRef(scenario: Escenario): ActivityResourceRef {
	return makeRef({
		scenario,
		resourceId: `${PREFIX}:desktop:server`,
		resourceKind: 'device',
		label: 'PC de AndeanLogix',
	})
}

export function alMailRef(
	scenario: Escenario,
	mailId: string,
	label: string,
): ActivityResourceRef {
	return makeRef({
		scenario,
		resourceId: `${PREFIX}:mail:${mailId}`,
		resourceKind: 'mail',
		label,
		parentResourceId: `${PREFIX}:desktop:server`,
	})
}

export function alMailAttachmentRef(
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

export function alFileRef(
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
		parentResourceId: `${PREFIX}:project:ANDEANLOGIX`,
		artifactVersion: revision,
		locator: { filePath: path },
	})
}

export function alBlockRef(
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

export function alConfigRef(
	scenario: Escenario,
	revisionId: string,
	label: string,
): ActivityResourceRef {
	return makeRef({
		scenario,
		resourceId: `${PREFIX}:config:${revisionId}`,
		resourceKind: 'configuration',
		label,
		artifactVersion: revisionId,
	})
}

export function alExecutionRef(
	scenario: Escenario,
	executionId: string,
	label: string,
): ActivityResourceRef {
	return makeRef({
		scenario,
		resourceId: `${PREFIX}:execution:${executionId}`,
		resourceKind: 'test-run',
		label,
		parentResourceId: `${PREFIX}:tool:inspector`,
	})
}

export function alResultRef(
	scenario: Escenario,
	executionId: string,
	label: string,
): ActivityResourceRef {
	return makeRef({
		scenario,
		resourceId: `${PREFIX}:result:${executionId}`,
		resourceKind: 'test-run',
		label,
		parentResourceId: `${PREFIX}:execution:${executionId}`,
	})
}

export function alBusinessDiffRef(
	scenario: Escenario,
	executionId: string,
): ActivityResourceRef {
	return makeRef({
		scenario,
		resourceId: `${PREFIX}:business-diff:${executionId}`,
		resourceKind: 'test-run',
		label: `Diferencia de negocio · ${executionId}`,
		parentResourceId: `${PREFIX}:result:${executionId}`,
	})
}

export function alPolicyRef(
	scenario: Escenario,
	action: string,
): ActivityResourceRef {
	return makeRef({
		scenario,
		resourceId: `${PREFIX}:policy:${action}`,
		resourceKind: 'document',
		label: `Política · ${action}`,
		parentResourceId: `${PREFIX}:portal:expediente`,
		locator: { section: action },
	})
}

export function alSessionRef(
	scenario: Escenario,
	actor: string,
): ActivityResourceRef {
	return makeRef({
		scenario,
		resourceId: `${PREFIX}:session:${actor}`,
		resourceKind: 'document',
		label: `Sesión · ${actor}`,
		parentResourceId: `${PREFIX}:portal:expediente`,
	})
}

export function alLogLineRef(
	scenario: Escenario,
	line: string,
): ActivityResourceRef {
	return makeRef({
		scenario,
		resourceId: `${PREFIX}:log:${line}`,
		resourceKind: 'document',
		label: `Registro · ${line}`,
		parentResourceId: `${PREFIX}:file:logs/incident-access.log`,
		locator: { section: line },
	})
}

export function alShipmentRef(
	scenario: Escenario,
	shipmentId: string,
): ActivityResourceRef {
	return makeRef({
		scenario,
		resourceId: `${PREFIX}:shipment:${shipmentId}`,
		resourceKind: 'document',
		label: `Envío histórico · ${shipmentId}`,
		parentResourceId: `${PREFIX}:portal:expediente`,
	})
}

export function alNetworkRef(
	scenario: Escenario,
	nodeId: string,
	label: string,
): ActivityResourceRef {
	return makeRef({
		scenario,
		resourceId: `${PREFIX}:network:${nodeId}`,
		resourceKind: 'scene',
		label,
		parentResourceId: `${PREFIX}:desktop:server`,
	})
}

export function alToolRef(
	scenario: Escenario,
	toolId: 'portal' | 'administracion' | 'despliegue' | 'inspector' | 'vscode',
	label: string,
): ActivityResourceRef {
	return makeRef({
		scenario,
		resourceId: `${PREFIX}:tool:${toolId}`,
		resourceKind: 'tool',
		label,
		parentResourceId: `${PREFIX}:desktop:server`,
	})
}
