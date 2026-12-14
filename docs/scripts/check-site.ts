import assert from 'node:assert/strict'
import { preview } from 'astro'
import { chromium } from 'playwright'
import { readProcesses } from './schema.ts'

const example = readProcesses().find(({ id }) => id === 'auslagenabrechnung-anlegen')
assert.ok(example, 'Beispiel für die Seitennavigation fehlt')

const server = await preview({ server: { host: '127.0.0.1', port: 0 } })
const root = `http://127.0.0.1:${server.port}/abrechnung/`
try {
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage()
    page.setDefaultTimeout(10000)
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.goto(root)
    await page.locator('.guides').getByRole('link', { name: example.title, exact: true }).click()
    assert.equal(page.url(), `${root}anleitungen/${example.id}/`)
    await page.getByRole('heading', { level: 1, name: example.title, exact: true }).waitFor()
    const article = await page.locator('main').textContent()
    for (const step of example.steps) assert.ok(article?.includes(step.instruction), step.title)
    assert.ok(article?.includes(example.result), example.id)

    await page.setViewportSize({ width: 375, height: 750 })
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Mobile Breite')
    await page.locator('.sl-menu-button').click()
    await page.locator('#starlight__sidebar').getByRole('link', { name: 'Überblick', exact: true }).waitFor()
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
} finally {
  await server.stop()
}
