// End-to-end check of sign-in, clinic sign-up, services, staff invite/join and access removal.
// Needs: `npm run emulators` and `npm run dev:local` running, and Playwright with Chromium.
// Run: node tests/e2e/onboarding.e2e.cjs   (wipes emulator data first; writes screenshots to docs/screenshots)
const { chromium, devices } = require('playwright')
const path = require('node:path')
const SP = path.join(__dirname, '../../docs/screenshots/')
const BASE = process.env.E2E_BASE_URL || 'http://localhost:5173'
const OTP_URL = 'http://127.0.0.1:9099/emulator/v1/projects/demo-clinicdesk/verificationCodes'

async function otpFor(phone) {
  for (let i = 0; i < 20; i++) {
    const r = await (await fetch(OTP_URL)).json()
    const hit = (r.verificationCodes || []).filter((c) => c.phoneNumber === phone).pop()
    if (hit) return hit.code
    await new Promise((r) => setTimeout(r, 300))
  }
  throw new Error('no otp for ' + phone)
}

async function login(page, local) {
  await page.goto(BASE + '/signin')
  await page.getByLabel('Mobile number').fill(local)
  await page.getByRole('button', { name: 'Send OTP' }).click()
  await page.getByLabel('OTP').waitFor()
  await page.getByLabel('OTP').fill(await otpFor('+91' + local))
  await page.getByRole('button', { name: 'Verify and sign in' }).click()
}

