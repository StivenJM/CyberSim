import {
	TA_LIMITS,
	type TaPolicy,
	type TaReceptionStrategy,
} from '@cybersim/exercises'

export const TA_README_PATH = 'README.md'
export const TA_SERVICE_DOC_PATH = 'documentacion/servicio.md'
export const TA_SERVICE_CODE_PATH = 'servicio/documentos.py'
export const TA_FORM_PATH = 'web/postulacion.html'

export const TA_PROJECT_FILES = [
	TA_SERVICE_DOC_PATH,
	TA_SERVICE_CODE_PATH,
	TA_FORM_PATH,
	TA_README_PATH,
]

/** Historical flow-2 paths kept for reading old references and snapshots. */
export const TA_LAUNCH_PATH = 'requisitos/lanzamiento.md'
export const TA_SERVICE_PATH = 'requisitos/servicio.md'
export const TA_RECEPTION_PATH = 'servicio/recepcion.policy'
export const TA_STORAGE_PATH = 'servicio/almacenamiento.policy'
export const TA_DELIVERY_PATH = 'servicio/entrega.policy'

export const TA_LEGACY_PROJECT_FILES = [
	TA_README_PATH,
	TA_LAUNCH_PATH,
	TA_SERVICE_PATH,
	TA_FORM_PATH,
	TA_RECEPTION_PATH,
	TA_STORAGE_PATH,
	TA_DELIVERY_PATH,
]

export type TaEditorSection = 'reception' | 'storage' | 'delivery'

export interface TaEditorTarget {
	readonly path: string
	readonly section?: TaEditorSection
}

/**
 * Resolve old references to their logical destination in the current editor.
 * The original historical resource identifiers remain untouched.
 */
export function taResolveEditorTarget(
	path: string,
	section?: string,
): TaEditorTarget {
	switch (path) {
		case TA_LAUNCH_PATH:
			return { path: TA_README_PATH }
		case TA_SERVICE_PATH:
			return { path: TA_SERVICE_DOC_PATH }
		case TA_RECEPTION_PATH:
			return { path: TA_SERVICE_CODE_PATH, section: 'reception' }
		case TA_STORAGE_PATH:
			return { path: TA_SERVICE_CODE_PATH, section: 'storage' }
		case TA_DELIVERY_PATH:
			return { path: TA_SERVICE_CODE_PATH, section: 'delivery' }
		default:
			return {
				path,
				section:
					section === 'reception' ||
					section === 'storage' ||
					section === 'delivery'
						? section
						: undefined,
			}
	}
}

export const TA_README = `# Servicio de documentos de TalentoAndino

Aquí está el código que usa el portal al recibir, guardar y entregar documentos. Puedes cambiar cómo se revisan los nuevos envíos desde \`servicio/documentos.py\`.

Materiales:
- documentacion/servicio.md: cómo funciona la recepción, el guardado y la entrega.
- servicio/documentos.py: recepción, almacenamiento y descarga representados.
- web/postulacion.html: formulario utilizado por los postulantes.

Los archivos de prueba son elementos inertes del catálogo del caso. No se ejecuta su contenido.`

export const TA_SERVICE_DOC = `# Funcionamiento del servicio

1. El portal envía el archivo al servicio cuando el postulante pulsa Enviar.
2. El servicio decide si lo admite: comprueba el tamaño, el tipo declarado y la recepción del documento.
3. Los documentos disponibles solo se entregan a quien tenga permiso para consultar esa postulación.

## Tipos y límites

- Hoja de vida: PDF · Hasta 5 MiB · Límite de 5 242 880 bytes.
- Fotografía: JPG · Hasta 2 MiB · Límite de 2 097 152 bytes.

## Almacenamiento y descarga

- En almacenamiento cada documento recibe una clave privada generada por el servicio. El nombre original queda asociado a la postulación como metadato.
- En descarga se comprueba que el documento esté disponible y que la persona esté autorizada para esa postulación. Un documento pendiente, rechazado, aislado o eliminado no se entrega por el acceso ordinario.
- La revisión de contenido se representa con el catálogo inerte del escenario; no inspecciona documentos reales ni ejecuta su contenido.`

export const TA_FORM = `<form>
  <label>Hoja de vida</label>
  <input name="cv" type="file"
         accept=".pdf">
  <label>Fotografía</label>
  <input name="photo" type="file"
         accept=".jpg,.jpeg">
  <p>Hoja de vida: PDF · Fotografía: JPG</p>
  <button type="submit">Enviar postulación</button>
</form>`

export const TA_INITIAL_FLOW =
	'Flujo representado: recibir una solicitud, revisar tamaño y tipo declarado, decidir la admisión y guardar en almacenamiento privado con una clave generada.'

export type TaReceptionOption = {
	readonly id: TaReceptionStrategy
	readonly label: string
}

export const TA_RECEPTION_OPTIONS: readonly TaReceptionOption[] = [
	{ id: 'declared_only', label: 'Opción 1' },
	{ id: 'content_validation', label: 'Opción 2' },
	{ id: 'pending_review', label: 'Opción 3' },
	{ id: 'extension_check', label: 'Opción 4' },
]

const MIB = 1024 * 1024
const LIMITS_MIB = {
	cv: TA_LIMITS.cv / MIB,
	photo: TA_LIMITS.photo / MIB,
}

const RECEPTION_DECLARED_ONLY_LINES = [
	'    return guardar_documento(archivo, campo, postulacion)',
]

const RECEPTION_PENDING_LINES = [
	'    return dejar_pendiente_de_revision(archivo, campo, postulacion)',
]

const RECEPTION_EXTENSION_LINES = [
	'    if archivo.nombre.endswith(".php"):',
	'        return rechazar("La extensión no está permitida")',
	'',
	'    return guardar_documento(archivo, campo, postulacion)',
]

