import travelSettings from 'abrechnung-common/travel/travelSettings.js'
import { Category, DistanceRefunds, Organisation, travelExpenseItems } from 'abrechnung-common/types.js'
import test from 'ava'
import mongoose, { Types } from 'mongoose'
import { objectToFormFields } from '../helper.js'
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

test.serial('organisations have German travel settings and projects inherit only their EUR base currency', async (t) => {
  const org = (await agent.post('/admin/organisation').send(organisation(false, false)).expect(200)).body.result
  t.is(org.travelSettings.baseCountry, 'DE')
  t.is(org.baseCurrency, 'EUR')
  for (const change of [{ travelSettings: { ...org.travelSettings, baseCountry: 'AT' } }, { baseCurrency: 'GBP' }]) {
    const invalid = await agent.post('/admin/organisation').send({ _id: org._id, ...change })
    t.is(invalid.status, 422)
  }
  const stored = (await agent.get('/organisation').query({ _id: org._id }).expect(200)).body.data
  t.is(stored.travelSettings.baseCountry, 'DE')
  t.is(stored.baseCurrency, 'EUR')

  const project = (
    await agent.post('/admin/project').send({ organisation: org._id, identifier: new Types.ObjectId().toString() }).expect(200)
  ).body.result
  const loaded = (await agent.get('/project').query({ _id: project._id }).expect(200)).body.data
  t.false('baseCountry' in loaded)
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
  await db
    .collection('travelsettings')
    .insertOne({ maxTravelDayCount: 48, distanceRefunds: { car: 0.41, halfCar: 0.22, motorcycle: 0.11 } })
  await db.collection('organisations').insertOne({ _id: organisation, baseCountry: 'DE' })
  await db.collection('projects').insertOne({ _id: project, organisation, balance: { amount: 12.34 } })

  const day = {
    date: new Date('2025-01-03'),
    country: 'FR',
    special: 'Paris',
    purpose: 'professional',
    lumpSums: { overnight: { refund: { amount: 52 } }, catering: { type: 'catering8', refund: { amount: 21.75 } } }
  }
  const names = ['travels', 'expensereports', 'advances', 'healthcarecosts']
  for (const name of names) {
    const snapshot = new Types.ObjectId()
    const fields = name === 'travels' ? { days: [day] } : {}
    await db.collection(name).insertMany([
      { project, historic: false, history: [snapshot], ...fields },
      { _id: snapshot, project: new Types.ObjectId(), historic: true, ...fields }
    ])
  }
  await initializeSettlementSettings(db)
  await initializeSettlementSettings(db)
  for (const name of names) {
    t.is(await db.collection(name).countDocuments({ organisation }), 2)
  }
  const days = (await db.collection('travels').findOne({ historic: true }))?.days
  t.deepEqual(days, [
    {
      date: day.date,
      purpose: 'professional',
      lumpSums: {
        overnight: { country: 'FR', special: 'Paris', refund: { amount: 52 } },
        catering: [{ country: 'FR', special: 'Paris', rate: 'catering8', refund: { amount: 21.75 } }]
      }
    }
  ])
  t.deepEqual(await db.collection('organisations').findOne(), {
    _id: organisation,
    baseCurrency: 'EUR',
    travelSettings: {
      ...travelSettings,
      maxTravelDayCount: 48,
      distanceRefunds: [{ validFrom: new Date('1900-01-01'), validUntil: null, car: 0.41, halfCar: 0.22, motorcycle: 0.11 }]
    }
  })
  t.deepEqual(await db.collection('projects').findOne(), { _id: project, organisation, balance: { amount: 12.34 }, baseCurrency: 'EUR' })
  t.deepEqual(await countries.findOne({ _id: 'FR' }), { _id: 'FR', lumpSums: { DE: { rates } } })
  t.deepEqual(await countries.findOne({ _id: 'AG' }), { _id: 'AG', lumpSums: { DE: { rates: [], lumpSumsFrom: 'TT' } } })
})

async function createOrganisation() {
  const { body } = await agent.post('/admin/organisation').send(organisation(false, false)).expect(200)
  return body.result as Organisation<string>
}

async function createProject(organisation: string, identifier = new Types.ObjectId().toString()) {
  const { body } = await agent.post('/admin/project').send({ organisation, identifier }).expect(200)
  return body.result._id as string
}

