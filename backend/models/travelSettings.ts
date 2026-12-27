import { validDistancePeriods } from 'abrechnung-common/travel/lumpSums.js'
import {
  baseCountries,
  DistanceRefundType,
  defaultLastPlaceOfWorkSettings,
  distanceRefundTypes,
  Meal,
  meals,
  TravelSettings
} from 'abrechnung-common/types.js'
import { Schema } from 'mongoose'

export const travelSettingsSchema = () => {
  const distanceRefunds = {} as { [key in DistanceRefundType]: { type: NumberConstructor; min: 0; required: true; label: string } }
  for (const refund of distanceRefundTypes) {
    distanceRefunds[refund] = { type: Number, min: 0, required: true, label: `distanceRefundTypes.${refund}` }
  }

  const lumpSumCut = {} as { [key in Meal]: { type: NumberConstructor; required: true } }
  for (const meal of meals) {
    lumpSumCut[meal] = { type: Number, required: true }
  }

  return new Schema<TravelSettings>(
    {
      baseCountry: { type: String, enum: baseCountries, required: true, hide: baseCountries.length === 1 },
      allowTravelApplicationForThePast: { type: Boolean, required: true },
      allowSpouseRefund: { type: Boolean, required: true },
      maxTravelDayCount: { type: Number, min: 0, required: true },
      toleranceStageDatesToApprovedTravelDates: { type: Number, min: 0, required: true },
      minHoursOfTravel: { type: Number, min: 0, required: true },
      minProfessionalShare: { type: Number, min: 0, max: 1, required: true },
      distanceRefunds: {
        type: [
          { _id: false, type: { validFrom: { type: Date, required: true }, validUntil: { type: Date, default: null }, ...distanceRefunds } }
        ],
        required: true,
        validate: { validator: validDistancePeriods, message: 'invalidDistancePeriods' }
      },
      vehicleRegistrationWhenUsingOwnCar: { type: String, enum: ['required', 'optional', 'none'], required: true },
      defaultLastPlaceOfWork: { type: String, enum: defaultLastPlaceOfWorkSettings, required: true },
      lumpSumCut: { type: lumpSumCut, required: true },
      factorCateringLumpSum: { type: Number, min: 0, max: 1, required: true },
      factorCateringLumpSumExceptions: { type: [{ type: String, ref: 'Country' }], required: true },
      factorOvernightLumpSum: { type: Number, min: 0, max: 1, required: true },
      factorOvernightLumpSumExceptions: { type: [{ type: String, ref: 'Country' }], required: true },
      fallbackLumpSumCountry: { type: String, ref: 'Country', required: true },
      secondNightOnAirplaneLumpSumCountry: { type: String, ref: 'Country', required: true },
      secondNightOnShipOrFerryLumpSumCountry: { type: String, ref: 'Country', required: true }
    },
    { _id: false }
  )
}
