import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, renameSync, rmSync } from 'node:fs'
import { setTimeout as pause } from 'node:timers/promises'
import { type Browser, chromium, firefox, type Locator, type Page } from 'playwright'
import { generatePages } from './generate.ts'
import { clearHighlight, finishClick, highlight } from './overlays.ts'
import { type Action, type Process, readProcesses, type Target } from './schema.ts'

const frontend = 'http://127.0.0.1:8080'
const backend = 'http://127.0.0.1:8000'
const viewport = { width: 1600, height: 900 }

function locate(root: Page | Locator, target: Target) {
  if ('role' in target) return root.getByRole(target.role, { name: target.name })
  if ('label' in target) return root.getByLabel(target.label, { exact: true })
  if ('placeholder' in target) return root.getByPlaceholder(target.placeholder, { exact: true })
  return root.getByText(target.text, { exact: true }).filter({ visible: true })
}

async function execute(page: Page, action: Action, caption?: string, poster?: string) {
  if (action.type === 'expectURL') await page.waitForURL(frontend + action.path)
  const locator =
    action.type === 'expectURL' ? page.locator('body') : locate(action.scope ? page.getByRole(action.scope) : page, action.target)
  await locator.waitFor({ state: 'visible' })
  if (caption) {
    await highlight(locator, caption, action.type)
    if (poster) await page.screenshot({ path: poster })
  }
  switch (action.type) {
    case 'click':
      await locator.click()
      break
    case 'check':
      await locator.check()
      break
    case 'fill':
      await locator.fill(action.value)
      break
    case 'selectOption':
      await locator.selectOption(action.value)
      break
    case 'press':
      await locator.press(action.value)
      break
    case 'expectVisible':
      break
  }
  if (caption && (action.type === 'click' || action.type === 'check')) await finishClick(page)
}

async function verifyDraft(page: Page, expected: { name: string; project: string }) {
  const id = new URL(page.url()).pathname.match(/^\/expenseReport\/([a-f0-9]{24})$/)?.[1]
  assert.ok(id, 'Die Detailseite der gespeicherten Abrechnung fehlt')
  const response = await page.request.get(`${backend}/expenseReport`, { params: { _id: id } })
  assert.equal(response.status(), 200)
  const { data } = await response.json()
  assert.equal(data._id, id)
  assert.equal(data.name, expected.name)
  assert.equal(data.project.identifier, expected.project)
  assert.equal(data.state, 10, 'Status IN_WORK erwartet')
}

async function run(browser: Browser, process: Process, login: string) {
  const name = browser.browserType().name()
  const record = name === 'chromium'
  const context = await browser.newContext({
    locale: 'de-DE',
    timezoneId: 'Europe/Berlin',
    serviceWorkers: 'block',
    viewport,
    recordVideo: record ? { dir: '.generated/raw', size: viewport } : undefined
  })
  context.setDefaultTimeout(12000)
  const errors: string[] = []
  let page: Page | undefined
  let step = 0
  try {
    assert.ok(login?.startsWith(`${backend}/auth/magiclogin/callback?`))
    const auth = await context.request.get(login, { maxRedirects: 0 }).catch(() => undefined)
    assert.equal(auth?.status(), 302, 'Demo-Anmeldung fehlgeschlagen')
    page = await context.newPage()
    page.on('pageerror', (error) => errors.push(error.message))
    await page.goto(frontend + process.startPath)
    for (const [index, current] of process.steps.entries()) {
      step = index + 1
      console.log(`${name} · ${process.id} · ${step}. ${current.title}`)
      const caption = `${step}/${process.steps.length}   ${current.instruction}`
      const duration = current.durationMs ?? Math.max(3000, current.instruction.length * 55)
      for (const action of current.actions) {
        const start = Date.now()
        const poster = index === 0 && action === current.actions[0] ? `.generated/videos/${process.id}.png` : undefined
        await execute(page, action, record ? caption : undefined, poster)
        if (record) await pause(Math.max(350, duration / current.actions.length - (Date.now() - start)))
      }
      if (current.verifyDraft) await verifyDraft(page, current.verifyDraft)
      assert.deepEqual(errors, [], 'Browserfehler')
    }
    if (record) {
      await clearHighlight(page)
      await pause(900)
    }
  } catch (error) {
    await page?.screenshot({ path: `.generated/errors/${process.id}-${name}-${step}.png` })
    throw new Error(`${process.id}, ${name}, Schritt ${step}`, { cause: error })
  } finally {
    await context.close()
  }
  const video = page.video()
  if (record) {
    assert.ok(video)
    await video.saveAs(`.generated/videos/${process.id}.webm`)
    await video.delete()
  }
}

const processes = readProcesses()
const sessions = JSON.parse(readFileSync(0, 'utf8'))
rmSync('.generated', { recursive: true, force: true })
mkdirSync('.generated/videos', { recursive: true })
for (const engine of [firefox, chromium]) {
  const browser = await engine.launch()
  try {
    for (const process of processes) await run(browser, process, sessions[`${process.id}-${engine.name()}`])
  } finally {
    await browser.close()
  }
}
generatePages(processes)
mkdirSync('public', { recursive: true })
rmSync('public/videos', { recursive: true, force: true })
renameSync('.generated/videos', 'public/videos')
