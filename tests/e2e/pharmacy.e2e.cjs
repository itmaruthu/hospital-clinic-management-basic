// End-to-end check of pharmacy sales and the dues list: sale for today's OP patient, walk-in
// (must pay in full), credit sale, OP and pharmacy money kept apart, collecting dues.
// Needs: `npm run emulators` and `npm run dev:local` running, and Playwright with Chromium.
// Run: node tests/e2e/pharmacy.e2e.cjs   (wipes emulator data first; writes screenshots to docs/screenshots)
const { chromium, devices } = require('playwright')
const path = require('node:path')
const { resetEmulators, signUpClinic, trackErrors, openNav, registerPatient, check } = require('./helpers.cjs')

const SHOTS = path.join(__dirname, '../../docs/screenshots/')

async function stat(page, label, notEqual) {
  const sel = `main [data-stat="${label}"] dd:nth-child(2)`
  if (notEqual !== undefined) {
    await page.waitForFunction(([s, v]) => document.querySelector(s)?.textContent !== v, [sel, notEqual], { timeout: 10000 })
  }
  return (await page.locator(sel).innerText()).trim()
}

async function giveToken(page, query, name) {
  await openNav(page, 'Today')
  await page.getByLabel('Find patient to give a token').fill(query)
  await page.locator('main li', { hasText: name }).getByRole('button', { name: 'Give token' }).click()
  await page.getByRole('status').filter({ hasText: 'Token' }).getByRole('button', { name: 'Dismiss' }).click()
}

async function saleSaved(page) {
  const banner = page.getByRole('status').filter({ hasText: /Sale PH-\d+ saved/ })
  await banner.waitFor({ timeout: 15000 })
  return (await banner.innerText()).replace(/\s+/g, ' ')
}

async function newSale(page) {
  await openNav(page, 'Pharmacy')
  await page.getByRole('link', { name: 'New sale' }).click()
  await page.getByRole('heading', { name: 'New pharmacy sale' }).waitFor()
}

