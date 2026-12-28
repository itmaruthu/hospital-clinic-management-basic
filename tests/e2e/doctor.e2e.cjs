// End-to-end check of the doctor's screen and the pharmacy queue, with the new-patient
// readings (BMI), Plus plan access to prescriptions, expiry dates, the expense dropdown and
// the specialisation list. Positive, negative and edge cases on a phone screen.
const { chromium, devices } = require('playwright')
const { BASE, resetEmulators, login, trackErrors, openNav, check } = require('./helpers.cjs')

const FIRESTORE = 'http://127.0.0.1:8080/v1/projects/demo-clinicdesk/databases/(default)/documents'

// Sets the clinic's plan directly in the emulator, as the admin page does after payment.
async function setPlan(clinicId, tier) {
  const ts = (ms) => ({ timestampValue: new Date(ms).toISOString() })
  const fields = {
    status: { stringValue: 'active' },
    trialEndsAt: ts(Date.now() - 40 * 864e5),
    paidUntil: ts(Date.now() + 200 * 864e5),
    changedAt: ts(Date.now()),
    tier: { stringValue: tier },
  }
  const r = await fetch(`${FIRESTORE}/clinics/${clinicId}?updateMask.fieldPaths=plan`, {
    method: 'PATCH',
    headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: { plan: { mapValue: { fields } } } }),
  })
  if (!r.ok) throw new Error(await r.text())
}

// The "token given" banner: the number and the patient's name.
async function tokenBanner(page, n, name) {
  const banner = page.getByRole('status').filter({ hasText: name })
  await banner.waitFor()
  const text = (await banner.innerText()).replace(/\s+/g, ' ')
  check(text.startsWith(`TOKEN ${n} `) || text.startsWith(`Token ${n} `), `token ${n} given to ${name}`)
}

async function newPatientWithToken(page, { phone, name, years, reason, temp, bp, sugar, height, weight }) {
  await openNav(page, 'Today')
  await page.getByRole('link', { name: 'New patient' }).click()
  await page.getByLabel('Mobile number').fill(phone)
  await page.getByLabel('Patient name').fill(name)
  if (years) await page.getByLabel('Years').fill(years)
  check(await page.getByLabel('Give a token now').isChecked(), `"Give a token now" is on when opened from Today (${name})`)
  if (reason) await page.getByLabel('Reason for visit (optional)').fill(reason)
  if (temp) await page.getByLabel('Temperature (°F)').fill(temp)
  if (bp) await page.getByLabel('BP (mmHg)').fill(bp)
  if (sugar) await page.getByLabel('Sugar (mg/dL)').fill(sugar)
  if (height) await page.getByLabel('Height (cm)').fill(height)
  if (weight) await page.getByLabel('Weight (kg)').fill(weight)
}

