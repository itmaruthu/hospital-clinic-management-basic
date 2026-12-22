// End-to-end check of the OP token queue: give tokens (search, new patient, profile),
// live updates across two devices, statuses, sessions, and offline tokens.
// Needs: `npm run emulators` and `npm run dev:local` running, and Playwright with Chromium.
// Run: node tests/e2e/queue.e2e.cjs   (wipes emulator data first; writes screenshots to docs/screenshots)
const { chromium, devices } = require('playwright')
const path = require('node:path')
const { resetEmulators, login, signUpClinic, trackErrors, openNav, registerPatient, check } = require('./helpers.cjs')

const SHOTS = path.join(__dirname, '../../docs/screenshots/')

async function stats(page) {
  const tiles = page.locator('main [data-stat] dd:nth-child(2)')
  return (await tiles.allInnerTexts()).slice(0, 3).map(Number)
}

async function giveFromQueue(page, query, name) {
  await openNav(page, 'Today')
  await page.getByLabel('Find patient to give a token').fill(query)
  await page.locator('main li', { hasText: name }).getByRole('button', { name: 'Give token' }).click()
  await page.getByRole('status').filter({ hasText: 'Token' }).waitFor()
  return Number(await page.getByRole('status').filter({ hasText: 'Token' }).locator('p.text-4xl').innerText())
}

