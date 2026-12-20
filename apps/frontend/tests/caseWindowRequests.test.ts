import { describe, expect, it } from 'vitest'

import {
	consumeAlWindowRequest,
	requestAlWindow,
} from '../src/visual/features/andeanlogix/windowRequests'
import {
	consumeNdWindowRequest,
	requestNdWindow,
} from '../src/visual/features/nubeandina/windowRequests'

describe('case window requests', () => {
	it('routes legacy AndeanLogix destinations to the coherent windows', () => {
		requestAlWindow({ window: 'andeanlogixPortal', view: 'panel' })
		expect(consumeAlWindowRequest()).toEqual({
			window: 'andeanlogixAdministracion',
			view: 'envios',
		})
		requestAlWindow({ window: 'andeanlogixPortal', view: 'expediente' })
		expect(consumeAlWindowRequest()).toEqual({
			window: 'andeanlogixAdministracion',
			view: 'envios',
		})
		requestAlWindow({ window: 'andeanlogixPortal', view: 'config' })
		expect(consumeAlWindowRequest()).toEqual({
			window: 'andeanlogixVsCode',
		})
		requestAlWindow({ window: 'andeanlogixPortal', view: 'tracking' })
		expect(consumeAlWindowRequest()).toEqual({
			window: 'andeanlogixPortal',
		})
		requestAlWindow({
			window: 'andeanlogixAdministracion',
			view: 'registros',
		})
		expect(consumeAlWindowRequest()).toEqual({
			window: 'andeanlogixDespliegue',
			view: 'registros',
		})
		requestAlWindow({
			window: 'andeanlogixDespliegue',
			view: 'registros',
		})
		expect(consumeAlWindowRequest()).toEqual({
			window: 'andeanlogixDespliegue',
			view: 'registros',
		})
		requestAlWindow({ window: 'andeanlogixDespliegue' })
		expect(consumeAlWindowRequest()).toEqual({
			window: 'andeanlogixDespliegue',
		})
	})

	it('routes legacy NubeAndina views to Administración and Despliegue', () => {
		requestNdWindow({ window: 'nubeandinaPortal', view: 'samples' })
		expect(consumeNdWindowRequest()).toEqual({
			window: 'nubeandinaAdministracion',
			view: 'evidencias',
		})
		requestNdWindow({ window: 'nubeandinaPortal', view: 'records' })
		expect(consumeNdWindowRequest()).toEqual({
			window: 'nubeandinaAdministracion',
			view: 'registros',
		})
		requestNdWindow({ window: 'nubeandinaPortal', view: 'service' })
		expect(consumeNdWindowRequest()).toEqual({
			window: 'nubeandinaDespliegue',
		})
		requestNdWindow({ window: 'nubeandinaPortal', view: 'sessions' })
		expect(consumeNdWindowRequest()).toEqual({
			window: 'nubeandinaPortal',
		})
		requestNdWindow({
			window: 'nubeandinaAdministracion',
			view: 'registros',
		})
		expect(consumeNdWindowRequest()).toEqual({
			window: 'nubeandinaAdministracion',
			view: 'registros',
		})
	})
})
