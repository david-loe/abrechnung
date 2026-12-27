import { BaseCountry, baseCountries, Country, CountryCode } from '../types.js'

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
