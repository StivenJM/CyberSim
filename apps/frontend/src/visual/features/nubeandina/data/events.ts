import type { NdSavedSession } from '@cybersim/exercises'

export type NdEventArea = 'security' | 'design' | 'infra'
export type NdEventStatus = 'preparing' | 'registration' | 'draft'
export type NdActivityStatus = 'confirmed' | 'review' | 'draft'

export interface NdEventActivity {
	readonly id: string
	readonly time: string
	readonly title: string
	readonly area: NdEventArea
	readonly location: string
	readonly status: NdActivityStatus
}

export interface NdEventViewDefaults {
	readonly track: NdEventArea
	readonly pageSize: number
	readonly template: 'basic' | 'report'
	readonly theme: 'light' | 'dark'
}

export interface NdEvent {
	readonly id: string
	readonly code?: string
	readonly name: string
	readonly dateIso: string
	readonly dateLabel: string
	readonly day: string
	readonly month: string
	readonly status: NdEventStatus
	readonly location: string
	readonly summary: string
	readonly initialView: NdEventViewDefaults
	readonly activities: readonly NdEventActivity[]
}

export const ND_EVENT_AREA_LABELS: Readonly<Record<NdEventArea, string>> = {
	security: 'Seguridad',
	design: 'Diseño',
	infra: 'Infraestructura',
}

export const ND_EVENT_STATUS_LABELS: Readonly<Record<NdEventStatus, string>> = {
	preparing: 'En preparación',
	registration: 'Inscripciones abiertas',
	draft: 'Borrador',
}

export const ND_ACTIVITY_STATUS_LABELS: Readonly<
	Record<NdActivityStatus, string>
> = {
	confirmed: 'Confirmada',
	review: 'En revisión',
	draft: 'Borrador',
}

export const ND_EVENT_PAGE_SIZES = [2, 3, 4, 5, 10] as const

