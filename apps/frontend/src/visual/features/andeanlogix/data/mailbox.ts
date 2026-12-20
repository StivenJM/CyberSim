import type { CaseMail } from '../../case-workbench/components/CaseMailWindow'

export const ANDEANLOGIX_INCIDENT_MAIL_ID = 'al-mail-incident-v1'
export const ANDEANLOGIX_OFFICE_MAIL_ID = 'al-mail-office-v1'

export const ANDEANLOGIX_MAIL: readonly CaseMail[] = [
	{
		id: ANDEANLOGIX_INCIDENT_MAIL_ID,
		sender: 'Paula Viteri · Soporte AndeanLogix',
		address: 'soporte@andeanlogix.invalid',
		subject: 'Cancelaciones que Operaciones no reconoce',
		date: '2026-03-02T08:20:00Z',
		preview:
			'Soporte encontró dos envíos cancelados que Operaciones no reconoce.',
		unread: true,
		paragraphs: [
			'Encontramos cancelados los envíos SH-299 y SH-300. Operaciones no reconoce esas cancelaciones.',
			'El portal y el proyecto conservan el estado de los envíos y los registros disponibles. Todavía se desconoce quién realizó las cancelaciones.',
			'A las 08:18 UTC, Infraestructura limitó el acceso al servicio de administración a la red de Operaciones. El seguimiento de envíos para clientes sigue disponible.',
			'Necesitamos revisar el servicio sin interrumpir las operaciones autorizadas ni el seguimiento que usan los clientes.',
		],
		attachments: [
			{ name: 'access.log', reference: 'access.log' },
			{ name: 'incident-shipments.json', reference: 'incident-shipments.json' },
		],
	},
	{
		id: ANDEANLOGIX_OFFICE_MAIL_ID,
		sender: 'Administración AndeanLogix',
		address: 'administracion@andeanlogix.invalid',
		subject: 'Sala disponible para revisión técnica',
		date: '2026-03-02T07:30:00Z',
		preview: 'La sala de trabajo está disponible para el equipo técnico.',
		unread: true,
		paragraphs: [
			'La sala de trabajo está disponible para el equipo técnico. Los materiales del incidente se encuentran en el mensaje de Soporte.',
		],
	},
]

export const ANDEANLOGIX_MAILBOX_TITLE = 'Respuesta a incidentes — AndeanLogix'
export const ANDEANLOGIX_ACCOUNT = 'equipo.tecnico@andeanlogix.invalid'

export const ANDEANLOGIX_NOTICE_TITLE = 'Nuevo mensaje de Soporte'
export const ANDEANLOGIX_NOTICE_BODY =
	'Hay un aviso sobre cancelaciones que Operaciones no reconoce. Puedes leerlo en Correo, en el PC de AndeanLogix.'
export const ANDEANLOGIX_NOTICE_ACTION = 'Abrir Correo'
