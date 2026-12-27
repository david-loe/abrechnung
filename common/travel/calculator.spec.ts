import test from 'ava'
import { Country, CountryCode, DocumentFile, defaultSettlementSettings, euro, Stage, TravelSettings, TravelState } from '../types.js'
import { TravelCalculator } from './calculator.js'
import { GermanTravelRules } from './rules/de.js'
import travelSettings from './travelSettings.js'
import { combineTravelValidationResults, TravelValidator } from './validator.js'

function createSetup(overrides: Partial<TravelSettings> = {}) {
  const project = { _id: 'p1', name: 'P', identifier: '1', ...defaultSettlementSettings, organisation: 'o1', balance: { amount: 0 } }
  const category = {
    _id: 'c1',
    name: 'Travel',
    ledgerAccount: { _id: 'l1', identifier: '1', name: 'Travel' },
    style: { color: '#fff' as const, text: 'black' as const },
    isDefault: true,
    for: 'Travel' as const
  }
  const ownCarCost = (date: Date) => ({
    positions: [{ _id: `p-${date.toISOString()}`, kind: 'ownCar' as const, grossAmount: 0, vatRate: 0, project, category }],
    currency: euro,
    date,
    receipts: []
  })
  const countryDE: Country = {
    _id: 'DE',
    name: { de: 'Deutschland', en: '', fr: '', es: '', ru: '', kk: '' },
    lumpSums: {
      DE: {
        rates: [
          { validFrom: new Date('2020-01-01'), validUntil: null, catering8: 10, catering24: 20, overnight: 30 },
          { validFrom: new Date('2019-01-01'), validUntil: new Date('2019-12-31'), catering8: 99, catering24: 99, overnight: 99 }
        ]
      }
    }
  }

  const countryFR: Country = {
    _id: 'FR',
    name: { de: 'Frankreich', en: '', fr: '', es: '', ru: '', kk: '' },
    lumpSums: {
      DE: {
        rates: [
          { validFrom: new Date('2020-01-01'), validUntil: new Date('2999-12-31'), catering8: 12, catering24: 24, overnight: 40 },
          { validFrom: new Date('3000-01-01'), validUntil: null, catering8: 99, catering24: 99, overnight: 99 }
        ]
      }
    }
  }

  const countries: Record<CountryCode, Country> = { DE: countryDE, FR: countryFR }
  const getCountryById = async (id: CountryCode) => countries[id]

  const settings = { ...travelSettings, ...overrides }
  const tc = new TravelCalculator(getCountryById, settings)
  const validator = new TravelValidator(settings)

  const stages: Stage<string>[] = [
    {
      departure: new Date('2023-01-01T08:00:00Z'),
      arrival: new Date('2023-01-01T18:00:00Z'),
      startLocation: { place: 'Berlin', country: countryDE },
      endLocation: { place: 'Paris', country: countryFR },
      transport: { type: 'ownCar' as const, distance: 100, distanceRefundType: 'car' as const },
      cost: ownCarCost(new Date('2023-01-01')),
      purpose: 'professional' as const,
      _id: 's1'
    },
    {
      departure: new Date('2023-01-02T08:00:00Z'),
      arrival: new Date('2023-01-02T18:00:00Z'),
      startLocation: { place: 'Paris', country: countryFR },
      endLocation: { place: 'Berlin', country: countryDE },
      transport: { type: 'ownCar' as const, distance: 200, distanceRefundType: 'car' as const },
      cost: ownCarCost(new Date('2023-01-02')),
      purpose: 'professional' as const,
      _id: 's2'
    }
  ]

  const days = [
    {
      date: new Date('2023-01-01'),
      cateringRefund: { breakfast: true, lunch: true, dinner: false },
      overnightRefund: true,
      purpose: 'professional' as const,
      _id: 'd1'
    },
    {
      date: new Date('2023-01-02'),
      cateringRefund: { breakfast: true, lunch: true, dinner: true },
      overnightRefund: false,
      purpose: 'private' as const,
      _id: 'd2'
    }
  ]

  const travel = {
    startDate: new Date('2023-01-01'),
    endDate: new Date('2023-01-02'),
    destinationPlace: { place: 'Paris', country: countryFR },
    stages,
    expenses: [],
    days,
    progress: 0,
    professionalShare: null,
    lastPlaceOfWork: null,
    name: 'Trip',
    owner: { _id: 'u1', name: { familyName: '1', givenName: 'User' }, email: 'user1@email.com' },
    editor: { _id: 'u1', name: { familyName: '1', givenName: 'User' }, email: 'user1@email.com' },
    project,
    comments: [],
    state: TravelState.APPROVED,
    log: {},
    createdAt: new Date(),
    updatedAt: new Date(),
    addUp: [],
    advances: [],
    bookings: [],
    reason: 'Reason',
    history: [],
    historic: false,
    _id: 't1',
    reference: 1
  }

  return { tc, rules: new GermanTravelRules(getCountryById, settings), validator, stages, days, travel }
}

