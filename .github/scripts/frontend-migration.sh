#!/usr/bin/env bash
set -euo pipefail

playwright_version="$(node -p "require('./docs/package.json').devDependencies.playwright")"
browser_image="mcr.microsoft.com/playwright:v${playwright_version}-noble"
# Fetch the browsers while the previous release starts up.
if ! docker image inspect "$browser_image" >/dev/null 2>&1; then
  docker pull "$browser_image" &
  browser_pull=$!
fi
test_dir="$RUNNER_TEMP/frontend-migration"
mkdir -p "$test_dir"
npm install --prefix "$test_dir" --no-save --package-lock=false "playwright@$playwright_version"

cleanup() {
  if [ "$?" -ne 0 ]; then
    docker logs frontend-migration-previous || true
    docker logs frontend-migration-current || true
  fi
  docker rm -f frontend-migration-previous frontend-migration-current >/dev/null 2>&1 || true
}
trap cleanup EXIT
# Same source release as the backend migration. These are the
# actual production images; no application source or dist is mounted.
docker run -d --name frontend-migration-previous -p 127.0.0.1:18765:8080 \
  -e VITE_FRONTEND_URL=http://127.0.0.1:18767 -e VITE_BACKEND_URL=http://127.0.0.1:18767/api \
  "davidloe/abrechnung-frontend:${PREVIOUS_VERSION}"
docker run -d --name frontend-migration-current -p 127.0.0.1:18766:8080 \
  -e VITE_FRONTEND_URL=http://127.0.0.1:18767 -e VITE_BACKEND_URL=http://127.0.0.1:18767/api \
  "$FRONTEND_IMAGE"
for port in 18765 18766; do
  # Older production images compile their frontend on container startup.
  for _ in {1..120}; do
    curl --fail --silent "http://127.0.0.1:${port}/sw.js" >/dev/null && break
    sleep 2
  done
  curl --fail --silent "http://127.0.0.1:${port}/sw.js" >/dev/null
