import type { CaseMail } from '../../case-workbench/components/CaseMailWindow'

export const BV_INCIDENT_MAIL_ID = 'library-report-1'

export const BV_MAIL: readonly CaseMail[] = [
	{
		id: BV_INCIDENT_MAIL_ID,
		sender: 'Lucía Herrera · Biblioteca',
		address: 'lucia.herrera@bibliotecaviva.example',
		subject: 'Resultados inesperados en el historial de préstamos',
		date: '2026-10-26T08:55:00-05:00',
		preview:
			'Una estudiante encontró préstamos de otras personas al usar el buscador de su historial.',
		unread: true,
		paragraphs: [
			'Hola, equipo:',
			'Esta mañana recibimos el reporte de una estudiante que encontró préstamos de otras personas al utilizar el buscador de su historial.',
			'Su sesión estaba iniciada y la búsqueda se realizó desde el formulario habitual. Necesitamos revisar qué ocurrió y recuperar el funcionamiento esperado sin impedir las consultas de los estudiantes.',
			'Dejé disponibles el acceso al portal y los registros de las consultas relacionadas con el reporte. El proyecto del servicio está abierto en Visual Studio Code.',
			'Por favor, documenten lo que puedan comprobar y verifiquen los efectos de cualquier cambio antes de entregar el caso.',
			'Lucía',
		],
	},
]

export const BV_NOTICE_TITLE = 'Nuevo mensaje de la biblioteca'
export const BV_NOTICE_BODY =
	'La bibliotecaria dejó un reporte para el equipo técnico. Puedes leerlo en Correo, en el PC de BibliotecaViva.'
export const BV_NOTICE_ACTION = 'Abrir Correo'
