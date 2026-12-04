import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'

import { useOptionalActivityRegistry } from '../../activity-registry/ActivityRegistryProvider'
import {
	BV_NOTICE_ACTION,
	BV_NOTICE_BODY,
	BV_NOTICE_TITLE,
} from '../data/mailbox'
import { useBibliotecaVivaCase } from '../hooks/useBibliotecaVivaCase'
import styles from '../styles/BibliotecaVivaNotice.module.css'
import { requestBvLaunch, requestBvWindow } from '../windowRequests'

export function BibliotecaVivaNotice() {
	const { state, store } = useBibliotecaVivaCase()
	const registry = useOptionalActivityRegistry()
	const navigate = useNavigate()
	const location = useLocation()
	const recorded = useRef(false)
	const [visible, setVisible] = useState(
		() => !state.noticeShown && !state.noticeRead,
	)

	useEffect(() => {
		if (!visible || state.noticeShown || state.noticeRead) return
		store.markNoticeShown()
		if (!recorded.current && registry) {
			recorded.current = true
			void registry.record('feedback.shown', [], {
				feedbackId: 'bibliotecaviva-notice',
			})
		}
	}, [registry, state.noticeRead, state.noticeShown, store, visible])

	if (!visible) return null

	const openMail = () => {
		requestBvWindow({ window: 'bibliotecavivaCorreo' })
		requestBvLaunch()
		setVisible(false)
		if (location.pathname !== '/') navigate('/')
	}

	return (
		<aside
			className={styles.notice}
			role="status"
			aria-live="polite"
			aria-label={BV_NOTICE_TITLE}
		>
			<div className={styles.head}>
				<span className={styles.badge} aria-hidden="true">
					✉
				</span>
				<h2 className={styles.title}>{BV_NOTICE_TITLE}</h2>
			</div>
			<p className={styles.body}>{BV_NOTICE_BODY}</p>
			<div className={styles.actions}>
				<button type="button" className={styles.action} onClick={openMail}>
					{BV_NOTICE_ACTION}
				</button>
				<button
					type="button"
					className={styles.dismiss}
					onClick={() => setVisible(false)}
					aria-label="Cerrar aviso"
				>
					Cerrar
				</button>
			</div>
		</aside>
	)
}
