import { useEscenarioActual } from '../../../common/contexts/EscenarioContext'
import AndeanLogixPartida from '../../andeanlogix/components/AndeanLogixPartida'
import AndinaPayPartida from '../../andinapay/components/AndinaPayPartida'
import BibliotecaVivaPartida from '../../bibliotecaviva/components/BibliotecaVivaPartida'
import NubeAndinaPartida from '../../nubeandina/components/NubeAndinaPartida'
import TalentoAndinoPartida from '../../talentoandino/components/TalentoAndinoPartida'
import BarraProgresoFases from '../components/BarraProgresoFases'
import ObjetivoItem from '../components/ObjetivoItem'
import { useFases } from '../hooks/useFases'
import styles from '../styles/VistaFasesPartida.module.css'

export default function VistaFasesPartida() {
	const { fases, faseActual, faseActualIndex } = useFases()
	const escenario = useEscenarioActual()
	const isAndinaPay = escenario.exercise?.caseId === 'cwe-321-andinapay'
	const isBibliotecaViva =
		escenario.exercise?.caseId === 'cwe-89-bibliotecaviva'
	const isTalentoAndino = escenario.exercise?.caseId === 'cwe-434-talentoandino'
	const isAndeanLogix = escenario.exercise?.caseId === 'cwe-306-andeanlogix'
	const isNubeAndina = escenario.exercise?.caseId === 'cwe-502-nubeandina'

	if (isAndinaPay) return <AndinaPayPartida />
	if (isBibliotecaViva) return <BibliotecaVivaPartida />
	if (isTalentoAndino) return <TalentoAndinoPartida />
	if (isAndeanLogix) return <AndeanLogixPartida />
	if (isNubeAndina) return <NubeAndinaPartida />

	if (!faseActual) {
		return <div>No hay fases disponibles</div>
	}

	return (
		<div className={styles.vistaFases}>
			<BarraProgresoFases
				totalFases={fases.length}
				faseActual={faseActualIndex}
				fasesCompletadas={fases.map((f) => f.completada)}
				onFaseClick={() => {}} // Phase navigation controlled by ECS
			/>

			<div className={styles.faseActual}>
				<div className={styles.faseNumero}>Fase {faseActual.id}</div>
				<h2 className={styles.faseNombre}>{faseActual.nombre}</h2>
				<p>{faseActual.descripcion}</p>

				<div className={styles.objetivosList}>
					{faseActual.objetivos.map((objetivo, index) => (
						// biome-ignore-start lint/suspicious/noArrayIndexKey: These fixed display slots retain their positional identity.
						<ObjetivoItem
							key={index}
							descripcion={objetivo.descripcion}
							completado={objetivo.completado}
						/>
						// biome-ignore-end lint/suspicious/noArrayIndexKey: Limit the positional-key exception to this element.
					))}
				</div>
			</div>
		</div>
	)
}
