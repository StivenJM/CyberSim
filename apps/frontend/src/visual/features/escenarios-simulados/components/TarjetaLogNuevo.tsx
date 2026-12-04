import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'

import { LogCategory } from '../../../../shared/types/LogCategory'
import { useEscenario } from '../../../common/contexts'
import {
	BV_NOTICE_ACTION,
	BV_NOTICE_BODY,
	BV_NOTICE_TITLE,
} from '../../bibliotecaviva/data/mailbox'
import { useBibliotecaVivaCase } from '../../bibliotecaviva/hooks/useBibliotecaVivaCase'
import { markBibliotecaVivaBriefingAcknowledged } from '../../bibliotecaviva/state/briefing'
import {
	requestBvLaunch,
	requestBvWindow,
} from '../../bibliotecaviva/windowRequests'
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
	const navigate = useNavigate()
	const location = useLocation()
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
		if (!mostrarNuevoLog || isBvNotice) return

		const timer = setTimeout(() => {
			setMostrarNuevoLog(false)
			setMensajeLog('')
		}, 4_000)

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

	const dismiss = () => {
		setBvVisible(false)
		setMostrarNuevoLog(false)
		setMensajeLog('')
	}

	const openMail = () => {
		markBibliotecaVivaBriefingAcknowledged()
		bvStore.updateWork({ briefingAcknowledged: true })
		requestBvWindow({ window: 'bibliotecavivaCorreo' })
		requestBvLaunch()
		dismiss()
		if (location.pathname !== '/') navigate('/')
	}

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
					<div className={styles.noticeActions}>
						<button
							type="button"
							className={styles.noticeAction}
							onClick={openMail}
						>
							{BV_NOTICE_ACTION}
						</button>
						<button
							type="button"
							className={styles.noticeDismiss}
							onClick={dismiss}
						>
							Cerrar
						</button>
					</div>
				</>
			) : (
				<p>{mensajeLog}</p>
			)}
		</article>
	)
}
