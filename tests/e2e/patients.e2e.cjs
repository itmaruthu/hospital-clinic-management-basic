// End-to-end check of the patient register: register, family warning, search, edit, offline.
// Needs: `npm run emulators` and `npm run dev:local` running, and Playwright with Chromium.
// Run: node tests/e2e/patients.e2e.cjs   (wipes emulator data first; writes screenshots to docs/screenshots)
const { chromium, devices } = require('playwright')
const path = require('node:path')
const { BASE, resetEmulators, login, signUpClinic, trackErrors } = require('./helpers.cjs')

const SHOTS = path.join(__dirname, '../../docs/screenshots/')
const assert = (cond, msg) => {
  if (!cond) throw new Error('Assertion failed: ' + msg)
  console.log('✓', msg)
}

// Moves inside the app (no page reload), the way staff use it, so it also works offline.
async function openPatients(page) {
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Patients' }).last().click()
  await page.getByLabel('Find a patient').waitFor()
}

async function register(page, { phone = '', name, years = '', months = '', gender, address = '' }, shot) {
  await openPatients(page)
  await page.getByRole('link', { name: 'New patient' }).click()
  if (phone) await page.getByLabel('Mobile number').fill(phone)
  await page.getByLabel('Patient name').fill(name)
  if (years) await page.getByLabel('Years').fill(years)
  if (months) await page.getByLabel('Months').fill(months)
  if (gender) await page.getByRole('radio', { name: gender, exact: true }).click()
  if (address) await page.getByLabel('Address / area (optional)').fill(address)
  if (shot) await shot()
  await page.getByRole('button', { name: 'Register patient' }).click()
  await page.getByText(/Registered as P-\d{4}/).waitFor({ timeout: 15000 })
  return (await page.getByText(/Registered as P-\d{4}/).innerText()).match(/P-\d{4}/)[0]
}

async function search(page, q) {
  await openPatients(page)
  await page.getByLabel('Find a patient').fill(q)
  await page.waitForFunction(() => !document.body.innerText.includes('Searching…'))
  await page.waitForTimeout(400)
  return page
    .locator('main ul li p.font-medium')
    .allInnerTexts()
    .then((t) =>
      t.map((s) =>
        s
          .split('\n')[0]
          .replace(/\s+\d.*$/, '')
          .trim(),
      ),
    )
}

;(async () => {
  await resetEmulators()
  const browser = await chromium.launch()
  const errors = []
  const ctx = await browser.newContext({ ...devices['Pixel 7'] })
  const page = await ctx.newPage()
  trackErrors(page, 'phone', errors)

  await signUpClinic(page, '9800000001', { name: 'Sri Lakshmi Child Clinic', specialty: 'pediatrics' })

  await page.goto(BASE + '/patients')
  await page.getByText('No patients yet').waitFor()
  assert(true, 'empty register shows a "register first patient" prompt')

  const c1 = await register(page, {
    phone: '9876543210',
    name: 'Lakshmi Devi',
    years: '34',
    gender: 'Female',
    address: 'Anna Nagar, Madurai',
  })
  assert(c1 === 'P-0001', 'first patient gets P-0001')
  await page.screenshot({ path: SHOTS + 'patient-profile.png' })

  // Family member on the same number: warning appears.
  const c2 = await register(
    page,
    { phone: '9876543210', name: 'Kavya', months: '8', gender: 'Female', address: 'Anna Nagar, Madurai' },
    async () => {
      await page.getByText('Already registered on this number:').waitFor()
      await page.screenshot({ path: SHOTS + 'patient-new.png', fullPage: true })
    },
  )
  assert(c2 === 'P-0002', 'family member warning shown, second patient gets P-0002')
  assert((await page.locator('dd').nth(1).innerText()) === '8 m', 'infant age shows in months')

  // Mobile number is required: saving without it shows an error and nothing is saved.
  await openPatients(page)
  await page.getByRole('link', { name: 'New patient' }).click()
  await page.getByLabel('Patient name').fill('Ravi Kumar')
  await page.getByRole('button', { name: 'Register patient' }).click()
  await page.getByText(/Enter the mobile number/).waitFor()
  assert(true, 'a patient cannot be saved without a mobile number')
  const c3 = await register(page, { phone: '9790012345', name: 'Ravi Kumar', years: '61', gender: 'Male' })
  assert(c3 === 'P-0003', 'third patient gets P-0003 once the number is given')

  // Search
  assert(JSON.stringify(await search(page, 'devi')) === '["Lakshmi Devi"]', 'search by second name word')
  assert((await search(page, '3210')).length === 2, 'search by last 4 digits finds the family')
  assert(JSON.stringify(await search(page, 'p3')) === '["Ravi Kumar"]', 'search by patient code')
  assert((await search(page, '98765')).length === 2, 'search by phone prefix')
  await search(page, 'devi')
  await page.screenshot({ path: SHOTS + 'patient-search.png' })
  await search(page, 'Selvam')
  await page.getByText('No patient found for “Selvam”').waitFor()
  await page.getByRole('link', { name: 'Register new patient' }).click()
  assert((await page.getByLabel('Patient name').inputValue()) === 'Selvam', 'no-result search pre-fills the new patient name')

  // Edit
  await search(page, 'ravi')
  await page.locator('main ul li a').first().click()
  await page.getByRole('link', { name: 'Edit' }).click()
  await page.getByLabel('Address / area (optional)').fill('KK Nagar')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await page.getByText('Changes saved.').waitFor()
  assert((await page.locator('dd').nth(3).innerText()) === 'KK Nagar', 'edit saves the new address')
  assert((await page.locator('dd').nth(1).innerText()) === '61 y', 'edit without touching age keeps the age')

  // Offline registration
  await page.goto(BASE + '/patients')
  await ctx.setOffline(true)
  const c4 = await register(page, { phone: '9944556677', name: 'Muthu Selvi', years: '45', gender: 'Female' })
  assert(c4 === 'P-0004', 'offline registration gets the next number')
  assert(await page.getByText('Saved on this device; will sync when online.').isVisible(), 'offline save is explained')
  assert(JSON.stringify(await search(page, 'muthu')) === '["Muthu Selvi"]', 'offline patient is searchable offline')
  await ctx.setOffline(false)
  await page.waitForTimeout(3000)

  // Another device sees it after sync
  const desk = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  const dp = await desk.newPage()
  trackErrors(dp, 'desktop', errors)
  await login(dp, '9800000001')
  await dp.getByRole('heading', { name: "Today's OP" }).waitFor({ timeout: 15000 })
  assert(JSON.stringify(await search(dp, '6677')) === '["Muthu Selvi"]', 'offline patient synced to another device')
  await dp.goto(BASE + '/patients')
  await dp.getByText('Recently registered').waitFor()
  await dp.getByText('Muthu Selvi').waitFor()
  await dp.screenshot({ path: SHOTS + 'patients-desktop.png' })

  assert(errors.length === 0, 'no page errors ' + JSON.stringify(errors))
  await browser.close()
})().catch((e) => {
  console.error('E2E FAILED:', e.message)
  process.exit(1)
})
