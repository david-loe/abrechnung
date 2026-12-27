import { CountryCode, DatedLumpSum, GermanLumpSum, LumpSumWithSpecials } from 'abrechnung-common/types.js'
import axios from 'axios'
import { logger } from '../../logger.js'
import Country from '../../models/country.js'

type GermanRates = {
  data: (LumpSumWithSpecials<GermanLumpSum> & { countryCode: CountryCode })[]
  validFrom: string
  validUntil: string | null
}[]

export async function importGermanLumpSums(periods: GermanRates) {
  const countries = await Country.find({}, { 'lumpSums.DE.rates.validFrom': 1 }).lean()
  const latest = new Map(
    countries.map((country) => [country._id, Math.max(...country.lumpSums.DE.rates.map(({ validFrom }) => new Date(validFrom).valueOf()))])
  )
  const additions = new Map<CountryCode, DatedLumpSum<GermanLumpSum>[]>()
  for (const period of [...periods].sort((a, b) => Date.parse(a.validFrom) - Date.parse(b.validFrom))) {
    const validFrom = new Date(period.validFrom)
    const validUntil = period.validUntil ? new Date(period.validUntil) : null
    for (const { countryCode, ...rate } of period.data) {
      const last = latest.get(countryCode)
      if (last === undefined) throw new Error(`No country with id "${countryCode}" found`)
      if (validFrom.valueOf() <= last) continue
      const rates = additions.get(countryCode) ?? []
      rates.push({ ...rate, validFrom, validUntil })
      additions.set(countryCode, rates)
      latest.set(countryCode, validFrom.valueOf())
    }
  }

  if (!additions.size) return
  await Country.bulkWrite(
    Array.from(additions, ([_id, rates]) => ({
      updateOne: {
        filter: { _id, 'lumpSums.DE.rates.validFrom': { $not: { $gte: rates[0].validFrom } } },
        update: { $push: { 'lumpSums.DE.rates': { $each: rates } } }
      }
    }))
  )
}

export async function syncLumpSums() {
  const pauschbetragApi = 'https://cdn.jsdelivr.net/npm/pauschbetrag-api@1/ALL.json'
  try {
    const res = await axios.get<GermanRates>(pauschbetragApi)
    if (res.status === 200) await importGermanLumpSums(res.data)
  } catch (error) {
    logger.error(`Unable to fetch German lump sums from: ${pauschbetragApi}`, 'error')
    logger.error(error, 'error')
  }
}
