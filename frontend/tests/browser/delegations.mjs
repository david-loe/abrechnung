import assert from 'node:assert/strict'
import { browserFixture } from './fixture.mjs'

export async function testDelegations(browser, origin) {
  const { context, state, close } = await browserFixture(browser)
  const entry = { _id: '000000000000000000000021', grantor: state.users[0], delegate: state.user, accepted: false }
  entry.grantor.projects = { assigned: [{ _id: '000000000000000000000023', identifier: 'Project A' }], supervised: [] }
  state.delegations.push(entry)
  state.handlers['POST user/delegations/accept'] = async (route) => {
    assert.equal(route.request().postDataJSON()._id, entry._id)
    entry.accepted = true
    await route.fulfill({ json: { result: true, message: 'alerts.successSaving' } })
  }
  try {
    const page = await context.newPage()
    await page.goto(`${origin}/user/settings#received-delegations`)
    const received = page.getByRole('heading', { name: /Delegations received.*1/ })
    await received.waitFor()
    await page.waitForFunction(() => {
      const heading = document.querySelector('#received-delegations h3').getBoundingClientRect()
      return heading.top >= 0 && heading.bottom <= window.innerHeight
    })
    const invite = page.getByRole('button', { name: 'Invite delegate' })
    await page.getByLabel('Email address of delegate').fill('other@example.invalid')
    assert.ok(await invite.isDisabled())
    await page.getByLabel(/I understand that/).check()
    assert.ok(await invite.isEnabled())
    const email = page.getByLabel('Email address of delegate')
    const consent = page.getByLabel(/I understand that/)
    await email.fill('another@example.invalid')
    assert.ok(await invite.isDisabled())
    await consent.check()
    const response = Promise.withResolvers()
    state.handlers['POST user/delegations'] = async (route) => {
      await response.promise
      await route.fulfill({ status: 409, json: { message: 'Invitation already exists' } })
    }
    await invite.click()
    try {
      assert.ok(await email.isDisabled())
      assert.ok(await consent.isDisabled())
    } finally {
      response.resolve()
    }
    await page.waitForFunction(() => !document.querySelector('#delegate-email').disabled)
    assert.equal(await email.inputValue(), 'another@example.invalid')
    assert.ok(await consent.isChecked())
    await page.getByRole('button', { name: 'Accept', exact: true }).click()
    await page.getByRole('heading', { name: 'Delegations received', exact: true }).waitFor()

    const menu = page.locator('.dropdown-toggle').filter({ hasText: 'Test' })
    const switchUser = page.getByRole('button', { name: 'Switch user' })
    const activeDot = switchUser.locator('[aria-hidden="true"]')
    const logout = page.getByRole('button', { name: 'Logout' })
    await menu.click()
    assert.equal(await activeDot.count(), 0)
    assert.equal((await switchUser.boundingBox()).height, (await logout.boundingBox()).height)
    await switchUser.click()
    await page.getByRole('button', { name: 'Ada Lovelace' }).click()
    const acting = page.getByRole('status').filter({ hasText: /Acting on behalf of.*Ada Lovelace/ })
    await acting.waitFor()
    await page.reload()
    await acting.waitFor()
    await page.setViewportSize({ width: 375, height: 700 })
    assert.ok(await acting.isVisible())
    const personal = await context.newPage()
    await personal.goto(`${origin}/user/settings`)
    await personal.getByRole('heading', { name: 'Delegations granted' }).waitFor()
    assert.equal(await personal.getByText('Acting on behalf of', { exact: false }).count(), 0)
    await page.setViewportSize({ width: 1280, height: 720 })
    const actingMenu = page.locator('.dropdown-toggle').filter({ hasText: 'Ada Lovelace' })
    const menuDot = actingMenu.locator('.rounded-circle.bg-warning')
    await page.getByRole('button', { name: 'Add Expense Report' }).click()
    const draft = page.getByRole('dialog')
    const name = draft.getByLabel('Expense report name')
    await name.fill('Discarded draft')
    await draft.getByRole('button', { name: 'Cancel' }).click()
    assert.ok(await menuDot.isVisible())
    await actingMenu.click()
    assert.equal((await switchUser.boundingBox()).height, (await logout.boundingBox()).height)
    assert.ok(await activeDot.isVisible())
    const backgroundColor = (element) => getComputedStyle(element).backgroundColor
    assert.equal(await activeDot.evaluate(backgroundColor), await acting.evaluate(backgroundColor))
    assert.equal(await menuDot.evaluate(backgroundColor), await acting.evaluate(backgroundColor))
    await switchUser.click()
    await page.getByRole('button', { name: 'My account' }).click()
    await menu.waitFor()
    assert.equal(await menu.locator('.rounded-circle.bg-warning').count(), 0)
    await menu.click()
    await page.getByRole('button', { name: 'Switch user' }).click()
    await page.getByRole('button', { name: 'Ada Lovelace' }).click()
    await acting.waitFor()
    await page.goto(`${origin}/user?draft=1`)
    await acting.waitFor()
    await page.getByRole('button', { name: 'Add Expense Report' }).click()
    await name.fill('Unsent delegated draft')
    await context.setOffline(true)
    await page.locator('#offline-banner').waitFor()
    assert.ok(await name.isDisabled())
    assert.equal(await draft.getByPlaceholder('Project').evaluate((input) => getComputedStyle(input).pointerEvents), 'none')
    assert.ok(await acting.isVisible())
    const draftUrl = page.url()
    await page
      .locator('a[href="/user"]')
      .first()
      .evaluate((link) => link.click())
    assert.equal(page.url(), draftUrl)
    await context.setOffline(false)
    await page.locator('#offline-banner').waitFor({ state: 'hidden' })
    assert.ok(await name.isEnabled())
    assert.equal(await name.inputValue(), 'Unsent delegated draft')

    await draft.locator('.btn-close').click()
    await actingMenu.click()
    await switchUser.click()
    const confirmSwitch = page.waitForEvent('dialog').then(async (dialog) => {
      assert.equal(dialog.type(), 'confirm')
      await dialog.dismiss()
    })
    await Promise.all([confirmSwitch, page.getByRole('button', { name: 'My account' }).click()])
    await draft.locator('.btn-close').click()
    await page.getByRole('button', { name: 'Add Expense Report' }).click()
    assert.equal(await name.inputValue(), 'Unsent delegated draft')
    await draft.getByPlaceholder('Project').click()
    await draft.getByRole('option', { name: 'Project A' }).click()
    state.delegations.length = 0
    await draft.getByRole('button', { name: 'Add Expense Report' }).click()
    await page.getByText('The delegation is unavailable. You are back in your own account.').waitFor()
    await menu.waitFor()
    assert.deepEqual(
      state.requests.filter((r) => r.method === 'POST' && r.path.endsWith('expenseReport/inWork')).map((r) => r.path),
      [`delegated/${entry._id}/expenseReport/inWork`]
    )
    console.log(`${browser.browserType().name()}: invitation, user switch and revocation`)
  } finally {
    await close()
  }
}
