// End-to-end check of the lab (Pro): set up tests and prices, turn the lab on (menu change),
// order from the doctor's screen, bill, collect, enter results with flags, verify, report,
// HIV consent and privacy, cancel with the bill, and Pro gating. Phone screen.
const { chromium, devices } = require('playwright')
const { BASE, resetEmulators, signUpClinic, trackErrors, openNav, login, check } = require('./helpers.cjs')

const FIRESTORE = 'http://127.0.0.1:8080/v1/projects/demo-clinicdesk/databases/(default)/documents'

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

async function setPrice(page, name, price) {
  await page.goto(BASE + '/lab/tests')
  await page.getByLabel('Find a test').fill(name)
  await page
    .getByRole('link', { name: new RegExp('^' + name.replace(/[()]/g, '\\$&')) })
    .first()
    .click()
  await page.getByLabel('Price').fill(price)
  await page.getByRole('button', { name: 'Save test' }).click()
  await page.getByRole('heading', { name: 'Tests and prices' }).waitFor()
}

async function newPatientWithToken(page, { phone, name, years, gender }) {
  await openNav(page, 'Today')
  await page.getByRole('link', { name: 'New patient' }).click()
  await page.getByLabel('Mobile number').fill(phone)
  await page.getByLabel('Patient name').fill(name)
  await page.getByLabel('Years').fill(years)
  await page.getByRole('radio', { name: gender, exact: true }).click()
  await page.getByRole('button', { name: 'Register and give token' }).click()
  await page.getByRole('heading', { name: "Today's OP" }).waitFor()
}

