import { type Project, reportTypesWithoutAdvance as reportTypes, User } from 'abrechnung-common/types.js'
import test, { type ExecutionContext } from 'ava'
import mongoose, { Types } from 'mongoose'
import { objectToFormFields } from '../../helper.js'
import { Integration } from '../../integrations/integration.js'
import { integrations } from '../../integrations/registry.js'
import { recoverProjectReviews } from '../../projectReview.js'
import createAgent, { loginUser, shutdown } from '../_agent.js'
import { queueFixture } from '../_queue.js'

const agent = await createAgent()
const reader = await createAgent()
await loginUser(reader, 'admin')

// Business examples, deliberately independent of controller predicates.
const states = { draft: 10, projectReview: 15, review: 20, ready: 30, booked: 40 } as const
const actions = [
  { name: 'submit', role: 'owner', from: 'draft', to: 'review' },
  { name: 'return', role: 'examiner', from: 'review', to: 'draft' },
  { name: 'complete', role: 'examiner', from: 'review', to: 'ready' },
  { name: 'book', role: 'examiner', from: 'ready', to: 'booked' }
] as const

async function details(type: string, id: string) {
  return (await reader.get(`/admin/${type}`).query({ _id: id }).expect(200)).body.data
}

function financialState(report: Record<string, unknown>) {
  const { state, bookings, advances, addUp, expenses, days } = report
  return { state, bookings, advances, addUp, expenses, days }
}

async function fixture(
  t: ExecutionContext,
  type: (typeof reportTypes)[number],
  target: keyof typeof states,
  mainProject?: Project<string>
) {
  await loginUser(agent, 'user')
  const defaultProject = (await agent.get('/project').expect(200)).body.data[0]
  const project =
    target === 'projectReview'
      ? await reviewProject(defaultProject.organisation._id ?? defaultProject.organisation, {
          projectReviewer: (await agent.get('/user').expect(200)).body.data._id
        })
      : (mainProject ?? defaultProject)
  const categories = (await agent.get('/category').expect(200)).body.data
  const category = categories.find(
    (value: { for: string }) => value.for === (type === 'travel' ? 'Travel' : 'ExpenseReport') || value.for === 'both'
  )
  const insurance = (await agent.get('/healthInsurance').expect(200)).body.data[0]
  const created = await agent
    .post(`/${type}/${type === 'travel' ? 'appliedFor' : 'inWork'}`)
    .send({
      name: `Workflow example ${new Types.ObjectId()}`,
      reason: 'Conference',
      project,
      insurance,
      patientName: 'Example Patient',
      destinationPlace: { country: 'DE', place: 'Berlin' },
      startDate: '2026-07-01',
      endDate: '2026-07-01'
    })
    .expect(200)
  const id = created.body.result._id as string
  t.teardown(async () => {
    const model = mongoose.model(type === 'travel' ? 'Travel' : type === 'expenseReport' ? 'ExpenseReport' : 'HealthCareCost')
    const report = await model.findById(id)
    await report?.deleteOne()
  })
  const examiner = type === 'travel' ? 'travel' : type
  if (type === 'travel') {
    await loginUser(agent, examiner)
    await agent.post('/approve/travel/approved').send({ _id: id }).expect(200)
    await loginUser(agent, 'user')
  }
  const cost = {
    currency: 'EUR',
    date: '2026-07-01',
    positions: [{ kind: 'manual', description: 'Train ticket', grossAmount: 119, vatRate: 19, project, category }],
    receipts: [{ name: 'Invoice.pdf', type: 'application/pdf', data: 'tests/files/dummy.pdf' }]
  }
  const record =
    type === 'travel'
      ? {
          departure: '2026-07-01T08:00:00Z',
          arrival: '2026-07-01T19:00:00Z',
          startLocation: { country: 'DE', place: 'Berlin' },
          endLocation: { country: 'DE', place: 'Berlin' },
          transport: { type: 'otherTransport' },
          purpose: 'professional',
          cost
        }
      : { description: 'Train ticket', cost }
  let request = agent.post(`/${type}/${type === 'travel' ? 'stage' : 'expense'}`).query({ parentId: id })
  for (const entry of objectToFormFields(record))
    request = entry.field.endsWith('[data]') ? request.attach(entry.field, entry.val) : request.field(entry.field, entry.val)
  await request.expect(200)
  if (target !== 'draft') await agent.post(`/${type}/underExamination`).send({ _id: id }).expect(200)
  if (target === 'ready' || target === 'booked') {
    await loginUser(agent, examiner)
    await agent.post(`/examine/${type}/reviewCompleted`).send({ _id: id }).expect(200)
  }
  if (target === 'booked') {
    const response = await agent.post(`/book/${type}/booked`).send([id]).expect(200)
    t.is(response.body.result[0].status, 'fulfilled')
  }
  t.is((await details(type, id)).state, states[target])
  return { id, examiner: examiner as (typeof reportTypes)[number] }
}

