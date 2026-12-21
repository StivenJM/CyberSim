export const NUBEANDINA_PHASES: readonly {
	readonly name: string
	readonly description: string
	readonly product?: string
}[] = [
	{
		name: 'Encargo',
		description:
			'Lee el aviso para conocer el incidente y los recursos disponibles.',
	},
	{
		name: 'Investigación',
		description:
			'Revisa el aviso y los registros del servicio. Después, examina el código para explicar qué ocurrió y en qué información basas tu diagnóstico.',
	},
	{
		name: 'Intervención',
		description: 'Explica qué cambiaste y por qué.',
	},
	{
		name: 'Comprobación',
		description:
			'Revisa si el servicio usa tus cambios y si la vista de trabajo se conserva.',
	},
	{
		name: 'Entrega',
		description:
			'Explica qué ocurrió, qué cambiaste, qué pudiste comprobar y qué quedó pendiente.',
	},
]
