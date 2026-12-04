import { describe, expect, it } from 'vitest'
import { TipoDispositivo } from '../src/shared/types/DeviceEnums'
import { generarNodos } from '../src/visual/features/simulacion-redes/utils/topologiaLayout'

const topologia = {
	internetEntidadId: 42,
	zonas: [
		{
			id: 'zona-1',
			nombre: 'AndinaPay · Operaciones',
			entidadZona: 7,
			nodos: [
				{
					id: 'disp-3',
					nombre: 'PC Analista',
					tipo: TipoDispositivo.WORKSTATION,
					redes: [],
					entidadId: 3,
				},
				{
					id: 'disp-4',
					nombre: 'Router de la Oficina',
					tipo: TipoDispositivo.ROUTER,
					redes: [{ nombre: 'Internet', color: '#ef5350' }],
					entidadId: 4,
				},
			],
		},
	],
}

describe('topology layout annotatable nodes', () => {
	it('keeps the zone entity id on the group node', () => {
		const group = generarNodos(topologia).find(
			(node) => node.id === 'group-zona-1',
		)
		expect(group?.data.entidadId).toBe(7)
	})

	it('keeps the Internet network entity id on the Internet node', () => {
		const internet = generarNodos(topologia).find(
			(node) => node.id === 'internet-zona-1',
		)
		expect(internet?.data.entidadId).toBe(42)
	})

	it('does not draw an Internet node for a local network without Internet membership', () => {
		const localZone = {
			...topologia.zonas[0],
			nodos: topologia.zonas[0].nodos.filter(
				(node) => !node.redes.some((red) => red.nombre === 'Internet'),
			),
		}
		const nodes = generarNodos({ zonas: [localZone] })
		expect(nodes.some((node) => node.id === 'internet-zona-1')).toBe(false)
	})
})
