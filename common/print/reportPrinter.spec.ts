import test from 'ava'
import displaySettings from '../data/displaySettings.js'
import de from '../locales/de.json' with { type: 'json' }
import travelSettings from '../travel/travelSettings.js'
import {
  Advance,
  AdvanceState,
  Category,
  defaultSettlementSettings,
  ExpenseReport,
  ExpenseReportState,
  euro,
  Travel,
  TravelSettings,
  TravelState
} from '../types.js'
import Formatter from '../utils/formatter.js'
import { readPdf } from './_pdf.js'
import printerSettings from './printerSettings.js'
import { ReportPrinter } from './reportPrinter.js'

const user = { _id: 'user', email: 'user@example.org', name: { givenName: 'Test', familyName: 'User' } }

const advance: Advance<string> = {
  _id: 'advance',
  name: 'Test advance',
  reference: 1,
  organisation: 'organisation',
  owner: user,
  editor: user,
  project: { _id: 'project', identifier: 'PROJECT', ...defaultSettlementSettings, organisation: 'organisation', balance: { amount: 0 } },
  comments: [],
  state: AdvanceState.APPLIED_FOR,
  log: {},
  createdAt: new Date('2026-01-01'),
  updatedAt: new Date('2026-01-01'),
  bookings: [],
  history: [],
  historic: false,
  budget: { amount: 100, currency: euro },
  balance: { amount: 100, currency: euro },
  reason: 'Test reason',
  offsetAgainst: []
}

test('ReportPrinter renders configured report type icons and ignores unknown icons', async (t) => {
  const printer = new ReportPrinter<string>(
    { ...printerSettings, _id: 'printerSettings' },
    async () => travelSettings,
    new Formatter('de', 'givenNameFirst'),
    (identifier) => identifier,
    async () => null,
    async () => null,
    { ...displaySettings.reportTypeIcons, advance: ['briefcase', 'unknown-report-icon', 'cash-coin'] },
    async () => new Set()
  )

  const bytes = await printer.print(advance, 'de', {
    reviewDates: false,
    metaInformation: false,
    project: false,
    comments: false,
    notes: false,
    bookingRemark: false,
    additionalOwnerDetails: false
  })
  const pages = await readPdf(bytes)

  t.is(pages.length, 1)
  t.true(pages[0].content.includes('Test advance'))
})

test('ReportPrinter renders a foreign-currency advance with an offset', async (t) => {
  const exchangeRateDate = new Date('2026-08-18')
  const GBP = { _id: 'GBP', name: { de: 'Britisches Pfund', en: 'British Pound', fr: '', es: '', ru: '', kk: '' } }
  const foreignAdvance: Advance<string> = {
    ...advance,
    state: AdvanceState.APPROVED,
    exchangeRateDate,
    budget: { amount: 100, currency: GBP, exchangeRate: { date: exchangeRateDate, rate: 1.2, amount: 120 } },
    balance: { amount: 60, currency: GBP, exchangeRate: { date: exchangeRateDate, rate: 1.2, amount: 72 } },
    offsetAgainst: [
      {
        type: 'ExpenseReport',
        reportId: 'expense-report',
        subject: 'Foreign expense report',
        amount: 40,
        currency: GBP,
        exchangeRate: { date: exchangeRateDate, rate: 1.2, amount: 48 }
      }
    ]
  }
  const printer = new ReportPrinter<string>(
    { ...printerSettings, _id: 'printerSettings' },
    async () => travelSettings,
    new Formatter('de', 'givenNameFirst'),
    (identifier) => identifier,
    async () => null,
    async () => null,
    displaySettings.reportTypeIcons,
    async () => new Set()
  )

  const bytes = await printer.print(foreignAdvance, 'de', {
    reviewDates: false,
    metaInformation: true,
    project: false,
    comments: false,
    notes: false,
    bookingRemark: false,
    additionalOwnerDetails: false
  })
  const pages = await readPdf(bytes)

  t.is(pages.length, 1)
  t.true(pages[0].content.includes('Foreign expense report'))
  t.regex(pages[0].content, /100[,.]00/)
  t.regex(pages[0].content, /60[,.]00/)
})