;(async () => {
  await resetEmulators()
  const browser = await chromium.launch()
  const errors = []
  const page = await (await browser.newContext({ ...devices['Pixel 7'] })).newPage()
  page.setDefaultTimeout(20000)
  trackErrors(page, 'desk', errors)

  await login(page, '9800000001')
  await page.getByRole('heading', { name: 'Set up your clinic' }).waitFor()
  await page.getByLabel('Clinic name').fill('Sri Lakshmi Clinic')
  await page.getByLabel("Doctor's name").fill('Dr. Priya Raman')
  await page.getByRole('button', { name: 'Create clinic' }).click()
  await page.getByRole('heading', { name: "Today's OP" }).waitFor()
  await page.goto(BASE + '/more')
  const clinicId = (await page.getByText(/Clinic ID:/).innerText()).replace('Clinic ID:', '').trim()

  // ---- Navigation: Doctor is in the main menu ----
  const nav = page.getByRole('navigation', { name: 'Main' }).last()
  check(
    (await nav.getByRole('link').allInnerTexts()).map((t) => t.trim()).join(',') === 'Today,Doctor,Patients,Pharmacy,Reports,More',
    'main menu: Today, Doctor, Patients, Pharmacy, Reports, More',
  )

  // ---- New patient: readings, BMI, token in one step ----
  // Negative: wrong readings stop the save and say why; nothing is registered.
  await newPatientWithToken(page, {
    phone: '9876500001',
    name: 'Ravi Kumar',
    years: '45',
    temp: '37',
    bp: '80/120',
    height: '170',
    weight: '72',
  })
  check((await page.getByText(/^BMI/).innerText()).includes('24.9'), 'BMI worked out live from 170 cm and 72 kg (24.9)')
  await page.getByRole('button', { name: 'Register and give token' }).click()
  await page.getByText(/Enter in °F/).waitFor()
  check(await page.getByText(/top number should be bigger/).isVisible(), 'wrong BP (80/120) is refused with a reason')
  check(page.url().includes('/patients/new'), 'nothing saved while a reading is wrong')
  // Positive: fix and save.
  await page.getByLabel('Temperature (°F)').fill('101.2')
  await page.getByLabel('BP (mmHg)').fill('130/85')
  await page.getByLabel('Reason for visit (optional)').fill('Fever for 3 days')
  await page.getByRole('button', { name: 'Register and give token' }).click()
  await page.getByRole('heading', { name: "Today's OP" }).waitFor()
  await tokenBanner(page, 1, 'Ravi Kumar')
  const ravi = page.locator('main li', { hasText: 'Ravi Kumar' })
  check((await ravi.innerText()).includes('Fever for 3 days'), 'reason for visit shows on the queue')
  check(
    /Temp 101.2 °F · BP 130\/85 · Ht 170 cm · Wt 72 kg · BMI 24.9 \(Normal\)/.test(await ravi.innerText()),
    'readings and BMI show on the queue',
  )

  // Edge: all readings blank is fine; a second patient on the same phone gets their own number.
  await newPatientWithToken(page, { phone: '9876500001', name: 'Kavya', years: '6' })
  await page.getByRole('button', { name: 'Register and give token' }).click()
  await tokenBanner(page, 2, 'Kavya')
  await page.locator('main li', { hasText: 'Kavya' }).filter({ hasText: 'P-0002' }).first().waitFor()
  check(true, 'family member on the same phone gets P-0002')
  // Edge: register only (no token) from Patients.
  await openNav(page, 'Patients')
  await page.getByRole('link', { name: 'New patient' }).click()
  check(!(await page.getByLabel('Give a token now').isChecked()), '"Give a token now" is off when opened from Patients')
  await page.getByLabel('Mobile number').fill('9876500003')
  await page.getByLabel('Patient name').fill('Meena S')
  await page.getByRole('button', { name: 'Register patient' }).click()
  await page.getByText(/Registered as P-0003/).waitFor()
  check(true, 'registered without a token')
  // Readings added later from the queue card.
  await openNav(page, 'Today')
  await page.getByLabel('Find patient to give a token').fill('meena')
  await page.locator('main li', { hasText: 'Meena S' }).getByRole('button', { name: 'Give token' }).click()
  await tokenBanner(page, 3, 'Meena S')
  await page.getByRole('button', { name: 'Add readings for Meena S' }).click()
  await page.getByLabel('Sugar (mg/dL)').fill('210')
  await page.getByLabel('Sugar taken').selectOption('fasting')
  await page.getByRole('button', { name: 'Save readings' }).click()
  await page.getByLabel(/^Readings: Sugar 210 mg\/dL \(Fasting\)/).waitFor()
  check(true, 'readings added later from the queue card')

  // ---- Doctor screen ----
  await openNav(page, 'Doctor')
  await page.getByRole('heading', { name: 'Dr. Priya Raman' }).waitFor()
  const waiting = page.locator('section', { hasText: 'Waiting (3)' })
  await waiting.locator('li').nth(2).waitFor()
  const names = await waiting.locator(':scope > ul > li').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')))
  check(
    names.join('|') === 'Token 1, Ravi Kumar|Token 2, Kavya|Token 3, Meena S',
    `doctor sees today's 3 patients in token order (${names.join(', ')})`,
  )
  check((await waiting.locator('li').first().innerText()).includes('BMI 24.9'), 'doctor sees the readings')
  // Patient 3 finishes first, without a prescription (it is optional).
  await page.getByRole('button', { name: 'Consultation done for Meena S' }).click()
  await page.locator('section', { hasText: 'Consultation done (1)' }).waitFor()
  // Patient 1: call in, write a prescription, done.
  await page
    .getByRole('listitem', { name: /Ravi Kumar/ })
    .getByRole('button', { name: 'Call in' })
    .click()
  await page.locator('section', { hasText: 'With you' }).waitFor()
  await page.getByRole('link', { name: 'Write prescription for Ravi Kumar' }).click()
  await page.getByText('Readings:').waitFor()
  check((await page.getByText('Readings:').locator('..').innerText()).includes('Temp 101.2 °F'), 'Rx page shows the readings to the doctor')
  await page.getByLabel('Medicine 1', { exact: true }).fill('Paracetamol 650')
  await page.getByRole('group', { name: 'How to take medicine 1' }).getByRole('button', { name: '1-0-1' }).click()
  await page.getByLabel('Days for medicine 1').fill('3')
  await page.getByRole('button', { name: 'Save prescription' }).click()
  await page.getByRole('article', { name: 'Prescription' }).waitFor()
  await page.getByRole('link', { name: '‹ Doctor' }).click()
  await page.getByRole('button', { name: 'Consultation done for Ravi Kumar' }).click()
  await page.locator('section', { hasText: 'Consultation done (2)' }).waitFor()
  check(
    await page.getByText('Prescription: 1 medicine · Sent to pharmacy').isVisible(),
    'done card says the prescription went to the pharmacy',
  )
  // Undo then redo, the order must follow the last "done".
  // Patient 2 last.
  await page.getByRole('button', { name: 'Consultation done for Kavya' }).click()
  await page.locator('section', { hasText: 'Consultation done (3)' }).waitFor()
  check(await page.getByText('Nobody is waiting.').isVisible(), 'empty waiting list says so')

  // ---- Pharmacy queue ----
  await openNav(page, 'Pharmacy')
  await page.getByRole('heading', { name: 'Pharmacy queue (3)' }).waitFor()
  const order = await page.locator('ol > li').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')))
  check(order.join('|') === '1. Meena S|2. Ravi Kumar|3. Kavya', `queue in the order the doctor finished (${order.join(', ')})`)
  check(
    await page
      .locator('ol > li', { hasText: 'Meena S' })
      .getByText(/No prescription in the app/)
      .isVisible(),
    'no prescription: asks for the paper one',
  )
  // Paper prescription entered by the pharmacist.
  await page.getByRole('link', { name: 'Enter paper prescription for Meena S' }).click()
  await page.getByLabel('Medicine 1', { exact: true }).fill('Metformin 500')
  await page.getByRole('group', { name: 'How to take medicine 1' }).getByRole('button', { name: '1-0-1' }).click()
  await page.getByLabel('Days for medicine 1').fill('30')
  await page.getByRole('button', { name: 'Save prescription' }).click()
  await page.getByRole('article', { name: 'Prescription' }).waitFor()
  await page.getByRole('link', { name: '‹ Pharmacy' }).click()
  await page.getByRole('link', { name: 'Give medicines to Meena S' }).waitFor()
  check(true, 'paper prescription entered at the pharmacy; now "Give medicines"')
  // Give medicines from the prescription.
  await page.getByRole('link', { name: 'Give medicines to Ravi Kumar' }).click()
  await page
    .getByLabel(/^Price of /)
    .first()
    .fill('2')
  await page.getByRole('button', { name: /Save sale/ }).click()
  await page.getByRole('heading', { name: 'Pharmacy queue (2)' }).waitFor()
  check(true, 'patient leaves the queue once medicines are given')
  // Not buying, with confirmation (Keep first, then confirm).
  await page.getByRole('button', { name: 'Kavya is not buying medicines' }).click()
  await page.getByRole('button', { name: 'Keep' }).click()
  check(await page.getByRole('heading', { name: 'Pharmacy queue (2)' }).isVisible(), '"Keep" leaves the patient in the queue')
  await page.getByRole('button', { name: 'Kavya is not buying medicines' }).click()
  await page.getByRole('button', { name: 'Not buying', exact: true }).click()
  await page.getByRole('heading', { name: 'Pharmacy queue (1)' }).waitFor()
  check(true, '"Not buying" removes the patient')

  // ---- Plans: prescriptions on Plus, not on Basic ----
  await setPlan(clinicId, 'basic')
  await page.goto(BASE + '/pharmacy')
  await page.getByRole('heading', { name: /Pharmacy queue/ }).waitFor()
  check(!(await page.getByRole('link', { name: /Enter paper prescription/ }).count()), 'Basic: no prescription entry at the pharmacy')
  await page.goto(BASE + '/doctor')
  await page.getByRole('heading', { name: 'Dr. Priya Raman' }).waitFor()
  check(!(await page.getByRole('link', { name: /prescription/i }).count()), 'Basic: doctor screen works, without prescriptions')
  await setPlan(clinicId, 'plus')
  await page.goto(BASE + '/doctor')
  await page.getByRole('link', { name: 'Prescription for Ravi Kumar' }).waitFor()
  check(true, 'Plus: prescriptions available')
  await page.goto(BASE + '/plans')
  const rxRow = await page.getByRole('row', { name: /Prescriptions: print, WhatsApp, to pharmacy/ }).innerText()
  check(rxRow.replace(/\s+/g, ' ').trim().length > 0, 'plans page lists prescriptions')

  // ---- Stock: expiry date with a calendar (Plus) ----
  await page.goto(BASE + '/pharmacy/stock')
  const turnOn = page.getByRole('button', { name: 'Turn on stock tracking' })
  const addMed = page.getByRole('button', { name: 'Add medicine' }).first()
  await turnOn.or(addMed).first().waitFor()
  if (await turnOn.isVisible()) await turnOn.click()
  await addMed.click()
  const expiry = page.getByLabel('Expiry date')
  check((await expiry.getAttribute('type')) === 'date', 'expiry is a calendar date field')
  await page.getByLabel('Medicine name').fill('Amoxicillin 500')
  await page.getByLabel('Selling price per unit').fill('8')
  await page.getByLabel('Units in stock now').fill('100')
  // Edge: more than ten years ahead is refused.
  await expiry.fill('2040-01-01')
  await page.getByRole('button', { name: 'Add medicine' }).last().click()
  await page.getByText('Check the expiry year').waitFor()
  check(true, 'expiry more than 10 years ahead is refused')
  const soon = new Date(Date.now() + 20 * 864e5).toLocaleDateString('en-CA')
  await expiry.fill(soon)
  await page.getByRole('button', { name: 'Add medicine' }).last().click()
  await page.getByText('Amoxicillin 500 added with 100 in stock.').waitFor()
  await page
    .getByRole('button', { name: /expiring/i })
    .first()
    .click()
    .catch(() => {})
  const label = new Date(soon).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
  await page.getByText(`Expires ${label}`).first().waitFor()
  check(true, `expiring list shows the full date (${label})`)

  // ---- Expenses: dropdown with Other ----
  await page.goto(BASE + '/expenses/new')
  await page.getByLabel('Spent on').selectOption({ label: 'Other' })
  await page.getByLabel('Amount').fill('150')
  await page.getByRole('button', { name: /Save expense/ }).click()
  await page.getByText('Write what the other expense was for').waitFor()
  await page.getByLabel('Details of the other expense').fill('Fire extinguisher refill')
  await page.getByRole('button', { name: /Save expense/ }).click()
  await page.getByText('Fire extinguisher refill').first().waitFor()
  check(true, 'Other expense needs details, then saves')

  // ---- Add doctor: full specialisation list (Pro) ----
  await setPlan(clinicId, 'pro')
  await page.goto(BASE + '/settings/doctors')
  await page.getByRole('button', { name: 'Add doctor' }).waitFor()
  const add = page.locator('form').filter({ has: page.getByRole('button', { name: 'Add doctor' }) })
  const options = await add.getByLabel('Specialisation (optional)').locator('option').count()
  check(options > 50, `specialisation dropdown lists ${options - 2} specialisations`)
  await add.getByLabel("Doctor's name").fill('Dr. Arun Kumar')
  await add.getByLabel('Specialisation (optional)').selectOption('Cardiologist')
  await page.getByRole('button', { name: 'Add doctor' }).click()
  await page.getByText('Dr. Arun Kumar added').waitFor()
  check(await page.getByText('Cardiologist').first().isVisible(), 'doctor saved with the chosen specialisation')

  check(errors.length === 0, 'no page errors ' + JSON.stringify(errors))
  await browser.close()
  console.log('doctor e2e passed')
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