for (const type of reportTypes) {
  for (const source of Object.keys(states) as (keyof typeof states)[]) {
    for (const action of actions) {
      test.serial(
        `${type}: given ${source}, ${action.role} ${action.name} ${source === action.from ? `moves to ${action.to}` : 'is refused without changing financial data'}`,
        async (t) => {
          const { id, examiner } = await fixture(t, type, source)
          const before = financialState(await details(type, id))
          await loginUser(agent, action.role === 'owner' ? 'user' : examiner)
          const endpoint =
            action.name === 'submit'
              ? `/${type}/underExamination`
              : action.name === 'return'
                ? `/examine/${type}/${type === 'travel' ? 'approved' : 'inWork'}`
                : action.name === 'complete'
                  ? `/examine/${type}/reviewCompleted`
                  : `/book/${type}/booked`
          const response = await agent.post(endpoint).send(action.name === 'book' ? [id] : { _id: id, comment: 'State example' })
          const allowed = source === action.from
          if (action.name === 'book') {
            t.is(response.status, allowed ? 200 : 403)
            if (allowed) t.is(response.body.result[0].status, 'fulfilled')
          } else {
            t.is(response.status, allowed ? 200 : 403, JSON.stringify(response.body))
          }
          const after = await details(type, id)
          t.is(after.state, allowed ? states[action.to] : states[source])
          if (!allowed) t.deepEqual(financialState(after), before)
          if (allowed && action.name === 'complete') t.true(after.addUp.some((row: { total: { amount: number } }) => row.total.amount > 0))
        }
      )
    }
    test.serial(`${type}: given ${source}, a user without examiner permission cannot complete review`, async (t) => {
      const { id } = await fixture(t, type, source)
      const before = financialState(await details(type, id))
      await loginUser(agent, 'user')
      t.is((await agent.post(`/examine/${type}/reviewCompleted`).send({ _id: id })).status, 401)
      t.deepEqual(financialState(await details(type, id)), before)
    })
  }
}

test.serial('travel: an owner with approved:travel cannot withdraw a review after an examiner edits the travel', async (t) => {
  const { id, examiner } = await fixture(t, 'travel', 'review')
  await loginUser(agent, 'user')
  const owner = (await agent.get('/user').expect(200)).body.data as User<string>

  await loginUser(agent, examiner)
  const reviewer = (await agent.get('/user').expect(200)).body.data as User<string>
  const name = 'Renamed by examiner'
  await agent.post('/examine/travel').send({ _id: id, name }).expect(200)
  const expectedTravel = { state: states.review, editor: { _id: reviewer._id }, name }
  t.like(await details('travel', id), expectedTravel)

  try {
    await reader
      .post('/admin/user')
      .send({ _id: owner._id, access: { ...owner.access, 'approved:travel': true } })
      .expect(200)
    await loginUser(agent, 'user')
    const ownerWithAccess = (await agent.get('/user').expect(200)).body.data as User<string>
    t.true(ownerWithAccess.access['approved:travel'])
    await agent.post('/travel/approved').send({ _id: id }).expect(403)
    t.like(await details('travel', id), expectedTravel)
  } finally {
    await reader.post('/admin/user').send({ _id: owner._id, access: owner.access }).expect(200)
  }
})

