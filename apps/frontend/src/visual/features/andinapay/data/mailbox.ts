import {
	ANDINAPAY_CARD_EXPORT_NAME,
	ANDINAPAY_CARD_EXPORT_PATH,
	ANDINAPAY_REPORTED_CARD_ROWS,
	type AndinaPayReportedCardRow,
} from '@cybersim/exercises'

export interface AndinaPayMail {
	readonly id: string
	readonly sender: string
	readonly address: string
	readonly subject: string
	readonly date: string
	readonly preview: string
	readonly paragraphs: readonly string[]
	readonly reportedCardRows?: readonly AndinaPayReportedCardRow[]
	readonly unread?: boolean
	readonly attachments?: readonly { name: string; reference: string }[]
}

export const ANDINAPAY_INCIDENT_MAIL_ID = 'support-1042'
const ANDINAPAY_SUPPORT_SENDER = 'Soporte de AndinaPay'
const ANDINAPAY_INCIDENT_MAIL_SUBJECT =
	'Aviso de seguridad para revisar · #1042'

export const ANDINAPAY_INCIDENT_NOTICE = `Recibiste un correo de ${ANDINAPAY_SUPPORT_SENDER}. En el PC Analista, abre Correo y busca «${ANDINAPAY_INCIDENT_MAIL_SUBJECT}».`

// Fixed narrative clock: Monday 26 October 2026, America/Guayaquil.
// Background mail adds workplace context, never evidence requirements or scores.
export const ANDINAPAY_MAIL: readonly AndinaPayMail[] = [
	{
		id: 'office-water',
		sender: 'Paula · Administración',
		address: 'paula@andinapay.example',
		subject: 'Visita de mantenimiento del dispensador',
		date: '2026-10-26T08:40:00-05:00',
		preview: 'El técnico viene al mediodía; recepción se encarga de recibirlo.',
		unread: true,
		paragraphs: [
			'Buen día, equipo. El proveedor confirmó la limpieza del dispensador de la cocina para hoy entre las 12:00 y las 12:30.',
			'Recepción se encarga de recibir al técnico. Durante ese rato pueden usar el agua de la sala de reuniones; no hace falta mover nada de los puestos.',
			'Gracias,\nPaula',
		],
	},
	{
		id: ANDINAPAY_INCIDENT_MAIL_ID,
		sender: ANDINAPAY_SUPPORT_SENDER,
		address: 'soporte@andinapay.example',
		subject: ANDINAPAY_INCIDENT_MAIL_SUBJECT,
		date: '2026-10-26T08:36:00-05:00',
		preview:
			'Te reenviamos un aviso con números de tarjeta y fechas de vencimiento. Gerencia te pide verificar su origen.',
		unread: true,
		paragraphs: [
			'A las 08:30 recibimos un mensaje con números de tarjeta y fechas de vencimiento. No hemos identificado al remitente ni confirmado de dónde salieron los datos. Gerencia te pide revisar la muestra y determinar qué información pudo quedar expuesta.',
			'Adjuntamos el mensaje original.',
			ANDINAPAY_SUPPORT_SENDER,
			'— Mensaje recibido · 26 de octubre, 08:30 —\nRemitente: no identificado\n\n«Encontré en un foro estas filas que parecen venir de su base de datos. También les adjunto el archivo que encontré.»',
		],
		reportedCardRows: ANDINAPAY_REPORTED_CARD_ROWS,
		attachments: [
			{
				name: ANDINAPAY_CARD_EXPORT_NAME,
				reference: ANDINAPAY_CARD_EXPORT_PATH,
			},
		],
	},
	{
		id: 'settlement-close',
		sender: 'Diego · Operaciones',
		address: 'diego@andinapay.example',
		subject: 'Conciliación del viernes: cierre registrado',
		date: '2026-10-26T08:12:00-05:00',
		preview:
			'Las dos diferencias eran del corte bancario; el cierre quedó registrado.',
		paragraphs: [
			'Buenos días. Cerramos la conciliación del viernes: los dos abonos que quedaban pendientes entraron en el siguiente corte del banco y ya están asociados a sus liquidaciones.',
			'El detalle quedó en la carpeta habitual de Operaciones. El equipo de soporte ya puede responder las consultas de esos comercios con el comprobante del cierre.',
			'Diego',
		],
	},
	{
		id: 'merchant-receipts',
		sender: 'Valeria · Soporte a comercios',
		address: 'soporte@andinapay.example',
		subject: 'Re: Nombre comercial en los comprobantes',
		date: '2026-10-26T07:55:00-05:00',
		preview:
			'La tienda confirmó el nombre que quiere mostrar. El ticket sigue con soporte.',
		paragraphs: [
			'Hola, equipo. La persona encargada de La Esquina confirmó que quiere mostrar el nombre del local en el comprobante, en lugar de la razón social completa.',
			'Ya le expliqué dónde se cambia en su panel. El ticket queda con soporte hasta que confirme cómo sale el siguiente comprobante; no requiere revisión técnica por ahora.',
			'Valeria',
		],
	},
	{
		id: 'weekly-coordination',
		sender: 'Camila · Gerencia',
		address: 'camila@andinapay.example',
		subject: 'Coordinación del lunes: cambio de sala',
		date: '2026-10-23T16:20:00-05:00',
		preview:
			'La reunión de coordinación será en la sala pequeña; la agenda sigue igual.',
		paragraphs: [
			'Equipo, el lunes usaremos la sala pequeña para la coordinación de las 10:00. La sala grande está reservada para las entrevistas de comercios.',
			'Mantenemos la agenda: altas de la semana, consultas pendientes de soporte y disponibilidad del equipo. Si alguien no puede asistir, me deja su actualización por el canal interno.',
			'Buen fin de semana,\nCamila',
		],
	},
	{
		id: 'office-delivery',
		sender: 'Paula · Administración',
		address: 'paula@andinapay.example',
		subject: 'Llegaron los soportes para las pantallas',
		date: '2026-10-23T11:10:00-05:00',
		preview:
			'Los soportes están en recepción. La instalación se coordina con cada puesto.',
		paragraphs: [
			'Ya llegaron los soportes que pedimos para las pantallas. Dejé las cajas en recepción con el nombre de cada puesto.',
			'La instalación se coordina individualmente para no interrumpir el trabajo. Quienes estaban esperando uno pueden escribirme cuando tengan un espacio esta semana.',
			'Paula',
		],
	},
]
