// End-to-end check of the staff register, attendance, advances, payroll and payslips (Pro),
// with positive, negative and edge cases, on a phone screen.
const { chromium, devices } = require('playwright')
const { BASE, resetEmulators, signUpClinic, trackErrors, check } = require('./helpers.cjs')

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

// The app uses the device's own date; the test browser runs in the same time zone as this script.
const d = new Date()
const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const month = today.slice(0, 7)

async function addStaff(page, { name, job, phone = '', weeklyOff, login, payType, amount, free }) {
  await page.goto(BASE + '/staff/new')
  await page.getByLabel('Name').fill(name)
  await page.getByLabel('Job').selectOption({ label: job })
  if (phone) await page.getByLabel('Mobile number (optional)').fill(phone)
  if (weeklyOff) await page.getByLabel('Weekly off').selectOption({ label: weeklyOff })
  if (login) await page.getByLabel('App login (optional)').selectOption({ label: login })
  if (payType) await page.getByLabel('Paid').selectOption({ label: payType })
  if (amount) await page.getByLabel(/^(Salary per month|Wage per day)/).fill(amount)
  if (free) await page.getByLabel(/Leave days allowed/).fill(free)
  await page.getByRole('button', { name: 'Add to staff' }).click()
  await page.getByText(`${name} added to the staff register.`).waitFor()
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
  check(await page.getByRole('link', { name: /Staff & attendance/ }).isVisible(), 'More lists Staff & attendance')
  check(await page.getByRole('link', { name: /App logins/ }).isVisible(), 'app login invites are now called App logins')

  // ---- Register: negative then positive ----
  await page.goto(BASE + '/staff')
  await page.getByText('Add the people who work here').waitFor()
  check(true, 'empty register explains what to do')
  await page.goto(BASE + '/staff/new')
  await page.getByLabel('Mobile number (optional)').fill('12345')
  await page.getByRole('button', { name: 'Add to staff' }).click()
  await page.getByText('Enter the name').waitFor()
  check(await page.getByText('Choose the job').last().isVisible(), 'name and job are required')
  check(await page.getByText('Enter a 10-digit mobile number, or leave it empty').isVisible(), 'wrong phone refused')
  await page.getByLabel('Name').fill('Selvi R')
  await page.getByLabel('Job').selectOption({ label: 'Nurse' })
  await page.getByLabel('Mobile number (optional)').fill('')
  await page.getByLabel(/^Salary per month/).fill('15500.50')
  await page.getByRole('button', { name: 'Add to staff' }).click()
  await page.getByText('Enter whole rupees, like 12000').waitFor()
  check(true, 'salary must be whole rupees')
  await page.getByLabel(/^Salary per month/).fill('15500')
  await page.getByLabel(/Leave days allowed/).fill('1')
  await page.getByRole('button', { name: 'Add to staff' }).click()
  await page.getByText('Selvi R added to the staff register.').waitFor()
  check(true, 'nurse added with a monthly salary and 1 free leave')
  await addStaff(page, { name: 'Murugan', job: 'Helper / cleaner', weeklyOff: 'No fixed weekly off', payType: 'Daily wage', amount: '600' })
  await addStaff(page, { name: 'Priya Raman', job: 'Doctor', login: 'Dr. Priya Raman (Owner)' })
  check(true, 'helper on daily wage, and the owner linked to their own login')

  // ---- Attendance register ----
  await page.goto(BASE + '/staff')
  await page.getByRole('heading', { name: 'Staff & attendance' }).waitFor()
  await page.getByRole('button', { name: "I'm here" }).click()
  await page.getByText(/You checked in at/).waitFor()
  check(true, '"I\'m here" records the time for the linked login')
  await page.getByRole('link', { name: 'Mark attendance' }).click()
  await page.getByRole('radiogroup', { name: 'Attendance for Selvi R' }).getByRole('radio', { name: 'Absent' }).click()
  await page.getByRole('radiogroup', { name: 'Attendance for Murugan' }).getByRole('radio', { name: 'Half day' }).click()
  await page.getByRole('radiogroup', { name: 'Attendance for Selvi R' }).getByRole('radio', { name: 'Absent', checked: true }).waitFor()
  await page.getByRole('radiogroup', { name: 'Attendance for Murugan' }).getByRole('radio', { name: 'Half day', checked: true }).waitFor()
  check(true, 'absent and half day marked with one tap each')
  // Tapping again clears the mark.
  await page.getByRole('radiogroup', { name: 'Attendance for Murugan' }).getByRole('radio', { name: 'Half day' }).click()
  await page
    .getByRole('radiogroup', { name: 'Attendance for Murugan' })
    .getByRole('radio', { checked: true })
    .waitFor({ state: 'detached' })
  check(true, 'tapping a marked choice clears it')
  await page.getByRole('radiogroup', { name: 'Attendance for Murugan' }).getByRole('radio', { name: 'Half day' }).click()
  await page.getByRole('radiogroup', { name: 'Attendance for Murugan' }).getByRole('radio', { name: 'Half day', checked: true }).waitFor()
  await page.getByRole('button', { name: 'Confirm the rest as shown' }).click()
  await page.getByText('not marked yet').waitFor({ state: 'detached' })
  check(true, '"Confirm the rest" marks everyone not marked')
  await page.goto(BASE + '/staff')
  const selviRow = page.locator('main li', { hasText: 'Selvi R' })
  check((await selviRow.innerText()).includes('Absent'), 'Today list shows Absent for Selvi')

  // ---- Staff page: calendar, advance ----
  await selviRow.getByRole('link').click()
  await page.getByRole('listitem', { name: `${Number(today.slice(8))}: Absent` }).waitFor()
  check(true, "month calendar shows today's absence")
  await page.getByRole('button', { name: 'Give advance' }).click()
  await page.getByLabel('Amount').fill('0')
  await page.getByRole('button', { name: 'Give advance' }).last().click()
  await page.getByText('Enter whole rupees, like 2000').waitFor()
  await page.getByLabel('Amount').fill('1000')
  await page.getByRole('button', { name: 'Give advance' }).last().click()
  await page.getByText(/Advance of ₹1,000 recorded/).waitFor()
  check(await page.getByText('Outstanding: ₹1,000').isVisible(), 'advance recorded and shown as outstanding')

  // ---- Payroll ----
  await page.goto(BASE + `/payroll?month=${month}`)
  await page.getByRole('heading', { name: 'Payroll' }).waitFor()
  check(await page.getByText(/This month is not over/).isVisible(), 'paying the current month warns it is not over')
  const selvi = page.getByRole('listitem', { name: 'Selvi R' })
  await selvi.getByRole('button', { name: 'Pay Selvi R' }).click()
  check((await selvi.getByLabel('Advance to recover').inputValue()) === '1000', 'outstanding advance is filled in to recover')
  await selvi.getByLabel('Other deduction').fill('135')
  await selvi.getByRole('button', { name: /^Mark paid/ }).click()
  await selvi.getByText(/Write what it is for/).waitFor()
  check(true, 'a deduction needs a reason')
  await selvi.getByLabel('Advance to recover').fill('5000')
  await selvi.getByLabel('Deduction is for').fill('Professional tax')
  await selvi.getByRole('button', { name: /^Mark paid/ }).click()
  await selvi.getByText('Only 1000 is outstanding').waitFor()
  check(true, 'cannot recover more advance than given')
  await selvi.getByLabel('Advance to recover').fill('1000')
  await selvi.getByRole('button', { name: /^Mark paid/ }).click()
  await page.getByRole('article', { name: 'Payslip' }).waitFor()
  const slip = await page.getByRole('article', { name: 'Payslip' }).innerText()
  check(/Less advance/.test(slip) && /Less Professional tax/.test(slip), 'payslip shows the advance and professional tax')
  check(
    /wa\.me\/\?text=.*Salary%20slip/.test(await page.getByRole('link', { name: 'Send on WhatsApp' }).getAttribute('href')),
    'payslip can be sent on WhatsApp',
  )
  await page.getByRole('link', { name: '‹ Payroll' }).click()
  await page
    .getByRole('listitem', { name: 'Selvi R' })
    .getByText(/^Paid ₹/)
    .waitFor()
  check(true, 'payroll shows Selvi as paid')
  check(
    await page.getByRole('listitem', { name: 'Priya Raman' }).getByRole('link', { name: 'Add pay' }).isVisible(),
    'no pay set: asks to add pay',
  )

  // Salary and advance are in Expenses.
  await page.goto(BASE + '/expenses')
  await page
    .getByText(/Salary advance/)
    .first()
    .waitFor()
  await page
    .getByText(/Salary for/)
    .first()
    .waitFor()
  check(true, 'advance and salary are booked in Expenses')

  // Cancel the payslip (paid by mistake): needs a reason; then the month can be paid again.
  await page.goto(BASE + `/payroll?month=${month}`)
  await page
    .getByRole('listitem', { name: 'Selvi R' })
    .getByRole('link', { name: /Payslip/ })
    .click()
  await page.getByRole('button', { name: 'Cancel payslip' }).click()
  await page.getByRole('button', { name: 'Cancel payslip' }).last().click()
  await page.getByText('Write why this payslip is cancelled').waitFor()
  await page.getByLabel(/Why cancel/).fill('Paid twice')
  await page.getByRole('button', { name: 'Cancel payslip' }).last().click()
  await page.getByText('Cancelled: Paid twice').waitFor()
  await page.goto(BASE + `/payroll?month=${month}`)
  await page.getByRole('listitem', { name: 'Selvi R' }).getByRole('button', { name: 'Pay Selvi R' }).waitFor()
  check(true, 'cancelled payslip: the month can be paid again')

  // ---- Plans: Pro only ----
  await setPlan(clinicId, 'plus')
  await page.goto(BASE + '/staff')
  await page.locator('[data-upsell]').waitFor()
  check(true, 'Plus: staff and payroll show the Pro upsell')

  check(errors.length === 0, 'no page errors ' + JSON.stringify(errors))
  await browser.close()
  console.log('staff e2e passed')
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
