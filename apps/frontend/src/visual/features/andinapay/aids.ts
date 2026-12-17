import type { AndinaPayAidLevel } from '@cybersim/exercises'

export const ANDINAPAY_AID_VERSION = 'andinapay-aids-1'

export type AndinaPayAidContext =
	| 'general'
	| 'investigacion'
	| 'intervencion'
	| 'comprobacion'
	| 'entrega'

export interface AndinaPayAidDefinition {
	readonly aidId: string
	readonly version: string
	readonly level: AndinaPayAidLevel
	readonly title: string
	readonly criterion: string
	readonly context: AndinaPayAidContext
	readonly text: string
}

/**
 * Local, controlled help catalogue. Only orientation and tool usage are always
 * visible; content help is shown on explicit request and recorded by the case.
 */
export const ANDINAPAY_AIDS: readonly AndinaPayAidDefinition[] = [
	{
		aidId: 'ap-uso-entorno',
		version: ANDINAPAY_AID_VERSION,
		level: 'uso',
		title: 'Cómo usar el entorno',
		criterion: 'Orientación de uso',
		context: 'general',
		text: 'Correo contiene el aviso inicial. Visual Studio Code y Repositorio permiten consultar materiales de solo lectura. Variables de entorno guarda configuración; Despliegue inicia, detiene o reinicia el servicio; Comprobación ejecuta instrumentos y conserva sus resultados. Tus notas son opcionales.',
	},
	{
		aidId: 'ap-proceso-general',
		version: ANDINAPAY_AID_VERSION,
		level: 'proceso',
		title: 'Separar lo observado de lo supuesto',
		criterion: 'Orientación general del encargo',
		context: 'general',
		text: 'Antes de actuar, separa lo que ya observaste de lo que estás suponiendo. Pregúntate qué comparación te ayudaría a distinguir tus explicaciones posibles.',
	},
	{
		aidId: 'ap-foco-general',
		version: ANDINAPAY_AID_VERSION,
		level: 'foco',
		title: 'Empezar por el aviso y los recursos',
		criterion: 'Orientación general del encargo',
		context: 'general',
		text: 'Revisa primero el aviso de Soporte en Correo y los recursos que menciona. Después contrasta lo que encuentres en las herramientas del escritorio.',
	},
	{
		aidId: 'ap-explicacion-general',
		version: ANDINAPAY_AID_VERSION,
		level: 'explicacion',
		title: 'Explicación honesta y alcance del encargo',
		criterion: 'Orientación general del encargo',
		context: 'general',
		text: 'No necesitas completar todos los pasos para presentar una explicación honesta: puedes declarar lo que conseguiste, lo que quedó pendiente y aquello que no pudiste determinar.',
	},
	{
		aidId: 'ap-resolucion-general',
		version: ANDINAPAY_AID_VERSION,
		level: 'resolucion',
		title: 'Recorrido general por las herramientas',
		criterion: 'Orientación general del encargo',
		context: 'general',
		text: 'Puedes abrir el aviso en Correo, revisar los materiales de solo lectura y usar Variables de entorno, Despliegue y Comprobación cuando decidas intervenir y contrastar resultados.',
	},
	{
		aidId: 'ap-proceso-investigacion',
		version: ANDINAPAY_AID_VERSION,
		level: 'proceso',
		title: 'Distinguir observación e hipótesis',
		criterion: 'Investigación y diagnóstico',
		context: 'investigacion',
		text: 'Antes de cerrar una explicación, pregúntate qué hechos observaste directamente y qué suposición estás añadiendo. Si aún no puedes decidir entre dos explicaciones, puedes dejarlo escrito como incertidumbre.',
	},
	{
		aidId: 'ap-foco-investigacion',
		version: ANDINAPAY_AID_VERSION,
		level: 'foco',
		title: 'Fuentes para contrastar la hipótesis',
		criterion: 'Investigación y diagnóstico',
		context: 'investigacion',
		text: 'Revisa el aviso de Soporte, el historial del repositorio y el inventario de claves. Compara lo que allí aparece con el estado actual del servicio y de sus registros.',
	},
	{
		aidId: 'ap-explicacion-investigacion',
		version: ANDINAPAY_AID_VERSION,
		level: 'explicacion',
		title: 'Qué muestra una copia histórica',
		criterion: 'Exposición histórica y confidencialidad',
		context: 'investigacion',
		text: 'Una copia que ya salió de la organización puede seguir siendo legible con la clave que la protegió. Cambiar el acceso futuro no la vuelve secreta otra vez; reconocer ese límite es distinto de una tarea pendiente.',
	},
	{
		aidId: 'ap-proceso-intervencion',
		version: ANDINAPAY_AID_VERSION,
		level: 'proceso',
		title: 'Distinguir decisión, cambio y aplicación',
		criterion: 'Intervención',
		context: 'intervencion',
		text: 'Pregúntate qué cambiaste, dónde quedó guardado y si el servicio en ejecución ya usa ese cambio. Son estados distintos y una comprobación permite observarlo.',
	},
	{
		aidId: 'ap-foco-intervencion',
		version: ANDINAPAY_AID_VERSION,
		level: 'foco',
		title: 'Comparar configuración guardada y servicio',
		criterion: 'Intervención',
		context: 'intervencion',
		text: 'Compara el valor guardado en Variables de entorno con la configuración que el servicio tiene en ejecución; Despliegue muestra su estado y sus operaciones.',
	},
	{
		aidId: 'ap-explicacion-intervencion',
		version: ANDINAPAY_AID_VERSION,
		level: 'explicacion',
		title: 'La configuración se aplica al iniciar',
		criterion: 'Intervención',
		context: 'intervencion',
		text: 'Guardar una variable modifica el expediente de configuración, pero el servicio mantiene la configuración con la que inició. Al reiniciarlo vuelve a leer el entorno; el sistema no realiza rekeys ni decide políticas por ti.',
	},
	{
		aidId: 'ap-resolucion-intervencion',
		version: ANDINAPAY_AID_VERSION,
		level: 'resolucion',
		title: 'Secuencia de corrección del acceso',
		criterion: 'Intervención',
		context: 'intervencion',
		text: 'En Variables de entorno reemplaza SETTLEMENT_ARCHIVE_TOKEN por un valor distinto del filtrado, guarda el cambio y reinicia el servicio en Despliegue. Después repite tus comprobaciones para ver la diferencia entre configuración guardada y aplicada.',
	},
	{
		aidId: 'ap-proceso-comprobacion',
		version: ANDINAPAY_AID_VERSION,
		level: 'proceso',
		title: 'Diseñar una comparación breve',
		criterion: 'Comprobación e interpretación',
		context: 'comprobacion',
		text: 'Escribe un plan que indique qué quieres distinguir. Puedes reutilizarlo en varias ejecuciones y cambiarlo sólo si cambia la pregunta.',
	},
	{
		aidId: 'ap-foco-comprobacion',
		version: ANDINAPAY_AID_VERSION,
		level: 'foco',
		title: 'Línea base y repetición',
		criterion: 'Comprobación e interpretación',
		context: 'comprobacion',
		text: 'Puedes ejecutar un instrumento antes de intervenir para conservar una línea base. Después de cambiar el estado del servicio, repite la comprobación y distingue el resultado actual del histórico.',
	},
	{
		aidId: 'ap-explicacion-comprobacion',
		version: ANDINAPAY_AID_VERSION,
		level: 'explicacion',
		title: 'Fallo del instrumento y resultado adverso',
		criterion: 'Comprobación e interpretación',
		context: 'comprobacion',
		text: 'Un resultado adverso significa que el instrumento respondió mostrando un comportamiento; un fallo del instrumento significa que no pudo ejecutarse. Ambos se conservan, pero no significan lo mismo.',
	},
	{
		aidId: 'ap-proceso-entrega',
		version: ANDINAPAY_AID_VERSION,
		level: 'proceso',
		title: 'Preparar una explicación honesta',
		criterion: 'Entrega y cierre',
		context: 'entrega',
		text: 'Incluye qué concluyes y en qué te basas, qué hiciste y por qué, qué comprobaste y qué queda pendiente. No necesitas presentar todos los resultados como satisfactorios.',
	},
	{
		aidId: 'ap-foco-entrega',
		version: ANDINAPAY_AID_VERSION,
		level: 'foco',
		title: 'Revisar el diagnóstico antes de presentar',
		criterion: 'Entrega y cierre',
		context: 'entrega',
		text: 'Revisa tu diagnóstico actual y compáralo con la evidencia reunida. Si cambió, explica qué evidencia nueva motivó la revisión.',
	},
	{
		aidId: 'ap-resolucion-entrega',
		version: ANDINAPAY_AID_VERSION,
		level: 'resolucion',
		title: 'Preparar y presentar sin perder trabajo',
		criterion: 'Entrega y cierre',
		context: 'entrega',
		text: 'Puedes preparar la entrega, revisar la vista previa y volver a comprobar o editar. La configuración y los resultados sólo quedan congelados al pulsar Presentar trabajo; después la copia confirmada ya no se modifica.',
	},
]

