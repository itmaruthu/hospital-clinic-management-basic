// End-to-end check that the installed app works with no internet, using the real production
// build and its service worker: open the app offline, register a patient and give a token,
// close and reopen the app while still offline, then reconnect and confirm it all reached the server.
// Needs: `npm run emulators`, then `npx vite build --mode emulator && npx vite preview --port 4173`.
// Run: E2E_BASE_URL=http://localhost:4173 DIST_SW=dist/sw.js node tests/e2e/offline.e2e.cjs
// (DIST_SW also checks the "new version ready" prompt by changing the built service worker.)
const { chromium, devices } = require('playwright')
const path = require('node:path')
const { BASE, resetEmulators, signUpClinic, trackErrors, openNav, registerPatient, check } = require('./helpers.cjs')

const SHOTS = path.join(__dirname, '../../docs/screenshots/')
const FIRESTORE = 'http://127.0.0.1:8080/v1/projects/demo-clinicdesk/databases/(default)/documents'

async function serverDocs(clinicId, col) {
  const r = await (await fetch(`${FIRESTORE}/clinics/${clinicId}/${col}`, { headers: { authorization: 'Bearer owner' } })).json()
  return r.documents || []
}

let page
;(async () => {
  if (!/:4173/.test(BASE)) console.warn('Tip: run against the production build (E2E_BASE_URL=http://localhost:4173).')
  await resetEmulators()
  const browser = await chromium.launch()
  const errors = []
  const ctx = await browser.newContext({ ...devices['Pixel 7'] })
  page = await ctx.newPage()
  trackErrors(page, 'phone', errors)

  await signUpClinic(page, '9800000001', { name: 'Sri Lakshmi Clinic' })
  // Wait until the service worker has cached the app and controls the page.
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 15000 })
  await page.getByRole('heading', { name: "Today's OP" }).waitFor()
  await openNav(page, 'More')
  const clinicId = (await page.getByText(/^Clinic ID: /).first().innerText()).replace('Clinic ID: ', '').trim()
  check(clinicId.length > 10, 'app installed and cached; clinic ' + clinicId)
  await openNav(page, 'Today')

  // 1. No internet: the app still opens from the phone.
  await ctx.setOffline(true)
  await page.reload()
  await page.getByRole('heading', { name: "Today's OP" }).waitFor({ timeout: 20000 })
  check((await page.locator('[data-sync]').getAttribute('data-sync')) === 'offline', 'app opens with no internet and says it is offline')

  // 2. Work offline: register a patient and give an OP token.
  await registerPatient(page, { phone: '9876543210', name: 'Offline Kumar', years: '40', gender: 'Male' })
  await page.getByRole('button', { name: /Give token/ }).click()
  await page.getByText(/Token \d+/).first().waitFor({ timeout: 15000 })
  await openNav(page, 'Today')
  await page.getByText('Offline Kumar').first().waitFor()
  check(true, 'patient registered and token given while offline')

  // 3. Close and reopen the app, still offline: the entries are still there.
  await page.reload()
  await page.getByRole('heading', { name: "Today's OP" }).waitFor({ timeout: 20000 })
  await page.getByText('Offline Kumar').first().waitFor({ timeout: 10000 })
  check(true, 'entries survive closing the app while offline')
  check((await serverDocs(clinicId, 'patients')).length === 0, 'nothing has reached the server yet')
  await page.screenshot({ path: SHOTS + 'offline.png' })

  // 4. Back online: everything syncs on its own.
  await ctx.setOffline(false)
  for (let i = 0; i < 40 && (await serverDocs(clinicId, 'visits')).length === 0; i++) await page.waitForTimeout(500)
  const patients = await serverDocs(clinicId, 'patients')
  const visits = await serverDocs(clinicId, 'visits')
  check(patients.length === 1 && patients[0].fields.name.stringValue === 'Offline Kumar', 'patient reached the server after reconnecting')
  check(visits.length === 1 && visits[0].fields.status.stringValue === 'waiting', 'OP token reached the server')
  await page.waitForFunction(() => document.querySelector('[data-sync]')?.getAttribute('data-sync') === 'online', null, { timeout: 15000 })
  check(true, 'header shows Online once everything is sent')

  // 5. A new version is published: the app asks before switching, and nothing reloads by itself.
  if (process.env.DIST_SW) {
    const fs = require('node:fs')
    fs.appendFileSync(process.env.DIST_SW, `\n// e2e new version ${Date.now()}\n`)
    await openNav(page, 'Patients')
    await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r && r.update()))
    await page.getByText('A new version of the app is ready.').waitFor({ timeout: 20000 })
    check(await page.getByRole('heading', { name: 'Patients' }).isVisible(), 'new version is offered without leaving the current screen')
    await page.getByRole('button', { name: 'Update' }).click()
    await page.getByText('A new version of the app is ready.').waitFor({ state: 'detached', timeout: 20000 })
    await page.getByRole('heading', { name: 'Patients' }).waitFor({ timeout: 20000 })
    check(true, 'tapping Update switches to the new version')
  }

  await browser.close()
  if (errors.length) {
    console.error('Page errors:\n' + errors.join('\n'))
    process.exit(1)
  }
  console.log('offline e2e passed')
})().catch(async (e) => {
  console.error(e)
  if (page && process.env.FAIL_SHOT) await page.screenshot({ path: process.env.FAIL_SHOT, fullPage: true }).catch(() => {})
  process.exit(1)
})
