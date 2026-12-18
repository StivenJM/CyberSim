import { TA_FIXTURES, type TaField } from '@cybersim/exercises'

import { TipoActivo } from '../../../../shared/types/DeviceEnums'

/**
 * Single source for the virtual documents shown in «Mis archivos» and in the
 * portal's attachment selector. Each entry points to its inert case fixture so
 * the displayed name and size stay aligned with the upload operation.
 */
const TA_PC_FILE_FIXTURE_IDS = ['T01', 'T02'] as const

const TYPE_LABEL: Readonly<Record<string, string>> = {
	'application/pdf': 'Documento PDF',
	'image/jpeg': 'Imagen JPEG',
}

export interface TaPcFile {
	readonly id: string
	readonly fixtureId: string
	readonly field: TaField
	readonly nombre: string
	readonly tipo: TipoActivo
	readonly contenido: string
	readonly size: number
	readonly sizeLabel: string
	readonly typeLabel: string
}

export function formatTaFileSize(bytes: number): string {
	if (bytes >= 1024 * 1024) {
		const value = Math.ceil((bytes / (1024 * 1024)) * 100) / 100
		return `${value} MiB`
	}
	if (bytes >= 1024) {
		const value = Math.ceil((bytes / 1024) * 10) / 10
		return `${value} KB`
	}
	return `${bytes} B`
}

export const TA_PC_FILES: readonly TaPcFile[] = TA_PC_FILE_FIXTURE_IDS.flatMap(
	(fixtureId) => {
		const fixture = TA_FIXTURES.find((entry) => entry.id === fixtureId)
		if (!fixture) return []
		return [
			{
				id: `ta-pc-file:${fixture.id}`,
				fixtureId: fixture.id,
				field: fixture.field,
				nombre: fixture.originalName,
				tipo: TipoActivo.DOCUMENTO,
				contenido: `Documento simulado de postulación: ${fixture.originalName}.`,
				size: fixture.size,
				sizeLabel: formatTaFileSize(fixture.size),
				typeLabel: TYPE_LABEL[fixture.declaredMime] ?? 'Documento',
			},
		]
	},
)

export function taPcFilesForField(field: TaField): readonly TaPcFile[] {
	return TA_PC_FILES.filter((entry) => entry.field === field)
}

export function taPcFileById(id: string | null): TaPcFile | undefined {
	return id ? TA_PC_FILES.find((entry) => entry.id === id) : undefined
}
