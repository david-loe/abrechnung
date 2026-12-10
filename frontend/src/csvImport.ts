import type { Category, ExpenseReport } from 'abrechnung-common/types.js'
import { convertGermanDateToHTMLDate, csvToObjects, detectSeparator } from 'abrechnung-common/utils/scripts.js'
import { getPositionCategory } from '@/components/elements/costPositionCategory.js'

export const advanceImportTemplateFields = [
  'owner',
  'name',
  'reason',
  'budget.amount',
  'budget.currency',
  'exchangeRateDate',
  'project',
  'comment',
  'bookingRemark'
]

export const travelImportTemplateFields = [
  'owner',
  'name',
  'destinationPlace.place',
  'destinationPlace.country',
  'reason',
  'startDate',
  'endDate',
  'claimSpouseRefund',
  'fellowTravelersNames',
  'project',
  'advances',
  'isCrossBorder',
  'a1Certificate.exactAddress',
  'a1Certificate.destinationName'
]

export const expenseReportImportTemplateFields = ['owner', 'name', 'project', 'currency', 'advances']

export function parseCsvNumber(value: string | undefined) {
  if (value === undefined || value.trim() === '') return undefined
  const normalized = value.trim().replace(',', '.')
  const parsed = Number(normalized)
  if (!Number.isFinite(parsed)) throw new Error(`Invalid number: '${value}'`)
  return parsed
}

export function parseCsvBoolean(value: string | undefined) {
  if (value === undefined || value.trim() === '') return undefined
  const normalized = value.trim().toLowerCase()
  if (normalized === 'true' || normalized === '1') return true
  if (normalized === 'false' || normalized === '0') return false
  throw new Error(`Invalid boolean: '${value}'. Use true/false or 1/0.`)
}

export function parseCsvRows(csv: string, transformers?: Parameters<typeof csvToObjects>[1]) {
  const hasComment = csv.startsWith('#') || csv.startsWith('"#')
  const data = hasComment ? csv.slice(csv.indexOf('\n') + 1) : csv
  return csvToObjects(data, transformers, detectSeparator(data))
}

export function prepareExpenseRows(
  rows: ReturnType<typeof parseCsvRows>,
  report: Pick<ExpenseReport<string>, 'project' | 'category'>,
  projects: { _id: string }[],
  categories: Category<string>[]
) {
  const defaultCategory = getPositionCategory(categories, 'ExpenseReport', report.category ?? undefined)
  const projectIds = new Set(projects.map(({ _id }) => _id))
  return rows.map(({ cost, ...expense }, index) => {
    const row = `CSV data row ${index + 1}`
    if (Object.keys(cost?.positions ?? {}).some((key) => key !== '0')) {
      throw new Error(`${row}: expected one cost position per expense`)
    }
    const position = cost?.positions?.[0]
    const grossAmount = parseCsvNumber(position?.grossAmount)
    if (grossAmount === undefined) throw new Error(`${row}: grossAmount is required`)
    const project = position.project?.trim() || report.project._id
    if (project !== report.project._id && !projectIds.has(project)) throw new Error(`${row}: unknown project '${project}'`)
    const category = position.category?.trim() || defaultCategory?._id
    if (!category) throw new Error(`${row}: specify a category for this expense`)
    return {
      ...expense,
      cost: {
        ...cost,
        date: convertGermanDateToHTMLDate(cost.date),
        positions: [{ ...position, kind: 'manual', grossAmount, project, category, vatRate: parseCsvNumber(position.vatRate) ?? 0 }]
      }
    }
  })
}
