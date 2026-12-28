// End-to-end check of billing: bill a visit from the fee list, full / part / later payment,
// receive the balance, the Today "Collected" tile, cancelling with a reason, and an offline bill.
// Needs: `npm run emulators` and `npm run dev:local` running, and Playwright with Chromium.
// Run: node tests/e2e/billing.e2e.cjs   (wipes emulator data first; writes screenshots to docs/screenshots)
const { chromium, devices } = require('playwright')
const path = require('node:path')
const { resetEmulators, signUpClinic, trackErrors, openNav, registerPatient, check } = require('./helpers.cjs')

const SHOTS = path.join(__dirname, '../../docs/screenshots/')

async function collected(page, notEqual) {
  const tile = page.locator('main [data-stat="OP collected"] dd:nth-child(2)')
  if (notEqual !== undefined) {
    await page.waitForFunction(
      (v) => document.querySelector('main [data-stat="OP collected"] dd:nth-child(2)')?.textContent !== v,
      notEqual,
      { timeout: 10000 },
    )
  }
  return tile.innerText()
}

async function giveToken(page, query, name) {
  await openNav(page, 'Today')
  await page.getByLabel('Find patient to give a token').fill(query)
  await page.locator('main li', { hasText: name }).getByRole('button', { name: 'Give token' }).click()
  await page.getByRole('status').filter({ hasText: 'Token' }).waitFor()
  await page.getByRole('status').filter({ hasText: 'Token' }).getByRole('button', { name: 'Dismiss' }).click()
}

function card(page, name) {
  return page
    .locator('main article, main li')
    .filter({ hasText: name })
    .filter({ has: page.getByRole('link', { name: /Bill|B-\d+/ }) })
    .first()
}

async function saved(page) {
  const banner = page.getByRole('status').filter({ hasText: /Bill B-\d+ saved/ })
  await banner.waitFor({ timeout: 15000 })
  return banner.innerText()
}

