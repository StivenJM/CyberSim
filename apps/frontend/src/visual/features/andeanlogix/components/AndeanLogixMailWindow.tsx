import { useEscenario } from '../../../common/contexts'
import { scenarioRevisionId } from '../../activity-registry/core/resources'
import { CaseMailWindow } from '../../case-workbench/components/CaseMailWindow'
import { alMailAttachmentRef, alMailRef } from '../activity'
import {
	ANDEANLOGIX_ACCOUNT,
	ANDEANLOGIX_INCIDENT_MAIL_ID,
	ANDEANLOGIX_MAIL,
	ANDEANLOGIX_MAILBOX_TITLE,
} from '../data/mailbox'
import { AL_ATTACHMENT_LINES } from '../data/project'
import { useAndeanLogixCase } from '../hooks/useAndeanLogixCase'
import { andeanLogixStorageKey } from '../state/caseProgress'

export function AndeanLogixMailWindow() {
	const { escenario } = useEscenario()
	const { state, store } = useAndeanLogixCase()
	const base = andeanLogixStorageKey(
		escenario ? scenarioRevisionId(escenario) : 'unknown',
	)

	return (
		<CaseMailWindow
			mailboxTitle={ANDEANLOGIX_MAILBOX_TITLE}
			account={ANDEANLOGIX_ACCOUNT}
			mails={ANDEANLOGIX_MAIL}
			incidentMailId={ANDEANLOGIX_INCIDENT_MAIL_ID}
			readStorageKey={`${base}:mail-read`}
			isIncidentRead={() => state.noticeRead}
			onIncidentRead={() => store.markNotice()}
			mailRef={(mail) => alMailRef(escenario!, mail.id, mail.subject)}
			attachmentRef={(mail, attachment) =>
				alMailAttachmentRef(
					escenario!,
					mail.id,
					attachment.reference,
					attachment.name,
				)
			}
			previewLines={(reference) => AL_ATTACHMENT_LINES[reference] ?? []}
		/>
	)
}
