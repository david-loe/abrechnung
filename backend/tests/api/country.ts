import { Country } from 'abrechnung-common/types.js'
import test from 'ava'
import { importGermanLumpSums } from '../../integrations/lumpSums/sync.js'
import CountryModel from '../../models/country.js'
import createAgent, { loginUser, shutdown } from '../_agent.js'

const agent = await createAgent()
await loginUser(agent, 'user')

test('GET /country', async (t) => {
  const res = await agent.get('/country')
  t.is(res.status, 200, JSON.stringify(res.body))
})

test('GET /country exposes the German allowance table for each destination', async (t) => {
  t.plan(2)
  const res = await agent.get('/country').query({ additionalFields: ['lumpSums'] })
  t.is(res.status, 200, JSON.stringify(res.body))
  t.true((res.body.data as Country[]).every((country) => Array.isArray(country.lumpSums.DE.rates)))
})

test.serial('German rate imports append periods in date order and keep local changes and distinct city exceptions', async (t) => {
  const countryCode = 'XQ'
  await CountryModel.create({ _id: countryCode, name: { de: 'Test', en: 'Test', fr: 'Test', es: 'Test', ru: 'Test', kk: 'Test' } })
  t.teardown(async () => {
    await CountryModel.deleteOne({ _id: countryCode })
  })
  const amounts = { catering8: 10, catering24: 20, overnight: 30 }
  const data = [{ countryCode, ...amounts, specials: [{ city: 'City', ...amounts, overnight: 50 }] }]
  const periods = [
    { validFrom: '2026-01-01', validUntil: null, data },
    { validFrom: '2025-01-01', validUntil: '2025-12-31', data }
  ]
  await importGermanLumpSums(periods)
  const admin = await createAgent()
  await loginUser(admin, 'admin')
  const form = (await admin.get('/admin/country/form').expect(200)).body.data
  t.is(form.lumpSums.schema.DE.schema.rates.type, 'list')
  const imported = (await admin.get('/country').query({ _id: countryCode }).expect(200)).body.data as Country
  imported.lumpSums.DE.rates[0].overnight = 70
  await admin.post('/admin/country').send(imported).expect(200)
  await importGermanLumpSums(periods)
  const destination = (await agent.get('/country').query({ _id: countryCode }).expect(200)).body.data as Country
  const rates = destination.lumpSums.DE.rates
  t.deepEqual(
    rates.map(({ validFrom, overnight }) => [validFrom, overnight]),
    [
      ['2025-01-01T00:00:00.000Z', 70],
      ['2026-01-01T00:00:00.000Z', 30]
    ]
  )
  t.is(rates[0].specials?.[0].overnight, 50)
  const specials = (await agent.get('/specialLumpSums').expect(200)).body.data
  t.deepEqual(specials.DE[countryCode], ['City'])
})

test.serial.after.always('Drop DB Connection', async () => {
  await shutdown()
})
