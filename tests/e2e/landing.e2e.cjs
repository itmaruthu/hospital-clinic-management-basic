// The public page is pre-rendered into index.html (scripts/prerender.mjs). Run against a production-style build:
//   npx vite build --mode emulator && node scripts/prerender.mjs --mode emulator
//   npx vite preview --mode emulator --port 4173
//   E2E_BASE_URL=http://localhost:4173 node tests/e2e/landing.e2e.cjs
const REPO = '/home/user/hospital-clinic-management-basic'
const { chromium, devices } = require('playwright')
const { resetEmulators, signUpClinic, BASE } = require(REPO + '/tests/e2e/helpers.cjs')
let failed = 0
const check = (ok, msg) => {
  if (!ok) failed++
  console.log((ok ? '✓ ' : '✗ ') + msg)
}
const H1 = /OP register, doctor’s desk, pharmacy and cash book/

/** Records whether the public page's headline was ever visible while the page loaded. */
const watchLanding = () => {
  window.__landingSeen = false
  const look = () => {
    const h = document.querySelector('h1')
    if (
      h &&
      /doctor’s desk, pharmacy/.test(h.textContent || '') &&
      h.getClientRects().length &&
      getComputedStyle(h).visibility !== 'hidden'
    )
      window.__landingSeen = true
  }
  new MutationObserver(look).observe(document, { childList: true, subtree: true, attributes: true })
  document.addEventListener('DOMContentLoaded', look)
}

;(async () => {
  await resetEmulators()
  const browser = await chromium.launch()

  // ---- Without JavaScript: the page is already there ----
  const noJs = await (await browser.newContext({ ...devices['Pixel 7'], javaScriptEnabled: false })).newPage()
  await noJs.goto(BASE)
  check(await noJs.getByRole('heading', { level: 1, name: H1 }).isVisible(), 'headline is in the HTML, before any JavaScript')
  check(await noJs.getByRole('table', { name: /What each plan includes/ }).isVisible(), 'plans table is in the HTML')
  check(
    (await noJs.getByRole('link', { name: 'Start the 30-day free trial' }).first().getAttribute('href')) === '/signin',
    'trial button works as a plain link',
  )
  const ld = JSON.parse(await noJs.locator('script[type="application/ld+json"]').textContent())
  check(
    ld['@type'] === 'SoftwareApplication' && ld.offers.map((o) => o.price).join(',') === '499,799,999',
    'structured data lists the three prices',
  )
  check(ld.publisher.name === 'M2P Nexus', 'structured data names the publisher')
  check((await noJs.locator('link[rel="canonical"]').getAttribute('href')).endsWith('/'), 'canonical address is set')
  check(!!(await noJs.locator('meta[property="og:image"]').getAttribute('content')), 'link preview image is set')

  // ---- With JavaScript: React takes over without doubling the page ----
  const ctx = await browser.newContext({ ...devices['Pixel 7'] })
  const p = await ctx.newPage()
  p.setDefaultTimeout(15000)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto(BASE)
  await p.getByRole('heading', { level: 1, name: H1 }).waitFor()
  await p.waitForLoadState('networkidle')
  check((await p.getByRole('heading', { level: 1 }).count()) === 1, 'one headline after the app loads (static copy replaced)')
  await p.getByRole('link', { name: 'Plans', exact: true }).click()
  await p.waitForTimeout(800)
  check(await p.getByRole('heading', { name: 'Plans and prices' }).isVisible(), 'header Plans link goes to the plans')
  const who = p.locator('#who')
  check((await who.getByRole('link', { name: /^\+91 / }).count()) === 2, 'two phone numbers to call')

  // ---- Opening /signin directly: the public page never shows ----
  const s = await ctx.newPage()
  await s.addInitScript(watchLanding)
  await s.goto(BASE + '/signin')
  await s.getByLabel('Mobile number').waitFor()
  check(!(await s.evaluate(() => window.__landingSeen)), '/signin never flashes the public page')

  // ---- Signed in: opening the home address never flashes the public page ----
  await signUpClinic(p, '9800000001')
  const back = await ctx.newPage()
  await back.addInitScript(watchLanding)
  await back.goto(BASE)
  await back.getByRole('heading', { name: "Today's OP" }).waitFor()
  check(!(await back.evaluate(() => window.__landingSeen)), 'a signed-in owner goes to Today with no flash of the public page')

  check(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''))
  await browser.close()
  process.exit(failed ? 1 : 0)
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
