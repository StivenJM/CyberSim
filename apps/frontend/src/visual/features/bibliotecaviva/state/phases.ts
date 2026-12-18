export const BIBLIOTECAVIVA_PHASES = [
	{
		name: 'Encargo',
		description: 'Lee el aviso de la biblioteca para conocer el incidente.',
	},
	{
		name: 'Investigación',
		description:
			'Explica qué crees que ocurre y qué observaciones apoyan tu explicación. Puedes cambiarla si encuentras algo nuevo.',
	},
	{
		name: 'Intervención',
		description:
			'Registra qué decidiste cambiar y por qué. En Visual Studio Code puedes guardar cambios en el proyecto y en Despliegue puedes controlar el servicio web.',
	},
	{
		name: 'Comprobación',
		description:
			'Revisa si el portal está usando el cambio guardado, si protege los préstamos ajenos y si las búsquedas habituales siguen funcionando.',
	},
	{
		name: 'Entrega',
		description:
			'Explica qué ocurrió, qué cambiaste, qué muestran los resultados y qué quedó pendiente.',
	},
] as const
