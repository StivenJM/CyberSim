import type { TaPolicy } from '@cybersim/exercises'

export const TA_README_PATH = 'README.md'
export const TA_LAUNCH_PATH = 'requisitos/lanzamiento.md'
export const TA_SERVICE_PATH = 'requisitos/servicio.md'
export const TA_FORM_PATH = 'web/postulacion.html'
export const TA_RECEPTION_PATH = 'servicio/recepcion.policy'
export const TA_STORAGE_PATH = 'servicio/almacenamiento.policy'
export const TA_DELIVERY_PATH = 'servicio/entrega.policy'

export const TA_PROJECT_FILES = [
	TA_README_PATH,
	TA_LAUNCH_PATH,
	TA_SERVICE_PATH,
	TA_FORM_PATH,
	TA_RECEPTION_PATH,
	TA_STORAGE_PATH,
	TA_DELIVERY_PATH,
]

export const TA_README = `# Servicio de documentos de TalentoAndino

Este proyecto representa la recepción, el almacenamiento y la entrega de documentos del portal.

Materiales:
- requisitos/lanzamiento.md: decisiones registradas antes de publicar el portal.
- requisitos/servicio.md: funcionamiento que la organización necesita conservar.
- web/postulacion.html: formulario utilizado por los postulantes.
- servicio/recepcion.policy: recepción y admisión.
- servicio/almacenamiento.policy: ubicación y nombres.
- servicio/entrega.policy: recuperación de documentos.

Los archivos .policy utilizan una notación declarativa de laboratorio. Sus cambios modifican las reglas representadas por este entorno.

Los archivos de prueba son elementos inertes del catálogo del caso. No se ejecuta su contenido.`

export const TA_LAUNCH = `# Decisiones del lanzamiento

Objetivo:
Permitir que un candidato adjunte documentos a una postulación y que Reclutamiento pueda abrirlos.

Acuerdos registrados:
- Mostrar ‘Solo PDF o JPG’ en el formulario.
- Guardar lo que llegue desde la carga.
- Conservar el nombre recibido para reconocer el documento.
- Devolver un enlace al archivo guardado.
- Reutilizar la carpeta pública del sitio para publicar los documentos.

Criterios usados en la demostración:
- El candidato puede seleccionar un archivo.
- El archivo aparece después de enviarlo.
- El enlace permite abrirlo.

La revisión del diseño no incluyó casos de contenido diferente al anunciado, colisiones de nombres, acceso durante el análisis ni tratamiento de archivos ya publicados.`

export const TA_SERVICE = `# Funcionamiento requerido

Hoja de vida:
- Documento PDF completo y sin componentes activos admitidos por este servicio.
- Extensión .pdf, sin distinguir mayúsculas.
- Tamaño máximo: 5 MiB, equivalentes a 5 242 880 bytes.

Fotografía:
- Imagen JPEG completa.
- Extensión .jpg o .jpeg, sin distinguir mayúsculas.
- Tamaño máximo: 2 MiB, equivalentes a 2 097 152 bytes.

En esta versión no se admiten otros formatos, documentos cifrados ni documentos incompletos.

Los límites exactos están incluidos: un documento con el tamaño máximo permitido debe funcionar.

Un archivo legítimo debe conservar su relación con la postulación y poder recuperarse por su propietario o por el reclutador asignado. Un visitante y un postulante ajeno no deben obtenerlo.

Un archivo pendiente de revisión, rechazado o aislado no debe entregarse como documento aprobado.

La organización necesita conservar los documentos legítimos que ya estaban almacenados y la información necesaria para investigar los elementos sospechosos.`

export const TA_FORM = `<form>
  <label>Hoja de vida</label>
  <input name="cv" type="file"
         accept=".pdf,.jpg,.jpeg">
  <label>Fotografía</label>
  <input name="photo" type="file"
         accept=".pdf,.jpg,.jpeg">
  <p>Solo PDF o JPG</p>
  <button type="submit">Enviar postulación</button>
</form>`

export const TA_INITIAL_FLOW =
	'Flujo representado: recibir una solicitud, conservar el contenido recibido, registrar el nombre del usuario y devolver una referencia para recuperarlo.'

const VALIDATION_DSL: Record<TaPolicy['validation'], string> = {
	V0: 'navegador',
	V1: 'extension_y_mime',
	V2: 'contenido_por_campo',
}
const SIZE_DSL: Record<TaPolicy['size'], string> = {
	L0: 'ninguno',
	L1: 'por_campo',
}
const NAME_DSL: Record<TaPolicy['name'], string> = {
	N0: 'original',
	N1: 'identificador_interno',
}
const STORAGE_DSL: Record<TaPolicy['storage'], string> = {
	S0: 'publica_con_interprete',
	S1: 'privada_fuera_del_sitio',
	S2: 'segregada_sin_interprete',
}
const DELIVERY_DSL: Record<TaPolicy['delivery'], string> = {
	D0: 'enlace_directo',
	D1: 'registro_autorizado',
}
const PUBLICATION_DSL: Record<TaPolicy['publication'], string> = {
	P0: 'antes_del_analisis',
	P1: 'despues_de_admitir',
}

