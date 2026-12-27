// Run from /build inside the isolated production backend using its models.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { AdvanceState, accesses, ExpenseReportState, TravelState } from 'abrechnung-common/types.js'
import { connectDB, disconnectDB } from './dist/db.js'
import { genAuthenticatedLink } from './dist/helper.js'
import Advance from './dist/models/advance.js'
import Category from './dist/models/category.js'
import Country from './dist/models/country.js'
import DocumentFile from './dist/models/documentFile.js'
import ExpenseReport from './dist/models/expenseReport.js'
import HealthInsurance from './dist/models/healthInsurance.js'
import Organisation from './dist/models/organisation.js'
import Project from './dist/models/project.js'
import Settings from './dist/models/settings.js'
import Travel from './dist/models/travel.js'
import User from './dist/models/user.js'
import { initializeBackendRuntime, shutdownBackendRuntime } from './dist/runtime.js'

// The production image installs pdf-lib alongside the shared report printer.
const { PDFDocument } = createRequire(import.meta.resolve('abrechnung-common/types.js'))('pdf-lib')

async function receipt(item) {
  const pdf = await PDFDocument.create()
  pdf
    .addPage([340, 210])
    .drawText(`Beispielbeleg · 03.12.2025\n\n${item}\nGesamtbetrag   24,90 EUR\n\nFiktive Daten`, { x: 25, y: 170, size: 15 })
  return Buffer.from(await pdf.save())
}

async function account(email, givenName, permission, project, insurance, familyName = 'Muster') {
  return User.create({
    email,
    name: { givenName, familyName },
    fk: { magiclogin: email },
    settings: {
      language: 'de',
      hasUserSetLanguage: true,
      showInstallBanner: false,
      insurance,
      bankAccount: { accountHolder: `${givenName} ${familyName}`, iban: 'DE89370400440532013000' }
    },
    projects: { assigned: [project._id], supervised: [project._id] },
    access: Object.fromEntries(accesses.map((key) => [key, key === 'user' || key === permission]))
  })
}

async function prepare(fixture, base, category, receiptData) {
  const budget = { amount: 200, currency: 'EUR' }
  if (fixture === 'advance-approver' || fixture === 'advance-approved') {
    await Advance.create({
      ...base,
      name: 'Fortbildung Berlin',
      reason: 'Fahrkarte und Hotel',
      budget,
      balance: budget,
      state: fixture === 'advance-approver' ? AdvanceState.APPLIED_FOR : AdvanceState.APPROVED
    })
  }
  if (fixture === 'travel-approver' || fixture === 'travel-approved' || fixture === 'travel-stages') {
    const start = { place: 'Leipzig', country: 'DE' }
    const end = { place: 'Berlin', country: 'DE' }
    const stage = { transport: { type: 'otherTransport' }, cost: { positions: [], currency: 'EUR' } }
    await Travel.create({
      ...base,
      name: 'Fortbildung Berlin',
      reason: 'Seminar Projektplanung',
      destinationPlace: end,
      startDate: '2025-12-03',
      endDate: '2025-12-04',
      state: fixture === 'travel-approver' ? TravelState.APPLIED_FOR : TravelState.APPROVED,
      stages:
        fixture === 'travel-stages'
          ? [
              { ...stage, departure: '2025-12-03T07:00Z', arrival: '2025-12-03T09:00Z', startLocation: start, endLocation: end },
              { ...stage, departure: '2025-12-04T15:00Z', arrival: '2025-12-04T17:00Z', startLocation: end, endLocation: start }
            ]
          : []
    })
  }
  const states = {
    'expense-empty': ExpenseReportState.IN_WORK,
    'expense-ready': ExpenseReportState.IN_WORK,
    'expense-returned': ExpenseReportState.IN_WORK,
    'project-review': ExpenseReportState.IN_PROJECT_REVIEW,
    'expense-review': ExpenseReportState.IN_REVIEW,
    'expense-booking': ExpenseReportState.REVIEW_COMPLETED
  }
  if (fixture in states) {
    const expenses = []
    const returned = fixture === 'expense-returned'
    if (fixture !== 'expense-empty') {
      const file = await DocumentFile.create({ owner: base.owner, data: receiptData, name: 'Papier.pdf', type: 'application/pdf' })
      expenses.push({
        description: returned ? 'Einkauf' : 'Kopierpapier',
        cost: {
          date: '2025-12-03',
          currency: 'EUR',
          receipts: [file._id],
          positions: [{ kind: 'manual', grossAmount: 24.9, vatRate: 0, project: base.project, category }]
        }
      })
    }
    await ExpenseReport.create({
      ...base,
      name: 'Büromaterial Dezember',
      state: states[fixture],
      expenses,
      comment: returned ? 'Was genau hast du gekauft?' : undefined
    })
  }
}

