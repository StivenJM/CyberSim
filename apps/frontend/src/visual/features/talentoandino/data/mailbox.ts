import type { CaseMail } from '../../case-workbench/components/CaseMailWindow'

export const TA_INCIDENT_MAIL_ID = 'TA-MAIL-INCIDENT-01'
export const TA_OTHER_MAIL_ID = 'TA-MAIL-OTHER-01'
export const TA_ATTACHMENT_REFERENCE = 'reporte-reclutamiento.txt'

export const TA_MAIL: readonly CaseMail[] = [
	{
		id: TA_INCIDENT_MAIL_ID,
		sender: 'Lucía Torres · Reclutamiento',
		address: 'reclutamiento@talentoandino.invalid',
		subject: 'Páginas y archivos que no reconocemos en el portal',
		date: '2026-10-20T13:20:00Z',
		preview:
			'Esta mañana encontramos una página que no pertenece al portal y archivos con nombres que no reconocemos.',
		unread: true,
		paragraphs: [
			'Hola:',
			'Esta mañana, al revisar documentos de postulaciones, encontramos una página que no pertenece al portal. También vimos archivos con nombres que no reconocemos en la carpeta donde se guardan las hojas de vida.',
			'El formulario muestra ‘Solo PDF o JPG’, por lo que nos sorprendió encontrar esos elementos. No sabemos si llegaron mediante una postulación normal o de otra manera.',
			'Además, durante la noche hubo episodios de lentitud. No tenemos información suficiente para relacionarlos con los archivos.',
			'Necesitamos que investigues cómo está funcionando la carga y qué podemos cambiar sin impedir que los postulantes envíen sus documentos ni que los reclutadores revisen los archivos legítimos.',
			'Dejamos el inventario y los registros disponibles en el portal. El proyecto del servicio está en Visual Studio Code.',
			'Lucía Torres',
			'Reclutamiento · TalentoAndino',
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
		address: 'administracion@talentoandino.invalid',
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
