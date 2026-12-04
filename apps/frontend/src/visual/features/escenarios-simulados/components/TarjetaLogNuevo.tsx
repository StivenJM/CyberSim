import { useEffect, useState } from 'react'

import { LogCategory } from '../../../../shared/types/LogCategory'
import { useEscenario } from '../../../common/contexts'
import {
	BV_NOTICE_BODY,
	BV_NOTICE_TITLE,
} from '../../bibliotecaviva/data/mailbox'
import { useBibliotecaVivaCase } from '../../bibliotecaviva/hooks/useBibliotecaVivaCase'
import { useECSSceneContext } from '../context/ECSSceneContext'
import styles from '../styles/TarjetaLogNuevo.module.css'
import {
	obtenerColorCategoria,
	obtenerIconoCategoria,
} from '../utils/getCategoryDetails'

export default function TarjetaLogNuevo() {
	const {
		mostrarNuevoLog,
		setMostrarNuevoLog,
		setMensajeLog,
		mensajeLog,
		tipoLog,
		numeroLog,
	} = useECSSceneContext()
	const { escenario } = useEscenario()
	const { state: bvState, store: bvStore } = useBibliotecaVivaCase()
	const isBvNotice =
		escenario?.exercise?.caseId === 'cwe-89-bibliotecaviva' &&
		(mensajeLog === BV_NOTICE_BODY || mensajeLog === BV_NOTICE_TITLE)
	const [bvVisible, setBvVisible] = useState(false)

	useEffect(() => {
		if (!isBvNotice || bvState.noticeRead || bvState.noticeShown) return
		setBvVisible(true)
		bvStore.markNoticeShown()
	}, [bvState.noticeRead, bvState.noticeShown, bvStore, isBvNotice])

	useEffect(() => {
		if (!mostrarNuevoLog) return

		const timer = setTimeout(
			() => {
				setMostrarNuevoLog(false)
				setMensajeLog('')
			},
			isBvNotice ? 20_000 : 4_000,
		)

		return () => clearTimeout(timer)
	}, [isBvNotice, mostrarNuevoLog, setMostrarNuevoLog, setMensajeLog])

	if (!mostrarNuevoLog) {
		return null
	}

	if (isBvNotice && !bvVisible) return null

	// Mapear el tipo a categorías de log
	const tipoToCategory: Record<string, LogCategory> = {
		ataque: LogCategory.ATAQUE,
		advertencia: LogCategory.ADVERTENCIA,
		completado: LogCategory.COMPLETADO,
		informacion: LogCategory.INFORMACION,
	}

	const category = tipoToCategory[tipoLog]
	const color = obtenerColorCategoria(category)
	const icon = obtenerIconoCategoria(category)

	return (
		<article
			className={styles.logItem}
			style={{ borderLeft: `2px solid ${color}` }}
			aria-label={isBvNotice ? BV_NOTICE_TITLE : undefined}
		>
			<div className={styles.logItemTime} style={{ color }}>
				{icon}
				<time>{numeroLog}</time>
			</div>
			{isBvNotice ? (
				<>
					<strong className={styles.noticeTitle}>{BV_NOTICE_TITLE}</strong>
					<p>{BV_NOTICE_BODY}</p>
				</>
			) : (
				<p>{mensajeLog}</p>
			)}
		</article>
	)
}