;(async () => {
  await resetEmulators()
  const browser = await chromium.launch()
  const errors = []
  const ctx = await browser.newContext({ ...devices['Pixel 7'] })
  const page = await ctx.newPage()
  trackErrors(page, 'phone', errors)

  await signUpClinic(page, '9800000001', { name: 'Sri Lakshmi Clinic' })
  await registerPatient(page, { phone: '9876543210', name: 'Lakshmi Devi', years: '34', gender: 'Female' })
  await registerPatient(page, { phone: '9944556677', name: 'Ravi Kumar', years: '61', gender: 'Male' })
  await registerPatient(page, { phone: '9000011111', name: 'Selvam', years: '8', gender: 'Male' })
  await giveToken(page, 'lakshmi', 'Lakshmi Devi')
  await giveToken(page, 'ravi', 'Ravi Kumar')
  await giveToken(page, 'selvam', 'Selvam')

  check((await collected(page)) === '₹0', 'Collected tile starts at ₹0')

  // 1. Full payment, consultation preselected.
  await card(page, 'Lakshmi Devi').getByRole('link', { name: 'Bill' }).click()
  await page.getByRole('heading', { name: 'New bill' }).waitFor()
  await page.getByRole('button', { name: /Save bill · received/ }).waitFor()
  const fullLabel = await page.getByRole('button', { name: /Save bill/ }).innerText()
  check(/received ₹\d/.test(fullLabel), `consultation fee preselected (${fullLabel.trim()})`)
  await page.screenshot({ path: SHOTS + 'bill-new.png' })
  await page.getByRole('button', { name: /Save bill/ }).click()
  const b1 = await saved(page)
  check(/B-0001/.test(b1) && !/due/.test(b1), 'bill B-0001 saved fully paid')
  const fee = (await collected(page, '₹0')).trim()
  check(fee !== '₹0', `Collected tile shows the fee (${fee})`)
  await card(page, 'Lakshmi Devi')
    .getByText(/^Paid ₹/)
    .waitFor({ timeout: 10000 })
  check(true, 'queue card shows Paid badge')

  // 2. Part payment by UPI with an extra charge.
  await card(page, 'Ravi Kumar').getByRole('link', { name: 'Bill' }).click()
  await page.getByRole('heading', { name: 'New bill' }).waitFor()
  // A service from the common list has no fee: the amount is typed.
  await page.getByLabel('Add a service').selectOption({ label: 'IV Cannula' })
  await page.getByLabel('Price of IV Cannula').fill('100')
  await page.getByRole('radio', { name: 'UPI' }).click()
  await page.getByLabel('Amount received').fill('200')
  await page.getByText('will be recorded as due').waitFor()
  await page.getByRole('button', { name: /Save bill · received ₹200/ }).click()
  const b2 = await saved(page)
  check(/B-0002/.test(b2) && /due/.test(b2), `part payment saved with a due (${b2.replace(/\s+/g, ' ')})`)
  await card(page, 'Ravi Kumar')
    .getByText(/^Due ₹/)
    .waitFor({ timeout: 10000 })
  check(true, 'queue card shows Due badge')
  await page
    .locator('main [data-stat="OP collected"]')
    .getByText(/UPI ₹200/)
    .waitFor({ timeout: 10000 })
  check(true, 'Collected tile splits UPI')

  // 3. Receive the balance on the bill page.
  await card(page, 'Ravi Kumar')
    .getByRole('link', { name: /^B-\d+/ })
    .click()
  await page.getByRole('heading', { name: 'Bill B-0002' }).waitFor()
  await page.getByRole('button', { name: /^Receive ₹/ }).click()
  await page.getByText(/received \(Cash\)/).waitFor()
  await page
    .getByText(/^Paid ₹/)
    .first()
    .waitFor()
  check(!(await page.getByRole('heading', { name: 'Receive payment' }).isVisible()), 'balance received; nothing due')
  await page.screenshot({ path: SHOTS + 'bill-page.png', fullPage: true })

  // 4. Cancel a payment needs a reason; bill can be cancelled only after.
  check(
    await page.getByText('To cancel this bill, cancel its payments first.').isVisible(),
    'bill with payments cannot be cancelled directly',
  )
  await page.getByRole('button', { name: 'Cancel', exact: true }).last().click()
  await page.getByRole('button', { name: 'Cancel payment' }).click()
  await page.getByText('Write a short reason').waitFor()
  check(true, 'cancelling a payment asks for a reason')
  await page.getByLabel(/Why cancel this/).fill('Entered twice')
  await page.getByRole('button', { name: 'Cancel payment' }).click()
  await page.getByText('Cancelled: Entered twice').waitFor()
  await page.getByRole('heading', { name: 'Receive payment' }).waitFor()
  check(true, 'cancelled payment kept (struck through) and balance is due again')

  // 5. Pay later, then from the profile.
  await openNav(page, 'Today')
  await card(page, 'Selvam').getByRole('link', { name: 'Bill' }).click()
  await page.getByRole('heading', { name: 'New bill' }).waitFor()
  await page.getByRole('button', { name: 'Pay later' }).click()
  await page.getByRole('button', { name: 'Save bill (unpaid)' }).click()
  check(/B-0003/.test(await saved(page)), 'unpaid bill saved')
  await openNav(page, 'Patients')
  await page.getByLabel('Find a patient').fill('selvam')
  await page.getByText('1 found').waitFor()
  await page.getByRole('link', { name: /Selvam/ }).click()
  await page.getByText(/Total due ₹/).waitFor()
  check(await page.getByRole('link', { name: /B-0003/ }).isVisible(), 'patient profile lists the bill with total due')

  // Cancel the unpaid bill.
  await page.getByRole('link', { name: /B-0003/ }).click()
  await page.getByRole('button', { name: 'Cancel bill' }).click()
  await page.getByLabel(/Why cancel bill/).fill('Patient left without consulting')
  await page.getByRole('button', { name: 'Cancel bill' }).click()
  await page.getByText('Cancelled: Patient left without consulting').waitFor()
  check(true, 'unpaid bill cancelled with a reason')
  await openNav(page, 'Today')
  await card(page, 'Selvam').getByRole('link', { name: 'Bill', exact: true }).waitFor({ timeout: 10000 })
  check(true, 'cancelled bill frees the visit to be billed again')

  // 6. Offline bill.
  await registerPatient(page, { phone: '9123412345', name: 'Meena', years: '40', gender: 'Female' })
  await giveToken(page, 'meena', 'Meena')
  await ctx.setOffline(true)
  await card(page, 'Meena').getByRole('link', { name: 'Bill' }).click()
  await page.getByRole('heading', { name: 'New bill' }).waitFor()
  await page.getByRole('button', { name: /Save bill · received/ }).click()
  const b4 = await saved(page)
  check(/will sync/.test(b4), 'offline bill saved on the device')
  await ctx.setOffline(false)
  await page.waitForTimeout(3000)
  await page.screenshot({ path: SHOTS + 'queue-billing.png', fullPage: true })

  await browser.close()
  if (errors.length) {
    console.error('Page errors:\n' + errors.join('\n'))
    process.exit(1)
  }
  console.log('billing e2e passed')
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
