import { useEffect } from 'react'

import { LogCategory } from '../../../../shared/types/LogCategory'
import { useEscenario } from '../../../common/contexts'
import { useOptionalActivityRegistry } from '../../activity-registry/ActivityRegistryProvider'
import {
	BV_NOTICE_BODY,
	BV_NOTICE_TITLE,
} from '../../bibliotecaviva/data/mailbox'
import { useBibliotecaVivaCase } from '../../bibliotecaviva/hooks/useBibliotecaVivaCase'
import { isLegacyCaseNotice } from '../../case-notifications/legacyNotice'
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
	const registry = useOptionalActivityRegistry()
	const { state: bvState, store: bvStore } = useBibliotecaVivaCase()
	const caseId = escenario?.exercise?.caseId
	const isBvNotice =
		caseId === 'cwe-89-bibliotecaviva' &&
		(mensajeLog === BV_NOTICE_BODY || mensajeLog === BV_NOTICE_TITLE)
	// The new case panel replaces the legacy initial notice card, but only once
	// the attempt is available; otherwise the legacy guidance is still the only
	// one the student receives.
	const replacedByCaseNotifications =
		Boolean(registry?.attemptId) && isLegacyCaseNotice(escenario, mensajeLog)

	useEffect(() => {
		if (!isBvNotice || bvState.noticeRead || bvState.noticeShown) return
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

	if (replacedByCaseNotifications) return null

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