export function aidsForContext(
	context: AndinaPayAidContext,
): readonly AndinaPayAidDefinition[] {
	if (context === 'general') return ANDINAPAY_AIDS
	return ANDINAPAY_AIDS.filter(
		(aid) => aid.context === context || aid.context === 'general',
	)
}

export const ANDINAPAY_CONTENT_AID_LEVELS = [
	'proceso',
	'foco',
	'explicacion',
	'resolucion',
] as const

export type AndinaPayContentAidLevel =
	(typeof ANDINAPAY_CONTENT_AID_LEVELS)[number]

export interface AndinaPayAidLevelInfo {
	readonly label: string
	readonly description: string
}

export const ANDINAPAY_AID_LEVEL_INFO: Readonly<
	Record<AndinaPayContentAidLevel, AndinaPayAidLevelInfo>
> = {
	proceso: {
		label: 'Proceso',
		description: 'Una pregunta para ordenar cómo comparas o razonas.',
	},
	foco: {
		label: 'Foco',
		description: 'Una fuente o relación concreta que puedes revisar.',
	},
	explicacion: {
		label: 'Explicación',
		description: 'Un mecanismo o límite que conviene entender.',
	},
	resolucion: {
		label: 'Resolución',
		description: 'Una secuencia concreta que conduce a la solución.',
	},
}

