import { travelExpenseItems } from 'abrechnung-common/types.js'
import test from 'ava'
import mongoose, { Types } from 'mongoose'
import { initializeSettlementSettings } from '../migrations.js'
import createAgent, { loginUser, shutdown } from './_agent.js'

const agent = await createAgent()
await loginUser(agent, 'admin')
const ledgerAccount = (await agent.get('/admin/ledgerAccount').expect(200)).body.data[0]._id

function organisation(includeBankBookings: boolean, withLedgerAccount: boolean, withBic = true) {
  return {
    name: `Bank account example ${new Types.ObjectId()}`,
    accountingSettings: {
      employeeLiabilitiesAccount: ledgerAccount,
      employeeClaimsAccount: ledgerAccount,
      currencyExchangeDifferencesAccount: ledgerAccount,
      accountMapping: Object.fromEntries(travelExpenseItems.map((item) => [item, ledgerAccount])),
      vatAccountingEnabled: false,
      vatRates: [{ rate: 0 }],
      includeBankBookings,
      payoutAccounts: [
        {
          name: 'Main',
          accountHolder: 'Planet Express',
          iban: 'de89 3704 0044 0532 0130 00',
          ...(withBic ? { bic: 'cobadeff' } : {}),
          ...(withLedgerAccount ? { ledgerAccount } : {})
        }
      ]
    }
  }
}

test.serial('given a payout account, HTTP save normalizes IBAN/BIC and accepts an omitted BIC', async (t) => {
  const response = await agent.post('/admin/organisation').send(organisation(false, false)).expect(200)
  const stored = await agent.get('/admin/organisation').query({ _id: response.body.result._id }).expect(200)
  t.is(stored.body.data.accountingSettings.payoutAccounts[0].iban, 'DE89370400440532013000')
  t.is(stored.body.data.accountingSettings.payoutAccounts[0].bic, 'COBADEFF')
  const without = await agent
    .post('/admin/organisation')
    .send(organisation(false, false, false))
    .expect(200)
  t.falsy(without.body.result.accountingSettings.payoutAccounts[0].bic)
})

test.serial('given bank bookings, HTTP save requires a ledger account for every payout account', async (t) => {
  const invalid = await agent.post('/admin/organisation').send(organisation(true, false))
  t.is(invalid.status, 422)
  t.regex(JSON.stringify(invalid.body), /missingBankLedgerAccount/)
  t.is((await agent.post('/admin/organisation').send(organisation(true, true))).status, 200)
})

test.serial('only the German rules and EUR are available and projects inherit them at creation', async (t) => {
  const org = (await agent.post('/admin/organisation').send(organisation(false, false)).expect(200)).body.result
  t.is(org.baseCountry, 'DE')
  t.is(org.baseCurrency, 'EUR')
  for (const change of [{ baseCountry: 'AT' }, { baseCurrency: 'GBP' }]) {
    const invalid = await agent.post('/admin/organisation').send({ _id: org._id, ...change })
    t.is(invalid.status, 422)
  }
  const stored = (await agent.get('/organisation').query({ _id: org._id }).expect(200)).body.data
  t.is(stored.baseCountry, 'DE')
  t.is(stored.baseCurrency, 'EUR')

  const project = (
    await agent.post('/admin/project').send({ organisation: org._id, identifier: new Types.ObjectId().toString() }).expect(200)
  ).body.result
  const loaded = (await agent.get('/project').query({ _id: project._id }).expect(200)).body.data
  t.is(loaded.baseCountry, 'DE')
  t.is(loaded.baseCurrency, 'EUR')
  const form = (await agent.get('/admin/organisation/form').expect(200)).body.data
  t.false('baseCountry' in form)
  t.false('baseCurrency' in form)
})

test.serial('initializing existing projects and German rates twice preserves references, local rates and balances', async (t) => {
  const db = mongoose.connection.useDb(`test-settlement-${new Types.ObjectId()}`)
  t.teardown(async () => {
    await db.dropDatabase()
    await mongoose.connection.removeDb(db.name)
  })
  const countries = db.collection<{ _id: string; lumpSums?: unknown; lumpSumsFrom?: string }>('countries')
  const rates = [
    { validFrom: new Date('2023-01-01'), catering8: 8, catering24: 16, overnight: 25, specials: [{ city: 'Paris', overnight: 75 }] }
  ]
  await countries.insertMany([
    { _id: 'FR', lumpSums: rates },
    { _id: 'AG', lumpSumsFrom: 'TT' }
  ])
  const organisation = new Types.ObjectId()
  const project = new Types.ObjectId()
  await db.collection('organisations').insertOne({ _id: organisation })
  await db.collection('projects').insertOne({ _id: project, organisation, balance: { amount: 12.34 } })

  await initializeSettlementSettings(db)
  await initializeSettlementSettings(db)
  t.deepEqual(await db.collection('organisations').findOne(), { _id: organisation, baseCountry: 'DE', baseCurrency: 'EUR' })
  t.deepEqual(await db.collection('projects').findOne(), {
    _id: project,
    organisation,
    balance: { amount: 12.34 },
    baseCountry: 'DE',
    baseCurrency: 'EUR'
  })
  t.deepEqual(await countries.findOne({ _id: 'FR' }), { _id: 'FR', lumpSums: { DE: { rates } } })
  t.deepEqual(await countries.findOne({ _id: 'AG' }), { _id: 'AG', lumpSums: { DE: { rates: [], lumpSumsFrom: 'TT' } } })
})

test.after.always(async () => {
  await shutdown()
})
