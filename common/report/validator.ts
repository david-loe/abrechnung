import { BaseCurrency, Cost, Expense, ExpenseReport, HealthCareCost, idDocumentToId } from '../types.js'

export type ValidationSeverity = 'info' | 'warning' | 'error'

export interface ValidationReference {
  collection: 'expenses' | 'stages'
  index: number[]
}

export interface ValidationResult {
  code: string
  path?: string
  severity: ValidationSeverity
  reference?: ValidationReference
}

export interface ValidationSummary {
  results: ValidationResult[]
  isComplete: boolean
  canEnterReview: boolean
}

export type ValidatorSettings = { requireExchangeRate?: boolean; requireReceipts?: boolean }

type ExpenseValidatorRuntimeSettings = Required<ValidatorSettings> & { pathPrefix?: string; reference?: ValidationReference }

type ReportLike = Pick<ExpenseReport | HealthCareCost, 'expenses'> &
  Partial<Pick<ExpenseReport, 'advances' | 'currency' | 'exchangeRate' | 'exchangeRateDate'>>
type ReportValidatorFn<TReport extends ReportLike, TSettings extends ValidatorSettings, TContext> = (
  report: TReport,
  settings: Required<TSettings>,
  context?: TContext
) => ValidationResult[]
type ExpenseValidatorFn = (expense: Partial<Expense>, settings: ExpenseValidatorRuntimeSettings) => ValidationResult[]

export function getCostExchangeRateValidationResults(
  cost: Pick<Cost, 'positions' | 'currency' | 'exchangeRate'>,
  path: string,
  baseCurrency: BaseCurrency
) {
  if (
    idDocumentToId(cost.currency) === baseCurrency ||
    !cost.positions.some(({ grossAmount }) => grossAmount !== 0) ||
    (typeof cost.exchangeRate?.rate === 'number' && Number.isFinite(cost.exchangeRate.rate) && cost.exchangeRate.rate > 0)
  ) {
    return []
  }
  return [{ code: 'exchangeRateUnavailable', severity: 'error' as const, path: `${path}.exchangeRate` }]
}

export class Validator<
  TReport extends ReportLike = ReportLike,
  TSettings extends ValidatorSettings = ValidatorSettings,
  TContext = undefined
> {
  protected settings: Required<TSettings>
  protected expenseValidators: ExpenseValidatorFn[] = [
    (expense, settings) =>
      !expense.cost?.positions || expense.cost.positions.length < 1
        ? [{ code: 'required', severity: 'error', path: `${settings.pathPrefix}cost.positions`, reference: settings.reference }]
        : [],
    (expense, settings) => {
      if (!settings.requireReceipts) {
        return []
      }
      return !expense.cost?.receipts || expense.cost.receipts.length < 1
        ? [{ code: 'requiredForReview', severity: 'error', path: `${settings.pathPrefix}cost.receipts`, reference: settings.reference }]
        : []
    }
  ]

  protected validators: ReportValidatorFn<TReport, TSettings, TContext>[] = [
    (report) => (report.expenses.length < 1 ? [{ code: 'noData.expense', severity: 'error' }] : []),
    (report, settings) => this.getReportExpenseValidationResults(report, settings),
    (report, settings) => {
      if (!report.currency) return []
      const currency = idDocumentToId(report.currency).toString()
      const results: ValidationResult[] = []
      if (settings.requireExchangeRate && !report.exchangeRateDate) {
        results.push({ code: 'required', severity: 'error', path: 'exchangeRateDate' })
      } else if (settings.requireExchangeRate && typeof report.exchangeRate !== 'number') {
        results.push({ code: 'exchangeRateUnavailable', severity: 'error', path: 'exchangeRateDate' })
      }
      for (const [index, expense] of report.expenses.entries()) {
        if (expense.cost && idDocumentToId(expense.cost.currency).toString() !== currency) {
          results.push({
            code: 'reportCurrencyMismatch',
            severity: 'error',
            path: `expenses.${index}.cost.currency`,
            reference: { collection: 'expenses', index: [index] }
          })
        }
      }
      if (report.advances?.some((advance) => idDocumentToId(advance.budget.currency).toString() !== currency)) {
        results.push({ code: 'reportCurrencyMismatch', severity: 'error', path: 'advances' })
      }
      return results
    }
  ]

  constructor(settings = {} as TSettings) {
    this.settings = { requireExchangeRate: false, requireReceipts: true, ...settings } as Required<TSettings>
  }

  protected getReportExpenseValidationResults(report: TReport, _settings: Required<TSettings>): ValidationResult[] {
    const results: ValidationResult[] = []

    for (const [index, expense] of report.expenses.entries()) {
      results.push(...this.getExpenseValidationResults(expense, `expenses.${index}.`, { collection: 'expenses', index: [index] }))
    }

    return results
  }

  getExpenseValidationResults(expense: Partial<Expense>, pathPrefix = '', reference?: ValidationReference): ValidationResult[] {
    const settings = { ...this.settings, pathPrefix, reference } as ExpenseValidatorRuntimeSettings
    return this.expenseValidators.flatMap((validator) => validator(expense, settings))
  }

  getValidationResults(report: TReport, context?: TContext): ValidationResult[] {
    return this.validators.flatMap((validator) => validator(report, this.settings, context))
  }

  getValidationSummary(report: TReport, context?: TContext): ValidationSummary {
    const results = this.getValidationResults(report, context)
    const hasErrors = results.some((result) => result.severity === 'error')

    return { results, isComplete: !hasErrors, canEnterReview: !hasErrors }
  }

  isExpenseComplete(expense: Partial<Expense>) {
    return !this.getExpenseValidationResults(expense).some((result) => result.severity === 'error')
  }
}
