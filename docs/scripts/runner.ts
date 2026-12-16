import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, renameSync, rmSync } from 'node:fs'
import { setTimeout as pause } from 'node:timers/promises'
import { type Browser, chromium, firefox, type Locator, type Page } from 'playwright'
import { generatePages } from './generate.ts'
import { clearHighlight, finishClick, highlight } from './overlays.ts'
import { type Action, type Process, readProcesses, type Target } from './schema.ts'

const frontend = 'http://127.0.0.1:8080'
const backend = 'http://127.0.0.1:8000'
const viewport = { width: 1440, height: 810 }

function locate(root: Page | Locator, target: Target) {
  if ('role' in target) return 'name' in target ? root.getByRole(target.role, { name: target.name }) : root.getByRole(target.role)
  if ('selectRow' in target) return root.getByRole('row', { name: target.selectRow }).locator('.easy-checkbox')
  if ('columnFilter' in target) return root.getByRole('columnheader', { name: target.columnFilter }).getByRole('textbox')
  if ('id' in target) return root.locator(`[id="${target.id}"]`)
  if ('checkbox' in target) return root.getByRole('checkbox').nth(target.checkbox - 1)
  if ('editRow' in target) return root.getByRole('row', { name: target.editRow }).getByRole('button').first()
  if ('label' in target) return root.getByLabel(target.label, { exact: true })
  if ('placeholder' in target) return root.getByPlaceholder(target.placeholder, { exact: true })
  return root.getByText(target.text, { exact: true }).filter({ visible: true })
}

async function execute(page: Page, action: Action, caption?: string, poster?: string) {
  if (action.type === 'expectURL') await page.waitForURL(frontend + action.path)
  const matches =
    action.type === 'expectURL' ? page.locator('body') : locate(action.scope ? page.getByRole(action.scope) : page, action.target)
  const locator = 'occurrence' in action && action.occurrence ? matches.nth(action.occurrence - 1) : matches
  await locator.waitFor({ state: 'visible' })
  if (caption) {
    await highlight(locator, caption, action.type)
    if (poster) await page.screenshot({ path: poster })
  }
  switch (action.type) {
    case 'click':
      await locator.click()
      if (action.closesDialog) await page.getByRole('dialog').waitFor({ state: 'hidden' })
      break
    case 'confirmClick': {
      const dialog = page.waitForEvent('dialog').then(async (dialog) => {
        if (dialog.type() !== 'confirm' || dialog.message() !== action.message) {
          await dialog.dismiss()
          throw new Error('Unerwartete Rückfrage')
        }
        await dialog.accept()
      })
      await Promise.all([dialog, locator.click()])
      break
    }
    case 'download': {
      const [download] = await Promise.all([page.waitForEvent('download'), locator.click()])
      assert.match(download.suggestedFilename(), /^booking-export-.*\.zip$/)
      assert.equal(await download.failure(), null)
      const archive = readFileSync(await download.path())
      assert.ok(archive.includes('bookings.csv') && archive.includes('.xml'))
      break
    }
    case 'upload':
      await locator.setInputFiles({
        name: action.receipt === 'paper' ? 'Papier.pdf' : 'Sehtest.pdf',
        mimeType: 'application/pdf',
        buffer: Buffer.from(receipts[action.receipt], 'base64')
      })
      break
    case 'fillDate': {
      const date = new Date(today)
      date.setUTCDate(date.getUTCDate() + action.daysAhead)
      await locator.fill(date.toISOString().slice(0, 10))
      break
    }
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

// Keep magic-link callbacks sequential even when the browser actions run in parallel.
let pendingLogin = Promise.resolve()

async function run(browser: Browser, process: Process, login: string) {
  const name = browser.browserType().name()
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
    pendingLogin = pendingLogin.then(async () => {
      const auth = await context.request.get(login, { maxRedirects: 0, timeout: 60000 }).catch(() => undefined)
      assert.equal(auth?.status(), 302, 'Demo-Anmeldung fehlgeschlagen')
    })
    await pendingLogin
    page = await context.newPage()
    page.on('pageerror', (error) => errors.push(error.message))
    await page.goto(frontend + process.startPath, { waitUntil: 'domcontentloaded', timeout: 60000 })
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
    await page?.screenshot({ path: `.generated/errors/${process.id}-${name}-${step}.png` }).catch(() => undefined)
    throw new Error(`${process.id}, ${name}, Schritt ${step}`, { cause: error })
  } finally {
    await context.close()
  }
  if (record) {
    const video = page.video()
    assert.ok(video)
    await video.saveAs(`.generated/videos/${process.id}.webm`)
    await video.delete()
  }
}

const processes = readProcesses()
const { sessions, receipts } = JSON.parse(readFileSync(0, 'utf8'))
const today = new Date().toISOString().slice(0, 10)
const engine = process.argv[2] === 'firefox' ? firefox : chromium
const record = engine === chromium && !process.argv.includes('--no-video')
rmSync('.generated', { recursive: true, force: true })
if (record) mkdirSync('.generated/videos', { recursive: true })

// Share the browser for checks. Each recording gets a fresh browser to release its video encoder.
const sharedBrowser = record ? undefined : await engine.launch()
async function runProcess(process: Process) {
  const browser = sharedBrowser ?? (await engine.launch())
  try {
    await run(browser, process, sessions[process.id])
  } finally {
    if (!sharedBrowser) await browser.close()
  }
}

// Each process has its own account. Admins change shared data, so run those last, one at a time.
const independent = processes.filter((process) => process.fixture !== 'admin').values()
async function worker() {
  for (const process of independent) await runProcess(process)
}
try {
  await Promise.all([worker(), worker()])
  for (const process of processes) {
    if (process.fixture === 'admin') await runProcess(process)
  }
} finally {
  await sharedBrowser?.close()
}

if (engine === chromium) generatePages(processes, record)
if (record) {
  mkdirSync('public', { recursive: true })
  rmSync('public/videos', { recursive: true, force: true })
  renameSync('.generated/videos', 'public/videos')
}
