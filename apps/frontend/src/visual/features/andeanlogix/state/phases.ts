export const ANDEANLOGIX_PHASES = [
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
		description: 'Explica qué decidiste cambiar y por qué.',
	},
	{
		name: 'Comprobación',
		description:
			'Revisa cómo responde el servicio con los cambios que están en uso.',
	},
	{
		name: 'Entrega',
		description:
			'Explica qué ocurrió, qué cambiaste, qué pudiste comprobar y qué quedó pendiente.',
	},
] as const
