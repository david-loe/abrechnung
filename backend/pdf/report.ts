import { Advance, DisplaySettings, ExpenseReport, HealthCareCost, Locale, PrinterSettings, Travel } from 'abrechnung-common/types.js'
import { createReportPrinter } from '../factory.js'
import { updateI18n } from '../i18n.js'

interface RenderReportPdfOptions {
  displaySettings: Pick<DisplaySettings, 'locale' | 'nameDisplayFormat' | 'reportTypeIcons'>
  printerSettings: PrinterSettings
}

export async function renderReportPdf(
  report: Travel | ExpenseReport | HealthCareCost | Advance,
  language: Locale,
  { displaySettings, printerSettings }: RenderReportPdfOptions
) {
  updateI18n(displaySettings.locale)

  const printer = createReportPrinter(printerSettings, displaySettings.nameDisplayFormat, displaySettings.reportTypeIcons)
  return await printer.print(report, language)
}
