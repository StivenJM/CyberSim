import type { CaseMail } from '../../case-workbench/components/CaseMailWindow'

export const BV_INCIDENT_MAIL_ID = 'library-report-1'

export const BV_MAIL: readonly CaseMail[] = [
	{
		id: BV_INCIDENT_MAIL_ID,
		sender: 'Lucía Herrera · Biblioteca',
		address: 'lucia.herrera@bibliotecaviva.example',
		subject: 'Préstamos ajenos en el historial',
		date: '2026-10-26T08:55:00-05:00',
		preview: 'Una estudiante vio préstamos de otras personas en su historial.',
		unread: true,
		paragraphs: [
			'Hola, equipo:',
			'Una estudiante inició sesión y buscó en su historial de préstamos. El resultado incluyó préstamos de otras personas.',
			'Dejé las búsquedas relacionadas con el aviso en el Registro de consultas de BibliotecaViva. El proyecto del buscador está abierto en Visual Studio Code.',
			'Necesitamos saber qué ocurrió y recuperar el funcionamiento del historial.',
			'Lucía',
		],
	},
]

export const BV_NOTICE_TITLE = 'Nuevo mensaje de la biblioteca'
export const BV_NOTICE_BODY =
	'Hay un aviso sobre el historial de préstamos. Puedes leerlo en Correo, en el PC de BibliotecaViva.'
