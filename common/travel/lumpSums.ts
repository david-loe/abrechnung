import { BaseCountry, baseCountries, Country, CountryCode, TravelDay, ValidityPeriod } from '../types.js'
import { datetimeToDate } from '../utils/scripts.js'

export type SpecialLumpSums = Record<BaseCountry, Record<CountryCode, string[]>>

export function getSpecialLumpSumsList(countries: Country[]) {
  const result = {} as SpecialLumpSums
  for (const baseCountry of baseCountries) {
    const destinations: Record<CountryCode, string[]> = {}
    for (const country of countries) {
      const cities = new Set<string>()
      for (const rate of country.lumpSums[baseCountry].rates) {
        for (const special of rate.specials ?? []) cities.add(special.city)
      }
      if (cities.size) destinations[country._id] = [...cities]
    }
    result[baseCountry] = destinations
  }
  return result
}

export function validDistancePeriods(rates: ValidityPeriod[]) {
  if (!rates.length) return false
  const sorted = [...rates].sort((a, b) => new Date(a.validFrom).valueOf() - new Date(b.validFrom).valueOf())
  return sorted.every(({ validFrom, validUntil }, index) => {
    const start = datetimeToDate(validFrom)
    if (!Number.isFinite(start.valueOf())) return false
    const previousEnd = sorted[index - 1]?.validUntil
    if (index && (!previousEnd || datetimeToDate(previousEnd) >= start)) return false
    return !validUntil || start <= datetimeToDate(validUntil)
  })
}

export function rateForDate<T extends ValidityPeriod>(rates: T[], date: Date | string) {
  const day = datetimeToDate(date)
  return rates.find(({ validFrom, validUntil }) => datetimeToDate(validFrom) <= day && (!validUntil || day <= datetimeToDate(validUntil)))
}

// Keep the overnight amount on exactly one row even when several parts use the same country.
export function lumpSumRows(day: TravelDay) {
  const { catering, overnight } = day.lumpSums
  const nightIndex = catering.findIndex((part) => part.country._id === overnight.country._id && part.special === overnight.special)
  const rows = catering.map((part, index) => ({
    country: part.country,
    special: part.special,
    fraction: part.fraction ? `${part.fraction.numerator}/${part.fraction.denominator}` : '',
    catering: part.refund,
    overnight: index === nightIndex ? overnight.refund : { amount: 0 }
  }))
  if (nightIndex < 0) {
    rows.push({
      country: overnight.country,
      special: overnight.special,
      fraction: '',
      catering: { amount: 0 },
      overnight: overnight.refund
    })
  }
  return rows
}
