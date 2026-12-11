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
			'Soporte reportó cancelaciones que ningún operador reconoce. Revisa los registros y el estado de los envíos.',
		unread: true,
		paragraphs: [
			'Esta mañana encontramos cancelados los envíos SH-299 y SH-300. El equipo de Operaciones nos indica que no solicitó esas cancelaciones.',
			'Los registros disponibles muestran peticiones administrativas entre las 03:10 y las 03:11. No encontramos un inicio de sesión asociado en ese tramo; sí aparece uno de Operaciones a las 03:12.',
			'El equipo comenta que el panel usa una dirección distinta a la del seguimiento público y tiene una pantalla de acceso. Necesitamos comprobar cómo responde realmente el servicio.',
			'Dejamos una copia de los registros y del estado de los envíos afectados. En el Portal AndeanLogix están la política de trabajo y el expediente. También tienes el proyecto en Visual Studio Code y el Inspector de peticiones para realizar comprobaciones controladas.',
			'Conserva los antecedentes, explica lo que puedas demostrar y evita dar por conocida la identidad de quien envió esas peticiones.',
		],
		attachments: [
			{ name: 'incident-access.log', reference: 'incident-access.log' },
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

export const ANDEANLOGIX_NOTICE_TITLE = 'Aviso de Soporte'
export const ANDEANLOGIX_NOTICE_BODY =
	'Soporte nos dejó un aviso sobre cancelaciones que Operaciones no reconoce. Revisa el mensaje en Correo, en el PC de AndeanLogix; ahí encontrarás lo que recibimos.'
export const ANDEANLOGIX_NOTICE_ACTION = 'Abrir Correo'
