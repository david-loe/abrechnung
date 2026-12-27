import assert from 'node:assert/strict'
import { browserFixture } from './fixture.mjs'

export async function testLumpSums(browser, origin) {
  const { context, state, close } = await browserFixture(browser)
  const project = { _id: '000000000000000000000031', identifier: 'A', baseCurrency: 'EUR', organisation: '000000000000000000000032' }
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
    baseCountry: 'DE',
    distanceRefunds: [
      { ...period, validUntil: '2026-03-05', car: 0.32, motorcycle: 0.2, halfCar: 0.16 },
      { ...period, validFrom: '2026-03-06', car: 0.41, motorcycle: 0.2, halfCar: 0.2 }
    ],
    toleranceStageDatesToApprovedTravelDates: 3,
    vehicleRegistrationWhenUsingOwnCar: 'none',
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
    organisation: project.organisation,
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
        purpose: 'professional',
        cateringRefund: { breakfast: true, lunch: true, dinner: true },
        overnightRefund: true,
        lumpSums: {
          overnight: { country: france, special: 'Paris', refund: { amount: 0 } },
          catering: [{ country: france, special: 'Paris', refund: { amount: 25 }, rate: 'catering8' }]
        }
      }
    ]
  }
  const otherProject = { ...project, _id: '000000000000000000000034', identifier: 'B', organisation: '000000000000000000000033' }
  state.user.projects.assigned = [project, otherProject]
  const accountingSettings = { vatRates: [{ rate: 0 }], vatAccountingEnabled: false }
  Object.assign(state.user.settings, { lastCurrencies: [], lastCountries: [] })
  const responses = {
    currency: [{ _id: 'EUR', name: { en: 'Euro' } }],
    country: [germany, france],
    specialLumpSums: { DE: { FR: ['Paris'] } },
    organisation: [
      {
        _id: otherProject.organisation,
        name: 'Other',
        accountingSettings,
        travelSettings: { ...travelSettings, factorCateringLumpSum: 0.5 }
      },
      { _id: project.organisation, name: 'Owner', accountingSettings, travelSettings }
    ],
    travel,
    'travel/examiner': [],
    'admin/travelSettings/form': {
      factorCateringLumpSum: { type: 'text', inputType: 'number', forceNumbers: true, attrs: { step: 'any' } },
      distanceRefunds: {
        type: 'list',
        object: {
          schema: {
            validFrom: { type: 'date', time: false, rules: ['required'] },
            validUntil: { type: 'date', time: false, rules: ['nullable'] },
            car: { type: 'text', inputType: 'number', forceNumbers: true, attrs: { step: 'any' } }
          }
        }
      }
    }
  }
  for (const [path, data] of Object.entries(responses)) {
    state.handlers[`GET ${path}`] = (route) => route.fulfill({ json: { data } })
  }

  state.handlers['POST admin/travelSettings'] = (route) =>
    route.fulfill({ json: { result: route.request().postDataJSON().travelSettings } })

  try {
    const page = await context.newPage()
    await page.goto(`${origin}/admin/travel-settings`)
    const organisation = page.locator('#travelSettingsOrganisation')
    const factor = page.locator('input[name="factorCateringLumpSum"]')
    assert.equal(await factor.inputValue(), '0.5')
    await organisation.selectOption({ label: 'Owner' })
    assert.equal(await factor.inputValue(), '1')
    await page.locator('input[name="car"]').last().fill('0.45')
    const save = page.waitForRequest((request) => request.method() === 'POST' && request.url().endsWith('/admin/travelSettings'))
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    const saved = (await save).postDataJSON()
    assert.equal(saved.organisation, project.organisation)
    assert.equal(saved.travelSettings.baseCountry, 'DE')
    assert.equal(saved.travelSettings.distanceRefunds[0].validUntil, '2026-03-05')
    assert.equal(saved.travelSettings.distanceRefunds[1].validUntil, null)
    assert.equal(saved.travelSettings.distanceRefunds[1].car, 0.45)
    await organisation.selectOption({ label: 'Other' })
    assert.equal(await factor.inputValue(), '0.5')

    await page.goto(`${origin}/travel/${travel._id}`)
    const dialog = page.getByRole('dialog')
    await page
      .locator('button[data-bs-toggle="dropdown"]')
      .filter({ has: page.locator('.bi-three-dots-vertical') })
      .click()
    await page.getByRole('button', { name: 'Edit Travel details' }).click()
    const mainOrganisation = dialog.locator('select').filter({ has: page.getByRole('option', { name: 'Owner' }) })
    assert.ok(await mainOrganisation.isDisabled())
    assert.equal(await mainOrganisation.inputValue(), project.organisation)
    await dialog.getByRole('button', { name: 'Cancel' }).click()

    await page.getByRole('button', { name: 'Edit Lump sums' }).click()
    await dialog.getByText('€25.00', { exact: true }).waitFor()
    await dialog.getByRole('checkbox').first().uncheck()
    await dialog.getByText('€17.00', { exact: true }).waitFor()
    await dialog.getByLabel('Last place of work').selectOption({ index: 1 })
    await dialog.getByText('€6.00', { exact: true }).waitFor()
    await dialog.getByRole('button', { name: 'Cancel' }).click()

    await page.locator('#travel-stage-0').click()
    await dialog.locator('#stageFormTransport').selectOption('ownCar')
    await dialog.locator('#stageFormDistance').fill('100')
    const amount = dialog.locator('input[id$="-amount"]')
    await page.waitForFunction((input) => input.valueAsNumber === 41, await amount.elementHandle())
    const costOrganisation = dialog.locator('select').filter({ has: page.getByRole('option', { name: 'Owner' }) })
    await costOrganisation.selectOption({ label: 'Other' })
    await dialog.locator('input[id$="-project"]').click()
    await page.getByRole('option', { name: 'B', exact: true }).click()
    assert.equal(await costOrganisation.inputValue(), otherProject.organisation)
    await dialog.locator('#startDateInput').fill('2026-03-05T07:00')
    await page.waitForFunction((input) => input.valueAsNumber === 32, await amount.elementHandle())
  } finally {
    await close()
  }
}
