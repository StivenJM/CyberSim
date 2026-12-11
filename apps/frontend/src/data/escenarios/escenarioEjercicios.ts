import type { InvestigatedCaseId } from '@cybersim/scenario-contract'

import { defineScenario } from '../../scenarios/defineScenario'
import {
	AccionesRealizables,
	ObjetosManejables,
} from '../../shared/types/AccionesEnums'
import {
	EstadoAtaqueDispositivo,
	Mueble,
	TipoDispositivo,
	TipoEvento,
} from '../../shared/types/DeviceEnums'
import type { DefinicionEscenario } from '../../shared/types/EscenarioTypes'
import { ANDINAPAY_PHASES } from '../../visual/features/andinapay/state/caseProgress'
import { BIBLIOTECAVIVA_PHASES } from '../../visual/features/bibliotecaviva/state/phases'
import { NUBEANDINA_PHASES } from '../../visual/features/nubeandina/state/phases'
import { ColoresRed } from '../colores'

/**
 * Cinco ejercicios investigados del conjunto 2.0.
 *
 * La definición aporta identidad, topología y fases; el modelo de dominio, los
 * verificadores viven en `@cybersim/exercises`. El manifiesto enlaza el caso mediante `exercise`.
 */
interface ExerciseSeed {
	readonly id: number
	readonly caseId: InvestigatedCaseId
	readonly slug: string
	readonly titulo: string
	readonly descripcion: string
	readonly zona: string
	readonly dispositivo: string
	readonly fases: readonly string[]
}

const SEEDS: readonly ExerciseSeed[] = [
	{
		id: 101,
		caseId: 'cwe-321-andinapay',
		slug: 'andinapay-clave-expuesta',
		titulo: 'AndinaPay: un aviso por investigar',
		descripcion:
			'Un aviso menciona datos de la empresa. Investiga los materiales disponibles, fundamenta tu diagnóstico y contrasta el alcance de tu respuesta.',
		zona: 'AndinaPay · Operaciones',
		dispositivo: 'PC Analista',
		fases: ANDINAPAY_PHASES.map((phase) => phase.name),
	},
	{
		id: 102,
		caseId: 'cwe-89-bibliotecaviva',
		slug: 'bibliotecaviva-consultas-seguras',
		titulo: 'BibliotecaViva: un historial inesperado',
		descripcion:
			'La biblioteca recibió un reporte sobre resultados inesperados en el historial de préstamos. Investiga lo ocurrido, realiza una intervención y comprueba sus efectos.',
		zona: 'BibliotecaViva · Biblioteca universitaria',
		dispositivo: 'PC de BibliotecaViva',
		fases: BIBLIOTECAVIVA_PHASES.map((phase) => phase.name),
	},
	{
		id: 103,
		caseId: 'cwe-434-talentoandino',
		slug: 'talentoandino-cargas-seguras',
		titulo: 'TalentoAndino: admisión de archivos',
		descripcion:
			'El portal guarda lo que el candidato sube y lo sirve desde una carpeta pública. Implantar admisión, cuarentena y entrega mediada.',
		zona: 'TalentoAndino · Estación de Análisis',
		dispositivo: 'TA-IR-01',
		fases: [
			'Familiarización',
			'Diagnóstico D1',
			'Admisión y cuarentena',
			'Pruebas e informe',
		],
	},
	{
		id: 104,
		caseId: 'cwe-306-andeanlogix',
		slug: 'andeanlogix-funciones-criticas',
		titulo: 'AndeanLogix: funciones administrativas',
		descripcion:
			'El panel administrativo no comprueba identidad ni permiso en todas sus rutas. Restablecer la matriz de acceso sin bloquear Operaciones.',
		zona: 'AndeanLogix · Estación de Análisis',
		dispositivo: 'AL-IR-01',
		fases: [
			'Familiarización',
			'Diagnóstico D1',
			'Política de acceso',
			'Pruebas e informe',
		],
	},
	{
		id: 105,
		caseId: 'cwe-502-nubeandina',
		slug: 'nubeandina-sesiones-no-confiables',
		titulo: 'NubeAndina: un reporte sobre sesiones',
		descripcion:
			'Operaciones reportó cambios inesperados al retomar sesiones de trabajo. Investiga los materiales disponibles, prepara una intervención y comprueba sus efectos.',
		zona: 'NubeAndina · Gestión de eventos',
		dispositivo: 'PC de NubeAndina',
		fases: NUBEANDINA_PHASES.map((phase) => phase.name),
	},
]

