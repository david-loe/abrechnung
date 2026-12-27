import type { _id, binary, Country, CountryCode, Stage, Travel, TravelDay, TravelExpense, TravelSettings } from '../types.js'
import { getDiffInDays } from '../utils/scripts.js'
import { type DayInput, type GetCountry, type TravelRuleInput, travelRules } from './rules.js'
import { TravelValidator } from './validator.js'

type DayCalculation<Id extends _id = _id> = TravelRuleInput<Id> & Pick<Travel<Id>, 'project'>

type InputTravel = DayCalculation &
  Pick<Travel, 'startDate' | 'endDate' | 'expenses'> &
  Partial<Pick<Travel, 'progress' | 'professionalShare'>>

interface CalcedTravel {
  days: TravelDay<_id>[]
  progress?: Travel<_id, binary>['progress']
  professionalShare?: Travel<_id, binary>['professionalShare']
}

export class TravelCalculator {
  readonly validator: TravelValidator
  stagesCompareFn = (a: Stage<_id, binary>, b: Stage<_id, binary>) => new Date(a.departure).valueOf() - new Date(b.departure).valueOf()
  expensesCompareFn = (a: TravelExpense<_id, binary>, b: TravelExpense<_id, binary>) =>
    new Date(a.cost.date || 0).valueOf() - new Date(b.cost.date || 0).valueOf()

  constructor(
    private readonly getCountry: GetCountry,
    private readonly settings: TravelSettings
  ) {
    this.validator = new TravelValidator(settings)
  }

  async calc<T extends InputTravel>(travel: T) {
    this.sort(travel)
    const conflicts = this.validator.getCalculationBlockingResults(travel)
    travel.progress = this.getProgress(travel)
    const rules = this.createRules(travel)
    rules.addRefundsForOwnCar(travel.stages)
    travel.days = await rules.calculateDays(travel, conflicts.length === 0)
    travel.professionalShare = this.getProfessionalShare(travel.days)
    return { result: travel as T & CalcedTravel, conflicts }
  }

  private createRules({ project }: DayCalculation) {
    const Rules = travelRules[this.settings.baseCountry]
    if (Rules.currency._id !== project.baseCurrency) throw new Error('Travel allowance currency must match the project base currency')
    const countries = new Map<CountryCode, Promise<Country>>()
    return new Rules((code) => {
      let country = countries.get(code)
      if (!country) {
        country = this.getCountry(code)
        countries.set(code, country)
      }
      return country
    }, this.settings)
  }

  calculateDays<Id extends _id>(travel: DayCalculation<Id>) {
    return this.createRules(travel).calculateDays(travel, true)
  }

  sort(travel: InputTravel) {
    travel.stages.sort(this.stagesCompareFn)
    travel.expenses.sort(this.expensesCompareFn)
  }

  getProgress(travel: InputTravel) {
    if (travel.stages.length > 0) {
      const approvedLength = getDiffInDays(travel.startDate, travel.endDate) + 1
      const stageLength = getDiffInDays(travel.stages[0].departure, travel.stages[travel.stages.length - 1].arrival) + 1
      if (stageLength >= approvedLength) {
        return 100
      }
      return Math.round((stageLength / approvedLength) * 100)
    }
    return 0
  }

  getProfessionalShare(days: DayInput[]) {
    if (days.length > 0) {
      let professionalDays = 0
      let calc = false
      for (const day of days) {
        if (day.purpose === 'professional') {
          professionalDays += 1
        } else {
          calc = true
        }
      }
      if (calc) {
        return professionalDays / days.length
      }
      return 1
    }
    return null
  }
}