export function aidsByLevelForContext(context: AndinaPayAidContext): readonly {
	readonly level: AndinaPayContentAidLevel
	readonly info: AndinaPayAidLevelInfo
	readonly aid: AndinaPayAidDefinition
}[] {
	const candidates = aidsForContext(context).filter(
		(
			aid,
		): aid is AndinaPayAidDefinition & {
			level: AndinaPayContentAidLevel
		} => aid.level !== 'uso',
	)
	return ANDINAPAY_CONTENT_AID_LEVELS.flatMap((level) => {
		const matching = candidates.filter((aid) => aid.level === level)
		const preferred =
			matching.find((aid) => aid.context === context) ?? matching[0]
		if (!preferred) return []
		return [{ level, info: ANDINAPAY_AID_LEVEL_INFO[level], aid: preferred }]
	})
}

const LEVEL_ORDER: readonly AndinaPayAidLevel[] = [
	'uso',
	'proceso',
	'foco',
	'explicacion',
	'resolucion',
]

export function sortedAids(
	aids: readonly AndinaPayAidDefinition[],
): readonly AndinaPayAidDefinition[] {
	return [...aids].sort(
		(left, right) =>
			LEVEL_ORDER.indexOf(left.level) - LEVEL_ORDER.indexOf(right.level),
	)
}
