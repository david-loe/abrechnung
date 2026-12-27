import test from 'ava'
import mongoose, { Types } from 'mongoose'
import createAgent, { loginUser, shutdown } from '../_agent.js'

const agent = await createAgent()
await loginUser(agent, 'admin')

const countryCode = 'XZ'
const otherCountryCode = 'XW'
const currencyCode = 'XZZ'

const targetCollections = {
  project: 'projects',
  healthInsurance: 'healthinsurances',
  organisation: 'organisations',
  country: 'countries',
  currency: 'currencies'
}

type Target = keyof typeof targetCollections
type Id = string | Types.ObjectId
type Fixture = { _id: Id } & Record<string, unknown>
type ReferenceCase = { target: Target; source: string; field: string; reference: (id: Id) => Record<string, unknown> }

const referenceCases: ReferenceCase[] = [
  { target: 'project', source: 'users', field: 'projects.assigned', reference: (id) => ({ projects: { assigned: [id] } }) },
  { target: 'project', source: 'users', field: 'projects.supervised', reference: (id) => ({ projects: { supervised: [id] } }) },
  { target: 'project', source: 'advances', field: 'project', reference: (id) => ({ historic: false, project: id }) },
  { target: 'healthInsurance', source: 'users', field: 'settings.insurance', reference: (id) => ({ settings: { insurance: id } }) },
  { target: 'healthInsurance', source: 'healthcarecosts', field: 'insurance', reference: (id) => ({ historic: false, insurance: id }) },
  { target: 'organisation', source: 'users', field: 'settings.organisation', reference: (id) => ({ settings: { organisation: id } }) },
  {
    target: 'country',
    source: 'countries',
    field: 'lumpSums.DE.lumpSumsFrom',
    reference: (id) => ({ lumpSums: { DE: { lumpSumsFrom: id } } })
  },
  { target: 'currency', source: 'countries', field: 'currency', reference: (id) => ({ currency: id }) },
  { target: 'currency', source: 'expensereports', field: 'currency', reference: (id) => ({ historic: false, currency: id }) },
  {
    target: 'currency',
    source: 'advances',
    field: 'balance.currency',
    reference: (id) => ({ historic: false, balance: { currency: id } })
  },
  {
    target: 'currency',
    source: 'advances',
    field: 'offsetAgainst.currency',
    reference: (id) => ({ historic: false, offsetAgainst: [{ currency: id }] })
  }
]

for (const source of ['organisations', 'projects']) {
  referenceCases.push({ target: 'currency', source, field: 'baseCurrency', reference: (id) => ({ baseCurrency: id }) })
}
for (const field of ['factorCateringLumpSumExceptions', 'factorOvernightLumpSumExceptions']) {
  referenceCases.push({
    target: 'country',
    source: 'organisations',
    field: `travelSettings.${field}`,
    reference: (id) => ({ travelSettings: { [field]: [id] } })
  })
}
for (const source of ['travels', 'expensereports', 'healthcarecosts', 'advances']) {
  referenceCases.push({ target: 'organisation', source, field: 'organisation', reference: (id) => ({ organisation: id }) })
}
for (const field of ['overnight', 'catering']) {
  referenceCases.push({
    target: 'country',
    source: 'travels',
    field: `days.lumpSums.${field}.country`,
    reference: (id) => ({ historic: false, days: [{ lumpSums: { [field]: field === 'overnight' ? { country: id } : [{ country: id }] } }] })
  })
}
for (const field of [
  'baseCountry',
  'fallbackLumpSumCountry',
  'secondNightOnAirplaneLumpSumCountry',
  'secondNightOnShipOrFerryLumpSumCountry'
]) {
  referenceCases.push({
    target: 'country',
    source: 'organisations',
    field: `travelSettings.${field}`,
    reference: (id) => ({ travelSettings: { [field]: id } })
  })
}
for (const source of ['travels', 'expensereports', 'healthcarecosts']) {
  referenceCases.push(
    { target: 'project', source, field: 'addUp.project', reference: (id) => ({ historic: false, addUp: [{ project: id }] }) },
    { target: 'currency', source, field: 'addUp.currency', reference: (id) => ({ historic: false, addUp: [{ currency: id }] }) }
  )
}

for (const { target, source, field, reference } of referenceCases) {
  test.serial(`deleting a ${target} referenced by ${source}.${field} returns a conflict`, async (t) => {
    const targetName = targetCollections[target]
    const targetCollection = mongoose.connection.collection<Fixture>(targetName)
    const sourceCollection = mongoose.connection.collection<Fixture>(source)
    const targetId = target === 'country' ? countryCode : target === 'currency' ? currencyCode : new Types.ObjectId()
    const sourceId = source === 'countries' ? otherCountryCode : new Types.ObjectId()
    // Store just the reference under test to isolate its effect on deletion.
    const targetDocument = { _id: targetId, identifier: targetId.toString() }
    const sourceDocument = { _id: sourceId, ...(source === 'users' && { email: `${sourceId}@example.invalid` }), ...reference(targetId) }
    await targetCollection.insertOne(targetDocument)
    t.teardown(async () => {
      await targetCollection.deleteOne({ _id: targetId })
    })
    await sourceCollection.insertOne(sourceDocument)
    t.teardown(async () => {
      await sourceCollection.deleteOne({ _id: sourceId })
    })

    const response = await agent.delete(`/admin/${target}`).query({ _id: targetId.toString() })
    t.is(response.status, 409, JSON.stringify(response.body))
    t.is(response.body.name, 'alerts.conflict')
    t.deepEqual(await targetCollection.findOne({ _id: targetId }), targetDocument)
    t.deepEqual(await sourceCollection.findOne({ _id: sourceId }), sourceDocument)
  })
}

test.serial('a project with only historical references can be deleted', async (t) => {
  const projects = mongoose.connection.collection('projects')
  const advances = mongoose.connection.collection('advances')
  const travels = mongoose.connection.collection('travels')
  const project = new Types.ObjectId()
  const advance = { _id: new Types.ObjectId(), historic: true, project }
  const travel = { _id: new Types.ObjectId(), historic: true, addUp: [{ project }] }
  try {
    await projects.insertOne({ _id: project, identifier: project.toString() })
    await advances.insertOne(advance)
    await travels.insertOne(travel)
    await agent.delete('/admin/project').query({ _id: project.toString() }).expect(200)
    await agent.get('/admin/project').query({ _id: project.toString() }).expect(404)
    t.deepEqual(await advances.findOne({ _id: advance._id }), advance)
    t.deepEqual(await travels.findOne({ _id: travel._id }), travel)
  } finally {
    await travels.deleteOne({ _id: travel._id })
    await advances.deleteOne({ _id: advance._id })
    await projects.deleteOne({ _id: project })
  }
})

test.serial('a country whose sole reference is to its own lump sums can be deleted', async (t) => {
  const countries = mongoose.connection.collection<{ _id: string; lumpSums: { DE: { lumpSumsFrom: string } } }>('countries')
  await countries.insertOne({ _id: countryCode, lumpSums: { DE: { lumpSumsFrom: countryCode } } })
  t.teardown(async () => {
    await countries.deleteOne({ _id: countryCode })
  })
  await agent.delete('/admin/country').query({ _id: countryCode }).expect(200)
  t.is(await countries.findOne({ _id: countryCode }), null)
})

test.after.always(async () => {
  await shutdown()
})