for (const type of reportTypes) {
  test.serial(`${type}: a mixed booking batch books only the eligible report`, async (t) => {
    const ready = await fixture(t, type, 'ready')
    const draft = await fixture(t, type, 'draft')
    await loginUser(agent, ready.examiner)
    const response = await agent.post(`/book/${type}/booked`).send([ready.id, draft.id]).expect(200)
    t.deepEqual(
      response.body.result.map(({ status }: { status: string }) => status),
      ['fulfilled', 'rejected']
    )
    t.is((await details(type, ready.id)).state, states.booked)
    t.is((await details(type, draft.id)).state, states.draft)
  })
}

async function reviewProject(organisation: string, options: { parentProject?: string; projectReviewer?: string } = {}) {
  const response = await reader
    .post('/admin/project')
    .send({ identifier: `ZZ-review-${new Types.ObjectId()}`, organisation, balance: { amount: 0 }, ...options })
    .expect(200)
  return response.body.result as Project<string>
}

for (const type of reportTypes) {
  test.serial(`${type}: inherited project review, reassignment, self-review and finance project edits`, async (t) => {
    await loginUser(agent, type)
    const examiner = (await agent.get('/user').expect(200)).body.data._id
    const organisation = (await reader.get('/admin/organisation').expect(200)).body.data[0]._id
    const root = await reviewProject(organisation, { projectReviewer: examiner })
    const parent = await reviewProject(organisation, { parentProject: root._id })
    const leaf = await reviewProject(organisation, { parentProject: parent._id })
    await reader.post('/admin/project').send({ _id: root._id, parentProject: leaf._id }).expect(422)
    const { id } = await fixture(t, type, 'draft', leaf)
    const owner = (await agent.get('/user').expect(200)).body.data._id
    await agent.post(`/${type}/underExamination`).send({ _id: id }).expect(200)
    const pending = await details(type, id)
    t.is(pending.state, 15)
    t.falsy(pending.log[15])
    t.is(pending.log[20].by._id, owner)
    const receipt = (type === 'travel' ? pending.stages : pending.expenses)[0].cost.receipts[0]._id
    const endpoint = `/projectReview/${type}`
    await agent.get(endpoint).query({ _id: id }).expect(403)
    await agent.get('/projectReview/documentFile').query({ _id: receipt }).expect(403)
    const before = financialState(pending)
    await agent.post(`${endpoint}/approve`).send({ _id: id }).expect(403)
    t.deepEqual(financialState(await details(type, id)), before)
    await loginUser(agent, type)
    await agent.post(`/examine/${type}/reviewCompleted`).send({ _id: id }).expect(403)
    t.deepEqual(financialState(await details(type, id)), before)
    const listed = (await agent.get(endpoint).expect(200)).body.data.find((row: { _id: string }) => row._id === id)
    t.like(listed, { amount: pending.addUp[0].total.amount, currency: 'EUR', submittedOn: pending.log[20].on })
    await agent.get('/projectReview/documentFile').query({ _id: receipt }).expect(200)
    const reference = await agent
      .get('/search/ref')
      .query({ ref: pending.reference, type: type[0].toUpperCase() + type.slice(1) })
      .expect(200)
    t.true(reference.body.data.projectReview)
    await reader.post('/admin/project').send({ _id: parent._id, projectReviewer: owner }).expect(200)
    await agent.get(endpoint).query({ _id: id }).expect(403)
    await loginUser(agent, 'user')
    t.true((await agent.get('/user/actionCounts').expect(200)).body.data.projectReview > 0)
    await agent.post(`${endpoint}/return`).send({ _id: id, comment: 'Please check the receipt' }).expect(200)
    const returned = await details(type, id)
    t.is(returned.state, 10)
    t.is(returned.comments.at(-1).text, 'Please check the receipt')
    await agent.post(`/${type}/underExamination`).send({ _id: id }).expect(200)
    const results = await Promise.all([1, 2].map(() => agent.post(`${endpoint}/approve`).send({ _id: id })))
    t.deepEqual(results.map((r) => r.status).sort(), [200, 403])
    const approved = await details(type, id)
    t.is(approved.state, 20)
    t.is(approved.log[15].by._id, owner)
    t.is(approved.log[20].by._id, owner)
    await loginUser(agent, type)
    await agent.post(`/examine/${type}`).send({ _id: id, project: root._id }).expect(200)
    await agent.post(`/examine/${type}/reviewCompleted`).send({ _id: id }).expect(200)
    const completed = await details(type, id)
    t.is(completed.state, 30)
    t.deepEqual(completed.log[15], approved.log[15])
    t.is(completed.log[30].by._id, examiner)
  })

  test.serial(`${type}: removing the last reviewer sends a pending report directly to finance`, async (t) => {
    const organisation = (await reader.get('/admin/organisation').expect(200)).body.data[0]._id
    const project = await reviewProject(organisation)
    const { id, examiner } = await fixture(t, type, 'draft', project)
    const owner = (await agent.get('/user').expect(200)).body.data._id
    await reader.post('/admin/project').send({ _id: project._id, projectReviewer: owner }).expect(200)
    await loginUser(agent, examiner)
    const financeUser = (await agent.get('/user').expect(200)).body.data._id
    const queue = queueFixture(t)
    await agent.post(`/examine/${type}/underExamination`).send({ _id: id }).expect(200)
    const pending = await details(type, id)
    t.is(pending.state, 15)
    await reader.post('/admin/project').send({ _id: project._id, projectReviewer: null }).expect(200)
    const forwarded = await details(type, id)
    t.is(forwarded.state, 20)
    t.falsy(forwarded.log[15])
    t.deepEqual(forwarded.log[20], pending.log[20])
    const notifications = (await queue.getJobs(['waiting']))
      .filter((job) => job.name === 'notifications.push.send')
      .map((job) => job.data.payload as { userIds: string[]; url: string })
    t.deepEqual(
      notifications.filter((job) => job.url.endsWith(`/projectReview/${type}/${id}`)).map((job) => job.userIds),
      [[owner]]
    )
    t.is(notifications.filter((job) => job.url.endsWith(`/examine/${type}/${id}`) && job.userIds.includes(financeUser)).length, 1)
    await agent.post(`/examine/${type}/reviewCompleted`).send({ _id: id }).expect(200)
  })
}

