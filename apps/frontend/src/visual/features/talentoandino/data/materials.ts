export interface TaHistoricalLog {
	readonly id: string
	readonly at: string
	readonly request: string | null
	readonly object: string | null
	readonly operation: string
	readonly lines: readonly string[]
}

/**
 * Fixed incident evidence for the current case. The historical review found
 * stored content that did not match the declared type; no execution or later
 * effect is asserted. Reading old attempts uses TA_HISTORICAL_LOGS_LEGACY.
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
			'reception_checks=declared_type,size',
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
			'location=Almacenamiento privado · LG01',
			'server_validation=declared_type_and_size',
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
			'declared_mime=application/pdf',
			'observed_size=700',
			'reception_checks=declared_type,size',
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
			'location=Almacenamiento privado · LG02',
			'server_validation=declared_type_and_size',
		],
	},
	{
		id: 'TA-LOG-R103',
		at: '2026-10-20T09:10:03Z',
		request: 'TA-R103',
		object: 'LG02',
		operation: 'content_inspection',
		lines: [
			'request=TA-R103',
			'event=content_inspection',
			'object=LG02',
			'observed_profile=script',
			'observed_active=true',
			'result=does_not_match_declared_type',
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
			'reception_checks=declared_type,size',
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
			'location=Almacenamiento privado · LG03',
			'server_validation=declared_type_and_size',
		],
	},
	{
		id: 'TA-LOG-R105',
		at: '2026-10-20T09:12:03Z',
		request: 'TA-R105',
		object: 'LG03',
		operation: 'content_inspection',
		lines: [
			'request=TA-R105',
			'event=content_inspection',
			'object=LG03',
			'observed_profile=script',
			'observed_active=true',
			'result=does_not_match_declared_type',
		],
	},
	{
		id: 'TA-LOG-R106',
		at: '2026-10-20T09:14:00Z',
		request: 'TA-R106',
		object: 'LG01',
		operation: 'content_inspection',
		lines: [
			'request=TA-R106',
			'event=content_inspection',
			'object=LG01',
			'observed_profile=pdf-complete',
			'observed_active=false',
			'result=matches_declared_type',
		],
	},
]

/** Original flow-2 logs retained when presenting old attempts. */
export const TA_HISTORICAL_LOGS_LEGACY: readonly TaHistoricalLog[] = [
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
	'El hallazgo se refiere al contenido observado de archivos ya almacenados.',
	'La observación no demuestra ejecución ni un efecto posterior; eso requeriría evidencia adicional.',
	'Los antecedentes históricos no cambian cuando se corrige la recepción o se tratan los archivos sospechosos.',
]

export const TA_SERVICE_POLICY_SUMMARY = [
	'Recepción: comprueba tamaño y tipo declarado, y decide si deja pendiente o analiza el contenido.',
	'Almacenamiento: guarda cada documento en privado con una clave generada.',
	'Entrega: comprueba disponibilidad y autorización antes de enviar el adjunto.',
]