test.serial('travel settings and non-overlapping rate periods are saved separately for each organisation', async (t) => {
  const first = await createOrganisation()
  const second = await createOrganisation()
  const form = (await agent.get('/admin/travelSettings/form').expect(200)).body.data
  t.is(form.distanceRefunds.type, 'list')
  t.is(form.distanceRefunds.object.schema.validFrom.type, 'date')
  const old = { car: 0.32, motorcycle: 0.2, halfCar: 0.16, validFrom: '2022-01-01', validUntil: '2024-05-13' }
  const current = { ...old, car: 0.41, validFrom: '2024-05-14', validUntil: null }
  const save = (distanceRefunds: DistanceRefunds[]) =>
    agent
      .post('/admin/travelSettings')
      .send({ organisation: first._id, travelSettings: { ...first.travelSettings, maxTravelDayCount: 17, distanceRefunds } })
  const saved = (await save([current, old]).expect(200)).body.result
  t.is(saved.distanceRefunds.length, 2)
  t.is(saved.distanceRefunds[0].validUntil, null)
  for (const invalid of [
    [],
    [current, current],
    [old, { ...current, validFrom: old.validUntil }],
    [{ ...old, validUntil: '2021-12-31' }]
  ]) {
    await save(invalid).expect(422)
  }
  const read = async (_id: string) => (await agent.get('/organisation').query({ _id }).expect(200)).body.data.travelSettings
  t.deepEqual(await read(first._id), saved)
  t.deepEqual(await read(second._id), second.travelSettings)
})

test.serial('all report types keep the organisation of their original main project', async (t) => {
  await loginUser(agent, 'admin')
  const first = await createOrganisation()
  const other = await createOrganisation()
  const project = await createProject(first._id)
  const sameOrg = await createProject(first._id)
  const outside = await createProject(other._id)
  await loginUser(agent, 'user')
  const insurance = (await agent.get('/healthInsurance').expect(200)).body.data[0]._id
  const types = [
    { path: 'advance/appliedFor', data: { reason: 'Conference', budget: { amount: 50, currency: 'EUR' } } },
    {
      path: 'travel/appliedFor',
      data: { reason: 'Conference', destinationPlace: { place: 'Berlin', country: 'DE' }, startDate: '2024-05-14', endDate: '2024-05-14' }
    },
    { path: 'healthCareCost/inWork', data: { patientName: 'Example', insurance } },
    { path: 'expenseReport/inWork', data: {} }
  ]
  for (const { path, data } of types) {
    const body = { name: path, project, organisation: other._id, ...data }
    const created = (await agent.post(`/${path}`).send(body).expect(200)).body.result
    t.is(created.organisation, first._id, path)
    const _id = created._id
    const edited = (
      await agent
        .post(`/${path}`)
        .send({ ...body, _id, project: sameOrg })
        .expect(200)
    ).body.result
    t.is(edited.organisation, first._id, path)
    t.is(edited.project._id, sameOrg, path)
    await agent
      .post(`/${path}`)
      .send({ ...body, _id, project: outside })
      .expect(422)
    const stored = (
      await agent
        .get(`/${path.split('/')[0]}`)
        .query({ _id })
        .expect(200)
    ).body.data
    t.is(stored.organisation, first._id, path)
    t.is(stored.project._id, sameOrg, path)
    if (path === 'expenseReport/inWork') {
      await loginUser(agent, 'admin')
      await agent
        .post('/admin/tools/report')
        .send({ ref: created.reference, type: 'ExpenseReport', data: { project: outside } })
        .expect(422)
      await agent.post('/admin/project').send({ _id: sameOrg, organisation: other._id }).expect(422)
      const reloaded = (await agent.get('/admin/tools/report/ref').query({ ref: created.reference, type: 'ExpenseReport' }).expect(200))
        .body.data
      t.is(reloaded.project._id, sameOrg)
      t.is(reloaded.organisation, first._id)
    }
  }
})

