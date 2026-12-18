import type { CaseMail } from '../../case-workbench/components/CaseMailWindow'

export const TA_INCIDENT_MAIL_ID = 'TA-MAIL-INCIDENT-01'
export const TA_OTHER_MAIL_ID = 'TA-MAIL-OTHER-01'
export const TA_ATTACHMENT_REFERENCE = 'reporte-reclutamiento.txt'

export const TA_MAIL: readonly CaseMail[] = [
	{
		id: TA_INCIDENT_MAIL_ID,
		sender: 'Lucía Torres · Reclutamiento',
		address: 'reclutamiento@talentoandino.com',
		subject: 'Documentos de postulación que requieren revisión',
		date: '2026-10-20T13:20:00Z',
		preview:
			'Encontramos documentos de postulación cuyo contenido no coincide con el formato anunciado.',
		unread: true,
		paragraphs: [
			'Encontramos documentos de postulación cuyo contenido no coincide con el formato anunciado. Por ahora, los nuevos envíos quedan pendientes de revisión. Necesitamos entender cómo llegaron esos archivos y volver a procesar las postulaciones válidas con seguridad.',
		],
		attachments: [
			{
				name: TA_ATTACHMENT_REFERENCE,
				reference: TA_ATTACHMENT_REFERENCE,
			},
		],
	},
	{
		id: TA_OTHER_MAIL_ID,
		sender: 'Administración · TalentoAndino',
		address: 'administracion@talentoandino.com',
		subject: 'Reunión de coordinación',
		date: '2026-10-20T15:05:00Z',
		preview:
			'La reunión de coordinación de esta semana se mantiene en el horario habitual.',
		unread: true,
		paragraphs: [
			'La reunión de coordinación de esta semana se mantiene en el horario habitual. Este mensaje no contiene materiales del incidente.',
		],
	},
]

export const TA_ATTACHMENT_LINES = [
	'Observaciones de Reclutamiento',
	'',
	'- La recepción comprobó el tamaño y el tipo declarado de los envíos.',
	'- La revisión posterior encontró archivos almacenados cuyo contenido observado correspondía a scripts.',
	'- La observación se refiere a lo almacenado; no tenemos evidencia de ejecución ni de un efecto posterior.',
	'- Los archivos sospechosos siguen en almacenamiento privado y los nuevos envíos quedan pendientes de revisión.',
	'- Las hojas de vida legítimas deben seguir disponibles para sus usuarios autorizados.',
]

export function taAttachmentLines(reference: string): readonly string[] {
	return reference === TA_ATTACHMENT_REFERENCE ? TA_ATTACHMENT_LINES : []
}
