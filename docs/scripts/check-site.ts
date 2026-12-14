import assert from 'node:assert/strict'
import { preview } from 'astro'
import { chromium } from 'playwright'
import { readProcesses } from './schema.ts'

const server = await preview({ server: { host: '127.0.0.1', port: 0 } })
const root = `http://127.0.0.1:${server.port}/abrechnung/`
try {
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage()
    page.setDefaultTimeout(10000)
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    const repository = 'https://github.com/david-loe/abrechnung'
    let githubRequests = 0
    await page.route('https://api.github.com/repos/david-loe/abrechnung', (route) => {
      githubRequests++
      return route.fulfill({ json: { stargazers_count: 42 } })
    })
    await page.goto(root)
    const favicon = await page.locator('link[rel~="icon"]').getAttribute('href')
    assert.equal(favicon, '/abrechnung/favicon.svg')
    const icon = await page.request.get(new URL(favicon, root).href)
    assert.ok(icon.ok())
    assert.match(icon.headers()['content-type'], /^image\/svg\+xml/)
    const header = page.getByRole('banner')
    const release = header.getByRole('link', { name: /Versionshinweise/ })
    const version = (await release.textContent())?.trim()
    assert.ok(version)
    assert.match(version, /^v\d+\.\d+\.\d+$/)
    assert.equal(await release.getAttribute('href'), `${repository}/releases/tag/${version}`)
    const stars = page.getByRole('link', { name: 'GitHub 42 Sterne' })
    assert.equal(await stars.getAttribute('href'), repository)
    const homeLinks = await page.locator('main a').evaluateAll((links) => links.map((link) => link.getAttribute('href')))
    for (const [path, content] of [
      ['reisekosten', 'Reisen genehmigen'],
      ['auslagen', 'Auslagen prüfen'],
      ['hosting', 'Demo von abrechnung'],
      ['production-setup', 'davidloe/abrechnung-backend']
    ]) {
      const url = `${root}${path}/`
      assert.ok(
        homeLinks.some((href) => href && new URL(href, root).href === url),
        `Link fehlt: ${url}`
      )
      assert.equal((await page.goto(url))?.status(), 200)
      assert.ok((await page.locator('main').textContent())?.includes(content), path)
    }
    await stars.waitFor()
    assert.equal(githubRequests, 1)
    for (const process of readProcesses()) {
      await page.goto(root)
      await page.locator(`.guides a[href="/abrechnung/anleitungen/${process.id}/"]`).click()
      assert.equal(page.url(), `${root}anleitungen/${process.id}/`)
      await page.getByRole('heading', { level: 1, name: process.title, exact: true }).waitFor()
      const article = await page.locator('main').textContent()
      for (const step of process.steps) assert.ok(article?.includes(step.instruction), step.title)
      const video = page.locator('video')
      const poster = await video.getAttribute('poster')
      assert.equal(poster, `/abrechnung/videos/${process.id}.png`)
      assert.ok((await page.request.get(new URL(poster, root).href)).ok())
      await video.evaluate((element: HTMLVideoElement) => element.play())
      await page.waitForFunction(() => (document.querySelector('video')?.currentTime ?? 0) > 0.3)
      const media = await video.evaluate((element: HTMLVideoElement) => ({
        src: element.currentSrc,
        width: element.videoWidth,
        height: element.videoHeight,
        duration: element.duration
      }))
      assert.equal(media.src, `${root}videos/${process.id}.webm`)
      assert.equal(media.width, 1440)
      assert.equal(media.height, 810)
      assert.ok(Number.isFinite(media.duration) && media.duration >= process.steps.length)
      await page.setViewportSize({ width: 375, height: 750 })
      assert.ok(await video.evaluate((element) => element.getBoundingClientRect().right <= innerWidth))
      await page.locator('.sl-menu-button').click()
      await stars.waitFor()
      await page.getByRole('link', { name: `Versionshinweise zu ${version}` }).waitFor()
      await page.setViewportSize({ width: 1280, height: 720 })
    }
    if (process.argv.includes('--api')) {
      await page.goto(root)
      await page
        .locator('main')
        .getByRole('link', { name: /REST-API/ })
        .click()
      assert.equal(page.url(), `${root}api/`)
      await page.locator('#swagger-ui .opblock').first().waitFor()
      const spec = await page.request.get(`${root}api/swagger.json`)
      assert.ok(spec.ok())
      assert.ok((await spec.json()).paths['/expenseReport/inWork'].post)
    }
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
} finally {
  await server.stop()
}
