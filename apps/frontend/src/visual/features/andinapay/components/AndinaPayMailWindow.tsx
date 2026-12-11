import { ANDINAPAY_CARD_TABLE_NAME } from '@cybersim/exercises'
import { useEscenario } from '../../../common/contexts'
import {
	mailAttachmentRef,
	mailRef,
} from '../../activity-registry/core/resources'
import { CaseMailWindow } from '../../case-workbench/components/CaseMailWindow'
import {
	ANDINAPAY_INCIDENT_MAIL_ID,
	ANDINAPAY_MAIL,
	type AndinaPayMail,
} from '../data/mailbox'
import styles from '../styles/AndinaPayMail.module.css'
import {
	andinaPayStorageKey,
	isAndinaPayNoticeRead,
	markAndinaPayNoticeRead,
	materialLines,
} from './AndinaPayCaseWorkspace'

export function AndinaPayMailWindow({
	onIncidentRead,
}: {
	readonly onIncidentRead: () => void
}) {
	const { escenario } = useEscenario()
	const base = andinaPayStorageKey()
	return (
		<CaseMailWindow
			mailboxTitle="Respuesta a incidentes · AndinaPay"
			account="analista@andinapay.example"
			mails={ANDINAPAY_MAIL}
			incidentMailId={ANDINAPAY_INCIDENT_MAIL_ID}
			readStorageKey={`${base}:mail-read`}
			isIncidentRead={isAndinaPayNoticeRead}
			onIncidentRead={() => {
				markAndinaPayNoticeRead()
				onIncidentRead()
			}}
			mailRef={(mail) => mailRef(escenario!, mail.id, mail.subject)}
			attachmentRef={(mail, attachment) =>
				mailAttachmentRef(
					escenario!,
					mail.id,
					attachment.reference,
					attachment.name,
				)
			}
			previewLines={materialLines}
			renderExtra={(mail) => {
				const entry = mail as AndinaPayMail
				return entry.reportedCardRows ? (
					<div className={styles.sampleTableScroll}>
						<table className={styles.sampleTable}>
							<caption>{ANDINAPAY_CARD_TABLE_NAME}</caption>
							<thead>
								<tr>
									<th scope="col">id</th>
									<th scope="col">nombre_cliente</th>
									<th scope="col">num_tarjeta</th>
									<th scope="col">fecha_vencimiento</th>
								</tr>
							</thead>
							<tbody>
								{entry.reportedCardRows.map((row) => (
									<tr key={row.id}>
										<td>{row.id}</td>
										<td>{row.customerName}</td>
										<td>{row.cardNumber}</td>
										<td>{row.expiry}</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
				) : null
			}}
		/>
	)
}
