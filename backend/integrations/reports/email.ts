import {
  Advance,
  ExpenseReport,
  HealthCareCost,
  idDocumentToId,
  reportIsAdvance,
  reportIsExpenseReport,
  reportIsHealthCareCost,
  reportIsTravel,
  Travel
} from 'abrechnung-common/types.js'
import { getTotalBalance, getTotalBaseCurrencyBalance } from 'abrechnung-common/utils/scripts.js'
import { Types } from 'mongoose'
import { createFormatter, createOperationServices } from '../../factory.js'
import i18n from '../../i18n.js'
import Organisation from '../../models/organisation.js'
import { renderReportPdf } from '../../pdf/report.js'
import { type IntegrationEventHandlerMap } from '../events.js'
import { Integration } from '../integration.js'
import { getMailClient } from '../notifications/email.js'

interface ReportEmailPayload {
  report: Travel<Types.ObjectId> | ExpenseReport<Types.ObjectId> | HealthCareCost<Types.ObjectId> | Advance<Types.ObjectId>
}

class ReportMailIntegration extends Integration {
  override readonly events: Partial<IntegrationEventHandlerMap> = {
    'report.review_completed': async ({ report }) => {
      await this.enqueue('send', { report })
    }
  }

  public override readonly operations = {
    send: {
      jobOptions: { attempts: 5, backoff: { type: 'exponential', delay: 5_000 } },
      run: async (payload: unknown) => {
        return await sendReportViaMail((payload as ReportEmailPayload).report)
      }
    }
  }

  public constructor() {
    super('reports.email')
  }
}

export const reportMailIntegration = new ReportMailIntegration()

export async function sendReportViaMail(
  report: Travel<Types.ObjectId> | ExpenseReport<Types.ObjectId> | HealthCareCost<Types.ObjectId> | Advance<Types.ObjectId>
) {
  const { snapshot } = createOperationServices()
  const { connectionSettings, displaySettings, printerSettings, travelSettings } = snapshot
  if (connectionSettings.PDFReportsViaEmail.sendPDFReportsToOrganisationEmail) {
    const org = await Organisation.findOne({ _id: idDocumentToId(report.project.organisation) })
    if (org?.reportEmail) {
      const { client: mailClient, senderAddress } = await getMailClient()
      const lng = connectionSettings.PDFReportsViaEmail.locale
      const formatter = createFormatter(lng, displaySettings.nameDisplayFormat)
      let subject = '🧾 '
      const pdf = await renderReportPdf(report, lng, { displaySettings, printerSettings, travelSettings })
      let totalSum = ''
      if (reportIsAdvance(report)) {
        subject = subject + i18n.t('labels.advance', { lng })
        totalSum = formatter.money(report.budget, report.project.baseCurrency)
      } else {
        totalSum = formatter.currency(
          reportIsExpenseReport(report) ? getTotalBaseCurrencyBalance(report) : getTotalBalance(report.addUp),
          report.project.baseCurrency
        )
        if (reportIsTravel(report)) {
          subject = subject + i18n.t('labels.travel', { lng })
        } else if (reportIsHealthCareCost(report)) {
          subject = subject + i18n.t('labels.healthCareCost', { lng })
        } else {
          subject = subject + i18n.t('labels.expenseReport', { lng })
        }
      }

      const appName = `${i18n.t('headlines.title', { lng })} ${i18n.t('headlines.emoji', { lng })}`

      const text =
        `${i18n.t('labels.project', { lng })}: ${report.project.identifier}\n` +
        `${i18n.t('labels.label', { lng })}: ${report.name}\n` +
        `${i18n.t('labels.owner', { lng })}: ${formatter.name(report.owner.name)}\n` +
        `${i18n.t('labels.balance', { lng })}: ${totalSum}\n`

      return await mailClient.sendMail({
        from: `"${appName}" <${senderAddress}>`,
        to: org.reportEmail,
        subject,
        text,
        attachments: [{ content: Buffer.from(pdf), contentType: 'application/pdf', filename: 'report.pdf' }]
      })
    }
  }
}
