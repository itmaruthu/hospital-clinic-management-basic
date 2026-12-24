// End-to-end check of the expense book with an owner and a staff phone: add, totals by mode
// and category, privacy (staff see only their own), the owner's on/off switch, cancel with a
// reason, earlier days, offline entry.
// Needs: `npm run emulators` and `npm run dev:local` running, and Playwright with Chromium.
// Run: node tests/e2e/expenses.e2e.cjs   (wipes emulator data first; writes screenshots to docs/screenshots)
const { chromium, devices } = require('playwright')
const path = require('node:path')
const { resetEmulators, login, signUpClinic, trackErrors, openNav, check } = require('./helpers.cjs')

const SHOTS = path.join(__dirname, '../../docs/screenshots/')

async function stat(page, label, notEqual) {
  const sel = `main [data-stat="${label}"] dd:nth-child(2)`
  if (notEqual !== undefined) {
    await page.waitForFunction(([s, v]) => document.querySelector(s)?.textContent !== v, [sel, notEqual], { timeout: 10000 })
  }
  return (await page.locator(sel).innerText()).trim()
}

async function openExpenses(page) {
  await openNav(page, 'More')
  await page.getByRole('link', { name: /^Expenses/ }).click()
  await page.getByRole('heading', { name: 'Expenses' }).waitFor()
}

async function addExpense(page, { category, amount, mode, paidTo, note, date }) {
  await openExpenses(page)
  await page.getByRole('link', { name: 'Add expense' }).click()
  await page.getByRole('heading', { name: 'Add expense' }).waitFor()
  await page.getByLabel('Spent on').selectOption({ label: category })
  await page.getByLabel('Amount', { exact: true }).fill(amount)
  if (mode) await page.getByRole('radiogroup', { name: 'Paid by' }).getByRole('radio', { name: mode }).click()
  if (paidTo) await page.getByLabel('Paid to (optional)').fill(paidTo)
  if (note) await page.getByLabel(/Note|Details of the other expense/).fill(note)
  if (date) await page.getByLabel('Date').fill(date)
  await page.getByRole('button', { name: /Save expense/ }).click()
  await page.getByText(/Expense of ₹[\d,]+ saved/).waitFor({ timeout: 15000 })
}