test('getProgress returns 100 when stages cover approved period', (t) => {
  const { tc, travel } = createSetup()
  const progress = tc.getProgress(travel)
  t.is(progress, 100)
})

test('getBorderCrossings detects all crossings', (t) => {
  const { rules, stages } = createSetup()
  const b = rules.getBorderCrossings(stages)
  t.deepEqual(
    b.map((x) => x.country._id),
    ['DE', 'FR', 'DE']
  )
})

test('getDays creates entries for each day and keeps flags', (t) => {
  const { rules, stages, days } = createSetup()
  const res = rules.getDays(stages, days)
  t.is(res.length, 2)
  t.false(res[1].overnightRefund)
  t.is(res[1].purpose, 'private')
})

test('calculateDays assigns countries per day', async (t) => {
  const { tc, travel } = createSetup()
  const res = await tc.calculateDays(travel)
  t.deepEqual(
    res.map((d) => d.lumpSums.overnight.country._id),
    ['FR', 'FR']
  )
})

test('calc computes refunds and costs', async (t) => {
  const { tc, travel } = createSetup()
  const { result, conflicts } = await tc.calc(travel)
  t.is(conflicts.length, 0)
  t.is(result?.stages[0].cost.positions[0].grossAmount, 30)
  t.is(result?.stages[1].cost.positions[0].grossAmount, 60)
  t.is(result?.days[0].lumpSums.catering[0].refund.amount, 2.4)
  t.deepEqual(result?.days[1].lumpSums.catering, [])
  t.is(result?.days[0].lumpSums.overnight.refund.amount, 40)
  t.is(result?.progress, 100)
})

test('calc rounds overnight refunds with decimal multiplication', async (t) => {
  const { tc, travel } = createSetup({ factorOvernightLumpSum: 0.5 })
  travel.destinationPlace.country.lumpSums.DE.rates[0].overnight = 2.01

  const { result, conflicts } = await tc.calc(travel)

  t.is(conflicts.length, 0)
  t.is(result?.days[0].lumpSums.overnight.refund.amount, 1.01)
})

test('calc rounds catering refunds after decimal subtraction before factor application', async (t) => {
  const { tc, travel } = createSetup({ factorCateringLumpSum: 0.5 })
  travel.days[0].cateringRefund = { breakfast: false, lunch: true, dinner: true }
  travel.destinationPlace.country.lumpSums.DE.rates[0].catering8 = 2.01
  travel.destinationPlace.country.lumpSums.DE.rates[0].catering24 = 5

  const { result, conflicts } = await tc.calc(travel)

  t.is(conflicts.length, 0)
  t.is(result?.days[0].lumpSums.catering[0].refund.amount, 0.51)
})

test('calc reports conflicts for overlapping stages', async (t) => {
  const { tc, stages, travel } = createSetup()
  const badStages: Stage<string>[] = [
    stages[0],
    { ...stages[0], _id: 's3', departure: new Date('2023-01-01T10:00:00Z'), arrival: new Date('2023-01-01T19:00:00Z') }
  ]
  const badTravel = { ...travel, stages: badStages }
  const { result, conflicts } = await tc.calc(badTravel)
  t.true(conflicts.length > 0)
  t.truthy(result)
  t.true((result?.progress ?? 0) > 0)
  t.deepEqual(result?.days[0].lumpSums.catering, [])
  t.is(result?.days[0].lumpSums.overnight.refund.amount, 0)
})

test('validator returns warnings independently from validation errors', (t) => {
  const { validator, travel } = createSetup()
  const results = validator.getValidationResults({ ...travel, endDate: new Date('2022-12-20') })
  t.true(results.some((result) => result.code === 'stageOutOfBounds' && result.severity === 'warning'))
})

test('validator requires receipts for non-own-car travel stages with a cost amount', (t) => {
  const { validator, stages, travel } = createSetup()
  const results = validator.getValidationResults({
    ...travel,
    stages: [
      {
        ...stages[0],
        transport: { type: 'airplane' },
        cost: { ...stages[0].cost, positions: [{ ...stages[0].cost.positions[0], kind: 'manual', grossAmount: 10 }], receipts: [] }
      },
      stages[1]
    ]
  })

  t.true(
    results.some(
      (result) =>
        result.code === 'requiredForReview' &&
        result.path === 'stages.0.cost.receipts' &&
        result.reference?.collection === 'stages' &&
        result.reference.index[0] === 0
    )
  )
})