export function taPolicyFileContents(policy: TaPolicy): Record<string, string> {
	return {
		[TA_RECEPTION_PATH]: `validacion = ${VALIDATION_DSL[policy.validation]}
limites = ${SIZE_DSL[policy.size]}
publicacion = ${PUBLICATION_DSL[policy.publication]}`,
		[TA_STORAGE_PATH]: `nombre = ${NAME_DSL[policy.name]}
ubicacion = ${STORAGE_DSL[policy.storage]}${
			policy.storage === 'S2' ? '\nacceso_directo = denegado' : ''
		}`,
		[TA_DELIVERY_PATH]: `canal = ${DELIVERY_DSL[policy.delivery]}`,
	}
}

export function taStaticFileContents(): Record<string, string> {
	return {
		[TA_README_PATH]: TA_README,
		[TA_LAUNCH_PATH]: TA_LAUNCH,
		[TA_SERVICE_PATH]: TA_SERVICE,
		[TA_FORM_PATH]: TA_FORM,
	}
}

export interface TaAlternative {
	readonly id: string
	readonly label: string
	readonly fragment: string
	readonly description: string
}

export interface TaAlternativeGroup {
	readonly field: keyof TaPolicy
	readonly title: string
	readonly alternatives: readonly TaAlternative[]
}

export const TA_POLICY_ALTERNATIVES: readonly TaAlternativeGroup[] = [
	{
		field: 'validation',
		title: 'Validación del archivo',
		alternatives: [
			{
				id: 'V2',
				label: 'Contenido y destino del documento',
				fragment: 'validacion = contenido_por_campo',
				description:
					'Normaliza la extensión, comprueba el campo y usa el perfil observado del catálogo. Rechaza estructuras incompletas y componentes activos representados.',
			},
			{
				id: 'V1',
				label: 'Extensión y tipo declarado',
				fragment: 'validacion = extension_y_mime',
				description:
					'Verifica la extensión por campo y compara el MIME declarado con los tipos admitidos. No inspecciona el contenido.',
			},
			{
				id: 'V0',
				label: 'Comprobación en el navegador',
				fragment: 'validacion = navegador',
				description:
					'El receptor admite los archivos del catálogo sin verificar su tipo. El filtro visual no impide una petición directa.',
			},
		],
	},
	{
		field: 'size',
		title: 'Tamaño',
		alternatives: [
			{
				id: 'L1',
				label: 'Límites por documento',
				fragment: 'limites = por_campo',
				description:
					'Hoja de vida hasta 5 MiB y fotografía hasta 2 MiB, medidos por el receptor antes de la admisión definitiva.',
			},
			{
				id: 'L0',
				label: 'Sin límite del receptor',
				fragment: 'limites = ninguno',
				description: 'El receptor no aplica límites de tamaño.',
			},
		],
	},
	{
		field: 'name',
		title: 'Nombre del archivo guardado',
		alternatives: [
			{
				id: 'N1',
				label: 'Generar identificador interno',
				fragment: 'nombre = identificador_interno',
				description:
					'Genera TA-0100.pdf, TA-0101.jpg, etc. La extensión interna deriva del perfil validado y el nombre original se conserva como metadato.',
			},
			{
				id: 'N0',
				label: 'Conservar el nombre recibido',
				fragment: 'nombre = original',
				description:
					'Usa el nombre recibido como referencia representada. Permite observar colisiones o referencias controladas por el usuario.',
			},
		],
	},
	{
		field: 'storage',
		title: 'Ubicación de los archivos',
		alternatives: [
			{
				id: 'S1',
				label: 'Almacenamiento privado',
				fragment: 'ubicacion = privada_fuera_del_sitio',
				description:
					'Los documentos quedan fuera del árbol servido por el sitio.',
			},
			{
				id: 'S2',
				label: 'Carpeta segregada',
				fragment:
					'ubicacion = segregada_sin_interprete\nacceso_directo = denegado',
				description:
					'Deniega el acceso HTTP directo y deshabilita la interpretación en la configuración del servidor representado.',
			},
			{
				id: 'S0',
				label: 'Carpeta pública con intérprete',
				fragment: 'ubicacion = publica_con_interprete',
				description:
					'El objeto puede recuperarse directamente desde la carpeta pública del sitio.',
			},
		],
	},
	{
		field: 'delivery',
		title: 'Acceso a la descarga',
		alternatives: [
			{
				id: 'D1',
				label: 'Entrega por registro',
				fragment: 'canal = registro_autorizado',
				description:
					'Recupera por identidad de registro, comprueba el estado admitido y el actor autorizado, y devuelve un adjunto representado.',
			},
			{
				id: 'D0',
				label: 'Enlace directo',
				fragment: 'canal = enlace_directo',
				description:
					'Depende de que exista un origen directo accesible para recuperar el documento.',
			},
		],
	},
	{
		field: 'publication',
		title: 'Disponibilidad durante el análisis',
		alternatives: [
			{
				id: 'P1',
				label: 'Registrar al concluir el análisis',
				fragment: 'publicacion = despues_de_admitir',
				description:
					'Mantiene el estado pendiente, no descargable, y publica solo después de admitir el documento.',
			},
			{
				id: 'P0',
				label: 'Registrar antes del análisis',
				fragment: 'publicacion = antes_del_analisis',
				description:
					'Expone una admisión provisional antes del resultado del análisis y revoca esa admisión si falla.',
			},
		],
	},
]

export function taAlternativeFor(
	field: keyof TaPolicy,
	id: string,
): TaAlternative | undefined {
	return TA_POLICY_ALTERNATIVES.find(
		(group) => group.field === field,
	)?.alternatives.find((alternative) => alternative.id === id)
}