assert.equal(process.env.MONGO_URL, 'mongodb://db:27017/abrechnung-docs')
try {
  await connectDB(false)
  await initializeBackendRuntime()
  const organisation = await Organisation.findOneAndUpdate(
    {},
    {
      name: 'Beispielverein',
      'accountingSettings.payoutAccounts': [{ name: 'Vereinskonto', accountHolder: 'Beispielverein', iban: 'DE75512108001245126199' }]
    }
  ).orFail()
  const project = await Project.findOneAndUpdate({ identifier: '001' }, { name: 'Büroorganisation' }, { returnDocument: 'after' }).orFail()
  const category = await Category.findOneAndUpdate({ for: 'ExpenseReport' }, { name: 'Allgemeine Ausgaben' }).orFail()
  const insurance = await HealthInsurance.create({ name: 'Beispielkasse', email: 'kasse@example.org' })
  // No external rates or insurance data in recordings.
  await Country.updateOne(
    { _id: 'DE' },
    { 'lumpSums.DE.rates': [{ validFrom: '2025-01-01', catering8: 14, catering24: 28, overnight: 20 }] }
  )
  const settings = await Settings.findOne().orFail()
  settings.disableReportType.healthCareCost = false
  await settings.save()
  const paper = await receipt('Kopierpapier')
  await account('nina@example.org', 'Nina', 'user', project, undefined, 'Beispiel')
  const sessions = {}
  for (const [index, { id, fixture, permission }] of JSON.parse(process.argv[2]).entries()) {
    assert.ok(permission, fixture)
    // Give each reviewer a separate project so the inbox only contains the example being filmed.
    const staff =
      permission.startsWith('approve/') ||
      permission.startsWith('examine/') ||
      permission.startsWith('book/') ||
      fixture === 'project-review'
    const assigned = staff
      ? await Project.create({ identifier: String(100 + index), name: 'Fortbildung', organisation: organisation._id })
      : project
    const email = `demo-${index}@example.org`
    const actor = await account(email, staff ? 'Jan' : 'Mara', permission, assigned, fixture === 'health-user' ? insurance._id : undefined)
    if (fixture === 'project-review') {
      assigned.projectReviewer = actor._id
      await assigned.save()
    }
    const owner = staff ? await account(`mara-${index}@example.org`, 'Mara', 'user', assigned) : actor
    const editor =
      fixture === 'expense-returned' ? await account(`pruefung-${index}@example.org`, 'Jan', 'examine/expenseReport', assigned) : owner
    await prepare(fixture, { owner: owner._id, editor: editor._id, project: assigned._id }, category._id, paper)
    sessions[id] = await genAuthenticatedLink({ destination: email, redirect: '/user' }, { expiresIn: '30m' })
  }
  process.stdout.write(
    JSON.stringify({ sessions, receipts: { paper: paper.toString('base64'), health: (await receipt('Sehtest')).toString('base64') } })
  )
} finally {
  await shutdownBackendRuntime()
  await disconnectDB()
}
