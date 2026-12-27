import {
  _id,
  binary,
  CateringType,
  Country,
  CountryCode,
  CountrySimple,
  euro,
  Place,
  Stage,
  Travel,
  TravelDay,
  TravelDayFullCountry,
  TravelSettings
} from '../../types.js'
import {
  datetimeToDate,
  getDayList,
  getDiffInDays,
  multiplyAmount,
  multiplyAmountAndRound,
  subtractAmounts,
  sumAmounts
} from '../../utils/scripts.js'
import type { DayInput, GetCountry, TravelRuleInput } from '../rules.js'

export class GermanTravelRules {
  static readonly currency = euro

  constructor(
    private readonly getCountryById: GetCountry,
    private readonly travelSettings: TravelSettings
  ) {}

  async calculateDays<Id extends _id>(travel: TravelRuleInput<Id>, applyRefunds: boolean) {
    const days = await this.assignCountries(travel.stages, travel.lastPlaceOfWork, travel.destinationPlace, travel.days)
    if (applyRefunds) {
      await this.addCateringRefunds(days, travel.stages, Boolean(travel.claimSpouseRefund))
      await this.addOvernightRefunds(days, travel.stages, Boolean(travel.claimSpouseRefund))
    }
    return days
  }

  getDefaultLastPlaceOfWork(stages: Stage<_id, binary>[], destinationPlace: Travel<_id, binary>['destinationPlace']) {
    if (this.travelSettings.defaultLastPlaceOfWork === 'destinationPlace') {
      return { country: destinationPlace.country, special: undefined }
    } else if (this.travelSettings.defaultLastPlaceOfWork === 'lastEndLocation' && stages.length > 0) {
      const lpow: Travel<_id, binary>['lastPlaceOfWork'] = { country: stages[stages.length - 1].endLocation.country }
      if (stages[stages.length - 1].endLocation.special) {
        lpow.special = stages[stages.length - 1].endLocation.special
      }
      return lpow
    }
    return null
  }

  getDays(stages: Stage[], oldDays: DayInput[]) {
    if (!stages.length) return []
    const previous = new Map(oldDays.map((day) => [new Date(day.date).valueOf(), day]))
    return getDayList(stages[0].departure, stages[stages.length - 1].arrival).map((date) => {
      const day = previous.get(date.valueOf())
      return {
        date,
        lumpSums: { overnight: { refund: { amount: 0 } }, catering: { refund: { amount: 0 }, type: 'catering8' as const } },
        cateringRefund: day?.cateringRefund ?? { breakfast: true, lunch: true, dinner: true },
        overnightRefund: day?.overnightRefund ?? true,
        purpose: day?.purpose ?? 'professional'
      }
    })
  }

  getBorderCrossings(stages: Stage<_id, binary>[]) {
    const borderCrossings: { date: Date; country: { _id: CountryCode }; special?: string }[] = []
    if (stages.length > 0) {
      const startCountry = stages[0].startLocation.country
      borderCrossings.push({ date: new Date(stages[0].departure), country: startCountry })

      for (let i = 0; i < stages.length; i++) {
        const stage = stages[i]
        // Country Change (or special change)
        if (
          stage.startLocation &&
          stage.endLocation &&
          (stage.startLocation.country._id !== stage.endLocation.country._id || stage.startLocation.special !== stage.endLocation.special)
        ) {
          // More than 1 night
          if (getDiffInDays(stage.departure, stage.arrival) > 1) {
            if (['ownCar', 'otherTransport'].indexOf(stage.transport.type) !== -1) {
              if (stage.midnightCountries) borderCrossings.push(...(stage.midnightCountries as { date: Date; country: CountrySimple }[]))
            } else if (stage.transport.type === 'airplane') {
              borderCrossings.push({
                date: new Date(new Date(stage.departure).valueOf() + 86_400_000),
                country: { _id: this.travelSettings.secondNightOnAirplaneLumpSumCountry }
              })
            } else if (stage.transport.type === 'shipOrFerry') {
              borderCrossings.push({
                date: new Date(new Date(stage.departure).valueOf() + 86_400_000),
                country: { _id: this.travelSettings.secondNightOnShipOrFerryLumpSumCountry }
              })
            }
          }
          borderCrossings.push({ date: new Date(stage.arrival), country: stage.endLocation.country, special: stage.endLocation.special })
        }
      }
    }
    return borderCrossings
  }