const ANDINAPAY_OBJETIVOS = ANDINAPAY_PHASES.map((phase) => [phase.product])

const ANDINAPAY_AVISO_INFO = {
	accion: AccionesRealizables.CLICK,
	objeto: ObjetosManejables.CONFIG_FIREWALL,
	val: {},
}

const BIBLIOTECAVIVA_EVENTOS = [
	{
		nombreEvento: 'Aviso recibido',
		tipoEvento: TipoEvento.VERIFICACION_ACCION_JUGADOR,
		tiempoNotificacion: 5,
		tiempoEnOcurrir: 999999,
		descripcion: 'Nuevo mensaje de la biblioteca',
		fase: 1,
	},
]

const ANDINAPAY_EVENTOS = [
	{
		nombreEvento: 'Aviso recibido',
		tipoEvento: TipoEvento.VERIFICACION_ACCION_JUGADOR,
		tiempoNotificacion: 5,
		tiempoEnOcurrir: 999999,
		descripcion:
			'Soporte te reenvió un mensaje para revisar. Abre Correo en el PC del analista; los materiales recibidos también se pueden consultar en Visual Studio Code.',
		fase: 1,
		infoAdicional: ANDINAPAY_AVISO_INFO,
	},
]

function dispositivoDeCaso(
	id: number,
	tipo: TipoDispositivo,
	nombre: string,
	software: string,
	posicion: { x: number; y: number; z: number; rotacionY: number },
	redes: string[],
	extra: Record<string, unknown> = {},
) {
	return {
		id,
		tipo,
		nombre,
		sistemaOperativo:
			tipo === TipoDispositivo.ROUTER ? 'Cisco IOS' : 'CyberSim Lab',
		hardware:
			tipo === TipoDispositivo.SERVER
				? 'Servidor de laboratorio'
				: tipo === TipoDispositivo.ROUTER
					? 'Router de laboratorio'
					: 'Estación de laboratorio',
		software,
		posicion,
		estadoAtaque: EstadoAtaqueDispositivo.NORMAL,
		activos: [],
		redes,
		...extra,
	}
}