test('validator requires own car proof when vehicle registration is required and missing', (t) => {
  const { validator, stages, travel } = createSetup()
  validator.updateSettings({ ...travelSettings, vehicleRegistrationWhenUsingOwnCar: 'required' })

  const results = validator.getValidationResults({
    ...travel,
    stages: [
      { ...stages[0], cost: { ...stages[0].cost, positions: [{ ...stages[0].cost.positions[0], grossAmount: 10 }], receipts: [] } },
      stages[1]
    ]
  })

  t.true(results.some((result) => result.code === 'requiredForReview' && result.path === 'stages.0.cost.receipts'))
})

test('validator accepts vehicle registration context for own car when required', (t) => {
  const { validator, stages, travel } = createSetup()
  validator.updateSettings({ ...travelSettings, vehicleRegistrationWhenUsingOwnCar: 'required' })
  const vehicleRegistration: DocumentFile<string>[] = [
    { _id: 'vr1', owner: 'u1', name: 'registration.pdf', type: 'application/pdf', data: new Blob([]) }
  ]

  const results = validator.getValidationResults(
    {
      ...travel,
      stages: [
        { ...stages[0], cost: { ...stages[0].cost, positions: [{ ...stages[0].cost.positions[0], grossAmount: 10 }], receipts: [] } },
        stages[1]
      ]
    },
    { vehicleRegistration }
  )

  t.false(results.some((result) => result.code === 'requiredForReview' && result.path === 'stages.0.cost.receipts'))
})

test('validator does not require own car receipts when vehicle registration is optional', (t) => {
  const { validator, stages, travel } = createSetup()
  validator.updateSettings({ ...travelSettings, vehicleRegistrationWhenUsingOwnCar: 'optional' })

  const results = validator.getValidationResults({
    ...travel,
    stages: [
      { ...stages[0], cost: { ...stages[0].cost, positions: [{ ...stages[0].cost.positions[0], grossAmount: 10 }], receipts: [] } },
      stages[1]
    ]
  })

  t.false(results.some((result) => result.code === 'requiredForReview' && result.path === 'stages.0.cost.receipts'))
})

test('validator does not require own car receipts when vehicle registration is disabled', (t) => {
  const { validator, stages, travel } = createSetup()
  validator.updateSettings({ ...travelSettings, vehicleRegistrationWhenUsingOwnCar: 'none' })

  const results = validator.getValidationResults({
    ...travel,
    stages: [
      { ...stages[0], cost: { ...stages[0].cost, positions: [{ ...stages[0].cost.positions[0], grossAmount: 10 }], receipts: [] } },
      stages[1]
    ]
  })

  t.false(results.some((result) => result.code === 'requiredForReview' && result.path === 'stages.0.cost.receipts'))
})

test('combineTravelValidationResults combines overlapping stage paths into one conflict', (t) => {
  const { validator, stages, travel } = createSetup()
  const results = validator.getValidationResults({
    ...travel,
    stages: [stages[0], { ...stages[0], _id: 's3', departure: new Date('2023-01-01T10:00:00Z'), arrival: new Date('2023-01-01T19:00:00Z') }]
  })

  const combined = combineTravelValidationResults(results)
  const overlapConflicts = combined.filter((conflict) => conflict.code === 'stagesOverlapping')

  t.is(overlapConflicts.length, 1)
  t.deepEqual(overlapConflicts[0].reference?.index, [0, 1])
})

test('combineTravelValidationResults keeps distinct overlap pairs when one stage overlaps multiple others', (t) => {
  const { validator, stages, travel } = createSetup()
  const results = validator.getValidationResults({
    ...travel,
    stages: [
      { ...stages[0], arrival: new Date('2023-01-01T20:00:00Z') },
      { ...stages[0], _id: 's3', departure: new Date('2023-01-01T09:00:00Z'), arrival: new Date('2023-01-01T11:00:00Z') },
      { ...stages[0], _id: 's4', departure: new Date('2023-01-01T12:00:00Z'), arrival: new Date('2023-01-01T14:00:00Z') }
    ]
  })

  const combined = combineTravelValidationResults(results)
  const overlapConflicts = combined.filter((conflict) => conflict.code === 'stagesOverlapping')

  t.is(overlapConflicts.length, 2)
  t.deepEqual(
    overlapConflicts.map((conflict) => conflict.reference?.index),
    [
      [0, 1],
      [0, 2]
    ]
  )
})

