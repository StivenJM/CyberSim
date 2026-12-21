import { useEscenario } from '../../../common/contexts'
import { CaseMailWindow } from '../../case-workbench/components/CaseMailWindow'
import { ndMailAttachmentRef, ndMailRef } from '../activity'
import {
	ND_INCIDENT_MAIL_ID,
	ND_INCIDENT_VIEW_ATTACHMENT_REFERENCE,
	ND_INCIDENT_VIEW_MATERIAL_LINES,
	ND_MAIL,
	ND_SERVICE_CONTEXT_ATTACHMENT_REFERENCE,
	ND_SERVICE_CONTEXT_LINES,
	ND_SUMMARY_ATTACHMENT,
	ND_SUMMARY_ATTACHMENT_REFERENCE,
} from '../data/mailbox'
import { useNubeAndinaCase } from '../hooks/useNubeAndinaCase'

export function NubeAndinaMailWindow() {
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
			previewLines={(reference) => {
				if (reference === ND_SUMMARY_ATTACHMENT_REFERENCE)
					return ND_SUMMARY_ATTACHMENT.split('\n')
				if (reference === ND_INCIDENT_VIEW_ATTACHMENT_REFERENCE)
					return ND_INCIDENT_VIEW_MATERIAL_LINES
				if (reference === ND_SERVICE_CONTEXT_ATTACHMENT_REFERENCE)
					return ND_SERVICE_CONTEXT_LINES
				return []
			}}
		/>
	)
}