test.serial('expenseReport: concurrent submission and draft project edit use the saved main project', async (t) => {
  await loginUser(agent, 'user')
  const owner = (await agent.get('/user').expect(200)).body.data._id
  const organisation = (await reader.get('/admin/organisation').expect(200)).body.data[0]._id
  const original = await reviewProject(organisation, { projectReviewer: owner })
  const replacement = await reviewProject(organisation)
  const { id } = await fixture(t, 'expenseReport', 'draft', original)
  const [, edit] = await Promise.all([
    agent.post('/expenseReport/underExamination').send({ _id: id }).expect(200),
    agent.post('/expenseReport/inWork').send({ _id: id, project: replacement._id })
  ])
  const report = await details('expenseReport', id)
  t.is(report.project._id, edit.status === 200 ? replacement._id : original._id)
  t.is(report.state, edit.status === 200 ? 20 : 15)
  t.true([200, 403].includes(edit.status))
})

test.serial('project review retries missing reassignment and finance notifications after the settings have been saved', async (t) => {
  await loginUser(agent, 'expenseReport')
  const reviewer = (await agent.get('/user').expect(200)).body.data._id
  const organisation = (await reader.get('/admin/organisation').expect(200)).body.data[0]._id
  const project = await reviewProject(organisation, { projectReviewer: reviewer })
  const ids: string[] = []
  for (let i = 0; i < 3; i++) {
    const { id } = await fixture(t, 'expenseReport', 'draft', project)
    await agent.post('/expenseReport/underExamination').send({ _id: id }).expect(200)
    ids.push(id)
  }
  const owner = (await agent.get('/user').expect(200)).body.data._id
  const queue = queueFixture(t)
  const outage = new Integration('test.review-outage')
  const unavailable = new Set(ids.slice(0, 2))
  const failUnavailable = async ({ report }: { report: { _id: unknown } }) => {
    if (unavailable.has(String(report._id))) throw new Error('Review notification temporarily unavailable')
  }
  integrations.unshift(outage)
  t.teardown(() => {
    integrations.splice(integrations.indexOf(outage), 1)
  })
  async function notifications(role: string) {
    return (await queue.getJobs(['waiting']))
      .filter((job) => job.name === 'notifications.push.send')
      .map((job) => job.data.payload as { url: string; userIds: string[] })
      .filter(({ url }) => url.includes(`/${role}/expenseReport/`))
      .map(({ url, userIds }) => [url.split('/').at(-1), ...userIds])
      .sort()
  }
  outage.events['report.project_reassigned'] = failUnavailable
  const assignment = { _id: project._id, projectReviewer: owner }
  await reader.post('/admin/project').send(assignment).expect(200)
  const queueIds = (await agent.get('/projectReview/expenseReport').expect(200)).body.data.map((row: { _id: string }) => row._id)
  t.true(ids.every((id) => queueIds.includes(id)))
  t.deepEqual(await notifications('projectReview'), [[ids[2], owner]])
  unavailable.delete(ids[0])
  await reader.post('/admin/project').send(assignment).expect(200)
  t.deepEqual(await notifications('projectReview'), [ids[0], ids[2]].map((id) => [id, owner]).sort())
  unavailable.clear()
  await recoverProjectReviews()
  t.deepEqual(await notifications('projectReview'), ids.map((id) => [id, owner]).sort())

  unavailable.add(ids[0])
  unavailable.add(ids[1])
  outage.events['report.review_requested'] = failUnavailable
  const forward = { _id: project._id, projectReviewer: null }
  await reader.post('/admin/project').send(forward).expect(200)
  for (const id of ids) t.is((await details('expenseReport', id)).state, 20)
  const financeIds = async () => (await notifications('examine')).map(([id]) => id)
  t.deepEqual(await financeIds(), [ids[2]])

  await agent.post('/expenseReport/inWork').send({ _id: ids[1] }).expect(200)
  t.is((await details('expenseReport', ids[1])).state, 10)
  unavailable.delete(ids[1])
  await reader.post('/admin/project').send(forward).expect(200)
  t.deepEqual(await financeIds(), [ids[2]])
  delete outage.events['report.review_requested']
  await recoverProjectReviews()
  t.deepEqual(await financeIds(), [ids[0], ids[2]].sort())

  await agent.post('/expenseReport/underExamination').send({ _id: ids[1] }).expect(200)
  t.is((await details('expenseReport', ids[1])).state, 20)
  await recoverProjectReviews()
  t.deepEqual(await financeIds(), [...ids].sort())
})

