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

	const isTaServer =
		escenario?.exercise?.caseId === 'cwe-434-talentoandino' &&
		dispositivoSeleccionado?.nombre === 'Servidor de TalentoAndino'

	if (!visible || !dispositivoSeleccionado) return null

	return (
		<div className={styles.contenedor} {...annotationTarget}>
			<h3 className={styles.titulo}>{dispositivoSeleccionado.nombre}</h3>
			{isTaServer ? (
				<p className={styles.descripcion}>
					Servidor que recibe y entrega los documentos del portal. Su
					configuración se consulta desde Visual Studio Code y sus registros
					desde el Portal TalentoAndino.
				</p>
			) : null}
		</div>
	)
}
