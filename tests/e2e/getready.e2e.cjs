// The public page (plans and prices, a day at the clinic) and the owner's "Get your clinic ready" list.
const REPO = '/home/user/hospital-clinic-management-basic'
const { chromium, devices } = require('playwright')
const { resetEmulators, signUpClinic, BASE, openNav } = require(REPO + '/tests/e2e/helpers.cjs')
let failed = 0
const check = (ok, msg) => {
  if (!ok) failed++
  console.log((ok ? '✓ ' : '✗ ') + msg)
}
;(async () => {
  await resetEmulators()
  const browser = await chromium.launch()
  const ctx = await browser.newContext({ ...devices['Pixel 7'] })
  const p = await ctx.newPage()
  p.setDefaultTimeout(15000)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))

  // ---- Public page ----
  await p.goto(BASE)
  await p.getByRole('heading', { level: 1, name: /doctor’s desk, pharmacy/ }).waitFor()
  check(await p.getByRole('heading', { name: 'A day at your clinic' }).isVisible(), 'public page shows a day at the clinic')
  const plans = p.locator('section[aria-labelledby="plans"]')
  const planText = await plans.innerText()
  check(/Basic[\s\S]*₹499[\s\S]*Plus[\s\S]*₹799[\s\S]*Pro[\s\S]*₹999/.test(planText), 'plans show Basic ₹499, Plus ₹799, Pro ₹999 a month')
  check(planText.includes('₹4,990 a year'), 'yearly price is shown')
  check(
    (await p.locator('main').innerText()).includes('After the trial, plans are ₹499, ₹799 or ₹999 a month.'),
    'price line under the trial button',
  )
  check(!(await p.getByText('Prescriptions and case notes').count()), '"does not do yet" no longer lists prescriptions')

  // ---- Get your clinic ready ----
  await signUpClinic(p, '9800000001')
  const card = p.locator('section[aria-labelledby="get-ready"]')
  await card.waitFor()
  check((await card.innerText()).includes('0 of 5 done'), 'new owner sees Get your clinic ready, 0 of 5')
  check(await card.getByRole('link', { name: 'Add UPI ID' }).isVisible(), 'first step: Add UPI ID')

  await card.getByRole('link', { name: 'Add UPI ID' }).click()
  await p.getByLabel('UPI ID (optional)').fill('srilakshmi@okaxis')
  await p.getByRole('button', { name: 'Save clinic details' }).click()
  await p.getByText('Clinic details saved.').waitFor()
  await openNav(p, 'Today')
  await card.getByText('1 of 5 done').waitFor()
  check(true, 'UPI step ticks off after saving')

  await card.getByRole('link', { name: 'Check fees' }).click()
  await p
    .getByRole('heading', { name: /Services/ })
    .first()
    .waitFor()
  await openNav(p, 'Today')
  await card.getByText('2 of 5 done').waitFor()
  check(true, 'opening Services & fees ticks Check your fees')

  await card.getByRole('link', { name: 'Add details' }).click()
  await p
    .getByRole('button', { name: /^Edit / })
    .first()
    .click()
  await p.getByLabel('Registration no. (optional)').fill('TNMC 54321')
  await p.getByRole('button', { name: 'Save details' }).click()
  await p.waitForTimeout(500)
  await openNav(p, 'Today')
  await card.getByText('3 of 5 done').waitFor()
  check(true, "doctor's registration number ticks off")

  await card.getByRole('link', { name: 'Invite staff' }).click()
  await p.getByLabel('Name').fill('Ravi')
  await p.getByLabel('Mobile number').fill('9800000002')
  await p.getByRole('button', { name: 'Send invite' }).click()
  await p.getByText(/Invite sent/).waitFor()
  await openNav(p, 'Today')
  await card.getByText('4 of 5 done').waitFor()
  check(true, 'an invite ticks off Invite your desk staff')

  await card.getByRole('link', { name: 'Try it' }).click()
  check(await p.getByRole('checkbox', { name: 'Give a token now' }).isChecked(), 'Try it opens New patient with the token box ticked')
  await p.getByLabel('Mobile number').fill('9876543210')
  await p.getByLabel('Patient name').fill('Test Patient')
  await p.getByRole('button', { name: 'Register and give token' }).click()
  await p.getByRole('heading', { name: "Today's OP" }).waitFor()
  await p.waitForTimeout(800)
  check(!(await card.count()), 'all 5 done: the list goes away')

  // Hide: a second clinic hides it and it stays hidden after reload.
  await resetEmulators()
  const p2 = await (await browser.newContext({ ...devices['Pixel 7'] })).newPage()
  p2.setDefaultTimeout(15000)
  await signUpClinic(p2, '9800000003')
  const card2 = p2.locator('section[aria-labelledby="get-ready"]')
  await card2.getByRole('button', { name: 'Hide' }).click()
  check(!(await card2.count()), 'Hide removes the list')
  await p2.reload()
  await p2.getByRole('heading', { name: "Today's OP" }).waitFor()
  await p2.waitForTimeout(800)
  check(!(await card2.count()), 'stays hidden after reload')

  check(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''))
  await browser.close()
  process.exit(failed ? 1 : 0)
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
