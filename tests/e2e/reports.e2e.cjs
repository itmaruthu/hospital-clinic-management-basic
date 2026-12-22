// End-to-end check of reports: day close numbers from real OP bills, pharmacy sales and
// expenses; WhatsApp text; Excel (CSV) downloads; print layout; period table.
// Needs: `npm run emulators` and `npm run dev:local` running, and Playwright with Chromium.
// Run: node tests/e2e/reports.e2e.cjs   (wipes emulator data first; writes screenshots to docs/screenshots)
const { chromium, devices } = require('playwright')
const fs = require('node:fs')
const path = require('node:path')
const { resetEmulators, signUpClinic, trackErrors, openNav, registerPatient, check } = require('./helpers.cjs')

const SHOTS = path.join(__dirname, '../../docs/screenshots/')

async function tile(page, label) {
  return (await page.locator(`main [data-stat="${label}"] dd:nth-child(2)`).innerText()).trim()
}

let page
;(async () => {
  await resetEmulators()
  const browser = await chromium.launch()
  const errors = []
  const ctx = await browser.newContext({ ...devices['Pixel 7'], acceptDownloads: true })
  page = await ctx.newPage()
  trackErrors(page, 'owner', errors)

  await signUpClinic(page, '9800000001', { name: 'Sri Lakshmi Clinic' })
  await registerPatient(page, { phone: '9876543210', name: 'Lakshmi Devi', years: '34', gender: 'Female' })
  await registerPatient(page, { phone: '9944556677', name: 'Ravi Kumar', years: '61', gender: 'Male' })

  // Two tokens; Lakshmi pays ₹200 cash; Ravi pays ₹50 of ₹200 by UPI.
  for (const [q, name] of [['lakshmi', 'Lakshmi Devi'], ['ravi', 'Ravi Kumar']]) {
    await openNav(page, 'Today')
    await page.getByLabel('Find patient to give a token').fill(q)
    await page.locator('main li', { hasText: name }).getByRole('button', { name: 'Give token' }).click()
    await page.getByRole('status').filter({ hasText: 'Token' }).getByRole('button', { name: 'Dismiss' }).click()
  }
  await page.locator('main li').filter({ hasText: 'Lakshmi Devi' }).getByRole('link', { name: 'Bill', exact: true }).click()
  await page.getByRole('button', { name: 'Save bill · received ₹200' }).click()
  await page.getByRole('status').filter({ hasText: /Bill B-0001 saved/ }).waitFor({ timeout: 15000 })
  await page.locator('main li').filter({ hasText: 'Ravi Kumar' }).getByRole('link', { name: 'Bill', exact: true }).click()
  await page.getByRole('radio', { name: 'UPI' }).click()
  await page.getByLabel('Amount received').fill('50')
  await page.getByRole('button', { name: 'Save bill · received ₹50' }).click()
  await page.getByRole('status').filter({ hasText: /Bill B-0002 saved/ }).waitFor({ timeout: 15000 })

  // Pharmacy ₹480 by UPI for Lakshmi.
  await openNav(page, 'Pharmacy')
  await page.getByRole('link', { name: 'New sale' }).click()
  await page.getByRole('button', { name: /Lakshmi Devi/ }).click()
  await page.getByLabel('Price of Medicines').fill('480')
  await page.getByRole('radio', { name: 'UPI' }).click()
  await page.getByRole('button', { name: 'Save sale · received ₹480' }).click()
  await page.getByRole('status').filter({ hasText: /Sale PH-0001 saved/ }).waitFor({ timeout: 15000 })

  // Expense ₹100 cash.
  await openNav(page, 'More')
  await page.getByRole('link', { name: /^Expenses/ }).click()
  await page.getByRole('link', { name: 'Add expense' }).click()
  await page.getByRole('radiogroup', { name: 'Category' }).getByRole('radio', { name: 'Supplies' }).click()
  await page.getByLabel('Amount', { exact: true }).fill('100')
  await page.getByRole('button', { name: /Save expense/ }).click()
  await page.getByText(/Expense of ₹100 saved/).waitFor({ timeout: 15000 })

  // ---- Day close ----
  await openNav(page, 'Reports')
  await page.getByRole('heading', { name: /Day close:/ }).waitFor()
  await page.locator('main [data-stat="Total collected"]').waitFor({ timeout: 15000 })
  check((await tile(page, 'Total collected')) === '₹730', 'total collected ₹730 (₹200 + ₹50 + ₹480)')
  check((await tile(page, 'Expenses')) === '₹100', 'expenses ₹100')
  check((await tile(page, 'Net')) === '₹630', 'net ₹630')
  check((await tile(page, 'Cash in hand')) === '₹100', 'cash in hand ₹100 (₹200 cash in − ₹100 cash out)')
  const main = await page.locator('main').innerText()
  check(/Patients \(tokens\)\s+2/.test(main), '2 patients')
  check(/Billed\s+₹400/.test(main) && /OP collected\s+₹250/.test(main), 'OP billed ₹400, collected ₹250')
  check(/Pharmacy collected\s+₹480/.test(main), 'pharmacy ₹480')
  check(/Still due on bills made this day\s+₹150/.test(main), 'still due ₹150')
  await page.screenshot({ path: SHOTS + 'report-day.png', fullPage: true })

  // WhatsApp text.
  const href = await page.getByRole('link', { name: 'Share on WhatsApp' }).getAttribute('href')
  const text = decodeURIComponent(href.split('text=')[1])
  check(text.startsWith('*Sri Lakshmi Clinic*\nDay close: '), 'WhatsApp text starts with clinic and day')
  check(text.includes('OP collected: ₹250 (Cash ₹200 · UPI ₹50)') && text.includes('*Net: ₹630*'), 'WhatsApp text has the numbers')

  // Downloads.
  const [summary] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download day-wise (Excel)' }).click()])
  const sumCsv = fs.readFileSync(await summary.path(), 'utf8')
  check(summary.suggestedFilename().startsWith('Sri-Lakshmi-Clinic_') && summary.suggestedFilename().endsWith('_summary.csv'), `summary file name (${summary.suggestedFilename()})`)
  check(sumCsv.startsWith('\uFEFFDate,Patients') && /\r\nTotal,2,200\.00,50\.00,0\.00,250\.00,0\.00,480\.00/.test(sumCsv), 'summary CSV has the totals')
  const [entries] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download all entries (Excel)' }).click()])
  const entCsv = fs.readFileSync(await entries.path(), 'utf8').trim().split('\r\n')
  check(entCsv.length === 1 + 4, `entries CSV has 3 payments + 1 expense (${entCsv.length - 1})`)
  check(entCsv.some((l) => l.includes('Expense: Supplies') && l.includes('-100.00')), 'expense is negative in entries CSV')

  // Print layout hides the app chrome and the buttons.
  await page.emulateMedia({ media: 'print' })
  check(!(await page.getByRole('navigation', { name: 'Main' }).first().isVisible()), 'print hides the menu')
  check(!(await page.getByRole('link', { name: 'Share on WhatsApp' }).isVisible()), 'print hides share buttons')
  await page.emulateMedia({ media: 'screen' })

  // ---- This month ----
  await page.getByRole('radio', { name: 'This month' }).click()
  await page.getByRole('heading', { name: /Summary:|Day close:/ }).waitFor()
  const isFirst = (await page.getByRole('heading', { name: /Day close:/ }).count()) > 0
  if (!isFirst) {
    await page.getByRole('table').waitFor()
    check(/Total\s+2\s+₹250\s+₹480\s+₹100\s+₹630/.test(await page.getByRole('table').innerText()), 'month table total row')
    await page.screenshot({ path: SHOTS + 'report-month.png', fullPage: true })
  } else {
    check(true, 'month is a single day today (1st of the month)')
  }

  // Custom dates: bad range.
  await page.getByRole('radio', { name: 'Choose dates' }).click()
  await page.getByLabel('From').fill('2026-01-01')
  await page.getByLabel('To').fill('2026-06-30')
  await page.getByText('Choose up to 92 days at a time').waitFor()
  check(true, 'long custom range is refused')

  await browser.close()
  if (errors.length) {
    console.error('Page errors:\n' + errors.join('\n'))
    process.exit(1)
  }
  console.log('reports e2e passed')
})().catch(async (e) => {
  console.error(e)
  if (page && process.env.FAIL_SHOT) await page.screenshot({ path: process.env.FAIL_SHOT, fullPage: true }).catch(() => {})
  process.exit(1)
})