;(async () => {
  await fetch('http://127.0.0.1:8080/emulator/v1/projects/demo-clinicdesk/databases/(default)/documents', { method: 'DELETE' })
  await fetch('http://127.0.0.1:9099/emulator/v1/projects/demo-clinicdesk/accounts', { method: 'DELETE' })
  const browser = await chromium.launch()
  const errors = []
  const track = (p, who) => { p.on('pageerror', (e) => errors.push(who + ': ' + e.message)) }

  // ---- Owner signs up ----
  const ownerCtx = await browser.newContext({ ...devices['Pixel 7'] })
  const owner = await ownerCtx.newPage(); track(owner, 'owner')
  // A newcomer lands on the public page and starts the trial from it.
  await owner.goto(BASE)
  await owner.getByRole('heading', { level: 1, name: /OP register, doctor’s desk, pharmacy and cash book/ }).waitFor()
  await owner.screenshot({ path: SP + 'landing.png' })
  await owner.getByRole('link', { name: 'Start the 30-day free trial' }).first().click()
  await owner.getByLabel('Mobile number').waitFor()
  console.log('landing → sign in:', new URL(owner.url()).pathname)
  await owner.screenshot({ path: SP + 'login.png' })
  await login(owner, '9800000001')
  await owner.getByRole('heading', { name: 'Set up your clinic' }).waitFor()
  // validation on empty submit
  await owner.getByRole('button', { name: 'Create clinic' }).click()
  console.log('empty-submit errors:', await owner.getByText('Enter the clinic name').count(), await owner.getByText("Enter the doctor's name").count())
  await owner.getByLabel('Clinic name').fill('Sri Lakshmi Child Clinic')
  await owner.getByLabel("Doctor's name").fill('Dr. Priya Raman')
  await owner.getByLabel('Specialty').selectOption('pediatrics')
  await owner.getByText('Add address, UPI ID and session time').click()
  await owner.getByLabel('Address (optional)').fill('12, Main Road, Madurai')
  await owner.getByLabel('UPI ID (optional)').fill('srilakshmi@okaxis')
  await owner.getByLabel('Evening session starts at').selectOption('16')
  await owner.screenshot({ path: SP + 'onboarding.png', fullPage: true })
  await owner.getByRole('button', { name: 'Create clinic' }).click()
  await owner.getByRole('heading', { name: "Today's OP" }).waitFor({ timeout: 15000 })
  console.log('owner header:', await owner.locator('header').innerText())
  console.log('session label:', await owner.locator('h1 + p').innerText())

  // services
  await owner.goto(BASE + '/settings/services')
  await owner.getByText('Vaccination (admin fee)', { exact: true }).waitFor()
  console.log('services count:', await owner.locator('main li').count())
  const price = owner.getByLabel('Price for Consultation')
  await price.fill('350'); await price.press('Enter')
  await owner.getByLabel('Service name').fill('Ear Drops Instillation')
  await owner.getByLabel('Price', { exact: true }).fill('80')
  await owner.getByRole('button', { name: 'Add service' }).click()
  await owner.getByText('Ear Drops Instillation', { exact: true }).waitFor()
  await owner.screenshot({ path: SP + 'services.png', fullPage: true })

  // invite staff
  await owner.goto(BASE + '/settings/staff')
  await owner.getByLabel('Name').fill('Ravi')
  await owner.getByLabel('Mobile number').fill('9800000003')
  await owner.getByRole('button', { name: 'Send invite' }).click()
  await owner.getByText('Invited, not joined yet').waitFor()
  console.log('invite notice:', await owner.getByRole('status').filter({ hasText: 'Invite sent' }).innerText())

  // ---- Staff joins ----
  const staffCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  const staff = await staffCtx.newPage(); track(staff, 'staff')
  await login(staff, '9800000003')
  await staff.getByRole('heading', { name: 'You have been invited' }).waitFor()
  await staff.screenshot({ path: SP + 'invite.png' })
  await staff.getByRole('button', { name: 'Join Sri Lakshmi Child Clinic' }).click()
  await staff.getByRole('heading', { name: "Today's OP" }).waitFor({ timeout: 15000 })
  await staff.goto(BASE + '/more')
  await staff.getByRole('heading', { name: 'More' }).waitFor()
  console.log('staff sees settings link:', await staff.getByRole('link', { name: /Services & fees/ }).count())
  await staff.goto(BASE + '/settings/staff')
  await staff.getByRole('heading', { name: "Today's OP" }).waitFor()
  console.log('staff redirected from settings: yes')

  // owner sees staff joined, screenshot desktop of staff page later
  await owner.getByText('Ravi', { exact: true }).waitFor()
  await owner.waitForFunction(() => !document.body.innerText.includes('Invited, not joined yet'))
  await owner.screenshot({ path: SP + 'staff.png', fullPage: true })

  // ---- Owner removes access → staff blocked live ----
  await owner.getByRole('button', { name: 'Turn off access' }).click()
  await staff.getByRole('heading', { name: 'Access removed' }).waitFor({ timeout: 15000 })
  console.log('staff blocked live: yes')

  // ---- Owner desktop: More page ----
  const ownerDesk = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  const od = await ownerDesk.newPage(); track(od, 'ownerDesk')
  await login(od, '9800000001')
  await od.getByRole('heading', { name: "Today's OP" }).waitFor({ timeout: 15000 })
  await od.goto(BASE + '/more'); await od.getByText('Free trial').waitFor()
  await od.screenshot({ path: SP + 'more-desktop.png' })
  console.log('trial text:', await od.getByText(/days left/).innerText())

  // sign out
  const storedBefore = await od.evaluate(async () => (await indexedDB.databases()).filter((d) => d.name.startsWith('firestore/')).length)
  await od.getByRole('button', { name: 'Sign out' }).click()
  // Back on the public page, with the offline copy of the clinic's records deleted from this browser.
  await od.getByRole('heading', { level: 1, name: /OP register/ }).waitFor()
  const storedAfter = await od.evaluate(async () => (await indexedDB.databases()).filter((d) => d.name.startsWith('firestore/')).map((d) => d.name))
  if (storedBefore === 0) throw new Error('expected an offline copy before signing out')
  // The page that just loaded may open a fresh, empty store; the old one must be gone.
  const leftover = await od.evaluate(async () => {
    const names = (await indexedDB.databases()).map((d) => d.name).filter((n) => n.startsWith('firestore/'))
    let rows = 0
    for (const name of names) {
      const db = await new Promise((r, j) => { const q = indexedDB.open(name); q.onsuccess = () => r(q.result); q.onerror = j })
      for (const store of ['remoteDocumentsV14', 'remoteDocuments']) {
        if (!db.objectStoreNames.contains(store)) continue
        rows += await new Promise((r) => { const c = db.transaction(store).objectStore(store).count(); c.onsuccess = () => r(c.result) })
      }
      db.close()
    }
    return rows
  })
  if (leftover > 0) throw new Error(`clinic records left on the device after sign out: ${leftover} (${storedAfter.join(', ')})`)
  console.log('sign out: ok, device copy cleared')
  console.log('page errors:', errors)
  await browser.close()
})().catch((e) => { console.error('E2E FAILED:', e.message); process.exit(1) })