  getDateOfLastPlaceOfWork(
    stages: Stage<_id, binary>[],
    lastPlaceOfWork: Travel<_id, binary>['lastPlaceOfWork'],
    destinationPlace: Travel<_id, binary>['destinationPlace']
  ) {
    let date: Date | null = null
    let sameCountryDate: Date | null = null
    const lpow = lastPlaceOfWork ?? this.getDefaultLastPlaceOfWork(stages, destinationPlace)
    if (lpow) {
      for (let i = stages.length - 1; i >= 0; i--) {
        if (stages[i].endLocation.country._id === lpow.country._id) {
          if (!sameCountryDate) {
            sameCountryDate = datetimeToDate(stages[i].arrival)
          }
          if (stages[i].endLocation.special === lpow.special) {
            date = datetimeToDate(stages[i].arrival)
            break
          }
        }
        if (stages[i].startLocation.country._id === lpow.country._id) {
          if (!sameCountryDate) {
            sameCountryDate = datetimeToDate(stages[i].departure)
          }
          if (stages[i].startLocation.special === lpow.special) {
            date = datetimeToDate(stages[i].departure)
            break
          }
        }
      }
    }
    date = date ?? sameCountryDate
    if (date) {
      return { date, lastPlaceOfWork: lpow as Omit<Place, 'place'> }
    }
    return null
  }

  private async assignCountries<Id extends _id>(
    stages: Stage<Id>[],
    lastPlaceOfWork: Travel<Id>['lastPlaceOfWork'],
    destinationPlace: Travel<Id>['destinationPlace'],
    oldDays: DayInput[]
  ) {
    const crossings = this.getBorderCrossings(stages)
    const lastWork = this.getDateOfLastPlaceOfWork(stages, lastPlaceOfWork, destinationPlace)
    let index = 0
    const days = this.getDays(stages, oldDays).map(async (day) => {
      while (index + 1 < crossings.length && day.date.valueOf() + 86_400_000 - 1 > crossings[index + 1].date.valueOf()) {
        index++
      }
      const place = lastWork && day.date >= lastWork.date ? lastWork.lastPlaceOfWork : crossings[index]
      const country = await this.getCountryById(place.country._id)
      return { ...day, country, special: place.special }
    })
    return Promise.all(days) as Promise<TravelDayFullCountry<Id>[]>
  }

  private async getCateringRefund(day: TravelDayFullCountry<_id>, type: CateringType, claimSpouseRefund: boolean) {
    const result: TravelDay<_id>['lumpSums']['catering'] = { type, refund: { amount: 0 } }
    const lumpSum = await this.getLumpSum(day.country, new Date(day.date), day.special)
    const amount = lumpSum[result.type]
    let cut = 0
    if (!day.cateringRefund.breakfast) cut = sumAmounts(cut, this.travelSettings.lumpSumCut.breakfast)
    if (!day.cateringRefund.lunch) cut = sumAmounts(cut, this.travelSettings.lumpSumCut.lunch)
    if (!day.cateringRefund.dinner) cut = sumAmounts(cut, this.travelSettings.lumpSumCut.dinner)

    const afterCut = Math.max(0, subtractAmounts(amount, multiplyAmountAndRound(lumpSum.catering24, cut)))
    result.refund.amount = multiplyAmountAndRound(
      afterCut,
      (this.travelSettings.factorCateringLumpSumExceptions as string[]).indexOf(day.country._id) === -1
        ? this.travelSettings.factorCateringLumpSum
        : 1
    )

    if (this.travelSettings.allowSpouseRefund && claimSpouseRefund) {
      result.refund.amount = multiplyAmount(result.refund.amount, 2)
    }
    return result
  }

  getTotalTravelLengthMS(stages: Stage<_id, binary>[]) {
    let totalTravelLength = 0
    if (stages.length > 0) {
      totalTravelLength = new Date(stages[stages.length - 1].arrival).valueOf() - new Date(stages[0].departure).valueOf()
    }
    return totalTravelLength
  }

