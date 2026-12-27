import assert from 'node:assert/strict'
import { browserFixture } from './fixture.mjs'

const usd = { _id: 'USD', name: { en: 'US Dollar' } }
const eur = { _id: 'EUR', name: { en: 'Euro' } }
const invoiceDate = '2024-02-15'

export async function testExpenseTotal(browser, origin) {
  const { context, state, close } = await browserFixture(browser)
  const project = {
    _id: '000000000000000000000031',
    identifier: 'Project A',
    baseCurrency: 'EUR',
    organisation: '000000000000000000000032'
  }
  const report = {
    _id: '000000000000000000000030',
    reference: 12345,
    name: 'February expenses',
    state: 10,
    owner: state.user,
    project,
    organisation: project.organisation,
    addUp: [],
    advances: [],
    comments: [],
    expenses: []
  }
  state.user.projects.assigned = [project]
  Object.assign(state.user.settings, { lastCurrencies: [], lastCountries: [] })
  state.handlers['GET currency'] = (route) => route.fulfill({ json: { data: [usd, eur] } })
  const delayedRate = Promise.withResolvers()
  const requests = []
  state.handlers['GET currency/exchangeRate'] = async (route) => {
    const params = new URL(route.request().url()).searchParams
    requests.push(params.get('date'))
    assert.equal(params.get('currency'), 'USD')
    assert.equal(params.get('baseCurrency'), 'EUR')
    const date = params.get('date')
    if (date === '2024-02-16') await delayedRate.promise
    const rates = { [invoiceDate]: 0.5, '2024-02-16': 2, '2024-02-17': 1 }
    await route.fulfill({ json: { data: rates[date] ?? null } })
  }

  try {
    const page = await context.newPage()
    const dialog = page.getByRole('dialog')
    const amount = dialog.getByRole('spinbutton').first()
    const date = dialog.getByLabel('Date of invoice', { exact: false })
    const selectCurrency = async (code) => {
      await dialog.locator('#expenseFormCurrency input').click()
      await dialog.getByRole('option').filter({ hasText: code }).click()
    }

    async function openForm(type) {
      state.handlers[`GET ${type}`] = (route) => route.fulfill({ json: { data: report } })
      state.handlers[`GET ${type}/examiner`] = (route) => route.fulfill({ json: { data: [] } })
      await page.goto(`${origin}/${type}/${report._id}`)
      await page.getByRole('button', { name: type === 'healthCareCost' ? /Add Health care cost/ : /Add Expense/ }).click()
      await dialog.waitFor()
    }

    for (const type of ['expenseReport', 'healthCareCost', 'travel']) {
      if (type === 'travel') {
        Object.assign(report, {
          stages: [],
          days: [],
          progress: 0,
          startDate: invoiceDate,
          endDate: invoiceDate,
          destinationPlace: { place: 'Berlin', country: { _id: 'DE', name: { en: 'Germany' } } }
        })
      }
      await openForm(type)
      await amount.fill('10.01')
      await selectCurrency('USD')
      await date.fill(invoiceDate)
      await dialog.getByText('Total: €5.01', { exact: true }).waitFor()
      const requestCount = requests.length
      await dialog.getByRole('button', { name: 'Add Position' }).click()
      await dialog.getByRole('spinbutton').nth(1).fill('0.01')
      await dialog.getByText('Total: €5.02', { exact: true }).waitFor()
      await dialog.getByText('Total: $10.02', { exact: true }).waitFor()
      assert.equal(requests.length, requestCount)
      await selectCurrency('EUR')
      await dialog.getByText('Total: €10.02', { exact: true }).waitFor()
      assert.equal(await dialog.getByText('Total:', { exact: false }).count(), 1)
      await dialog.getByRole('button', { name: 'Cancel' }).click()
    }

    // Editing a saved expense reuses its rate until the invoice date or currency changes.
    report.expenses = [
      {
        _id: '000000000000000000000035',
        description: 'Train ticket',
        cost: {
          date: invoiceDate,
          currency: usd,
          receipts: [],
          exchangeRate: { date: invoiceDate, rate: 0.75 },
          positions: [{ kind: 'manual', project, category: state.categories[1], grossAmount: 20, vatRate: 0 }]
        }
      }
    ]
    await page.goto(`${origin}/expenseReport/${report._id}`)
    await page.getByRole('row').filter({ hasText: 'Train ticket' }).click()
    await dialog.getByText('Total: €15.00', { exact: true }).waitFor()
    assert.deepEqual(requests, [invoiceDate, invoiceDate, invoiceDate])

    const pending = page.waitForRequest((req) => req.url().includes('date=2024-02-16'))
    await date.fill('2024-02-16')
    await pending
    await date.fill('2024-02-17')
    await dialog.getByText('Total: €20.00', { exact: true }).waitFor()
    const oldResponse = page.waitForResponse((response) => response.url().includes('date=2024-02-16'))
    delayedRate.resolve()
    await (await oldResponse).finished()
    await amount.fill('30')
    await dialog.getByText('Total: €30.00', { exact: true }).waitFor()
    await date.fill('2024-02-18')
    await dialog.getByText('No exchange rate is available for the selected date.').waitFor()
    assert.equal(await dialog.getByText(/Total:/).count(), 0)
    await date.fill(invoiceDate)
    await dialog.getByText('Total: €22.50', { exact: true }).waitFor()
    await amount.fill('')
    assert.equal(await dialog.getByText(/Total:/).count(), 0)
    await dialog.getByRole('button', { name: 'Cancel' }).click()
    const requestsBeforeFixedReport = requests.length

    report.currency = usd
    await openForm('expenseReport')
    await date.fill(invoiceDate)
    await amount.fill('10.01')
    await dialog.getByText('The EUR total will appear once the report exchange rate is set.').waitFor()
    await dialog.getByRole('button', { name: 'Cancel' }).click()

    report.exchangeRateDate = invoiceDate
    report.exchangeRate = 0.5
    await openForm('expenseReport')
    await date.fill(invoiceDate)
    await amount.fill('10.01')
    await dialog.getByRole('button', { name: 'Add Position' }).click()
    await dialog.getByRole('spinbutton').nth(1).fill('0.01')
    await dialog.getByText('Total: €5.01', { exact: true }).waitFor()

    for (const [nextDate, accepted] of [
      ['2024-02-20', true],
      ['2024-02-21', false]
    ]) {
      await dialog.getByRole('button', { name: 'Cancel' }).click()
      await dialog.waitFor({ state: 'hidden' })
      const save = Promise.withResolvers()
      state.handlers['POST expenseReport/inWork'] = async (route) => {
        await save.promise
        if (!accepted) return route.fulfill({ status: 422, json: { message: 'Date rejected' } })
        Object.assign(report, { exchangeRateDate: nextDate, exchangeRate: 0.75 })
        await route.fulfill({ json: { message: 'alerts.successSaving', result: report } })
      }
      await page.getByLabel('Exchange rate date').fill(nextDate)
      try {
        await page.getByRole('button', { name: /Add Expense/ }).click()
        await date.fill(invoiceDate)
        await amount.fill('20')
        assert.equal(await dialog.getByText(/Total: €/).count(), 0, 'Hide the previous rate while the date is being saved')
        assert.equal(await dialog.getByText('No exchange rate is available for the selected date.').count(), 0)
      } finally {
        save.resolve()
      }
      await dialog.getByText('Total: €15.00', { exact: true }).waitFor()
    }
    assert.equal(requests.length, requestsBeforeFixedReport)
  } finally {
    delayedRate.resolve()
    await close()
  }
}
