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
			'Explica qué crees que ocurrió y en qué observaciones te apoyas. Puedes cambiar tu diagnóstico si encuentras algo nuevo.',
	},
	{
		name: 'Intervención',
		description: 'Explica qué cambiaste y por qué.',
	},
	{
		name: 'Comprobación',
		description:
			'Comprueba si el servicio usa tus cambios y si se conserva la vista de trabajo.',
	},
	{
		name: 'Entrega',
		description:
			'Explica qué ocurrió, qué cambiaste, qué pudiste comprobar y qué quedó pendiente.',
	},
]