export const ND_EVENTS: readonly NdEvent[] = [
	{
		id: 'congreso-tecnologia',
		code: 'EVT-204',
		name: 'Congreso de tecnología',
		dateIso: '2026-11-12',
		dateLabel: '12 al 14 de noviembre de 2026',
		day: '12',
		month: 'Nov',
		status: 'preparing',
		location: 'Centro de Convenciones Metropolitano · Quito',
		summary:
			'Tres jornadas de charlas y talleres sobre infraestructura, seguridad y diseño de productos tecnológicos.',
		initialView: {
			track: 'security',
			pageSize: 20,
			template: 'basic',
			theme: 'dark',
		},
		activities: [
			{
				id: 'ct-01',
				time: '08:30',
				title: 'Registro seguro de asistentes',
				area: 'security',
				location: 'Acceso principal',
				status: 'confirmed',
			},
			{
				id: 'ct-02',
				time: '10:00',
				title: 'Taller de contraseñas y accesos',
				area: 'security',
				location: 'Sala 2',
				status: 'confirmed',
			},
			{
				id: 'ct-03',
				time: '12:00',
				title: 'Revisión de credenciales del evento',
				area: 'security',
				location: 'Sala 2',
				status: 'review',
			},
			{
				id: 'ct-04',
				time: '15:30',
				title: 'Mesa redonda: respuesta a incidentes',
				area: 'security',
				location: 'Auditorio',
				status: 'confirmed',
			},
			{
				id: 'ct-05',
				time: '09:00',
				title: 'Diseño del recorrido del asistente',
				area: 'design',
				location: 'Sala 1',
				status: 'confirmed',
			},
			{
				id: 'ct-06',
				time: '11:00',
				title: 'Taller de interfaces accesibles',
				area: 'design',
				location: 'Sala 1',
				status: 'confirmed',
			},
			{
				id: 'ct-07',
				time: '13:30',
				title: 'Revisión de identidad visual',
				area: 'design',
				location: 'Sala 3',
				status: 'review',
			},
			{
				id: 'ct-08',
				time: '16:00',
				title: 'Presentación de prototipos',
				area: 'design',
				location: 'Auditorio',
				status: 'confirmed',
			},
			{
				id: 'ct-09',
				time: '07:30',
				title: 'Montaje de la red del recinto',
				area: 'infra',
				location: 'Hall central',
				status: 'review',
			},
			{
				id: 'ct-10',
				time: '09:30',
				title: 'Prueba de equipos audiovisuales',
				area: 'infra',
				location: 'Auditorio',
				status: 'confirmed',
			},
			{
				id: 'ct-11',
				time: '11:30',
				title: 'Configuración de cuentas de ponentes',
				area: 'infra',
				location: 'Sala de control',
				status: 'confirmed',
			},
			{
				id: 'ct-12',
				time: '14:00',
				title: 'Monitoreo de conectividad',
				area: 'infra',
				location: 'Sala de control',
				status: 'review',
			},
		],
	},
	{
		id: 'taller-seguridad-digital',
		name: 'Taller de seguridad digital',
		dateIso: '2026-11-05',
		dateLabel: '5 de noviembre de 2026',
		day: '5',
		month: 'Nov',
		status: 'registration',
		location: 'Laboratorio de Innovación · Quito',
		summary:
			'Jornada práctica sobre hábitos seguros, protección de cuentas y respuesta ante incidentes.',
		initialView: {
			track: 'security',
			pageSize: 3,
			template: 'report',
			theme: 'dark',
		},
		activities: [
			{
				id: 'ts-01',
				time: '08:00',
				title: 'Inscripción y verificación de asistentes',
				area: 'security',
				location: 'Recepción',
				status: 'confirmed',
			},
			{
				id: 'ts-02',
				time: '09:00',
				title: 'Taller: contraseñas y doble factor',
				area: 'security',
				location: 'Laboratorio A',
				status: 'confirmed',
			},
			{
				id: 'ts-03',
				time: '11:00',
				title: 'Simulación de phishing dirigido',
				area: 'security',
				location: 'Laboratorio A',
				status: 'confirmed',
			},
			{
				id: 'ts-04',
				time: '15:00',
				title: 'Cierre: plan de seguridad personal',
				area: 'security',
				location: 'Laboratorio A',
				status: 'review',
			},
			{
				id: 'ts-05',
				time: '08:30',
				title: 'Diseño de material de inscripción',
				area: 'design',
				location: 'Laboratorio B',
				status: 'confirmed',
			},
			{
				id: 'ts-06',
				time: '10:30',
				title: 'Taller de comunicación clara de riesgos',
				area: 'design',
				location: 'Laboratorio B',
				status: 'confirmed',
			},
			{
				id: 'ts-07',
				time: '13:00',
				title: 'Revisión de la guía del participante',
				area: 'design',
				location: 'Laboratorio B',
				status: 'review',
			},
			{
				id: 'ts-08',
				time: '16:00',
				title: 'Encuesta visual de cierre',
				area: 'design',
				location: 'Laboratorio B',
				status: 'draft',
			},
			{
				id: 'ts-09',
				time: '07:30',
				title: 'Preparación de equipos del laboratorio',
				area: 'infra',
				location: 'Laboratorio A',
				status: 'confirmed',
			},
			{
				id: 'ts-10',
				time: '08:30',
				title: 'Aislamiento de la red de práctica',
				area: 'infra',
				location: 'Sala técnica',
				status: 'confirmed',
			},
			{
				id: 'ts-11',
				time: '12:30',
				title: 'Respaldo de las estaciones',
				area: 'infra',
				location: 'Sala técnica',
				status: 'review',
			},
			{
				id: 'ts-12',
				time: '14:30',
				title: 'Revisión final de conectividad',
				area: 'infra',
				location: 'Sala técnica',
				status: 'draft',
			},
		],
	},
	{
		id: 'encuentro-innovacion',
		name: 'Encuentro de innovación',
		dateIso: '2026-12-03',
		dateLabel: '3 de diciembre de 2026',
		day: '3',
		month: 'Dic',
		status: 'draft',
		location: 'Campus Norte · Auditorio',
		summary:
			'Encuentro abierto para compartir proyectos, prototipos y nuevas ideas de la comunidad.',
		initialView: {
			track: 'design',
			pageSize: 2,
			template: 'basic',
			theme: 'light',
		},
		activities: [
			{
				id: 'ei-01',
				time: '09:00',
				title: 'Curaduría de proyectos',
				area: 'design',
				location: 'Sala de exposición',
				status: 'draft',
			},
			{
				id: 'ei-02',
				time: '10:30',
				title: 'Diseño de la experiencia del visitante',
				area: 'design',
				location: 'Sala de exposición',
				status: 'draft',
			},
			{
				id: 'ei-03',
				time: '12:30',
				title: 'Revisión de señalética',
				area: 'design',
				location: 'Hall principal',
				status: 'review',
			},
			{
				id: 'ei-04',
				time: '16:30',
				title: 'Dinámica de cierre y reconocimientos',
				area: 'design',
				location: 'Auditorio',
				status: 'draft',
			},
			{
				id: 'ei-05',
				time: '08:30',
				title: 'Registro y control de acceso',
				area: 'security',
				location: 'Hall principal',
				status: 'confirmed',
			},
			{
				id: 'ei-06',
				time: '11:00',
				title: 'Protocolo de cuidado de equipos',
				area: 'security',
				location: 'Sala de exposición',
				status: 'review',
			},
			{
				id: 'ei-07',
				time: '13:30',
				title: 'Revisión de permisos de expositores',
				area: 'security',
				location: 'Sala técnica',
				status: 'draft',
			},
			{
				id: 'ei-08',
				time: '15:30',
				title: 'Plan de contingencia del evento',
				area: 'security',
				location: 'Sala técnica',
				status: 'review',
			},
			{
				id: 'ei-09',
				time: '08:00',
				title: 'Adecuación del auditorio',
				area: 'infra',
				location: 'Auditorio',
				status: 'draft',
			},
			{
				id: 'ei-10',
				time: '10:00',
				title: 'Montaje de pantallas y sonido',
				area: 'infra',
				location: 'Auditorio',
				status: 'review',
			},
			{
				id: 'ei-11',
				time: '12:00',
				title: 'Pruebas de grabación',
				area: 'infra',
				location: 'Sala técnica',
				status: 'draft',
			},
			{
				id: 'ei-12',
				time: '14:00',
				title: 'Conexión de red para stands',
				area: 'infra',
				location: 'Sala de exposición',
				status: 'review',
			},
		],
	},
] as const

