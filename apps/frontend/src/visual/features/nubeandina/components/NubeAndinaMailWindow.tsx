import { useEscenario } from '../../../common/contexts'
import { CaseMailWindow } from '../../case-workbench/components/CaseMailWindow'
import { ndMailAttachmentRef, ndMailRef } from '../activity'
import {
	ND_INCIDENT_MAIL_ID,
	ND_MAIL,
	ND_SUMMARY_ATTACHMENT,
} from '../data/mailbox'
import { useNubeAndinaCase } from '../hooks/useNubeAndinaCase'

export function NubeAndinaMailWindow({
	onOpenApp,
}: {
	readonly onOpenApp: (app: 'sessions' | 'samples' | 'project') => void
}) {
	const { state, store } = useNubeAndinaCase()
	const { escenario } = useEscenario()
	const readStorageKey = 'cybersim:nubeandina:mail-read'
	return (
		<CaseMailWindow
			mailboxTitle="NubeAndina · Desarrollo"
			account="analisis@nubeandina.example"
			mails={ND_MAIL}
			incidentMailId={ND_INCIDENT_MAIL_ID}
			readStorageKey={readStorageKey}
			isIncidentRead={() => state.noticeRead}
			onIncidentRead={() => store.markNotice()}
			mailRef={(mail) => ndMailRef(escenario!, mail.id, mail.subject)}
			attachmentRef={(mail, attachment) =>
				ndMailAttachmentRef(
					escenario!,
					mail.id,
					attachment.reference,
					attachment.name,
				)
			}
			previewLines={(reference) =>
				reference === 'resumen-operaciones'
					? ND_SUMMARY_ATTACHMENT.split('\n')
					: []
			}
			actions={(mail) =>
				mail.id === ND_INCIDENT_MAIL_ID
					? [
							{
								label: 'Abrir NubeAndina',
								onClick: () => onOpenApp('sessions'),
							},
							{
								label: 'Ver muestras recibidas',
								onClick: () => onOpenApp('samples'),
							},
							{
								label: 'Abrir proyecto',
								onClick: () => onOpenApp('project'),
							},
						]
					: []
			}
		/>
	)
}