function expenseReportFixture(
  fontName: 'Inter' | 'NotoSans' = printerSettings.fontName,
  translate = (key: string) => key,
  settings: TravelSettings = travelSettings
) {
  const category = {
    _id: 'category',
    name: 'Office supplies',
    style: { color: '#336699', text: 'white' },
    for: 'ExpenseReport',
    isDefault: false
  } as Category<string>
  const report: ExpenseReport<string> = {
    _id: 'expense-report',
    name: 'Expenses',
    reference: 2,
    organisation: 'organisation',
    owner: user,
    editor: user,
    project: advance.project,
    comments: [],
    state: ExpenseReportState.IN_WORK,
    log: {},
    createdAt: advance.createdAt,
    updatedAt: advance.updatedAt,
    bookings: [],
    history: [],
    historic: false,
    expenses: [],
    advances: [],
    addUp: [],
    category
  }
  const printer = new ReportPrinter<string>(
    { ...printerSettings, fontName, _id: 'printerSettings' },
    async () => settings,
    new Formatter('de', 'givenNameFirst'),
    translate,
    async () => null,
    async () => null,
    displaySettings.reportTypeIcons,
    async (ids) => new Set(ids.filter((id) => id === 'organisation'))
  )
  return { category, report, printer }
}

test('the travel PDF shows the departure rate, two country fractions and one overnight allowance', async (t) => {
  const date = '2026-03-05'
  const { report, printer, category } = expenseReportFixture('Inter', undefined, {
    ...travelSettings,
    distanceRefunds: [
      { ...travelSettings.distanceRefunds[0], validFrom: '2026-03-06', car: 0.41 },
      { ...travelSettings.distanceRefunds[0], validUntil: date, car: 0.32 }
    ]
  })
  const austria = { _id: 'AT', name: { de: 'Österreich', en: 'Austria', fr: '', es: '', ru: '', kk: '' } }
  const germany = { _id: 'DE', name: { ...austria.name, de: 'Deutschland', en: 'Germany' } }
  const travel: Travel<string> = {
    ...report,
    state: TravelState.APPROVED,
    log: {},
    comments: [],
    reason: 'Konferenz',
    destinationPlace: { country: germany, place: 'Berlin' },
    startDate: date,
    endDate: date,
    professionalShare: 1,
    progress: 100,
    stages: [
      {
        _id: 'stage',
        departure: `${date}T08:00:00Z`,
        arrival: `${date}T18:00:00Z`,
        startLocation: { place: 'Wien', country: austria },
        endLocation: { place: 'Berlin', country: germany },
        purpose: 'professional',
        transport: { type: 'ownCar', distance: 100, distanceRefundType: 'car' },
        cost: {
          currency: euro,
          date: '2026-03-06',
          positions: [{ kind: 'ownCar', grossAmount: 32, vatRate: 0, project: report.project, category }],
          receipts: []
        }
      }
    ],
    expenses: [],
    addUp: [],
    days: [
      {
        date,
        purpose: 'professional',
        cateringRefund: { breakfast: true, lunch: true, dinner: true },
        overnightRefund: true,
        lumpSums: {
          catering: [
            { country: austria, rate: 'daily', fraction: { numerator: 4, denominator: 12 }, refund: { amount: 10 } },
            { country: germany, rate: 'daily', fraction: { numerator: 3, denominator: 12 }, refund: { amount: 8.25 } }
          ],
          overnight: { country: germany, refund: { amount: 47 } }
        }
      }
    ]
  }
  const [page] = await readPdf(await printer.print(travel, 'de', { metaInformation: false, reviewDates: false }))
  t.true(page.content.includes('0.32'))
  t.false(page.content.includes('0.41'))
  t.true(page.content.includes('Österreich'))
  t.true(page.content.includes('Deutschland'))
  t.true(page.content.includes('4/12'))
  t.true(page.content.includes('3/12'))
  t.regex(page.content, /8[,.]25/)
  t.is(page.content.match(/47[,.]00/g)?.length, 1)
})

function groupedExpenseFixture() {
  const labels = new Map(Object.entries(de.labels).map(([key, text]) => [`labels.${key}`, text]))
  const { category, report, printer } = expenseReportFixture('Inter', (key) => labels.get(key) ?? key)
  report.category = null
  const position = {
    kind: 'manual' as const,
    project: report.project,
    category: { ...category, name: 'Verpflegung' },
    vatRate: 19,
    grossAmount: 30
  }
  report.expenses = [
    {
      _id: 'group',
      description: 'Einkauf Sommerfest',
      note: 'Helferteam',
      cost: {
        currency: euro,
        date: '2026-06-12',
        receipts: [],
        positions: [
          { ...position, description: 'Brötchen', vatRate: 7, grossAmount: 15 },
          { ...position, description: 'Getränke' },
          { ...position, description: 'Servietten', category: { ...category, name: 'Material' }, grossAmount: 4.9 }
        ]
      }
    },
    {
      _id: 'single',
      description: 'Miete',
      cost: { currency: euro, date: '2026-06-13', receipts: [], positions: [{ ...position, vatRate: 0, grossAmount: 85 }] }
    }
  ]
  return { report, printer }
}