export function ndEventById(id: string | null): NdEvent | undefined {
	if (!id) return undefined
	return ND_EVENTS.find((event) => event.id === id)
}

export function ndEventAreaLabel(value: unknown): string {
	return typeof value === 'string' && Object.hasOwn(ND_EVENT_AREA_LABELS, value)
		? ND_EVENT_AREA_LABELS[value as NdEventArea]
		: 'Sin área'
}

export function ndEventActivityStatusLabel(status: NdActivityStatus): string {
	return ND_ACTIVITY_STATUS_LABELS[status]
}

export interface NdActivityPage {
	readonly items: readonly NdEventActivity[]
	readonly total: number
	readonly totalPages: number
	readonly page: number
	readonly from: number
	readonly to: number
}

export function ndActivityPage(
	event: NdEvent,
	track: NdEventArea,
	pageSize: number,
	requestedPage = 1,
): NdActivityPage {
	const filtered = event.activities.filter(
		(activity) => activity.area === track,
	)
	const size =
		Number.isInteger(pageSize) && pageSize > 0 ? Math.min(pageSize, 50) : 1
	const total = filtered.length
	const totalPages = Math.max(1, Math.ceil(total / size))
	const page = Math.min(
		Math.max(1, Number.isFinite(requestedPage) ? Math.trunc(requestedPage) : 1),
		totalPages,
	)
	const start = (page - 1) * size
	const items = filtered.slice(start, start + size)
	return {
		items,
		total,
		totalPages,
		page,
		from: total === 0 ? 0 : start + 1,
		to: total === 0 ? 0 : start + items.length,
	}
}

export function ndLatestEventSession(
	savedSessions: readonly NdSavedSession[],
	eventId: string,
): NdSavedSession | undefined {
	for (let index = savedSessions.length - 1; index >= 0; index -= 1) {
		const session = savedSessions[index]
		if (session?.eventId === eventId) return session
	}
	return undefined
}
