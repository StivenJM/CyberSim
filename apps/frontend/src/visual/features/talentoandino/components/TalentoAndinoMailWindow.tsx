import { useEscenario } from '../../../common/contexts'
import { CaseMailWindow } from '../../case-workbench/components/CaseMailWindow'
import { taMailAttachmentRef, taMailRef } from '../activity'
import {
	TA_INCIDENT_MAIL_ID,
	TA_MAIL,
	taAttachmentLines,
} from '../data/mailbox'
import { useTalentoAndinoCase } from '../hooks/useTalentoAndinoCase'

export function TalentoAndinoMailWindow({
	onOpenApp,
}: {
	readonly onOpenApp: (app: 'portal' | 'project' | 'records') => void
}) {
	const { state, store } = useTalentoAndinoCase()
	const { escenario } = useEscenario()
	return (
		<CaseMailWindow
			mailboxTitle="TalentoAndino · Reclutamiento"
			account="equipo.tecnico@talentoandino.invalid"
			mails={TA_MAIL}
			incidentMailId={TA_INCIDENT_MAIL_ID}
			readStorageKey="cybersim:talentoandino:mail-read"
			isIncidentRead={() => state.noticeRead}
			onIncidentRead={() => store.markNotice()}
			mailRef={(mail) => taMailRef(escenario!, mail.id, mail.subject)}
			attachmentRef={(mail, attachment) =>
				taMailAttachmentRef(
					escenario!,
					mail.id,
					attachment.reference,
					attachment.name,
				)
			}
			previewLines={taAttachmentLines}
			actions={(mail) =>
				mail.id === TA_INCIDENT_MAIL_ID
					? [
							{
								label: 'Abrir Portal TalentoAndino',
								onClick: () => onOpenApp('portal'),
							},
							{
								label: 'Ver registros del portal',
								onClick: () => onOpenApp('records'),
							},
							{
								label: 'Abrir Visual Studio Code',
								onClick: () => onOpenApp('project'),
							},
						]
					: []
			}
		/>
	)
}