test('expense PDF indents each position under one description and links the shared receipt once', async (t) => {
  const { report, printer } = groupedExpenseFixture()
  const wrapped = 'Vollkornbrötchen für das gesamte Helferteam'
  report.expenses[0].cost.positions[0].description = `Brötchen für das große Sommerfest ${wrapped}\nLaugengebäck`
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO8LrH8AAAAASUVORK5CYII=', 'base64')
  report.expenses[0].cost.receipts.push({ _id: 'receipt', type: 'image/png', data: new Blob([png]), name: 'test.png', owner: user._id })
  const pages = await readPdf(await printer.print(report, 'de', { metaInformation: false }))
  t.is(pages.length, 2)
  const [page] = pages
  t.deepEqual(
    page.annotations.map((link) => link.destinationPageIndex),
    [1]
  )
  t.notRegex(page.content, /Position|·/)
  function item(text: string) {
    const matches = page.text.filter((part) => part.str.trim().replaceAll('\u00a0', ' ') === text)
    t.is(matches.length, 1, text)
    return matches[0]
  }
  const main = item('Einkauf Sommerfest')
  const bread = item('Brötchen für das große Sommerfest')
  const drinks = item('Getränke')
  const napkins = item('Servietten')
  const rent = item('Miete')
  t.is(bread.transform[4] - main.transform[4], 10.125) // Four spaces in 9 pt Inter.
  t.is(bread.transform[4], item(wrapped).transform[4])
  t.is(bread.transform[4], item('Laugengebäck').transform[4])
  t.is(bread.transform[4], drinks.transform[4])
  t.is(drinks.transform[4], napkins.transform[4])
  t.is(main.transform[4], rent.transform[4])
  t.true(main.transform[5] > bread.transform[5] && bread.transform[5] > drinks.transform[5] && drinks.transform[5] > napkins.transform[5])
  t.true(item('Kategorie').transform[4] < item('MwSt.').transform[4])
  t.is(item('Material').transform[5], napkins.transform[5])
  t.is(item('7 %').transform[5], bread.transform[5])
  t.is(item('0 %').transform[5], rent.transform[5])
  t.is(item('Helferteam').transform[5], item('12.6.2026').transform[5])
  t.is(item('12.6.2026').transform[5], main.transform[5])
  t.is(item('85,00 €').transform[5], rent.transform[5])
  t.is(item('4,90 €').transform[5], napkins.transform[5])
})

test('expense PDF keeps the receipt column inside the margin on US Letter with VAT and notes', async (t) => {
  const { report, printer } = groupedExpenseFixture()
  printer.settings.pageSize = { width: 612, height: 792 }
  const [page] = await readPdf(await printer.print(report, 'de'))
  const receipt = page.text.find(({ str }) => str === de.labels.receiptNumber)
  if (!receipt) throw new Error('Missing receipt column')
  t.true(receipt.transform[4] + receipt.width <= page.width - printer.settings.pagePadding)
})

test('expense PDF hides disabled VAT rates in mixed reports and removes the column when all are disabled', async (t) => {
  const { report, printer } = groupedExpenseFixture()
  const [first] = report.expenses[0].cost.positions
  first.project = { ...report.project, organisation: 'disabled' }
  const [mixed] = await readPdf(await printer.print(report, 'de'))
  t.regex(mixed.content, /MwSt\./)
  t.regex(mixed.content, /19 %/)
  t.notRegex(mixed.content, /7 %/)
  for (const expense of report.expenses) for (const position of expense.cost.positions) position.project = first.project
  const [disabled] = await readPdf(await printer.print(report, 'de', { notes: false }))
  t.notRegex(disabled.content, /MwSt|%|Bemerkung|Helferteam/)
  t.regex(disabled.content, /Kategorie/)
  t.regex(disabled.content, /Servietten/)
})

test('expense PDF prints every position once when the expense spans multiple pages', async (t) => {
  const { report, printer } = groupedExpenseFixture()
  const [group] = report.expenses
  report.expenses = [group]
  const [sample] = group.cost.positions
  group.cost.positions = Array.from({ length: 60 }, (_, i) => ({ ...sample, description: `Artikel-${i}` }))
  const pages = await readPdf(await printer.print(report, 'de'))
  const details = pages.filter((page) => page.content.includes('Artikel-'))
  t.true(details.length >= 2)
  for (const page of details) {
    for (const text of page.text) t.true(text.transform[5] >= printerSettings.pagePadding)
  }
  t.deepEqual(
    details.flatMap((page) => page.content.match(/Artikel-\d+/g) ?? []),
    group.cost.positions.map((position) => position.description)
  )
})