function definitionOf(seed: ExerciseSeed): DefinicionEscenario {
	const isAndinaPay = seed.caseId === 'cwe-321-andinapay'
	const isBibliotecaViva = seed.caseId === 'cwe-89-bibliotecaviva'
	const isNubeAndina = seed.caseId === 'cwe-502-nubeandina'
	const redes = isAndinaPay
		? [
				{ nombre: 'LAB', color: ColoresRed.CIAN },
				{ nombre: 'Internet', color: ColoresRed.ROJO },
			]
		: [
				{
					nombre: isBibliotecaViva
						? 'BibliotecaViva'
						: isNubeAndina
							? 'NubeAndina'
							: 'LAB',
					color:
						isBibliotecaViva || isNubeAndina
							? ColoresRed.TURQUESA
							: ColoresRed.CIAN,
				},
			]

	const redDeCaso = isBibliotecaViva
		? 'BibliotecaViva'
		: isNubeAndina
			? 'NubeAndina'
			: 'LAB'

	const espaciosBibliotecaViva = [
		{
			id: 1,
			mueble: Mueble.MESA,
			posicion: { x: 0, y: 0, z: 0, rotacionY: 0 },
			dispositivos: [
				dispositivoDeCaso(
					seed.id * 100,
					TipoDispositivo.WORKSTATION,
					'PC de BibliotecaViva',
					'Correo, BibliotecaViva y Visual Studio Code',
					{ x: 0, y: 0, z: 0, rotacionY: 0 },
					[redDeCaso],
				),
			],
		},
		{
			id: 2,
			mueble: Mueble.LIBRE,
			posicion: { x: -2.5, y: 0, z: 0, rotacionY: 0 },
			dispositivos: [
				dispositivoDeCaso(
					seed.id * 100 + 1,
					TipoDispositivo.SERVER,
					'Servidor de BibliotecaViva',
					'Aplicación de préstamos',
					{ x: -2.5, y: 0, z: 0, rotacionY: 180 },
					[redDeCaso],
				),
			],
		},
		{
			id: 3,
			mueble: Mueble.LIBRE,
			posicion: { x: 2.5, y: 0, z: 0, rotacionY: 0 },
			dispositivos: [
				dispositivoDeCaso(
					seed.id * 100 + 2,
					TipoDispositivo.SERVER,
					'Servidor de datos',
					'Almacenamiento de préstamos',
					{ x: 2.5, y: 0, z: 0, rotacionY: 0 },
					[redDeCaso],
				),
			],
		},
		{
			id: 4,
			mueble: Mueble.RACK,
			posicion: { x: 3, y: 0, z: 2.5, rotacionY: 0 },
			dispositivos: [
				dispositivoDeCaso(
					seed.id * 100 + 3,
					TipoDispositivo.ROUTER,
					'Router de la oficina',
					'Routing local',
					{ x: 3, y: 0, z: 2.5, rotacionY: 0 },
					[redDeCaso],
				),
			],
		},
	]

	const espaciosNubeAndina = [
		{
			id: 1,
			mueble: Mueble.MESA,
			posicion: { x: 0, y: 0, z: 0, rotacionY: 0 },
			dispositivos: [
				dispositivoDeCaso(
					seed.id * 100,
					TipoDispositivo.WORKSTATION,
					'PC de NubeAndina',
					'Correo, NubeAndina y Visual Studio Code',
					{ x: 0, y: 0, z: 0, rotacionY: 0 },
					[redDeCaso],
				),
			],
		},
		{
			id: 2,
			mueble: Mueble.LIBRE,
			posicion: { x: -2.5, y: 0, z: 0, rotacionY: 0 },
			dispositivos: [
				dispositivoDeCaso(
					seed.id * 100 + 1,
					TipoDispositivo.SERVER,
					'Servidor de NubeAndina',
					'Servicio de sesiones de trabajo',
					{ x: -2.5, y: 0, z: 0, rotacionY: 180 },
					[redDeCaso],
				),
			],
		},
	]

	const espacios = isAndinaPay
		? [
				{
					id: 1,
					mueble: Mueble.MESA,
					posicion: { x: 0, y: 0, z: 0, rotacionY: 0 },
					dispositivos: [
						dispositivoDeCaso(
							seed.id * 100,
							TipoDispositivo.WORKSTATION,
							seed.dispositivo,
							'Visual Studio Code, banco y verificador',
							{ x: 0, y: 0, z: 0, rotacionY: 0 },
							['LAB'],
						),
					],
				},
				{
					id: 2,
					mueble: Mueble.LIBRE,
					posicion: { x: -2.5, y: 0, z: 0, rotacionY: 0 },
					dispositivos: [
						dispositivoDeCaso(
							seed.id * 100 + 1,
							TipoDispositivo.SERVER,
							'Servidor de Datos',
							'Base de datos de registros',
							{ x: -2.5, y: 0, z: 0, rotacionY: 180 },
							['LAB'],
						),
					],
				},
				{
					id: 3,
					mueble: Mueble.LIBRE,
					posicion: { x: 2.5, y: 0, z: 0, rotacionY: 0 },
					dispositivos: [
						dispositivoDeCaso(
							seed.id * 100 + 2,
							TipoDispositivo.SERVER,
							'Servidor de Claves',
							'Servicio de claves y custodia',
							{ x: 2.5, y: 0, z: 0, rotacionY: 0 },
							['LAB'],
						),
					],
				},
				{
					id: 4,
					mueble: Mueble.RACK,
					posicion: { x: 3, y: 0, z: 2.5, rotacionY: 0 },
					dispositivos: [
						dispositivoDeCaso(
							seed.id * 100 + 3,
							TipoDispositivo.ROUTER,
							'Router de la Oficina',
							'Routing, Firewall',
							{ x: 3, y: 0, z: 2.5, rotacionY: 0 },
							['LAB', 'Internet'],
							{ conectadoAInternet: true },
						),
					],
				},
			]
		: isBibliotecaViva
			? espaciosBibliotecaViva
			: isNubeAndina
				? espaciosNubeAndina
				: [
						{
							id: 1,
							mueble: Mueble.MESA,
							posicion: { x: 0, y: 0, z: 0, rotacionY: 0 },
							dispositivos: [
								dispositivoDeCaso(
									seed.id * 100,
									TipoDispositivo.WORKSTATION,
									seed.dispositivo,
									'Expediente, banco y verificador',
									{ x: 0, y: 0, z: 0, rotacionY: 0 },
									['LAB'],
								),
							],
						},
					]

	return {
		id: seed.id,
		slug: seed.slug,
		titulo: seed.titulo,
		categoria: 'Conjunto 2.0 · Ejercicios investigados',
		descripcion: seed.descripcion,
		presupuestoInicial: 0,
		ataques: [],
		eventos: isAndinaPay
			? [...ANDINAPAY_EVENTOS]
			: isBibliotecaViva
				? [...BIBLIOTECAVIVA_EVENTOS]
				: [],
		accionesEsperadas: [],
		fases: seed.fases.map((nombre, index) => ({
			id: index + 1,
			nombre,
			descripcion: isAndinaPay
				? (ANDINAPAY_PHASES[index]?.description ?? nombre)
				: isBibliotecaViva
					? (BIBLIOTECAVIVA_PHASES[index]?.description ?? nombre)
					: isNubeAndina
						? (NUBEANDINA_PHASES[index]?.description ?? nombre)
						: nombre,
			faseActual: index === 0,
			completada: false,
			objetivos: isAndinaPay
				? (ANDINAPAY_OBJETIVOS[index] ?? []).map((descripcion) => ({
						descripcion,
						completado: false,
					}))
				: isBibliotecaViva
					? [
							{
								descripcion: BIBLIOTECAVIVA_PHASES[index]?.product ?? nombre,
								completado: false,
							},
						]
					: isNubeAndina
						? [
								{
									descripcion: NUBEANDINA_PHASES[index]?.product ?? nombre,
									completado: false,
								},
							]
						: [],
		})),
		zonas: [
			{
				id: 1,
				nombre: seed.zona,
				dominio: 'lab.invalid',
				redes,
				personas: [],
				oficinas: [
					{
						id: seed.id * 10,
						nombre: 'Estación de Análisis',
						posicion: { x: 2, y: 0, z: 0, rotacionY: 0 },
						espacios,
					},
				],
			},
		],
	}
}

const defined = SEEDS.map((seed) =>
	defineScenario(definitionOf(seed), {
		status: 'published',
		exercise: { caseId: seed.caseId, form: 'A' },
	}),
)

export const escenarioAndinapayClaveExpuesta = defined[0]
export const escenarioBibliotecaVivaConsultas = defined[1]
export const escenarioTalentoAndinoCargas = defined[2]
export const escenarioAndeanLogixFunciones = defined[3]
export const escenarioNubeAndinaSesiones = defined[4]
