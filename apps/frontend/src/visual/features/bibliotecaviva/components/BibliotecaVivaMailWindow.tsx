import { useEscenario } from '../../../common/contexts'
import { CaseMailWindow } from '../../case-workbench/components/CaseMailWindow'
import { bvMailAttachmentRef, bvMailRef } from '../activity'
import { BV_INCIDENT_MAIL_ID, BV_MAIL } from '../data/mailbox'
import { useBibliotecaVivaCase } from '../hooks/useBibliotecaVivaCase'

export function BibliotecaVivaMailWindow({
	onOpenApp,
}: {
	readonly onOpenApp: (app: 'portal' | 'registry' | 'project') => void
}) {
	const { state, store } = useBibliotecaVivaCase()
	const { escenario } = useEscenario()
	const readStorageKey = 'cybersim:bibliotecaviva:mail-read'
	return (
		<CaseMailWindow
			mailboxTitle="BibliotecaViva · Biblioteca"
			account="equipo.tecnico@bibliotecaviva.example"
			mails={BV_MAIL}
			incidentMailId={BV_INCIDENT_MAIL_ID}
			readStorageKey={readStorageKey}
			isIncidentRead={() => state.noticeRead}
			onIncidentRead={() => store.markNotice()}
			mailRef={(mail) => bvMailRef(escenario!, mail.id, mail.subject)}
			attachmentRef={(mail, attachment) =>
				bvMailAttachmentRef(
					escenario!,
					mail.id,
					attachment.reference,
					attachment.name,
				)
			}
			previewLines={() => []}
			actions={(mail) =>
				mail.id === BV_INCIDENT_MAIL_ID
					? [
							{
								label: 'Abrir BibliotecaViva',
								onClick: () => onOpenApp('portal'),
							},
							{
								label: 'Ver consultas del reporte',
								onClick: () => onOpenApp('registry'),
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