;let page
;(async () => {
  await resetEmulators()
  const browser = await chromium.launch()
  const errors = []
  const ctx = await browser.newContext({ ...devices['Pixel 7'] })
  page = await ctx.newPage()
  trackErrors(page, 'phone', errors)

  await signUpClinic(page, '9800000001', { name: 'Sri Lakshmi Clinic' })
  await registerPatient(page, { phone: '9876543210', name: 'Lakshmi Devi', years: '34', gender: 'Female' })
  await registerPatient(page, { phone: '9944556677', name: 'Ravi Kumar', years: '61', gender: 'Male' })
  await giveToken(page, 'lakshmi', 'Lakshmi Devi')

  await openNav(page, 'Pharmacy')
  await page.getByText('No sales yet today').waitFor()
  check(true, 'pharmacy starts empty')

  // 1. Sale for one of today's OP patients, one tap.
  await newSale(page)
  await page.getByRole('button', { name: /1 · Lakshmi Devi/ }).click()
  await page.getByLabel('Price of Medicines').fill('480')
  await page.getByRole('button', { name: 'Save sale · received ₹480' }).click()
  const s1 = await saleSaved(page)
  check(/PH-0001/.test(s1) && /Lakshmi Devi/.test(s1) && !/credit/.test(s1), `sale PH-0001 for today's patient (${s1})`)
  check((await stat(page, 'Collected', '₹0')) === '₹480', 'pharmacy Collected ₹480')

  // 2. Walk-in must pay in full.
  await newSale(page)
  await page.getByRole('button', { name: /Walk-in customer/ }).click()
  check(!(await page.getByRole('button', { name: 'Pay later' }).isVisible()), 'walk-in has no Pay later')
  await page.getByLabel('Price of Medicines').fill('120')
  await page.getByLabel('Amount received').fill('100')
  await page.getByRole('button', { name: /Save sale/ }).click()
  await page.getByText(/walk-in customer pays in full/).waitFor()
  check(true, 'walk-in part payment is refused')
  await page.getByLabel('Amount received').fill('120')
  await page.getByRole('radio', { name: 'UPI' }).click()
  await page.getByRole('button', { name: 'Save sale · received ₹120' }).click()
  check(/PH-0002/.test(await saleSaved(page)), 'walk-in sale PH-0002 saved')

  // 3. Credit sale to a patient found by search.
  await newSale(page)
  await page.getByLabel('Find patient').fill('ravi')
  await page.getByRole('button', { name: 'Choose' }).click()
  await page.getByLabel('Price of Medicines').fill('350')
  await page.getByRole('button', { name: 'Pay later' }).click()
  await page.getByRole('button', { name: 'Save sale (unpaid)' }).click()
  const s3 = await saleSaved(page)
  check(/PH-0003/.test(s3) && /₹350 on credit/.test(s3), 'credit sale PH-0003 saved')
  check((await stat(page, 'On credit', '₹0')) === '₹350', 'On credit tile ₹350')
  check((await stat(page, 'Sales')) === '3', '3 sales today')
  await page.screenshot({ path: SHOTS + 'pharmacy.png', fullPage: true })

  // 4. OP bill with a due; OP money stays separate from pharmacy.
  await giveToken(page, 'ravi', 'Ravi Kumar')
  await page.locator('main li').filter({ hasText: 'Ravi Kumar' }).getByRole('link', { name: 'Bill', exact: true }).click()
  await page.getByRole('heading', { name: 'New bill' }).waitFor()
  await page.getByLabel('Amount received').fill('50')
  await page.getByRole('button', { name: 'Save bill · received ₹50' }).click()
  await page.getByRole('status').filter({ hasText: /Bill B-0001 saved/ }).waitFor({ timeout: 15000 })
  check((await stat(page, 'OP collected', '₹0')) === '₹50', 'Today shows OP money only (₹50, not pharmacy ₹600)')

  // 5. Dues list.
  await openNav(page, 'More')
  await page.getByRole('link', { name: /Dues/ }).click()
  await page.getByRole('heading', { name: 'Dues' }).waitFor()
  const totalDue = await stat(page, 'Total due', '₹0')
  check(totalDue === '₹500', `total due ₹500 (OP ₹150 + pharmacy ₹350), got ${totalDue}`)
  check((await stat(page, 'Patients')) === '1', 'one patient owes')
  await page.getByRole('button', { name: /Ravi Kumar/ }).click()
  check(await page.getByRole('link', { name: /PH-0003.*Pharmacy/ }).isVisible(), 'dues show the pharmacy sale')
  check(await page.getByRole('link', { name: /B-0001.*OP/ }).isVisible(), 'dues show the OP bill')
  await page.screenshot({ path: SHOTS + 'dues.png', fullPage: true })

  await page.getByRole('link', { name: /PH-0003/ }).click()
  await page.getByRole('heading', { name: 'Pharmacy sale PH-0003' }).waitFor()
  check(await page.getByRole('link', { name: '‹ Pharmacy' }).isVisible(), 'pharmacy sale page links back to Pharmacy')
  await page.getByRole('button', { name: 'Receive ₹350' }).click()
  await page.getByText(/received \(Cash\)/).waitFor()
  await page.goBack()
  await page.getByRole('heading', { name: 'Dues' }).waitFor()
  check((await stat(page, 'Total due', '₹500')) === '₹150', 'after collecting, ₹150 still due')

  // 6. Sale from the patient profile.
  await page.getByRole('button', { name: /Ravi Kumar/ }).click()
  await page.getByRole('link', { name: /Open patient/ }).click()
  await page.getByRole('link', { name: '+ Pharmacy sale' }).click()
  await page.getByRole('heading', { name: 'New pharmacy sale' }).waitFor()
  check((await page.locator('main').innerText()).includes('P-0002'), 'sale from profile starts with the patient chosen')
  await page.getByLabel('Price of Medicines').fill('90')
  await page.screenshot({ path: SHOTS + 'pharmacy-sale.png', fullPage: true })
  await page.getByRole('button', { name: 'Save sale · received ₹90' }).click()
  check(/PH-0004/.test(await saleSaved(page)), 'sale PH-0004 from the patient profile')

  // 7. Offline sale.
  await ctx.setOffline(true)
  await newSale(page)
  await page.getByRole('button', { name: /Walk-in customer/ }).click()
  await page.getByLabel('Price of Medicines').fill('60')
  await page.getByRole('button', { name: 'Save sale · received ₹60' }).click()
  check(/will sync/.test(await saleSaved(page)), 'offline sale saved on the device')
  await ctx.setOffline(false)
  await page.waitForTimeout(3000)

  await browser.close()
  if (errors.length) {
    console.error('Page errors:\n' + errors.join('\n'))
    process.exit(1)
  }
  console.log('pharmacy e2e passed')
})().catch(async (e) => {
  console.error(e)
  if (page && process.env.FAIL_SHOT) await page.screenshot({ path: process.env.FAIL_SHOT, fullPage: true }).catch(() => {})
  process.exit(1)
})
