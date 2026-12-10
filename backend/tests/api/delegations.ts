import { readFile } from 'node:fs/promises'
import { type DelegationSummary, type User } from 'abrechnung-common/types.js'
import test from 'ava'
import mongoose from 'mongoose'
import ENV from '../../env.js'
import { getIntegrationQueue } from '../../integrations/queue.js'
import DocumentFile from '../../models/documentFile.js'
import Token from '../../models/token.js'
import createAgent, { loginUser, shutdown } from '../_agent.js'

test('delegations require consent and acceptance, scope reports to their owner and stop working immediately when revoked', async (t) => {
  const grantor = await createAgent()
  const delegate = await createAgent()
  const other = await createAgent()
  t.teardown(shutdown)
  await loginUser(grantor, 'user')
  await loginUser(delegate, 'admin')
  await loginUser(other, 'travel')
  const owner = (await grantor.get('/user')).body.data as User<string>
  const actor = (await delegate.get('/user')).body.data as User<string>
  const third = (await other.get('/user')).body.data as User<string>
  await delegate.post('/user/settings').send({ language: 'en' }).expect(200)
  const path = '/user/delegations'
  await grantor.post(path).send({ email: actor.email, confirmed: false }).expect(422)
  await grantor.post(path).send({ email: owner.email, confirmed: true }).expect(422)
  const invites = await Promise.all([1, 2].map(() => grantor.post(path).send({ email: actor.email, confirmed: true })))
  t.deepEqual(invites.map((r) => r.status).sort(), [200, 409])
  const id = invites.find((r) => r.status === 200)?.body.result as string
  t.teardown(async () => {
    await grantor.delete(path).query({ _id: id })
  })
  const jobs = await getIntegrationQueue().getJobs(['waiting'])
  t.deepEqual(jobs.map((job) => job.name).sort(), ['notifications.email.send', 'notifications.push.send'])
  const push = jobs.find((job) => job.name === 'notifications.push.send')?.data.payload as { body: string }
  const link = `${ENV.VITE_FRONTEND_URL}/user/settings#received-delegations`
  t.like(push, { userIds: [actor._id], title: 'Invitation to act as a delegate', url: link })
  t.true(push.body.includes(owner.name.familyName))
  t.true(push.body.includes('review and accept'))
  t.like(jobs.find((job) => job.name === 'notifications.email.send')?.data.payload, {
    recipient: { email: actor.email },
    language: 'en',
    subject: 'Invitation to act as a delegate',
    paragraph: push.body,
    button: { text: 'View invitation', link }
  })
  const second = (await grantor.post(path).send({ email: third.email, confirmed: true }).expect(200)).body.result
  t.teardown(async () => {
    await grantor.delete(path).query({ _id: second })
  })
  await other.post(`${path}/accept`).send({ _id: second }).expect(200)
  await other.delete(path).query({ _id: second }).expect(200)
  await other.get(`/delegated/${second}/user`).expect(409)
  const scoped = `/delegated/${id}`
  await delegate.get(`${scoped}/user`).expect(409)
  await other.post(`${path}/accept`).send({ _id: id }).expect(404)
  await delegate.post(`${path}/accept`).send({ _id: id }).expect(200)
  const list = (await delegate.get(path)).body.data as DelegationSummary[]
  t.like(
    list.find((entry) => entry._id === id),
    { accepted: true, grantor: { _id: owner._id }, delegate: { _id: actor._id } }
  )
  const context = (await delegate.get(`${scoped}/user`).expect(200)).body.data
  t.is(context._id, owner._id)
  t.falsy(context.access.admin)
  t.falsy(context.fk)
  await delegate.get(`${scoped}/admin/user`).expect(403)
  await delegate.post(`${scoped}/user/settings`).send({ language: 'en' }).expect(403)
  await other.get(`${scoped}/advance`).expect(409)
  const project = (await grantor.get('/project')).body.data[0]
  const insurance = (await grantor.get('/healthInsurance')).body.data[0]
  for (const [type, action, model] of [
    ['expenseReport', 'inWork', 'ExpenseReport'],
    ['travel', 'appliedFor', 'Travel'],
    ['healthCareCost', 'inWork', 'HealthCareCost'],
    ['advance', 'appliedFor', 'Advance']
  ]) {
    const body = {
      name: 'Delegate scenario',
      project,
      insurance,
      patientName: 'Patient',
      reason: 'Conference',
      destinationPlace: { country: 'DE', place: 'Berlin' },
      startDate: '2026-07-01',
      endDate: '2026-07-01',
      budget: { amount: 100, currency: 'EUR' },
      comment: 'Delegate submitted'
    }
    const report = (await delegate.post(`${scoped}/${type}/${action}`).send(body).expect(200)).body.result
    t.teardown(async () => {
      await mongoose.model(model).deleteOne({ _id: report._id })
    })
    const saved = (await grantor.get(`/${type}`).query({ _id: report._id }).expect(200)).body.data
    t.is(saved.owner._id, owner._id)
    t.is(saved.editor._id, owner._id)
    t.false(Object.hasOwn(saved, 'delegatedEditor'))
    t.is(saved.log[saved.state].by._id, actor._id)
    if (type === 'advance') t.is(saved.comments[0].author._id, actor._id)
    await delegate.get(`/${type}`).query({ _id: report._id }).expect(404)
    const result = await delegate.get(`${scoped}/search/ref`).query({ ref: saved.reference, type: model }).expect(200)
    t.is(result.body.data._id, saved._id)
  }
  const token = (await delegate.post(`${scoped}/user/token`).send({}).expect(200)).body.result
  t.teardown(async () => {
    const stored = await Token.findById(token._id, 'files').lean()
    if (stored) {
      await DocumentFile.deleteMany({ _id: { $in: stored.files } })
      await Token.deleteOne({ _id: token._id })
    }
  })
  const upload = { tokenId: token._id, userId: owner._id }
  const page = await delegate
    .get('/upload/new')
    .query(upload)
    .expect(200)
    .expect('Content-Type', /text\/html/)
  t.regex(page.text, /^<!doctype html>/i)
  await delegate
    .post('/upload/new')
    .query(upload)
    .field('files[0][name]', 'Receipt.pdf')
    .field('files[0][type]', 'application/pdf')
    .attach('files[0][data]', 'tests/files/dummy.pdf')
    .expect(204)
  const files = (await delegate.get(`${scoped}/user/token`).query({ tokenId: token._id }).expect(200)).body.data.files
  const receipt = files[0]._id
  const bytes = await readFile('tests/files/dummy.pdf')
  const download = await grantor.get('/documentFile').query({ _id: receipt }).expect(200)
  t.is(download.type, 'application/pdf')
  t.is(download.headers['content-length'], String(bytes.length))
  t.is(download.headers['content-disposition'], "inline; filename*=UTF-8''Receipt.pdf")
  t.deepEqual(download.body, bytes)
  t.deepEqual((await delegate.get(`${scoped}/documentFile`).query({ _id: receipt }).expect(200)).body, bytes)
  await delegate.get('/documentFile').query({ _id: receipt }).expect(403)
  await grantor.delete(path).query({ _id: id }).expect(200)
  await delegate.get(`${scoped}/documentFile`).query({ _id: receipt }).expect(409)
  await delegate.get('/upload/new').query(upload).expect(401)
  const before = (await grantor.get('/expenseReport')).body
  await delegate.post(`${scoped}/expenseReport/inWork`).send({ name: 'After revocation', project }).expect(409)
  t.deepEqual((await grantor.get('/expenseReport')).body, before)
  t.false(((await delegate.get(path)).body.data as DelegationSummary[]).some((entry) => entry._id === id))
})
