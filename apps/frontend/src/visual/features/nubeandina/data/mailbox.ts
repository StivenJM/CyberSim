import type { CaseMail } from '../../case-workbench/components/CaseMailWindow'

export const ND_INCIDENT_MAIL_ID = 'na-mail-incidente-v1'
export const ND_AGENDA_MAIL_ID = 'na-mail-agenda-v1'

export const ND_SUMMARY_ATTACHMENT = `Servicio: gestión de eventos.
Operación afectada: recuperar la vista de trabajo de un evento.
Observaciones reportadas: reinicios, permisos inesperados y cambio de configuración.
Material conservado: recuperación de vista reportada a las 09:20 UTC y una solicitud extensa adicional a las 09:25 UTC.
No se ha establecido la identidad de quien originó las peticiones.
Los registros completos se consultan en Despliegue.`

export const ND_MAIL: readonly CaseMail[] = [
	{
		id: ND_INCIDENT_MAIL_ID,
		sender: 'Camila Torres · Operaciones',
		address: 'operaciones@nubeandina.example',
		subject: 'Cambios inesperados al recuperar vistas de trabajo',
		date: '2026-10-20T09:40:00Z',
		preview:
			'Operaciones reportó reinicios y cambios de permisos al recuperar vistas de trabajo.',
		unread: true,
		paragraphs: [
			'Reportamos reinicios del servicio y cambios de permisos al recuperar vistas de trabajo. También encontramos un cambio en el espacio de trabajo que el equipo no reconoce.',
			'Conservamos las peticiones reportadas y los registros del servicio. Todavía no sabemos quién las originó ni qué explica todos los síntomas.',
			'El equipo necesita seguir recuperando la vista de trabajo de sus eventos, con sus filtros, plantillas y preferencias. El portal y el proyecto están disponibles en el PC de análisis.',
		],
		attachments: [
			{
				name: 'Resumen de operaciones.txt',
				reference: 'resumen-operaciones',
			},
		],
	},
	{
		id: ND_AGENDA_MAIL_ID,
		sender: 'Lucía Vega · Coordinación',
		address: 'coordinacion@nubeandina.example',
		subject: 'Agenda de la reunión de organizadores',
		date: '2026-10-20T08:15:00Z',
		preview: 'La reunión se mantiene para esta semana.',
		unread: true,
		paragraphs: [
			'La reunión de organizadores se mantiene para esta semana. Cuando dispongamos de la agenda definitiva la compartiremos con el equipo.',
		],
	},
]

export const ND_NOTICE_TITLE = 'Nuevo mensaje de Operaciones'
export const ND_NOTICE_BODY =
	'Operaciones dejó un aviso sobre cambios inesperados al recuperar vistas de trabajo. Puedes leerlo en Correo, en el PC de NubeAndina.'