  private async addCateringRefunds(days: TravelDayFullCountry<_id>[], stages: Stage<_id, binary>[], claimSpouseRefund: boolean) {
    const totalTravelLength = this.getTotalTravelLengthMS(stages)
    const H24 = 86_400_000
    const H8 = 28_800_000
    // Mehrtägige Reise
    if (totalTravelLength > H24) {
      for (let i = 0; i < days.length; i++) {
        const day = days[i]
        if (day.purpose === 'professional') {
          const refundType = i === 0 || i === days.length - 1 ? 'catering8' : 'catering24'
          day.lumpSums.catering = await this.getCateringRefund(day, refundType, claimSpouseRefund)
        }
      }
    } else if (totalTravelLength > H8) {
      // "Eintägige" Reise
      if (days.length === 2) {
        const day1Length = new Date(days[1].date).valueOf() - new Date(stages[0].departure).valueOf()
        const day2Length = new Date(stages[stages.length - 1].arrival).valueOf() - new Date(days[1].date).valueOf()
        if (day1Length > H8 && day2Length > H8) {
          if (days[0].purpose === 'professional') {
            days[0].lumpSums.catering = await this.getCateringRefund(days[0], 'catering8', claimSpouseRefund)
          }
          if (days[1].purpose === 'professional') {
            days[1].lumpSums.catering = await this.getCateringRefund(days[1], 'catering8', claimSpouseRefund)
          }
        } else if (day1Length > H8) {
          if (days[0].purpose === 'professional') {
            days[0].lumpSums.catering = await this.getCateringRefund(days[0], 'catering8', claimSpouseRefund)
          }
        } else if (day2Length > H8) {
          if (days[1].purpose === 'professional') {
            days[1].lumpSums.catering = await this.getCateringRefund(days[1], 'catering8', claimSpouseRefund)
          }
        } else {
          if (day1Length >= day2Length) {
            if (days[0].purpose === 'professional') {
              days[0].lumpSums.catering = await this.getCateringRefund(days[0], 'catering8', claimSpouseRefund)
            }
          } else {
            if (days[1].purpose === 'professional') {
              days[1].lumpSums.catering = await this.getCateringRefund(days[1], 'catering8', claimSpouseRefund)
            }
          }
        }
      } else if (days.length === 1) {
        if (days[0].purpose === 'professional') {
          days[0].lumpSums.catering = await this.getCateringRefund(days[0], 'catering8', claimSpouseRefund)
        }
      }
    }
  }

  private async addOvernightRefunds(days: TravelDayFullCountry<_id>[], stages: Stage<_id, binary>[], claimSpouseRefund: boolean) {
    let stageIndex = 0
    for (let i = 0; i < days.length; i++) {
      const day = days[i]
      if (day.overnightRefund && day.purpose === 'professional') {
        if (i === days.length - 1) {
          break
        }
        const midnight = new Date(day.date).valueOf() + 86_400_000 - 1
        while (stageIndex < stages.length - 1 && midnight - new Date(stages[stageIndex].arrival).valueOf() > 0) {
          stageIndex++
        }
        if (
          midnight - new Date(stages[stageIndex].departure).valueOf() > 0 &&
          new Date(stages[stageIndex].arrival).valueOf() - midnight > 0
        ) {
          continue
        }
        const refund = { amount: 0 }
        const amount = (await this.getLumpSum(day.country, new Date(day.date), day.special)).overnight
        refund.amount = multiplyAmountAndRound(
          amount,
          this.travelSettings.factorOvernightLumpSumExceptions.indexOf(day.country._id) === -1
            ? this.travelSettings.factorOvernightLumpSum
            : 1
        )

        if (this.travelSettings.allowSpouseRefund && claimSpouseRefund) {
          refund.amount = multiplyAmount(refund.amount, 2)
        }
        day.lumpSums.overnight = { refund }
      }
    }
  }

  addRefundsForOwnCar(stages: Stage<_id, binary>[]) {
    for (const stage of stages) {
      if (stage.transport.type === 'ownCar') {
        if (stage.transport.distance && stage.transport.distanceRefundType) {
          const grossAmount = multiplyAmountAndRound(
            stage.transport.distance,
            this.travelSettings.distanceRefunds[stage.transport.distanceRefundType]
          )
          stage.cost = Object.assign(stage.cost, { currency: GermanTravelRules.currency })
          const position = stage.cost.positions.find((position) => position.kind === 'ownCar')
          if (position) {
            position.grossAmount = grossAmount
            position.vatRate = 0
          }
        }
      }
    }
  }

  private async getLumpSum(country: Country, date: Date, special?: string) {
    const visited = new Set<CountryCode>()
    while (!visited.has(country._id)) {
      visited.add(country._id)
      const table = country.lumpSums.DE
      if (!table.lumpSumsFrom) {
        for (const lumpSum of table.rates) {
          if (date < new Date(lumpSum.validFrom)) continue
          if (lumpSum.validUntil && date.valueOf() >= datetimeToDate(lumpSum.validUntil).valueOf() + 86_400_000) continue
          return lumpSum.specials?.find(({ city }) => city === special) ?? lumpSum
        }
        if (country._id === this.travelSettings.fallbackLumpSumCountry) break
      }
      country = await this.getCountryById(table.lumpSumsFrom || this.travelSettings.fallbackLumpSumCountry)
      special = undefined
    }
    throw new Error(`No valid lumpSum found for Country: ${country._id} for date: ${date}`)
  }
}
