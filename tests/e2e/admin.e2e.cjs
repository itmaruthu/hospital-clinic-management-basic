// End-to-end check of step 9: the owner's activity log and backup, the platform admin panel
// (granted with scripts/set-admin.cjs), and the plan lock/banner seen by the clinic live.
// Needs: `npm run emulators` and `npm run dev:local` running, and Playwright with Chromium.
// Run: node tests/e2e/admin.e2e.cjs   (wipes emulator data first; writes screenshots to docs/screenshots)
const { chromium, devices } = require('playwright')
const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')
const { BASE, resetEmulators, login, signUpClinic, trackErrors, openNav, check } = require('./helpers.cjs')

const SHOTS = path.join(__dirname, '../../docs/screenshots/')

async function openMore(page, link) {
  await openNav(page, 'More')
  await page.getByRole('link', { name: new RegExp('^' + link) }).click()
}

let page
;(async () => {
  await resetEmulators()
  const browser = await chromium.launch()
  const errors = []
  const ownerCtx = await browser.newContext({ ...devices['Pixel 7'], acceptDownloads: true })
  const owner = (page = await ownerCtx.newPage())
  trackErrors(owner, 'owner', errors)

  // 1. A cancelled expense lands in the activity log, with who and why.
  await signUpClinic(owner, '9800000001', { name: 'Sri Lakshmi Clinic' })
  await openMore(owner, 'Expenses')
  await owner.getByRole('link', { name: 'Add expense' }).click()
  await owner.getByLabel('Spent on').selectOption('supplies')
  await owner.getByLabel('Amount', { exact: true }).fill('450')
  await owner.getByRole('button', { name: /Save expense/ }).click()
  await owner.getByText(/Expense of ₹450 saved/).waitFor({ timeout: 15000 })
  await owner.getByRole('button', { name: 'Cancel Supplies (gloves, syringes, cotton) ₹450' }).click()
  await owner.getByLabel(/Why cancel/).fill('Entered twice')
  await owner.getByRole('button', { name: 'Cancel expense' }).click()
  await owner.getByText('Cancelled: Entered twice').waitFor({ timeout: 15000 })

  await openMore(owner, 'Activity log')
  await owner.getByRole('heading', { name: 'Activity' }).waitFor()
  const entry = owner.locator('[data-action="expense.cancel"]')
  await entry.waitFor({ timeout: 10000 })
  const text = await entry.innerText()
  check(
    /Expense cancelled/.test(text) && /Reason: Entered twice/.test(text) && /Dr\. Priya Raman/.test(text) && /₹450/.test(text),
    'activity log shows the cancelled expense, reason, who and amount',
  )
  await owner.getByRole('radio', { name: 'Staff & settings' }).click()
  await owner.getByText('Nothing of this kind').waitFor()
  check(true, 'activity filters by kind')
  await owner.getByRole('radio', { name: 'All' }).click()
  await owner.screenshot({ path: SHOTS + 'activity.png' })

  // 2. Backup downloads everything as JSON.
  await openMore(owner, 'Backup')
  const [download] = await Promise.all([
    owner.waitForEvent('download'),
    owner.getByRole('button', { name: 'Download full backup' }).click(),
  ])
  const file = await download.path()
  const backup = JSON.parse(fs.readFileSync(file, 'utf8'))
  check(backup.format === 'clinicdesk-backup' && backup.clinic.name === 'Sri Lakshmi Clinic', 'backup file names the clinic')
  check(backup.collections.expenses.length === 1 && backup.collections.expenses[0].status === 'cancelled', 'backup holds the expense')
  check(backup.collections.audit.length >= 1 && backup.collections.services.length > 0, 'backup holds the activity log and fee list')
  check(/^\d{4}-\d{2}-\d{2}T/.test(backup.collections.expenses[0].createdAt), 'dates are readable ISO text')
  await owner.locator('[data-count="patients"]').waitFor()
  check(true, 'backup lists what was included')

  // 2b. Feedback from the clinic.
  await openMore(owner, 'Help & feedback')
  await owner.getByLabel(/What is slow, confusing/).fill('Please add a printed receipt')
  await owner.getByRole('button', { name: 'Send feedback' }).click()
  await owner.getByText(/Sent\. Thank you\./).waitFor({ timeout: 10000 })
  check(/\d+\.\d+\.\d+/.test(await owner.locator('[data-version]').innerText()), 'help page shows the app version')
  await owner.screenshot({ path: SHOTS + 'help.png' })

  // 3. The platform admin. Not an admin until the claim is set.
  const adminCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  const admin = await adminCtx.newPage()
  trackErrors(admin, 'admin', errors)
  await login(admin, '9800000099')
  await admin.getByRole('heading', { name: 'Set up your clinic' }).waitFor()
  await admin.goto(BASE + '/admin')
  await admin.getByRole('heading', { name: 'Not an admin' }).waitFor()
  check(true, 'an ordinary login cannot open the admin panel')
  execFileSync('node', [path.join(__dirname, '../../scripts/set-admin.cjs'), '--emulator', '9800000099'], { stdio: 'inherit' })
  await admin.getByRole('button', { name: 'Check again' }).click()
  const row = admin.locator('[data-clinic="Sri Lakshmi Clinic"]')
  await row.waitFor({ timeout: 10000 })
  check(/Free trial · 30 days left/.test(await row.innerText()), 'admin sees the clinic on a 30-day trial')
  check(
    /Dr\. Priya Raman/.test(await row.innerText()) && /98000 00001|9800000001/.test(await row.innerText()),
    'admin sees doctor and owner phone',
  )
  check(/0 tokens today/.test(await row.innerText()), 'admin sees tokens given today')
  await admin.screenshot({ path: SHOTS + 'admin.png' })
  await admin.getByRole('tab', { name: 'Feedback' }).click()
  const fb = admin.locator('[data-feedback]').first()
  await fb.waitFor({ timeout: 10000 })
  check(
    /Please add a printed receipt/.test(await fb.innerText()) &&
      /Sri Lakshmi Clinic · Dr\. Priya Raman \(owner\)/.test(await fb.innerText()),
    'admin reads the clinic’s feedback',
  )
  await admin.getByRole('tab', { name: 'Problems' }).click()
  await admin.getByText('No problems reported.').waitFor()
  check(true, 'no problems reported during the run')
  await admin.getByRole('tab', { name: 'Clinics' }).click()

  // 4. Suspend: the clinic's app locks at once; data stays downloadable.
  await row.getByRole('button').first().click()
  await row.getByRole('button', { name: 'Suspend' }).click()
  await row.getByText('Suspended.').waitFor()
  await owner.getByRole('heading', { name: 'Account paused' }).waitFor({ timeout: 15000 })
  check(await owner.getByRole('button', { name: 'Download full backup' }).isVisible(), 'locked clinic can still download its backup')
  await owner.screenshot({ path: SHOTS + 'plan-locked.png' })

  // 5. Turn back on, then mark paid until 3 days from now: the owner gets a reminder strip.
  await admin.locator('[data-clinic="Sri Lakshmi Clinic"]').getByRole('button', { name: 'Turn back on' }).click()
  await owner.getByRole('heading', { name: 'Account paused' }).waitFor({ state: 'detached', timeout: 15000 })
  await openNav(owner, 'Today')
  await owner.getByRole('heading', { name: "Today's OP" }).waitFor()
  check(true, 'turning it back on unlocks the app')
  const soon = new Date(Date.now() + 3 * 86_400_000)
  const iso = `${soon.getFullYear()}-${String(soon.getMonth() + 1).padStart(2, '0')}-${String(soon.getDate()).padStart(2, '0')}`
  const r2 = admin.locator('[data-clinic="Sri Lakshmi Clinic"]')
  await r2.getByLabel('Paid until').fill(iso)
  await r2.getByLabel('Plan').selectOption('plus')
  await r2.getByLabel('Note (optional)').fill('₹4,990 by UPI')
  await r2.getByRole('button', { name: 'Mark paid' }).click()
  await r2.getByText('Marked as paid (Plus).').waitFor()
  await owner.locator('[data-plan-banner="ending"]').waitFor({ timeout: 15000 })
  check(/Plan renews in [34] days/.test(await owner.locator('[data-plan-banner]').innerText()), 'owner sees “plan renews in 3 days”')
  await openNav(owner, 'More')
  check(/^Plus · Paid until /.test(await owner.locator('[data-plan]').innerText()), 'More shows the plan and paid-until date')
  await admin.reload()
  await admin.locator('[data-stat="Paying"]').getByText('1').waitFor({ timeout: 10000 })
  check(true, 'admin totals count the paying clinic')

  await browser.close()
  if (errors.length) {
    console.error('Page errors:\n' + errors.join('\n'))
    process.exit(1)
  }
  console.log('admin e2e passed')
})().catch(async (e) => {
  console.error(e)
  if (page && process.env.FAIL_SHOT) await page.screenshot({ path: process.env.FAIL_SHOT, fullPage: true }).catch(() => {})
  process.exit(1)
})