const RECEPTION_CONTENT_LINES = [
	'    resultado = analizar_contenido(archivo, campo)',
	'',
	'    if resultado.valido:',
	'        return guardar_documento(archivo, campo, postulacion)',
	'',
	'    if resultado.requiere_revision:',
	'        return dejar_pendiente_de_revision(archivo, campo, postulacion)',
	'',
	'    return rechazar("El contenido del archivo no cumple las reglas")',
]

export function taReceptionBlockLines(
	reception: TaReceptionStrategy,
): readonly string[] {
	switch (reception) {
		case 'content_validation':
			return RECEPTION_CONTENT_LINES
		case 'pending_review':
			return RECEPTION_PENDING_LINES
		case 'extension_check':
			return RECEPTION_EXTENSION_LINES
		default:
			return RECEPTION_DECLARED_ONLY_LINES
	}
}

export function taServiceCodeLines(
	reception: TaReceptionStrategy,
): readonly string[] {
	const lines: string[] = [
		'# Servicio de documentos del Portal TalentoAndino.',
		'',
		'MIB = 1024 * 1024',
		'LIMITES = {',
		`    "hoja_de_vida": ${LIMITS_MIB.cv} * MIB,`,
		`    "fotografia": ${LIMITS_MIB.photo} * MIB,`,
		'}',
		'',
		'',
		'def recibir_documento(archivo, campo, postulacion, usuario):',
		'    """El portal llama a esta función cuando el postulante pulsa Enviar."""',
		'    if not postulacion.pertenece_a(usuario):',
		'        return acceso_denegado()',
		'',
		'    limite = LIMITES.get(campo)',
		'    if limite is None:',
		'        return rechazar("El campo no recibe documentos")',
		'',
		'    if archivo.tamano_bytes > limite:',
		'        return rechazar("El archivo supera el tamaño permitido")',
		'',
		'    if not tipo_declarado_admitido(archivo, campo):',
		'        return rechazar("El formato declarado no corresponde al campo")',
		'',
		...taReceptionBlockLines(reception),
		'',
		'',
		'def guardar_documento(archivo, campo, postulacion):',
		'    """Guarda un documento que ya pasó la validación."""',
		'    clave = almacenamiento_privado.guardar_con_id_nuevo(archivo)',
		'    return documentos.registrar(',
		'        postulacion=postulacion,',
		'        campo=campo,',
		'        clave_privada=clave,',
		'        nombre_original=archivo.nombre,',
		'    )',
		'',
		'',
		'def descargar_documento(documento_id, usuario):',
		'    """Entrega un documento disponible a una persona autorizada."""',
		'    documento = documentos.buscar(documento_id)',
		'',
		'    if documento is None or not documento.disponible_para_descarga():',
		'        return documento_no_disponible()',
		'',
		'    if not documento.puede_ser_consultado_por(usuario):',
		'        return acceso_denegado()',
		'',
		'    return enviar_adjunto(',
		'        almacenamiento_privado.leer(documento.clave_privada),',
		'        nombre=documento.nombre_original,',
		'    )',
	]
	return lines
}

export function taServiceCode(reception: TaReceptionStrategy): string {
	return taServiceCodeLines(reception).join('\n')
}

export function taStaticFileContents(): Record<string, string> {
	return {
		[TA_README_PATH]: TA_README,
		[TA_SERVICE_DOC_PATH]: TA_SERVICE_DOC,
		[TA_FORM_PATH]: TA_FORM,
	}
}

/* Historical representation used only when reading a flow-2 attempt. */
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

export const TA_LEGACY_LAUNCH = `# Decisiones del lanzamiento

Objetivo:
Permitir que un candidato adjunte documentos a una postulación y que Reclutamiento pueda abrirlos.

Acuerdos registrados:
- Mostrar ‘Solo PDF o JPG’ en el formulario.
- Guardar lo que llegue desde la carga.
- Conservar el nombre recibido para reconocer el documento.
- Devolver un enlace al archivo guardado.
- Reutilizar la carpeta pública del sitio para publicar los documentos.

La revisión del diseño no incluyó casos de contenido diferente al anunciado, colisiones de nombres, acceso durante el análisis ni tratamiento de archivos ya publicados.`

export const TA_LEGACY_SERVICE = `# Funcionamiento requerido

Hoja de vida:
- Documento PDF completo y sin componentes activos admitidos por este servicio.
- Extensión .pdf, sin distinguir mayúsculas.
- Tamaño máximo: 5 MiB, equivalentes a 5 242 880 bytes.

Fotografía:
- Imagen JPEG completa.
- Extensión .jpg o .jpeg, sin distinguir mayúsculas.
- Tamaño máximo: 2 MiB, equivalentes a 2 097 152 bytes.

No se admiten otros formatos, documentos cifrados ni documentos incompletos.

Los límites exactos están incluidos: un documento con el tamaño máximo permitido debe funcionar.

Un archivo legítimo debe conservar su relación con la postulación y poder recuperarse por su propietario o por el reclutador asignado. Un visitante y un postulante ajeno no deben obtenerlo.

Un archivo pendiente de revisión, rechazado o aislado no debe entregarse como documento aprobado.

La organización necesita conservar los documentos legítimos que ya estaban almacenados y la información necesaria para investigar los elementos sospechosos.`

export function taLegacyStaticFileContents(): Record<string, string> {
	return {
		[TA_README_PATH]: TA_README,
		[TA_LAUNCH_PATH]: TA_LEGACY_LAUNCH,
		[TA_SERVICE_PATH]: TA_LEGACY_SERVICE,
		[TA_FORM_PATH]: TA_FORM,
	}
}
