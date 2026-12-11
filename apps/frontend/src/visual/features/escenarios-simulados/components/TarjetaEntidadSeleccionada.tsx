import { useEscenario } from '../../../common/contexts'
import { useAnnotationTarget } from '../../activity-registry/annotationTarget'
import { deviceRef } from '../../activity-registry/core/resources'
import styles from '../styles/TarjetaEntidadSeleccionada.module.css'

export default function TarjetaEntidadSeleccionada({
	visible,
}: {
	visible: boolean
}) {
	const { dispositivoSeleccionado, escenario } = useEscenario()
	const annotationTarget = useAnnotationTarget(
		visible && dispositivoSeleccionado && escenario
			? [
					deviceRef(
						escenario,
						dispositivoSeleccionado.entidadId ?? dispositivoSeleccionado.id,
						dispositivoSeleccionado.nombre ?? 'Dispositivo',
					),
				]
			: [],
		`Anotación · ${dispositivoSeleccionado?.nombre ?? 'Dispositivo'}`,
	)

	if (!visible || !dispositivoSeleccionado) return null

	return (
		<div className={styles.contenedor} {...annotationTarget}>
			<h3 className={styles.titulo}>{dispositivoSeleccionado.nombre}</h3>
		</div>
	)
}
