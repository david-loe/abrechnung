import assert from 'node:assert/strict'
import { browserFixture } from './fixture.mjs'

export async function testProjectReview(browser, origin) {
  const { context, state, close } = await browserFixture(browser)
  state.user.access = { user: true }
  state.user.settings.lastCurrencies = []
  state.user.settings.lastCountries = []
  const report = {
    _id: '000000000000000000000030',
    reference: 12345,
    name: 'Summer camp supplies',
    state: 15,
    owner: state.user,
    editor: state.user,
    log: {},
    expenses: [],
    advances: [],
    comments: [],
    addUp: [],
    project: {
      _id: '000000000000000000000031',
      identifier: 'CAMP',
      baseCountry: 'DE',
      baseCurrency: 'EUR',
      organisation: '000000000000000000000032'
    }
  }
  let pending = true
  const summary = { ...report, amount: 125.5, currency: 'USD', submittedOn: '2026-07-14T11:30:00Z' }
  const send = (route, data) => route.fulfill({ json: { data } })
  state.handlers['GET user/actionCounts'] = (route) => send(route, { projectReview: Number(pending) })
  for (const type of ['travel', 'healthCareCost']) state.handlers[`GET projectReview/${type}`] = (route) => send(route, [])
  state.handlers['GET projectReview/expenseReport'] = (route) =>
    send(route, new URL(route.request().url()).searchParams.has('_id') ? report : pending ? [summary] : [])
  try {
    const page = await context.newPage()
    state.handlers['GET projectReview/travel'] = (route) => route.fulfill({ status: 503 })
    await page.goto(`${origin}/projectReview`)
    const link = page.getByRole('table').getByRole('link', { name: report.name })
    await link.waitFor()
    const warning = page.getByRole('alert').filter({ hasText: 'Could not load reports for: Travel' })
    await warning.waitFor()
    const retry = warning.getByRole('button', { name: 'Run again' })
    const requestsBeforeRetry = state.requests.length
    await Promise.all([
      page.waitForResponse((response) => response.url().includes('/projectReview/travel') && response.status() === 503),
      retry.click()
    ])
    assert.ok(await link.isVisible())
    state.handlers['GET projectReview/travel'] = (route) => send(route, [])
    await retry.click()
    await warning.waitFor({ state: 'hidden' })
    assert.deepEqual(
      state.requests
        .slice(requestsBeforeRetry)
        .filter(({ path }) => path.startsWith('projectReview/'))
        .map(({ path }) => path),
      ['projectReview/travel', 'projectReview/travel']
    )
    for (const action of ['return', 'approve']) {
      pending = true
      state.handlers[`POST projectReview/expenseReport/${action}`] = async (route) => {
        assert.deepEqual(route.request().postDataJSON(), {
          _id: report._id,
          ...(action === 'return' ? { comment: 'Please check the date' } : {})
        })
        pending = false
        await route.fulfill({ json: { message: 'alerts.successSaving', result: { _id: report._id } } })
      }
      if (action === 'approve') state.user.access.admin = true
      await page.goto(`${origin}/user`)
      const nav = page.getByRole('navigation')
      const reviews = nav.getByRole('link', { name: /Project reviews/ })
      if (action === 'return') {
        await reviews.waitFor()
        const home = await nav.getByText('Home', { exact: true }).boundingBox()
        const review = await reviews.getByText('Project reviews', { exact: true }).boundingBox()
        assert.ok(Math.abs(home.y + home.height / 2 - review.y - review.height / 2) <= 1, 'Both navigation labels are vertically aligned')
      } else {
        const menu = nav.getByRole('button').filter({ hasText: 'Menu' })
        await menu.waitFor()
        assert.equal(await reviews.isVisible(), false)
        await menu.click()
        await nav.getByRole('link', { name: 'Administrator' }).waitFor()
      }
      const links = nav
        .getByRole('link', { name: 'Home', exact: true })
        .or(reviews)
        .or(nav.getByRole('link', { name: 'Administrator' }))
      assert.deepEqual(
        await links.evaluateAll((items) => items.map((item) => item.pathname)),
        action === 'return' ? ['/user', '/projectReview'] : ['/user', '/projectReview', '/admin']
      )
      await reviews.click()
      const table = page.getByRole('table')
      const row = table.getByRole('row').filter({ has: page.getByRole('link', { name: report.name }) })
      await row.waitFor()
      assert.deepEqual(
        (await row.getByRole('cell').allTextContents()).map((text) => text.trim()),
        ['', report.name, 'CAMP', 'Test Admin', '$125.50', '7/14/2026']
      )
      const reportIcon = row.getByRole('cell').first().getByRole('img', { name: 'Expense Report' })
      assert.ok(await reportIcon.locator('.bi-coin').isVisible())
      await row.getByRole('link', { name: report.name }).click()
      await page.getByRole('heading', { name: report.name }).waitFor()
      if (action === 'return') {
        const back = page.getByRole('button', { name: /Back to applicant/i })
        const reason = page.getByRole('textbox', { name: 'Reason for returning' })
        const tooltip = page.getByRole('tooltip', { name: 'Enter a reason to send the report back to the applicant.' })
        await reason.fill('   ')
        assert.equal(await back.isDisabled(), true)
        await back.hover()
        await tooltip.waitFor()
        await reason.hover()
        await tooltip.waitFor({ state: 'hidden' })
        await page.getByRole('button', { name: 'Approve project review' }).press('Tab')
        await tooltip.waitFor()
        await reason.fill('Please check the date')
        await tooltip.waitFor({ state: 'hidden' })
        assert.equal(await back.isEnabled(), true)
        await back.click()
      } else {
        await page.getByRole('button', { name: 'Approve project review' }).click()
      }
      await page.getByText('No reports are awaiting your project review.').waitFor()
    }
    await page.reload()
    await page.getByText('No reports are awaiting your project review.').waitFor()

    state.handlers['GET projectReview/travel'] = (route) => {
      state.handlers['GET auth/authenticated'] = (auth) => auth.fulfill({ status: 401 })
      return route.fulfill({ status: 401 })
    }
    await page.reload()
    await page.waitForURL((url) => url.pathname === '/login' && url.searchParams.get('redirect') === '/projectReview')
  } finally {
    await close()
  }
}