test('PDF prints the project review date and reviewer on separate rows only after a project decision', async (t) => {
  const labels = new Map(Object.entries(de.labels).map(([key, text]) => [`labels.${key}`, text]))
  const { report, printer } = expenseReportFixture(printerSettings.fontName, (key) => labels.get(key) ?? key)
  report.log[20] = { by: user, on: '2026-04-03T12:00:00Z' }
  const [direct] = await readPdf(await printer.print(report, 'de', { reviewDates: true }))
  t.notRegex(direct.content, /Fachlich geprüft/)
  report.log[15] = { by: { ...user, name: { givenName: 'Anna', familyName: 'Beispiel' } }, on: '2026-04-07T12:00:00Z' }
  const [reviewed] = await readPdf(await printer.print(report, 'de', { reviewDates: true }))
  const dateLabel = reviewed.text.find(({ str }) => str === 'Fachlich geprüft am')
  const nameLabel = reviewed.text.find(({ str }) => str === 'Fachlich geprüft von')
  const date = reviewed.text.find(({ str }) => /^0?7\.0?4\.2026$/.test(str))
  const name = reviewed.text.find(({ str }) => str === 'Anna Beispiel')
  if (!dateLabel || !nameLabel || !date || !name) throw new Error('Missing project review label, date or name in PDF')
  t.is(date.transform[5], dateLabel.transform[5])
  t.is(name.transform[5], nameLabel.transform[5])
  t.true(date.transform[5] > name.transform[5])
  for (const page of [direct, reviewed]) t.regex(page.content, /0?3\.0?4\.2026/)
})

test('given hidden metadata, the saved report still contains its category and omits an absent category', async (t) => {
  const { category, report, printer } = expenseReportFixture()
  const options = { project: false, metaInformation: false, reviewDates: false }
  const [withCategory] = await readPdf(await printer.print(report, 'de', options))
  const [withoutCategory] = await readPdf(await printer.print({ ...report, category: null }, 'de', options))
  t.true(withCategory.content.includes(category.name))
  t.false(withoutCategory.content.includes(category.name))
  t.false(withCategory.content.includes('PROJECT'))
})

for (const fontName of ['Inter', 'NotoSans'] as const) {
  for (const longProject of [false, true]) {
    for (const longCategory of [false, true]) {
      test(`${fontName}: project and category remain aligned and do not overlap (long project: ${longProject}, long category: ${longCategory})`, async (t) => {
        const { category, report, printer } = expenseReportFixture(fontName)
        const project = {
          ...report.project,
          identifier: longProject ? 'P'.repeat(200) : 'PROJECT',
          name: longProject ? 'Project name '.repeat(15) : 'Office'
        }
        const name = longCategory ? 'Office supplies '.repeat(30) : category.name
        const pages = await readPdf(
          await printer.print({ ...report, project, category: { ...category, name } }, 'de', { reviewDates: false })
        )
        t.is(pages.length, 1)
        const page = pages[0]
        const label = page.text.find(({ str }) => str.startsWith('labels.category:'))
        const badge = page.text.filter(({ str }) => str.includes('Office supplies'))
        const projectLines = page.text.filter(
          ({ str }) =>
            str.startsWith('labels.project:') ||
            str.includes('PROJECT') ||
            /^P{2,}/.test(str) ||
            str.includes('Project name') ||
            str.includes('Office)')
        )
        const owner = page.text.find(({ str }) => str.startsWith('labels.expensePayer:'))
        if (!label || !owner || !badge.length || !projectLines.length) throw new Error('Missing project, category or owner in PDF')
        t.true(Math.abs(badge[0].transform[5] - label.transform[5]) < 0.01)
        t.true(Math.abs(projectLines[0].transform[5] - label.transform[5]) < 0.01)
        if (longProject) t.true(projectLines.length > 1)
        if (longCategory) t.true(badge.length > 1)
        for (const item of projectLines) t.true(item.transform[4] + item.width < label.transform[4])
        for (const item of [...badge, ...projectLines]) {
          t.true(item.transform[5] > owner.transform[5])
          t.true(item.transform[4] + item.width <= page.width - printerSettings.pagePadding + 0.1)
        }
      })
    }
  }
}