test.serial('expenseReport: finance and project review can be performed by the same person after a new submission', async (t) => {
  const org = (await reader.get('/admin/organisation').expect(200)).body.data[0]._id
  const project = await reviewProject(org)
  const { id } = await fixture(t, 'expenseReport', 'draft', project)
  const owner = (await agent.get('/user').expect(200)).body.data._id
  await reader.post('/admin/project').send({ _id: project._id, projectReviewer: owner }).expect(200)
  await agent.post('/expenseReport/underExamination').send({ _id: id }).expect(200)
  await agent.post('/projectReview/expenseReport/approve').send({ _id: id }).expect(200)
  await loginUser(agent, 'expenseReport')
  const finance = (await agent.get('/user').expect(200)).body.data._id
  await agent.post('/examine/expenseReport/inWork').send({ _id: id, comment: 'Please correct the invoice' }).expect(200)
  await reader.post('/admin/project').send({ _id: project._id, projectReviewer: finance }).expect(200)
  await agent.post('/examine/expenseReport/underExamination').send({ _id: id }).expect(200)
  const pending = await details('expenseReport', id)
  t.is(pending.state, 15)
  t.falsy(pending.log[15])
  t.is(pending.log[20].by._id, finance)
  await agent.post('/projectReview/expenseReport/approve').send({ _id: id }).expect(200)
  await agent.post('/examine/expenseReport/reviewCompleted').send({ _id: id }).expect(200)
  const completed = await details('expenseReport', id)
  t.is(completed.log[15].by._id, finance)
  t.is(completed.log[30].by._id, finance)
})