;(async () => {
  await resetEmulators()
  const browser = await chromium.launch()
  const errors = []
  const page = await (await browser.newContext({ ...devices['Pixel 7'] })).newPage()
  page.setDefaultTimeout(20000)
  trackErrors(page, 'owner', errors)
  await signUpClinic(page, '9800000001')
  await page.goto(BASE + '/more')
  const clinicId = (await page.getByText(/Clinic ID:/).innerText()).replace('Clinic ID:', '').trim()
  const nav = page.getByRole('navigation', { name: 'Main' }).last()
  check(await nav.getByRole('link', { name: 'Reports', exact: true }).isVisible(), 'before the lab is on, Reports is in the phone menu')

  // ---- Set up ----
  await page.getByRole('link', { name: /^Lab Set up tests/ }).click()
  await page.getByRole('heading', { name: 'Set up the lab' }).waitFor()
  check(await page.getByRole('button', { name: 'Turn on the lab' }).isDisabled(), 'cannot turn on the lab before any test has a price')
  // Negative: offering a test needs a price.
  await page.goto(BASE + '/lab/tests')
  await page.getByRole('link', { name: /^Complete Blood Count/ }).click()
  await page.getByRole('button', { name: 'Save test' }).click()
  await page.getByText('Enter the price to offer this test').waitFor()
  await page.getByLabel('Price').fill('abc')
  await page.getByRole('button', { name: 'Save test' }).click()
  await page.getByText('Enter the price in rupees, like 250').waitFor()
  check(true, 'price is required and must be rupees')
  // Own normal range for haemoglobin; low above high is refused.
  await page.getByLabel('Price').fill('300')
  await page.getByLabel('Own low for Haemoglobin').fill('16')
  await page.getByLabel('Own high for Haemoglobin').fill('12')
  await page.getByRole('button', { name: 'Save test' }).click()
  await page.getByText('Low must be below high').waitFor()
  await page.getByLabel('Own low for Haemoglobin').fill('12')
  await page.getByLabel('Own high for Haemoglobin').fill('16')
  await page.getByRole('button', { name: 'Save test' }).click()
  await page.getByRole('heading', { name: 'Tests and prices' }).waitFor()
  check(await page.getByRole('link', { name: /Complete Blood Count.*₹300/ }).isVisible(), 'CBC offered at ₹300 with own Hb range')
  await setPrice(page, 'Dengue', '600')
  await setPrice(page, 'HIV', '400')
  // Own test.
  await page.getByRole('link', { name: 'Add own test' }).click()
  await page.getByLabel('Test name').fill('Serum iron')
  await page.getByLabel('Unit (optional)').fill('µg/dL')
  await page.getByLabel('Normal from').fill('60')
  await page.getByLabel('Normal up to').fill('170')
  await page.getByLabel('Price').fill('250')
  await page.getByRole('button', { name: 'Save test' }).click()
  await page.getByRole('link', { name: /Serum iron.*₹250/ }).waitFor()
  check(true, 'own test added with its range and price')

  await page.goto(BASE + '/lab')
  await page.getByRole('button', { name: 'Turn on the lab' }).click()
  await page.getByRole('link', { name: 'New lab order' }).waitFor()
  check(await nav.getByRole('link', { name: 'Lab', exact: true }).isVisible(), 'Lab is in the phone menu')
  check(!(await nav.getByRole('link', { name: 'Reports', exact: true }).isVisible()), 'Reports left the phone menu')
  await openNav(page, 'More')
  await page.getByRole('link', { name: /^Reports Day close/ }).waitFor()
  check(true, 'Reports is in More')

  // ---- Order from the doctor's screen ----
  await newPatientWithToken(page, { phone: '9876500001', name: 'Lakshmi', years: '34', gender: 'Female' })
  await openNav(page, 'Doctor')
  await page.getByRole('link', { name: 'Order lab tests for Lakshmi' }).click()
  await page.getByRole('heading', { name: 'New lab order' }).waitFor()
  check((await page.locator('main').innerText()).includes('Token 1'), 'order is linked to today’s token')
  await page.getByRole('checkbox', { name: /Complete Blood Count/ }).check()
  await page.getByRole('checkbox', { name: /HIV/ }).check()
  check(await page.getByText('Lab bill').isVisible(), 'bill appears with the chosen tests')
  await page.getByRole('button', { name: /^Save order/ }).click()
  await page.getByText('Record the consent, or remove the HIV test').waitFor()
  check(page.url().includes('/lab/new'), 'HIV needs consent: nothing saved without it')
  await page.getByRole('checkbox', { name: /HIV/ }).uncheck()
  await page.getByRole('button', { name: /^Save order · received ₹300/ }).click()
  await page.getByText(/LB-0001 saved for Lakshmi, ₹300 received/).waitFor()
  check(true, 'order LB-0001 saved with ₹300 paid')

  // ---- Collect, results, verify, give ----
  await page.getByRole('button', { name: 'Sample collected' }).click()
  await page.getByLabel('Haemoglobin (g/dL)').waitFor()
  check((await page.getByText('Normal: 12 – 16').count()) === 1, 'own Hb range shown for a female patient')
  await page.getByRole('button', { name: 'Save results' }).click()
  await page.getByText('Enter the result').first().waitFor()
  check(true, 'every result is required')
  const values = {
    'Haemoglobin (g/dL)': '10.2',
    'Total WBC count (TLC) (cells/µL)': '7,800',
    'Neutrophils (%)': '60',
    'Lymphocytes (%)': '30',
    'Monocytes (%)': '6',
    'Eosinophils (%)': '3',
    'Basophils (%)': '1',
    'RBC count (million/µL)': '4.1',
    'PCV / Haematocrit (%)': '33',
    'MCV (fL)': '80',
    'MCH (pg)': '25',
    'MCHC (g/dL)': '31',
    'Platelet count (cells/µL)': '45000',
  }
  for (const [label, v] of Object.entries(values)) await page.getByLabel(label, { exact: true }).fill(v)
  check(await page.getByText('Critical low: tell the doctor now').isVisible(), 'platelets 45,000 marked critical')
  await page.getByLabel('Haemoglobin (g/dL)').fill('ten')
  await page.getByRole('button', { name: 'Save results' }).click()
  await page.getByText('Enter a number, like 12.5').waitFor()
  await page.getByLabel('Haemoglobin (g/dL)').fill('10.2')
  await page.getByLabel('Note on the report (optional)').fill('Repeat platelets tomorrow')
  await page.getByRole('button', { name: 'Save results' }).click()
  await page.getByText('Results saved. Check them and verify.').waitFor()
  const report = page.getByRole('article', { name: 'Lab report' })
  check((await report.innerText()).includes('Not verified yet'), 'report shows not verified')
  check(!(await page.getByRole('link', { name: 'Send on WhatsApp' }).count()), 'no WhatsApp before verifying')
  await page.getByRole('button', { name: 'Verify results' }).click()
  await page.getByText('Verified. The report can be given.').waitFor()
  const text = await report.innerText()
  check(/10\.2\s*L/.test(text) && /45000\s*L/.test(text), 'low haemoglobin and platelets marked L on the report')
  check(text.includes('Verified by Dr. Priya Raman'), 'report signed by the verifying doctor')
  const wa = await page.getByRole('link', { name: 'Send on WhatsApp' }).getAttribute('href')
  check(
    wa.startsWith('https://wa.me/919876500001?text=') && decodeURIComponent(wa).includes('Haemoglobin: 10.2 g/dL (Low)'),
    'report goes to the patient’s WhatsApp with flags',
  )
  await page.getByRole('button', { name: 'Report given' }).click()
  await page.getByText('Report given.').waitFor()
  // Correcting a verified report needs a reason and is verified again.
  await page.getByRole('button', { name: 'Correct results' }).click()
  await page.getByLabel('Haemoglobin (g/dL)').fill('10.4')
  await page.getByRole('button', { name: 'Save results' }).click()
  await page.getByText('Write what was wrong').waitFor()
  await page.getByLabel('Why are the results being corrected?').fill('Typing mistake')
  await page.getByRole('button', { name: 'Save results' }).click()
  await page.getByText(/corrected: Typing mistake/).waitFor()
  await page.getByRole('button', { name: 'Verify results' }).waitFor()
  check(true, 'corrected report must be verified again')

  // ---- Doctor screen and patient page show it ----
  await openNav(page, 'Doctor')
  await page.getByText(/Lab LB-0001/).waitFor()
  check(
    (await page.locator('main li', { hasText: 'Lakshmi' }).innerText()).includes('Results ready to check'),
    'doctor screen shows the lab status',
  )

  // ---- Staff: HIV with consent, privacy; cancel with bill ----
  await openNav(page, 'More')
  await page.getByRole('link', { name: /^App logins/ }).click()
  await page.getByLabel('Name').fill('Ravi')
  await page.getByLabel('Mobile number').fill('9800000003')
  await page.getByRole('button', { name: 'Send invite' }).click()
  await page.getByText('Invited, not joined yet').waitFor()
  const desk = await (await browser.newContext({ ...devices['Pixel 7'] })).newPage()
  desk.setDefaultTimeout(20000)
  trackErrors(desk, 'desk', errors)
  await login(desk, '9800000003')
  await desk.getByRole('button', { name: /Join Sri Lakshmi Clinic/ }).click()
  await desk.getByRole('heading', { name: "Today's OP" }).waitFor()
  await desk.goto(BASE + '/lab/new')
  await desk.getByLabel('Find patient').fill('Lakshmi')
  await desk.getByRole('button', { name: 'Choose' }).click()
  await desk.getByRole('checkbox', { name: /HIV/ }).check()
  await desk.getByRole('checkbox', { name: 'The patient was counselled and agrees to the test' }).check()
  await desk.getByLabel('Amount received').fill('0')
  await desk.getByRole('button', { name: /^Save order \(unpaid\)/ }).click()
  await desk.getByText(/LB-0002 saved for Lakshmi, not paid yet/).waitFor()
  check(true, 'desk orders HIV with recorded consent, unpaid')
  await desk.getByRole('button', { name: 'Sample collected' }).click()
  await desk.getByText('Only the owner and doctors enter and see its result.').waitFor()
  check(!(await desk.getByRole('button', { name: 'Save results' }).count()), 'desk cannot enter a confidential result')
  await desk.goto(BASE + '/lab')
  await desk.getByText(/Results to enter \(1\)/).waitFor()
  check((await desk.locator('main').innerText()).includes('Confidential test'), 'lab list hides the confidential test name')

  // Cancel LB-0002 through its bill.
  await page.goto(BASE + '/lab')
  await page.getByRole('link', { name: /LB-0002/ }).click()
  await page.getByRole('link', { name: /LB-0002 · ₹400/ }).click()
  await page.getByRole('button', { name: 'Cancel bill' }).click()
  await page.getByLabel(/Why cancel bill/).fill('Patient will test later')
  await page.getByRole('button', { name: 'Cancel bill' }).click()
  await page.getByText('Cancelled: Patient will test later').waitFor()
  await page.goto(BASE + '/lab')
  await page.getByText('Done today').waitFor()
  check((await page.locator('main').innerText()).includes('Cancelled'), 'cancelling the bill cancels the lab order')

  // ---- Reports ----
  await page.goto(BASE + '/reports')
  await page.getByText('Lab collected').waitFor()
  check(true, 'reports show lab money')

  // ---- Pro only ----
  await setPlan(clinicId, 'plus')
  await page.goto(BASE + '/lab')
  await page.locator('[data-upsell]').waitFor()
  check(!(await nav.getByRole('link', { name: 'Lab', exact: true }).count()), 'Plus: Lab leaves the menu and shows the Pro upsell')
  check(await nav.getByRole('link', { name: 'Reports', exact: true }).isVisible(), 'Plus: Reports is back in the menu')

  check(errors.length === 0, 'no page errors ' + JSON.stringify(errors))
  await browser.close()
  console.log('lab e2e passed')
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
