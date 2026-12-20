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
			'Hola, equipo:',
			'Esta mañana encontramos que los envíos SH-299 y SH-300 aparecen como cancelados. El equipo de Operaciones nos confirmó que no reconoce esas cancelaciones y, por ahora, no sabemos quién las realizó.',
			'Como medida inicial, a las 08:18 UTC, Infraestructura limitó el acceso al servicio de administración a la red de Operaciones. El seguimiento de envíos para los clientes continúa disponible.',
			'Necesitamos investigar qué ocurrió y revisar cómo evitar que se repita. Durante la revisión, tengamos en cuenta que el personal de Operaciones debe poder seguir gestionando los envíos y que los clientes necesitan consultar su estado.',
			'Gracias,',
			'Equipo de Soporte',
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
		paragraphs: ['La sala de trabajo está disponible para el equipo técnico.'],
	},
]

export const ANDEANLOGIX_MAILBOX_TITLE = 'Respuesta a incidentes — AndeanLogix'
export const ANDEANLOGIX_ACCOUNT = 'equipo.tecnico@andeanlogix.invalid'

export const ANDEANLOGIX_NOTICE_TITLE = 'Nuevo mensaje de Soporte'
export const ANDEANLOGIX_NOTICE_BODY =
	'Hay un aviso sobre cancelaciones que Operaciones no reconoce. Puedes leerlo en Correo, en el PC de AndeanLogix.'
export const ANDEANLOGIX_NOTICE_ACTION = 'Abrir Correo'
