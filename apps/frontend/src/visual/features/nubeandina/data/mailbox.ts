import type { CaseMail } from '../../case-workbench/components/CaseMailWindow'

export const ND_INCIDENT_MAIL_ID = 'na-mail-incidente-v1'
export const ND_AGENDA_MAIL_ID = 'na-mail-agenda-v1'
export const ND_SUMMARY_ATTACHMENT_REFERENCE = 'resumen-operaciones'
export const ND_INCIDENT_VIEW_ATTACHMENT_REFERENCE = 'vista-incidente'
export const ND_SERVICE_CONTEXT_ATTACHMENT_REFERENCE = 'contexto-servicio'

export const ND_SUMMARY_ATTACHMENT = `Servicio: gestión de eventos.
Operación afectada: recuperación de la vista de trabajo de un evento.
Evento: EVT-204.
Observación: se registró un cambio de rol durante la recuperación de la vista.
Cuenta afectada: organizador@empresa.ec.
Material conservado: solicitud asociada al incidente y registros del servicio.
Identidad de quien alteró la solicitud: no determinada.
Los registros completos se consultan en Despliegue.`

export const ND_INCIDENT_VIEW_MATERIAL_LINES = [
	'Nombre: Vista guardada del incidente',
	'Descripción: Datos recibidos al recuperar la vista de trabajo del evento EVT-204.',
	'Contenido: muestra codificada del simulador; no es un objeto pickle real ni se ejecuta.',
] as const

export const ND_SERVICE_CONTEXT_LINES = [
	'Cuenta de servicio: nubeandina-api',
	'Acceso a datos: lectura de eventos y actualización de datos de usuarios.',
] as const

export const ND_MAIL: readonly CaseMail[] = [
	{
		id: ND_INCIDENT_MAIL_ID,
		sender: 'Camila Torres · Operaciones',
		address: 'operaciones@nubeandina.example',
		subject: 'Cambio de permisos al abrir un evento',
		date: '2026-10-20T09:40:00Z',
		preview: 'Se registró un cambio de rol que Operaciones no reconoce.',
		unread: true,
		paragraphs: [
			'Hola, equipo:',
			'Esta mañana, al abrir un evento, se registró un cambio en los permisos de una cuenta de organizador. La cuenta pasó a tener acceso de administrador y el equipo no reconoce haber realizado ese cambio.',
			'El cambio ocurrió mientras el servicio recuperaba la vista de trabajo guardada para ese evento. Conservamos la solicitud y los registros disponibles para que puedan revisarlos.',
			'Por favor, investiguen qué ocurrió y revisen el servicio. Los organizadores necesitan seguir abriendo sus eventos con sus preferencias de visualización.',
			'Gracias,\nEquipo de Operaciones',
		],
		attachments: [
			{
				name: 'Resumen de operaciones.txt',
				reference: ND_SUMMARY_ATTACHMENT_REFERENCE,
			},
			{
				name: 'Vista guardada del incidente',
				reference: ND_INCIDENT_VIEW_ATTACHMENT_REFERENCE,
			},
			{
				name: 'Contexto del servicio.txt',
				reference: ND_SERVICE_CONTEXT_ATTACHMENT_REFERENCE,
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
	'Operaciones informó de un cambio de permisos. Puedes leer el aviso en Correo.'
