import { exchangeRateProviderNames } from 'abrechnung-common/types.js'
import test from 'ava'
import createAgent, { loginUser, shutdown } from '../_agent.js'
import { seedExchangeRates } from '../_exchangeRates.js'

const agent = await createAgent()
await loginUser(agent, 'user')

test('GET /currency', async (t) => {
  const res = await agent.get('/currency')
  t.is(res.status, 200, JSON.stringify(res.body))
  t.true(res.body.data.some(({ _id }: { _id: string }) => _id === 'EUR'))
})

test('GET /currency/exchangeRate returns the invoice-date rate toward EUR', async (t) => {
  const date = '2024-02-15'
  await seedExchangeRates(exchangeRateProviderNames.map((provider) => ({ provider, currency: 'USD', date: new Date(date), rate: 1.25 })))
  const result = await agent.get('/currency/exchangeRate').query({ currency: 'USD', date, baseCurrency: 'EUR' }).expect(200)
  t.is(result.body.data, 0.8)
})

test('GET /currency/exchangeRate returns null for an unavailable rate', async (t) => {
  const result = await agent.get('/currency/exchangeRate').query({ currency: 'USD', date: '1990-01-01' }).expect(200)
  t.is(result.body.data, null)
})

test('GET /currency/exchangeRate validates the currency and date', async (t) => {
  for (const query of [
    { currency: 'not-a-code', date: '2024-02-15' },
    { currency: 'USD', date: 'invalid' },
    { currency: 'USD', date: '2024-02-15', baseCurrency: 'GBP' }
  ]) {
    const result = await agent.get('/currency/exchangeRate').query(query)
    t.is(result.status, 422)
  }
})

test('GET /currency/exchangeRate requires authentication', async (t) => {
  const guest = await createAgent()
  t.is((await guest.get('/currency/exchangeRate').query({ currency: 'USD', date: '2024-02-15' })).status, 401)
})

test.serial.after.always('Drop DB Connection', async () => {
  await shutdown()
})
