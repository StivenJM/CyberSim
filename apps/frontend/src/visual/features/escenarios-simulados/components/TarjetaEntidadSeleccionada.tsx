import { useEscenario } from '../../../common/contexts'
import { useOptionalActivityRegistry } from '../../activity-registry/ActivityRegistryProvider'
import { deviceRef } from '../../activity-registry/core/resources'
import styles from '../styles/TarjetaEntidadSeleccionada.module.css'

export default function TarjetaEntidadSeleccionada({
	visible,
}: {
	visible: boolean
}) {
	const { dispositivoSeleccionado, escenario } = useEscenario()
	const registry = useOptionalActivityRegistry()

	if (!visible || !dispositivoSeleccionado) return null

	return (
		<div className={styles.contenedor}>
			<h3 className={styles.titulo}>{dispositivoSeleccionado.nombre}</h3>
			{registry && escenario ? (
				<button
					type="button"
					onClick={() => {
						const ref = deviceRef(
							escenario,
							dispositivoSeleccionado.entidadId ?? dispositivoSeleccionado.id,
							dispositivoSeleccionado.nombre ?? 'Dispositivo',
						)
						void registry.openAnnotation(
							[ref],
							`Anotación · ${dispositivoSeleccionado.nombre ?? 'Dispositivo'}`,
						)
					}}
					disabled={!registry.canWrite}
					style={{
						marginTop: 8,
						padding: '5px 10px',
						border: '1px solid #4a4f57',
						borderRadius: 6,
						background: 'transparent',
						color: 'inherit',
						cursor: 'pointer',
					}}
				>
					Anotar
				</button>
			) : null}
		</div>
	)
}