test('combineTravelValidationResults does not collapse multi-overlap markers into same-stage conflicts', (t) => {
  const { validator, stages, travel } = createSetup()
  const results = validator.getValidationResults({
    ...travel,
    stages: [
      { ...stages[0], arrival: new Date('2023-01-01T18:00:00Z') },
      { ...stages[0], _id: 's3', departure: new Date('2023-01-01T09:00:00Z'), arrival: new Date('2023-01-01T17:00:00Z') },
      { ...stages[0], _id: 's4', departure: new Date('2023-01-01T10:00:00Z'), arrival: new Date('2023-01-01T16:00:00Z') }
    ]
  })

  const combined = combineTravelValidationResults(results)
  const overlapConflicts = combined.filter((conflict) => conflict.code === 'stagesOverlapping')

  t.is(overlapConflicts.length, 3)
  t.true(overlapConflicts.every((conflict) => (conflict.reference?.index.length || 0) === 2))
  t.deepEqual(
    overlapConflicts.map((conflict) => conflict.reference?.index),
    [
      [0, 1],
      [0, 2],
      [1, 2]
    ]
  )
})

test('combineTravelValidationResults combines country-change paths into one conflict', (t) => {
  const { validator, stages, travel } = createSetup()
  const results = validator.getValidationResults({
    ...travel,
    stages: [stages[0], { ...stages[1], startLocation: { place: 'Berlin', country: stages[0].startLocation.country } }]
  })

  const combined = combineTravelValidationResults(results)
  const countryChangeConflicts = combined.filter((result) => result.code === 'countryChangeBetweenStages')

  t.is(countryChangeConflicts.length, 1)
  t.deepEqual(countryChangeConflicts[0].reference?.index, [0, 1])
})

test('German rules use the destination city rate through its last day in both preview and settlement', async (t) => {
  const { tc, travel } = createSetup()
  const country = travel.destinationPlace.country
  const rate = country.lumpSums.DE.rates[0]
  rate.validUntil = '2023-01-01'
  rate.specials = [{ city: 'Paris', catering8: 25, catering24: 40, overnight: 75 }]
  travel.stages[0].endLocation.special = 'Paris'
  travel.stages[1].startLocation.special = 'Paris'
  const trip = { ...travel, lastPlaceOfWork: { country, special: 'Paris' } }
  const preview = await tc.calculateDays(trip)
  const { result, conflicts } = await tc.calc(trip)
  t.deepEqual(conflicts, [])
  t.is(preview[0].lumpSums.catering[0].refund.amount, 9)
  t.is(preview[0].lumpSums.overnight.refund.amount, 75)
  t.deepEqual(result.days, preview)
})

test('German destination references stay in the German table and reject cycles', async (t) => {
  const { tc, travel } = createSetup()
  travel.destinationPlace.country.lumpSums.DE.lumpSumsFrom = 'DE'
  const days = await tc.calculateDays(travel)
  t.is(days[0].lumpSums.overnight.country._id, 'FR')
  t.is(days[0].lumpSums.catering[0].refund.amount, 2)
  t.is(days[0].lumpSums.overnight.refund.amount, 30)
  travel.destinationPlace.country.lumpSums.DE.lumpSumsFrom = 'FR'
  await t.throwsAsync(tc.calculateDays(travel), { message: /No valid lumpSum/ })
})

test('own-car costs use the departure day, including the last day of the previous rate', async (t) => {
  const { tc, travel } = createSetup({
    distanceRefunds: [
      { validFrom: '2023-01-02', validUntil: null, car: 0.41, motorcycle: 0.26, halfCar: 0.205 },
      { validFrom: '2022-01-01', validUntil: '2023-01-01', car: 0.33, motorcycle: 0.22, halfCar: 0.165 }
    ]
  })
  travel.stages[0].departure = '2023-01-01T23:59:59Z'
  travel.stages[0].arrival = '2023-01-02T00:15:00Z'
  travel.stages[0].cost.date = '2023-01-02'
  const { result, conflicts } = await tc.calc(travel)
  t.deepEqual(conflicts, [])
  t.deepEqual(
    result.stages.map((stage) => stage.cost.positions[0].grossAmount),
    [33, 82]
  )
})

test('an uncovered departure day is a calculation error, while a configured zero rate is valid', async (t) => {
  const { tc, travel } = createSetup({
    distanceRefunds: [{ validFrom: '2023-01-02', validUntil: null, car: 0, motorcycle: 0, halfCar: 0 }]
  })
  travel.stages[1].cost.positions[0].grossAmount = 100
  const { result, conflicts } = await tc.calc(travel)
  t.like(conflicts, [{ code: 'missingDistanceRate', severity: 'error', path: 'stages.0.departure' }])
  t.is(result.stages[1].cost.positions[0].grossAmount, 0)
})
