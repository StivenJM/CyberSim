import type { CaseMail } from '../../case-workbench/components/CaseMailWindow'

export const ND_INCIDENT_MAIL_ID = 'na-mail-incidente-v1'
export const ND_AGENDA_MAIL_ID = 'na-mail-agenda-v1'

export const ND_SUMMARY_ATTACHMENT = `Servicio: gestión de eventos.
Operación afectada: retomar una sesión de trabajo.
Observaciones reportadas: reinicios, permisos inesperados y cambio de configuración.
Petición conservada: S04.
Registro adicional: S07.
No se ha establecido la identidad de quien originó las peticiones.
Los registros completos se consultan en NubeAndina.`

export const ND_MAIL: readonly CaseMail[] = [
	{
		id: ND_INCIDENT_MAIL_ID,
		sender: 'Camila Torres · Operaciones',
		address: 'operaciones@nubeandina.example',
		subject: 'Cambios inesperados al retomar sesiones de trabajo',
		date: '2026-10-20T09:40:00Z',
		preview:
			'Reinicios del servicio y sesiones con permisos distintos de los esperados.',
		unread: true,
		paragraphs: [
			'Hola:',
			'Desde hace dos días hemos observado reinicios del servicio y sesiones que muestran permisos distintos de los esperados. También encontramos un cambio en la configuración de trabajo que nadie del equipo reconoce haber realizado.',
			'Hoy conservamos una petición recibida a las 04:20, hora de Ecuador, junto con los registros del servicio. A las 04:25 llegó otra petición de sesión con un tamaño fuera de lo habitual.',
			'Necesitamos que investigues qué ocurrió y qué puede demostrarse con esos materiales. El equipo debe seguir pudiendo guardar y retomar sus filtros, plantillas y preferencias.',
			'Los materiales están disponibles en el portal de NubeAndina y en el proyecto abierto en Visual Studio Code. No tenemos una explicación confirmada del incidente ni una atribución sobre quién originó las peticiones.',
			'Por favor, conserva tus observaciones, prepara una intervención y comprueba sus efectos antes de entregar tus conclusiones.',
			'Camila',
			'Operaciones · NubeAndina',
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

export const ND_NOTICE_TITLE = 'Aviso de Operaciones'
export const ND_NOTICE_BODY =
	'Operaciones dejó un aviso sobre cambios inesperados al retomar sesiones de trabajo. Revísalo en Correo, en el PC de NubeAndina.'
