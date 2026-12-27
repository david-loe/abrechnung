import type { _id, BaseCountry, Country, CountryCode, Currency, Stage, Travel, TravelDay, TravelSettings } from '../types.js'
import { GermanTravelRules } from './rules/de.js'

export type DayInput = Pick<TravelDay, 'date' | 'purpose' | 'cateringRefund' | 'overnightRefund'>
export type TravelRuleInput<Id extends _id = _id> = Pick<
  Travel<Id>,
  'stages' | 'lastPlaceOfWork' | 'destinationPlace' | 'claimSpouseRefund'
> & { days: DayInput[] }
export type GetCountry = (code: CountryCode) => Promise<Country>

export interface TravelRules {
  calculateDays: <Id extends _id>(travel: TravelRuleInput<Id>, applyRefunds: boolean) => Promise<TravelDay<Id>[]>
  addRefundsForOwnCar: (stages: Stage[]) => void
}

interface TravelRuleSet {
  currency: Currency
  new (getCountry: GetCountry, settings: TravelSettings): TravelRules
}

export const travelRules: Record<BaseCountry, TravelRuleSet> = { DE: GermanTravelRules }