let page
;(async () => {
  await resetEmulators()
  const browser = await chromium.launch()
  const errors = []
  const ownerCtx = await browser.newContext({ ...devices['Pixel 7'] })
  const owner = (page = await ownerCtx.newPage())
  trackErrors(owner, 'owner', errors)

  await signUpClinic(owner, '9800000001', { name: 'Sri Lakshmi Clinic' })
  await openNav(owner, 'More')
  await owner.getByRole('link', { name: /^App logins/ }).click()
  await owner.getByLabel('Name').fill('Ravi')
  await owner.getByLabel('Mobile number').fill('9800000003')
  await owner.getByRole('button', { name: 'Send invite' }).click()
  await owner.getByText('Invited, not joined yet').waitFor()

  const staffCtx = await browser.newContext({ ...devices['Pixel 7'] })
  const staff = await staffCtx.newPage()
  trackErrors(staff, 'staff', errors)
  await login(staff, '9800000003')
  await staff.getByRole('button', { name: /Join Sri Lakshmi Clinic/ }).click()
  await staff.getByRole('heading', { name: "Today's OP" }).waitFor({ timeout: 15000 })

  // Owner: rent and medicine purchase; staff: supplies.
  await openExpenses(owner)
  await owner.getByText('No expenses on this day.').waitFor()
  check(true, 'expense book starts empty')
  await addExpense(owner, { category: 'Rent', amount: '15000', mode: 'UPI', paidTo: 'Landlord', note: 'December rent' })
  await addExpense(owner, { category: 'Medicine purchase', amount: '8200', mode: 'Cash', paidTo: 'Sri Ram Pharma Distributors' })
  check((await stat(owner, 'Spent', '₹0')) === '₹23,200', 'owner: spent today ₹23,200')
  check(/Cash ₹8,200 · UPI ₹15,000/.test(await owner.locator('main [data-stat="Spent"]').innerText()), 'split by payment mode')

  await addExpense(staff, { category: 'Supplies (gloves, syringes, cotton)', amount: '450', paidTo: 'Medplus', note: 'Gloves, cotton' })
  check((await stat(staff, 'Spent', '₹0')) === '₹450', 'staff: sees only own ₹450, not rent or salary')
  check((await staff.locator('main').getByText('Rent', { exact: true }).count()) === 0, 'staff cannot see the owner’s rent entry')

  await owner.getByText('by Ravi').waitFor({ timeout: 10000 })
  check((await stat(owner, 'Spent', '₹23,200')) === '₹23,650', 'owner sees staff entry live, with who entered it')

  // "Other" needs a note.
  await openExpenses(owner)
  await owner.getByRole('link', { name: 'Add expense' }).click()
  await owner.getByLabel('Spent on').selectOption({ label: 'Other' })
  await owner.getByLabel('Amount', { exact: true }).fill('120')
  await owner.getByRole('button', { name: /Save expense/ }).click()
  await owner.getByText('Write what the other expense was for').waitFor()
  check(true, '“Other” asks what it was for')

  await owner.getByLabel('Details of the other expense').fill('Courier')
  await owner.getByRole('button', { name: /Save expense/ }).click()
  await owner.getByText(/Expense of ₹120 saved/).waitFor()
  const yesterday = await owner.evaluate(() => {
    const d = new Date()
    const y = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1)
    return [y.getFullYear(), String(y.getMonth() + 1).padStart(2, '0'), String(y.getDate()).padStart(2, '0')].join('-')
  })
  // Yesterday's electricity bill.
  await addExpense(owner, { category: 'Electricity / water', amount: '2300', mode: 'UPI', date: yesterday })
  await owner.locator('main p[aria-live]').getByText('Yesterday').waitFor()
  await owner.locator('main [data-stat="Spent"]').getByText('₹2,300', { exact: true }).waitFor({ timeout: 10000 })
  check(true, 'backdated expense shows on yesterday')
  await owner.getByRole('button', { name: 'Next day' }).click()
  await owner.locator('main p[aria-live]').getByText('Today', { exact: true }).waitFor()
  check(await owner.getByRole('button', { name: 'Next day' }).isDisabled(), 'cannot go into the future')

  // Month card and category breakdown (yesterday may be last month on the 1st, so only check it exists).
  await owner.getByText(/by category/).waitFor({ timeout: 10000 })
  check(true, 'month by category card shown')
  await owner.screenshot({ path: SHOTS + 'expenses.png', fullPage: true })

  // Cancel with a reason.
  await owner.getByRole('button', { name: 'Cancel Medicine purchase ₹8,200' }).click()
  await owner.getByRole('button', { name: 'Cancel expense' }).click()
  await owner.getByText('Write a short reason').waitFor()
  await owner.getByLabel(/Why cancel this/).fill('Entered on wrong day')
  await owner.getByRole('button', { name: 'Cancel expense' }).click()
  await owner.getByText('Cancelled: Entered on wrong day').waitFor()
  check((await stat(owner, 'Spent', '₹23,770')) === '₹15,570', 'cancelled expense kept but not counted')

  // Owner turns staff expense entry off.
  await openNav(owner, 'More')
  await owner.getByRole('link', { name: /^App logins/ }).click()
  await owner.getByLabel('Staff can record expenses').uncheck()
  await owner.getByText('Saved.').waitFor()
  await openExpenses(staff)
  await staff.getByText('The clinic owner has turned off expense entry for staff.').waitFor({ timeout: 10000 })
  check(!(await staff.getByRole('link', { name: 'Add expense' }).isVisible()), 'staff lose “Add expense” when the owner turns it off')
  await owner.getByLabel('Staff can record expenses').check()
  await staff.getByRole('link', { name: 'Add expense' }).waitFor({ timeout: 10000 })
  check(true, 'and get it back when turned on')

  // Offline expense on the staff phone.
  await staffCtx.setOffline(true)
  page = staff
  await addExpense(staff, { category: 'Supplies (gloves, syringes, cotton)', amount: '60', note: 'Tea for patients' })
  check(await staff.getByText(/will sync when online/).isVisible(), 'offline expense saved on the device')
  await staffCtx.setOffline(false)
  await owner.waitForTimeout(500)
  await openExpenses(owner)
  await owner.getByText('Tea for patients', { exact: false }).waitFor({ timeout: 15000 })
  check(true, 'offline expense reached the owner after reconnecting')

  await browser.close()
  if (errors.length) {
    console.error('Page errors:\n' + errors.join('\n'))
    process.exit(1)
  }
  console.log('expenses e2e passed')
})().catch(async (e) => {
  console.error(e)
  if (page && process.env.FAIL_SHOT) await page.screenshot({ path: process.env.FAIL_SHOT, fullPage: true }).catch(() => {})
  process.exit(1)
})