done
cp frontend/tests/browser/*.mjs "$test_dir/"
cat > "$test_dir/test.mjs" <<'EOF'
import assert from 'node:assert/strict'
import { createServer, request } from 'node:http'
import { chromium, firefox } from 'playwright'
import { testDelegations } from './delegations.mjs'
import { testUserManagement } from './userManagement.mjs'
import { testProjectReview } from './projectReview.mjs'
import { testExpenseTotal } from './expenseTotal.mjs'
import { testLumpSums } from './lumpSums.mjs'
import { testInteractions } from './interactions.mjs'
import { testPasskeys } from './passkeys.mjs'
import { testWorkerLifecycle } from './workerLifecycle.mjs'

const origin = 'http://127.0.0.1:18767'
let upgraded = false
let pageScriptsReady
let resumePageScripts
const currentWorkerSource = await (await fetch('http://127.0.0.1:18766/sw.js')).text()
const previousWorkerSource = await (await fetch('http://127.0.0.1:18765/sw.js')).text()
assert.notEqual(previousWorkerSource, currentWorkerSource, 'The images must contain different workers')
const currentIndex = await (await fetch('http://127.0.0.1:18766/index.html')).text()
const currentEntry = currentIndex.match(/src="(\/app-[^"]+\.js)"/)?.[1]
assert.ok(currentEntry, 'The production HTML must reference its frontend entry point')

const server = createServer((req, res) => {
  // Observe from a backend URL: worker-driven frontend reloads must
  // not navigate this test page and discard the observed registration.
  if (req.url === '/api/__sw-observer') {
    res.writeHead(200, { 'Content-Type': 'text/html' }).end('<!doctype html><title>Worker observer</title>')
    return
  }
  // Public login configuration must remain available: unrelated auth redirects
  // would otherwise change the query/fragment being checked during upgrades.
  if (req.url.split('?')[0] === '/api/displaySettings') {
    const data = {
      auth: { ldapauth: true, magiclogin: false, microsoft: false, oidc: false },
      locale: { default: 'en', fallback: 'en', overwrite: {} },
      nameDisplayFormat: 'givenNameFirst', accessIcons: {}, reportTypeIcons: {},
      helpButton: { enabled: false, examinersMail: false, examinersMsTeams: false, customOptions: [] }
    }
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ data }))
    return
  }
  // Authentication is not needed to register or update the worker.
  if (req.url.startsWith('/api/')) {
    res.writeHead(401, { 'Content-Type': 'application/json' }).end('{}')
    return
  }
  const upstream = request({ hostname: '127.0.0.1', port: upgraded ? 18766 : 18765,
    path: req.url, method: req.method, headers: { ...req.headers, 'accept-encoding': 'identity' } }, async (response) => {
    res.writeHead(response.statusCode, response.headers)
    // Let the update install while a page's module download is still
    // pending. Worker precache requests have /sw.js as their referrer
    // and must remain unblocked.
    res.flushHeaders()
    if (upgraded && req.url.endsWith('.js') && req.headers.referer?.includes('/app-')) {
      await pageScriptsReady
    }
    response.pipe(res)
  })
  upstream.on('error', (error) => { res.writeHead(502).end(String(error)) })
  req.pipe(upstream)
})
await new Promise((resolve) => server.listen(18767, '127.0.0.1', resolve))
const failures = []
try {
  for (const browserType of [firefox, chromium]) {
    const browser = await browserType.launch()
    try {
      upgraded = false
      const context = await browser.newContext()
      context.setDefaultTimeout(60_000)
      // Disable HTTP cache for the slow-download scenario; service
      // worker registration, Cache Storage and IndexedDB stay intact.
      await context.route('**/*', (route) => route.continue())
      const observer = await context.newPage()
      await observer.goto(`${origin}/api/__sw-observer`)
      const page = await context.newPage()
      page.on('pageerror', (error) => console.error(`${browserType.name()}: ${error.message}`))
      page.on('console', (message) => {
        if (message.type() === 'error') console.error(`${browserType.name()}: ${message.text()}`)
      })
      await page.goto(`${origin}/login`)
      await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated')
      await observer.evaluate(async () => {
        window.workerRegistration = await navigator.serviceWorker.getRegistration()
        window.previousWorker = window.workerRegistration.active
      })

      const second = await context.newPage()
      await second.goto(`${origin}/login?tab=2#details`)
      await second.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated')
      const secondDocument = await second.evaluate(() => performance.timeOrigin)
      const observerDocument = await observer.evaluate(() => performance.timeOrigin)

      // Leave the old page, deploy, and return without altering browser
      // storage or calling register(), update() or unregister() from the test.
      await page.goto('about:blank')
      pageScriptsReady = new Promise((resolve) => { resumePageScripts = resolve })
      upgraded = true
      await page.goto(`${origin}/login`, { waitUntil: 'commit' })
      await observer.waitForFunction(() =>
        window.workerRegistration.waiting?.state === 'installed' ||
        window.workerRegistration.active !== window.previousWorker, null, { polling: 100 })
      resumePageScripts()
      await observer.waitForFunction(() =>
        window.workerRegistration.active !== window.previousWorker &&
        window.workerRegistration.active?.state === 'activated', null, { polling: 100 })
      console.log(`${browserType.name()}: replacement worker activated; checking frontend reload`)
      // Activation alone is insufficient: an old page can miss the reload and
      // stay broken even though the registration reports an active new worker.
      await page.waitForFunction((entry) =>
        [...document.scripts].some((script) => script.src === location.origin + entry), currentEntry)
      await second.waitForFunction((previous) => performance.timeOrigin !== previous, secondDocument)
      await second.waitForFunction((entry) => [...document.scripts].some((script) => script.src === location.origin + entry), currentEntry)
      await second.waitForURL(`${origin}/login?tab=2#details`)
      assert.equal(await observer.evaluate(() => performance.timeOrigin), observerDocument, 'Backend tabs must remain untouched')
      console.log(`${browserType.name()}: production ${process.env.PREVIOUS_VERSION} -> current worker and frontend; all tabs reloaded with query and fragment intact`)
      await testUserManagement(browser, origin)
      await testDelegations(browser, origin)
      await testInteractions(browser, origin)
      await testProjectReview(browser, origin)
      await testExpenseTotal(browser, origin)
      await testLumpSums(browser, origin)
      // WebAuthn RP IDs require a hostname rather than a loopback IP address.
      await testPasskeys(browser, origin.replace('127.0.0.1', 'localhost'))
      await testWorkerLifecycle(browser, origin, currentEntry)
    } catch (error) {
      console.error(`${browserType.name()}: production frontend test failed`, error)
      failures.push(error)
    } finally {
      resumePageScripts?.()
      await browser.close()
    }
  }
  if (failures.length) throw new AggregateError(failures, 'Production frontend tests failed')
} finally {
  server.close()
  server.closeAllConnections()
}
EOF
# The tests and production images communicate over the runner's loopback ports.
if [[ -n "${browser_pull:-}" ]]; then wait "$browser_pull"; fi
docker run --rm --init --ipc=host --network=host --env PREVIOUS_VERSION \
  --mount "type=bind,source=$test_dir,target=/tests,readonly" --workdir /tests \
  "$browser_image" node test.mjs
