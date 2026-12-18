import type { CaseMail } from '../../case-workbench/components/CaseMailWindow'

export const TA_INCIDENT_MAIL_ID = 'TA-MAIL-INCIDENT-01'
export const TA_OTHER_MAIL_ID = 'TA-MAIL-OTHER-01'
export const TA_ATTACHMENT_REFERENCE = 'reporte-reclutamiento.txt'

export const TA_MAIL: readonly CaseMail[] = [
	{
		id: TA_INCIDENT_MAIL_ID,
		sender: 'Lucía Torres · Reclutamiento',
		address: 'reclutamiento@talentoandino.com',
		subject: 'Páginas y archivos que no reconocemos en el portal',
		date: '2026-10-20T13:20:00Z',
		preview:
			'Reclutamiento encontró una página inesperada y archivos que no reconoce.',
		unread: true,
		paragraphs: [
			'Encontramos una página que no pertenece al portal y archivos que no reconocemos entre los documentos de postulación. El formulario indica que recibe PDF o JPG.',
			'También observamos lentitud. Todavía no sabemos si está relacionada con los archivos.',
			'El portal conserva el inventario y los registros. El código del servicio web de Talento Andino está en Visual Studio Code. Necesitamos que las personas puedan seguir enviando y revisando los documentos de reclutamiento, así que ayudanos lo antes posible a determinar porqué surgió el problema.',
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
	'- Al seguir un enlace de un archivo apareció una página con el texto ‘Contenido ajeno al portal’.',
	'- En el inventario aparecen pagina.php y una fotografía que no se muestra como esperábamos.',
	'- Las hojas de vida legítimas deben seguir disponibles para su revisión.',
	'- La lentitud nocturna fue reportada por usuarios; todavía no tenemos una causa identificada.',
]

export function taAttachmentLines(reference: string): readonly string[] {
	return reference === TA_ATTACHMENT_REFERENCE ? TA_ATTACHMENT_LINES : []
}
