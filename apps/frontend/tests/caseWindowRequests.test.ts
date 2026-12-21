import { describe, expect, it } from 'vitest'

import {
	consumeAlWindowRequest,
	requestAlWindow,
} from '../src/visual/features/andeanlogix/windowRequests'
import {
	consumeNdWindowRequest,
	ND_LEGACY_EVIDENCE_NOTICE,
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

	it('routes legacy NubeAndina views to Despliegue without the removed application', () => {
		requestNdWindow({ window: 'nubeandinaPortal', view: 'samples' })
		expect(consumeNdWindowRequest()).toEqual({
			window: 'nubeandinaDespliegue',
			view: 'registros',
			notice: ND_LEGACY_EVIDENCE_NOTICE,
		})
		requestNdWindow({ window: 'nubeandinaPortal', view: 'records' })
		expect(consumeNdWindowRequest()).toEqual({
			window: 'nubeandinaDespliegue',
			view: 'registros',
		})
		requestNdWindow({ window: 'nubeandinaPortal', view: 'service' })
		expect(consumeNdWindowRequest()).toEqual({
			window: 'nubeandinaDespliegue',
			view: 'servicio',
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
			window: 'nubeandinaDespliegue',
			view: 'registros',
		})
		requestNdWindow({
			window: 'nubeandinaAdministracion',
			view: 'evidencias',
		})
		expect(consumeNdWindowRequest()).toEqual({
			window: 'nubeandinaDespliegue',
			view: 'registros',
			notice: ND_LEGACY_EVIDENCE_NOTICE,
		})
		requestNdWindow({ window: 'nubeandinaAdministracion' })
		expect(consumeNdWindowRequest()).toEqual({
			window: 'nubeandinaDespliegue',
			view: 'registros',
			notice: ND_LEGACY_EVIDENCE_NOTICE,
		})
		requestNdWindow({
			window: 'nubeandinaDespliegue',
			view: 'registros',
		})
		expect(consumeNdWindowRequest()).toEqual({
			window: 'nubeandinaDespliegue',
			view: 'registros',
		})
		requestNdWindow({
			window: 'nubeandinaDespliegue',
			view: 'evidencias',
		})
		expect(consumeNdWindowRequest()).toEqual({
			window: 'nubeandinaDespliegue',
			view: 'registros',
			notice: ND_LEGACY_EVIDENCE_NOTICE,
		})
	})
})
