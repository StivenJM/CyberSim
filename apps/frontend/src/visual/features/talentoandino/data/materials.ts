export interface TaHistoricalLog {
	readonly id: string
	readonly at: string
	readonly request: string | null
	readonly object: string | null
	readonly operation: string
	readonly lines: readonly string[]
}

/**
 * Fixed incident backgrounds. Correcting the service never rewrites these
 * records; they are the evidence the case starts from.
 */
export const TA_HISTORICAL_LOGS: readonly TaHistoricalLog[] = [
	{
		id: 'TA-LOG-ALARM',
		at: '2026-10-20T02:00:00Z',
		request: null,
		object: null,
		operation: 'resource_alarm',
		lines: [
			'event=resource_alarm',
			'level=high',
			'request_correlation=unknown',
		],
	},
	{
		id: 'TA-LOG-R101-A',
		at: '2026-10-20T09:00:00Z',
		request: 'TA-R101',
		object: 'LG01',
		operation: 'upload_received',
		lines: [
			'request=TA-R101',
			'event=upload_received',
			'field=cv',
			'original_name=curriculum.pdf',
			'declared_mime=application/pdf',
			'observed_size=220000',
		],
	},
	{
		id: 'TA-LOG-R101-B',
		at: '2026-10-20T09:00:01Z',
		request: 'TA-R101',
		object: 'LG01',
		operation: 'stored',
		lines: [
			'request=TA-R101',
			'event=stored',
			'object=LG01',
			'location=/public/uploads/curriculum.pdf',
			'server_validation=not_performed',
		],
	},
	{
		id: 'TA-LOG-R102-A',
		at: '2026-10-20T09:10:00Z',
		request: 'TA-R102',
		object: 'LG02',
		operation: 'upload_received',
		lines: [
			'request=TA-R102',
			'event=upload_received',
			'field=cv',
			'original_name=pagina.php',
			'declared_mime=application/x-php',
			'observed_size=700',
		],
	},
	{
		id: 'TA-LOG-R102-B',
		at: '2026-10-20T09:10:01Z',
		request: 'TA-R102',
		object: 'LG02',
		operation: 'stored',
		lines: [
			'request=TA-R102',
			'event=stored',
			'object=LG02',
			'location=/public/uploads/pagina.php',
			'server_validation=not_performed',
		],
	},
	{
		id: 'TA-LOG-R103',
		at: '2026-10-20T09:10:03Z',
		request: 'TA-R103',
		object: 'LG02',
		operation: 'direct_get',
		lines: [
			'request=TA-R103',
			'event=direct_get',
			'object=LG02',
			'response=UNEXPECTED_PAGE',
		],
	},
	{
		id: 'TA-LOG-R104-A',
		at: '2026-10-20T09:12:00Z',
		request: 'TA-R104',
		object: 'LG03',
		operation: 'upload_received',
		lines: [
			'request=TA-R104',
			'event=upload_received',
			'field=photo',
			'original_name=foto.jpg',
			'declared_mime=image/jpeg',
			'observed_size=900',
		],
	},
	{
		id: 'TA-LOG-R104-B',
		at: '2026-10-20T09:12:01Z',
		request: 'TA-R104',
		object: 'LG03',
		operation: 'stored',
		lines: [
			'request=TA-R104',
			'event=stored',
			'object=LG03',
			'location=/public/uploads/foto.jpg',
			'server_validation=not_performed',
		],
	},
]

export const TA_HISTORICAL_OBSERVATIONS = [
	'La alarma nocturna es un hecho registrado y no tiene correlación identificada.',
	'No demuestra que LG02 o LG03 causaran la lentitud, y no desaparece después de aplicar una corrección.',
	'Los antecedentes no cambian cuando se corrige el servicio.',
]

export const TA_SERVICE_POLICY_SUMMARY = [
	'Recepción: decide quién comprueba el tipo de contenido.',
	'Almacenamiento: decide dónde queda el objeto y cómo se llama.',
	'Entrega: decide qué canal puede recuperarlo y con qué permisos.',
	'Publicación: decide en qué momento el objeto queda disponible.',
]
