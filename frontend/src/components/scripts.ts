import { AdvanceBase, Currency, idDocumentToId, Report, ReportTypeWithoutAdvance, UserSimple } from 'abrechnung-common/types.js'
import API from '@/api.js'
import { getAdvances } from '@/components/advance/scripts.js'

interface ReportWithAdvance extends Report<string> {
  advances: AdvanceBase<string>[]
  currency?: Currency | null
}

export async function getHasUnusedAdvances(expenseReport: ReportWithAdvance, endpointPrefix: string) {
  const availableAdvances = await getAdvances(idDocumentToId(expenseReport.owner), endpointPrefix)
  const advancesForProject = availableAdvances.filter(
    (advance) =>
      advance.project._id === idDocumentToId(expenseReport.project) &&
      (!expenseReport.currency || idDocumentToId(advance.budget.currency) === idDocumentToId(expenseReport.currency))
  )
  return advancesForProject.some((pa) => !expenseReport.advances.some((ea) => idDocumentToId(ea) === idDocumentToId(pa)))
}

export async function getExaminerMails(type: ReportTypeWithoutAdvance, endpointPrefix: string) {
  if (endpointPrefix === 'projectReview/') return []
  const result = await API.getter<UserSimple[]>(`${type}/examiner`)
  return result.ok?.data.map((user) => user.email) ?? []
}