const advanceStates = { applied: 0, rejected: -10, approved: 30, booked: 40 } as const
const advanceActions = [
  { name: 'approve', endpoint: '/approve/advance/approved', from: ['applied'], to: 'approved' },
  { name: 'reject', endpoint: '/approve/advance/rejected', from: ['applied'], to: 'rejected' },
  { name: 'withdraw', endpoint: '/approve/advance/withdrawApproval', from: ['approved'], to: 'rejected' },
  { name: 'book', endpoint: '/book/advance/booked', from: ['approved'], to: 'booked' },
  { name: 'receive', endpoint: '/advance/received', from: ['approved', 'booked'], to: undefined }
] as const

async function advanceFixture(t: ExecutionContext, target: keyof typeof advanceStates) {
  await loginUser(agent, 'user')
  const project = (await agent.get('/project').expect(200)).body.data[0]
  const response = await agent
    .post('/advance/appliedFor')
    .send({
      name: `Advance state example ${new Types.ObjectId()}`,
      reason: 'Conference costs',
      project,
      budget: { amount: 100, currency: 'EUR' }
    })
    .expect(200)
  const id = response.body.result._id as string
  t.teardown(async () => {
    await (await mongoose.model('Advance').findById(id))?.deleteOne()
  })
  if (target !== 'applied') {
    await loginUser(agent, 'advance')
    await agent
      .post(`/approve/advance/${target === 'rejected' ? 'rejected' : 'approved'}`)
      .send({ _id: id })
      .expect(200)
  }
  if (target === 'booked') await agent.post('/book/advance/booked').send([id]).expect(200)
  t.is((await details('advance', id)).state, advanceStates[target])
  return id
}

for (const source of Object.keys(advanceStates) as (keyof typeof advanceStates)[]) {
  for (const action of advanceActions) {
    test.serial(`advance: given ${source}, ${action.name} follows the specified transition and preserves data on rejection`, async (t) => {
      const id = await advanceFixture(t, source)
      const before = await details('advance', id)
      await loginUser(agent, action.name === 'receive' ? 'user' : 'advance')
      const response = await agent
        .post(action.endpoint)
        .send(action.name === 'book' ? [id] : { _id: id, receivedOn: '2026-07-01', comment: 'Advance state example' })
      const allowed = (action.from as readonly string[]).includes(source)
      t.is(response.status, allowed ? 200 : 403, JSON.stringify(response.body))
      const after = await details('advance', id)
      t.is(after.state, allowed && action.to ? advanceStates[action.to] : advanceStates[source])
      if (!allowed) {
        for (const key of ['budget', 'balance', 'bookings', 'receivedOn', 'offsetAgainst', 'comments']) t.deepEqual(after[key], before[key])
      }
      if (allowed && action.name === 'receive') t.is(after.receivedOn, '2026-07-01T00:00:00.000Z')
    })
  }
  test.serial(`advance: given ${source}, an owner cannot approve their own advance without approval access`, async (t) => {
    const id = await advanceFixture(t, source)
    await loginUser(agent, 'user')
    t.is((await agent.post('/approve/advance/approved').send({ _id: id })).status, 401)
    t.is((await details('advance', id)).state, advanceStates[source])
  })
}

test.after.always(async () => {
  await shutdown()
})
