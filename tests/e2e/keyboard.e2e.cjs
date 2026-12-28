// End-to-end check of keyboard use on a computer: help, go-to keys, new patient,
// Ctrl+Enter to save, focus on the first wrong box, list keys, skip link, off switch.
const { chromium } = require('playwright')
const { BASE, resetEmulators, signUpClinic, trackErrors, check } = require('./helpers.cjs')

;(async () => {
  await resetEmulators()
  const browser = await chromium.launch()
  const errors = []
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage()
  page.setDefaultTimeout(20000)
  trackErrors(page, 'owner', errors)
  await signUpClinic(page, '9800000001')
  const focusedLabel = () =>
    page.evaluate(() => document.activeElement?.getAttribute('aria-label') || document.activeElement?.textContent?.trim().slice(0, 60))

  // Skip link is the first thing Tab reaches.
  await page.goto(BASE + '/')
  await page.getByRole('heading', { name: "Today's OP" }).waitFor()
  await page.keyboard.press('Tab')
  check((await focusedLabel()) === 'Skip to main content', 'first Tab reaches "Skip to main content"')

  // ? opens the list; Esc closes it.
  await page.locator('main h1').click()
  await page.keyboard.press('?')
  const dialog = page.getByRole('dialog', { name: 'Keyboard shortcuts' })
  await dialog.waitFor()
  check(await dialog.getByText('Go to Doctor').isVisible(), '? shows the shortcuts, including go-to keys')
  await page.keyboard.press('Escape')
  await dialog.waitFor({ state: 'detached' })
  check(true, 'Esc closes the shortcuts box')

  // n → new patient with a token; typing an "n" in a box does not navigate.
  await page.keyboard.press('n')
  await page.waitForURL(/\/patients\/new\?token=1/)
  check(true, 'n opens New patient with a token')
  // Ctrl+Enter with nothing filled: the save fails and focus jumps to the first wrong box.
  await page.getByLabel('Mobile number').focus()
  await page.keyboard.press('Control+Enter')
  await page
    .getByText(/Enter the patient/)
    .first()
    .waitFor()
  await page.waitForTimeout(150)
  check(
    (await page.evaluate(() => document.activeElement?.getAttribute('aria-invalid'))) === 'true',
    'after a failed save, focus is on the first wrong box',
  )
  await page.getByLabel('Mobile number').fill('9876500001')
  await page.getByLabel('Patient name').fill('Anand Kumar')
  check(page.url().includes('/patients/new'), 'typing letters in a box never triggers shortcuts')
  await page.getByLabel('Years').fill('40')
  await page.getByRole('radio', { name: 'Male', exact: true }).click()
  await page.getByLabel('Patient name').focus()
  await page.keyboard.press('Control+Enter')
  await page.getByRole('heading', { name: "Today's OP" }).waitFor()
  check(true, 'Ctrl+Enter saves the form (patient registered with a token)')

  // List keys on Today: j focuses the first token, c calls in, d marks done.
  await page.locator('[data-kbd-item]').first().waitFor()
  await page.locator('main h1').click()
  await page.keyboard.press('j')
  check(
    await page.evaluate(() => !!document.activeElement?.hasAttribute('data-kbd-item')),
    'j moves focus to the first patient in the queue',
  )
  await page.keyboard.press('c')
  await page.getByRole('button', { name: 'Back to waiting' }).waitFor()
  check(true, 'c calls the focused patient in')
  await page.locator('[data-kbd-item]').first().focus()
  await page.keyboard.press('d')
  await page.getByRole('heading', { name: /Seen, not billed \(1\)/ }).waitFor()
  check(true, 'd marks the focused patient done')

  // g then a letter moves between screens; focus goes to the new heading.
  await page.locator('main h1').click()
  await page.keyboard.press('g')
  await page.keyboard.press('p')
  await page.waitForURL(/\/patients$/)
  await page.waitForTimeout(150)
  check((await page.evaluate(() => document.activeElement?.tagName)) === 'H1', 'g p opens Patients and focus moves to its heading')
  await page.keyboard.press('/')
  check((await page.evaluate(() => document.activeElement?.getAttribute('type'))) === 'search', '/ jumps to the search box')
  await page.keyboard.press('Escape')
  await page.locator('main h1').click()
  await page.keyboard.press('g')
  await page.keyboard.press('d')
  await page.waitForURL(/\/doctor$/)
  check(true, 'g d opens the Doctor screen')
  await page.getByRole('heading', { name: 'Doctor' }).or(page.getByRole('heading', { name: /Dr\./ })).first().waitFor()
  await page.locator('main [data-kbd-item]').first().waitFor()
  check((await page.locator('main [aria-keyshortcuts="w"]').count()) > 0, 'buttons announce their key (aria-keyshortcuts)')

  // Off switch in More.
  await page.goto(BASE + '/more')
  await page.getByLabel('Keyboard shortcuts on this computer').uncheck()
  await page.locator('main h1').click()
  await page.keyboard.press('n')
  await page.waitForTimeout(300)
  check(page.url().endsWith('/more'), 'with shortcuts off, n does nothing')
  await page.reload()
  check(!(await page.getByLabel('Keyboard shortcuts on this computer').isChecked()), 'the off switch is remembered on this computer')

  check(errors.length === 0, 'no page errors ' + JSON.stringify(errors))
  await browser.close()
  console.log('keyboard e2e passed')
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
