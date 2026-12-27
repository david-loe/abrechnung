import { browserFixture } from './fixture.mjs'

export async function testLumpSums(browser, origin) {
  const { context, state, close } = await browserFixture(browser)
  const project = {
    _id: '000000000000000000000031',
    identifier: 'A',
    baseCountry: 'DE',
    baseCurrency: 'EUR',
    organisation: '000000000000000000000032'
  }
  const period = { validFrom: '2020-01-01', validUntil: null }
  const germany = {
    _id: 'DE',
    name: { en: 'Germany' },
    lumpSums: { DE: { rates: [{ ...period, catering8: 10, catering24: 20, overnight: 30 }] } }
  }
  const specials = [{ city: 'Paris', catering8: 25, catering24: 40, overnight: 70 }]
  const france = {
    _id: 'FR',
    name: { en: 'France' },
    lumpSums: { DE: { rates: [{ ...period, catering8: 12, catering24: 24, overnight: 40, specials }] } }
  }
  const paris = { country: france, place: 'Paris', special: 'Paris' }
  const travelSettings = {
    defaultLastPlaceOfWork: 'destinationPlace',
    fallbackLumpSumCountry: 'DE',
    factorCateringLumpSum: 1,
    factorCateringLumpSumExceptions: [],
    lumpSumCut: { breakfast: 0.2, lunch: 0.4, dinner: 0.4 },
    minProfessionalShare: 0.5
  }
  const date = '2026-03-06'
  const travel = {
    _id: '000000000000000000000030',
    reference: 12345,
    name: 'Paris trip',
    state: 10,
    owner: state.user,
    editor: state.user,
    project,
    addUp: [],
    advances: [],
    comments: [],
    expenses: [],
    startDate: date,
    endDate: date,
    destinationPlace: paris,
    lastPlaceOfWork: paris,
    progress: 100,
    professionalShare: 1,
    stages: [
      {
        _id: 's1',
        departure: date + 'T07:00:00Z',
        arrival: date + 'T19:00:00Z',
        startLocation: { place: 'Berlin', country: germany },
        endLocation: paris,
        transport: { type: 'otherTransport' },
        purpose: 'professional',
        cost: { currency: { _id: 'EUR' }, positions: [], receipts: [] }
      }
    ],
    days: [
      {
        _id: 'd1',
        date,
        country: france,
        special: 'Paris',
        purpose: 'professional',
        cateringRefund: { breakfast: true, lunch: true, dinner: true },
        overnightRefund: true,
        lumpSums: { overnight: { refund: { amount: 0 } }, catering: { refund: { amount: 25 }, type: 'catering8' } }
      }
    ]
  }
  state.user.projects.assigned = [project]
  Object.assign(state.user.settings, { lastCurrencies: [], lastCountries: [] })
  const responses = {
    country: [germany, france],
    specialLumpSums: { DE: { FR: ['Paris'] } },
    travelSettings,
    travel,
    'travel/examiner': []
  }
  for (const [path, data] of Object.entries(responses)) {
    state.handlers[`GET ${path}`] = (route) => route.fulfill({ json: { data } })
  }

  try {
    const page = await context.newPage()
    await page.goto(`${origin}/travel/${travel._id}`)
    await page.getByRole('button', { name: 'Edit Lump sums' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByText('€25.00', { exact: true }).waitFor()
    await dialog.getByRole('checkbox').first().uncheck()
    await dialog.getByText('€17.00', { exact: true }).waitFor()
    await dialog.getByLabel('Last place of work').selectOption({ index: 1 })
    await dialog.getByText('€6.00', { exact: true }).waitFor()
  } finally {
    await close()
  }
}