test.serial('own-car costs use the report organisation and can be allocated to another organisation', async (t) => {
  await loginUser(agent, 'admin')
  const first = await createOrganisation()
  const other = await createOrganisation()
  const project = await createProject(first._id)
  const costProject = await createProject(other._id)
  const distanceRefunds = [{ ...first.travelSettings.distanceRefunds[0], validFrom: '2024-05-14', car: 0.41 }]
  await agent
    .post('/admin/travelSettings')
    .send({ organisation: first._id, travelSettings: { ...first.travelSettings, distanceRefunds } })
    .expect(200)
  await loginUser(agent, 'user')
  const advance = (
    await agent
      .post('/advance/appliedFor')
      .send({ name: 'Fuel', reason: 'Conference', project: costProject, budget: { amount: 20, currency: 'EUR' } })
      .expect(200)
  ).body.result
  await loginUser(agent, 'advance')
  await agent.post('/approve/advance/approved').send({ _id: advance._id }).expect(200)
  await loginUser(agent, 'user')
  const { body } = await agent
    .post('/travel/appliedFor')
    .send({
      advances: [advance._id],
      name: 'Conference',
      reason: 'Presentation',
      project,
      destinationPlace: { place: 'Berlin', country: 'DE' },
      startDate: '2024-05-13',
      endDate: '2024-05-14'
    })
    .expect(200)
  const parentId = body.result._id
  await loginUser(agent, 'travel')
  await agent.post('/approve/travel/approved').send({ _id: parentId }).expect(200)
  await loginUser(agent, 'user')
  const categories: Category<string>[] = (await agent.get('/category').expect(200)).body.data
  const category = categories.find((entry) => entry.for === 'Travel' || entry.for === 'both')
  const saveStage = (date: string) => {
    const stage = {
      departure: `${date}T08:00:00Z`,
      arrival: `${date}T18:00:00Z`,
      startLocation: { place: 'Hamburg', country: 'DE' },
      endLocation: { place: 'Berlin', country: 'DE' },
      transport: { type: 'ownCar', distance: 100, distanceRefundType: 'car' },
      purpose: 'professional',
      cost: {
        currency: 'EUR',
        positions: [{ kind: 'ownCar', grossAmount: 123, vatRate: 0, project: costProject, category: category?._id }]
      }
    }
    const request = agent.post('/travel/stage').query({ parentId })
    for (const entry of objectToFormFields(stage)) request.field(entry.field, entry.val)
    return request
  }
  const rejected = await saveStage('2024-05-13').expect(422)
  t.regex(JSON.stringify(rejected.body), /missingDistanceRate/)
  const result = (await saveStage('2024-05-14').expect(200)).body.result
  t.is(result.organisation, first._id)
  t.is(result.advances[0]._id, advance._id)
  t.is(result.stages.length, 1)
  t.is(result.stages[0].cost.positions[0].project._id, costProject)
  t.is(result.stages[0].cost.positions[0].grossAmount, 41)
  t.is(result.days[0].lumpSums.catering[0].country._id, 'DE')
  t.is(result.days[0].lumpSums.catering[0].rate, 'catering8')
  const stored = (await agent.get('/travel').query({ _id: parentId }).expect(200)).body.data
  const allocated = stored.addUp.find((item: { project: { _id: string } }) => item.project._id === costProject)
  t.is(allocated.total.amount, 41)
  t.is(allocated.advance.amount, 20)
  t.is(allocated.balance.amount, 21)
})

test.serial('a bulk travel import validates each row against its own organisation before saving any row', async (t) => {
  await loginUser(agent, 'admin')
  const first = await createOrganisation()
  const second = await createOrganisation()
  await agent
    .post('/admin/travelSettings')
    .send({ organisation: first._id, travelSettings: { ...first.travelSettings, maxTravelDayCount: 1 } })
    .expect(200)
  const short = new Types.ObjectId().toString()
  const long = new Types.ObjectId().toString()
  await createProject(first._id, short)
  await createProject(second._id, long)
  await loginUser(agent, 'user')
  const owner = (await agent.get('/user').expect(200)).body.data.email
  const row = {
    owner,
    reason: 'Conference',
    destinationPlace: { place: 'Berlin', country: 'DE' },
    startDate: '2024-05-14',
    endDate: '2024-05-18',
    advances: []
  }
  const rows = [
    { ...row, name: 'Multi-organisation import A', project: long },
    { ...row, name: 'Multi-organisation import B', project: short }
  ]
  await loginUser(agent, 'travel')
  const invalid = await agent.post('/approve/travel/bulk').send(rows).expect(422)
  t.regex(invalid.body.message, /CSV row 4.*maximum duration/)
  const names = rows.map(({ name }) => name)
  t.is(await mongoose.connection.collection('travels').countDocuments({ name: { $in: names } }), 0)
  rows[1].endDate = '2024-05-15'
  const saved = (await agent.post('/approve/travel/bulk').send(rows).expect(200)).body.result
  t.is(saved[0].organisation, second._id)
  t.is(saved[1].organisation, first._id)
})

test.after.always(async () => {
  await shutdown()
})