;(async () => {
  await resetEmulators()
  const browser = await chromium.launch()
  const errors = []
  const phoneCtx = await browser.newContext({ ...devices['Pixel 7'] })
  const phone = await phoneCtx.newPage()
  trackErrors(phone, 'phone', errors)

  await signUpClinic(phone, '9800000001', { name: 'Sri Lakshmi Clinic' })
  await registerPatient(phone, { phone: '9876543210', name: 'Lakshmi Devi', years: '34', gender: 'Female', address: 'Anna Nagar' })
  await registerPatient(phone, { phone: '9944556677', name: 'Ravi Kumar', years: '61', gender: 'Male' })

  // Desktop at the doctor's table, same clinic.
  const deskCtx = await browser.newContext({ viewport: { width: 1280, height: 900 } })
  const desk = await deskCtx.newPage()
  trackErrors(desk, 'desk', errors)
  await login(desk, '9800000001')
  await desk.getByRole('heading', { name: "Today's OP" }).waitFor({ timeout: 15000 })
  await desk.getByText('No tokens yet this session').waitFor()
  check(true, 'empty queue explains how to start')

  check((await giveFromQueue(phone, 'lakshmi', 'Lakshmi Devi')) === 1, 'token 1 given from the queue search')
  await phone.getByLabel('Find patient to give a token').fill('lakshmi')
  await phone.getByText('Has token 1').waitFor()
  check(true, 'patient who already has a token cannot get a second one by mistake')
  await phone.getByLabel('Find patient to give a token').fill('')

  // New patient straight from the queue.
  await phone.getByLabel('Find patient to give a token').fill('Selvam')
  await phone.getByRole('link', { name: /Register “Selvam” and give a token/ }).click()
  check((await phone.getByLabel('Patient name').inputValue()) === 'Selvam', 'new patient form pre-filled from the search')
  await phone.getByLabel('Mobile number').fill('9000011111')
  await phone.getByLabel('Years').fill('8')
  await phone.getByRole('button', { name: 'Register and give token' }).click()
  await phone.getByRole('status').filter({ hasText: 'Selvam' }).waitFor({ timeout: 15000 })
  check((await phone.locator('p.text-4xl').innerText()) === '2', 'register-and-token gives token 2 and returns to the queue')

  // From the patient profile.
  await openNav(phone, 'Patients')
  await phone.getByLabel('Search patients').fill('ravi')
  await phone.getByText('1 found').waitFor()
  await phone.getByRole('link', { name: /Ravi Kumar/ }).click()
  await phone.getByRole('button', { name: /Give token/ }).click()
  await phone.getByText('Token 3', { exact: true }).waitFor()
  check(true, 'token 3 given from the patient profile')

  // Live update on the other device.
  await desk.getByText('Waiting (3)').waitFor({ timeout: 10000 })
  check(true, 'doctor’s desktop sees all 3 waiting, live')

  // Doctor calls next; reception sees it.
  await desk.getByRole('button', { name: /Call next: token 1/ }).click()
  await openNav(phone, 'Today')
  await phone.getByText('With doctor (1)').waitFor({ timeout: 10000 })
  check(true, 'call-next on desktop shows “with doctor” on the phone')

  await desk.getByRole('button', { name: '+ Add reason for visit' }).first().click()
  await desk.getByLabel('Reason for visit').fill('Fever for 3 days')
  await desk.getByLabel('Reason for visit').press('Enter')
  await phone.getByText('Fever for 3 days').waitFor({ timeout: 10000 })
  check(true, 'reason for visit syncs to the other device')
  await desk.screenshot({ path: SHOTS + 'queue-desktop.png' })

  await desk.getByRole('button', { name: 'Mark done' }).first().click()
  // Cancel token 3 on the phone with confirmation.
  const ravi = phone.locator('li', { hasText: 'Ravi Kumar' })
  await ravi.getByRole('button', { name: 'Cancel', exact: true }).click()
  await ravi.getByRole('button', { name: 'Cancel token' }).click()
  await phone.getByText('Cancelled (1)').waitFor()
  await phone.waitForTimeout(500)
  check(JSON.stringify(await stats(phone)) === '[2,1,1]', 'counters: 2 tokens, 1 waiting, 1 done (cancelled not counted)')
  await phone.screenshot({ path: SHOTS + 'queue-mobile.png', fullPage: true })

  // The other session has its own numbering.
  const sessions = phone.getByRole('radiogroup', { name: 'Session' })
  await sessions.getByRole('radio', { checked: false }).click()
  await phone.getByText('No tokens yet this session').waitFor()
  check(true, 'the other session shows its own empty queue')
  await phone.getByLabel('Find patient to give a token').fill('ravi')
  await phone.locator('main li', { hasText: 'Ravi Kumar' }).getByRole('button', { name: 'Give token' }).click()
  await phone.getByRole('status').filter({ hasText: 'Ravi Kumar' }).waitFor()
  check((await phone.locator('p.text-4xl').innerText()) === '1', 'tokens restart from 1 in the other session')
  await sessions.getByRole('radio', { checked: false }).click()
  await phone.getByText('Cancelled (1)').waitFor()

  // Offline token.
  await phoneCtx.setOffline(true)
  const offlineToken = await giveFromQueue(phone, 'lakshmi', 'Lakshmi Devi')
  check(offlineToken === 4, 'offline token continues the numbering (token 4)')
  check(await phone.getByText('Saved on this device. Will sync when online.').isVisible(), 'offline token is explained')
  await phoneCtx.setOffline(false)
  await desk.getByText('Waiting (2)').waitFor({ timeout: 15000 })
  check(true, 'offline token reached the doctor’s desktop after reconnecting')

  // Visit history on the profile.
  await openNav(phone, 'Patients')
  await phone.getByLabel('Search patients').fill('lakshmi')
  await phone.getByText('1 found').waitFor()
  await phone.getByRole('link', { name: /Lakshmi Devi/ }).click()
  await phone.getByText('Visits').waitFor()
  await phone.getByText('Fever for 3 days').waitFor()
  check((await phone.locator('main li').filter({ hasText: 'Token' }).count()) === 2, 'patient profile lists both visits')
  await phone.screenshot({ path: SHOTS + 'patient-visits.png', fullPage: true })

  check(errors.length === 0, 'no page errors ' + JSON.stringify(errors))
  await browser.close()
})().catch((e) => {
  console.error('E2E FAILED:', e.message)
  process.exit(1)
})
