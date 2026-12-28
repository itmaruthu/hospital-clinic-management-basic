// Fixes from the first-use review: receipts, duplicate patients, patients seen without a bill.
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
  await signUpClinic(p, '9800000001')

  async function newPatient({ phone, name, years }) {
    await openNav(p, 'Today')
    await p.getByRole('link', { name: 'New patient' }).click()
    await p.getByLabel('Mobile number').fill(phone)
    await p.getByLabel('Patient name').fill(name)
    if (years) await p.getByLabel('Years').fill(years)
  }

  // ---- Duplicate patients ----
  await newPatient({ phone: '9876543210', name: 'Lakshmi Devi', years: '34' })
  await p.getByRole('button', { name: 'Register and give token' }).click()
  await p.getByRole('heading', { name: "Today's OP" }).waitFor()
  await p.locator('main li', { hasText: 'P-0001' }).waitFor()

  await newPatient({ phone: '9876543210', name: 'lakshmi  devi', years: '34' })
  await p.getByText('Already registered on this number:').waitFor()
  check(
    await p.getByRole('button', { name: /Has token 1: open queue \(Lakshmi Devi\)/ }).isVisible(),
    'the yellow note offers the existing patient, who already has a token',
  )
  await p.getByRole('button', { name: 'Register and give token' }).click()
  const ask = p.getByRole('alert').filter({ hasText: 'is already registered on this number' })
  await ask.waitFor()
  check((await ask.innerText()).includes('Lakshmi Devi (P-0001)'), 'same name on the same number stops and asks "Is this the same person?"')
  check(
    await ask.getByRole('button', { name: 'Yes, same person: open the queue' }).isVisible(),
    'patient already has a token: "Yes" opens the queue, no second token',
  )
  await ask.getByRole('button', { name: 'Yes, same person: open the queue' }).click()
  await p.getByRole('heading', { name: "Today's OP" }).waitFor()
  await p.locator('main li', { hasText: 'P-0001' }).waitFor()
  const lakshmi = await p.locator('main li', { hasText: 'Lakshmi Devi' }).count()
  check(lakshmi === 1, `no second record or token was made (${lakshmi})`)

  // A different person with the same name: "No" registers them.
  await newPatient({ phone: '9876543210', name: 'Lakshmi Devi', years: '8' })
  await p.getByRole('button', { name: 'Register and give token' }).click()
  await p
    .getByRole('alert')
    .filter({ hasText: 'is already registered' })
    .getByRole('button', { name: 'No, register a new patient' })
    .click()
  await p.getByRole('heading', { name: "Today's OP" }).waitFor()
  await p.locator('main li', { hasText: 'P-0002' }).waitFor()
  check(true, '"No, register a new patient" makes P-0002 with its own token')

  // Family member already registered without a token: Give token from the yellow note.
  await newPatient({ phone: '9876500002', name: 'Ravi Kumar', years: '61' })
  await p.getByRole('checkbox', { name: 'Give a token now' }).uncheck()
  await p.getByRole('button', { name: 'Register patient' }).click()
  await p.getByText(/Registered as P-0003/).waitFor()
  await openNav(p, 'Today')
  await p.getByRole('link', { name: 'New patient' }).click()
  await p.getByLabel('Mobile number').fill('9876500002')
  await p.getByRole('button', { name: /Give token to P-0003 \(Ravi Kumar\)/ }).click()
  await p.getByRole('heading', { name: "Today's OP" }).waitFor()
  await p.locator('main li', { hasText: 'P-0003' }).waitFor()
  check(true, '"Give token" in the yellow note gives the existing patient a token')

  // ---- Seen without a bill ----
  const card = (code) => p.locator('main li', { hasText: code })
  await card('P-0002').getByRole('button', { name: 'Mark done' }).click()
  await p.getByRole('heading', { name: /Seen, not billed \(1\)/ }).waitFor()
  check((await card('P-0002').innerText()).includes('Seen, not billed'), 'a patient marked done without a bill is flagged on Today')
  await p.goto(BASE + '/reports')
  const missed = p
    .locator('section, div')
    .filter({ has: p.getByRole('heading', { name: 'Seen without a bill (1)' }) })
    .last()
  await p.getByRole('heading', { name: 'Seen without a bill (1)' }).waitFor()
  check(await p.getByRole('link', { name: 'Bill Lakshmi Devi' }).isVisible(), 'the day close lists them with a Bill button')
  void missed

  await openNav(p, 'Today')
  await card('P-0002').getByRole('button', { name: 'No charge' }).click()
  await p.getByRole('button', { name: 'Mark no charge' }).click()
  check(await p.getByText('Choose or write why there is no charge.').isVisible(), '"No charge" needs a reason')
  await p.getByRole('button', { name: 'Free review visit' }).click()
  await p.getByRole('button', { name: 'Mark no charge' }).click()
  await p.getByRole('button', { name: /Done \(1\)/ }).click()
  await card('P-0002')
    .getByText(/No charge: Free review visit · by /)
    .waitFor()
  check(
    (await p.getByRole('heading', { name: /Seen, not billed/ }).count()) === 0,
    'marked free: no longer flagged, and shows the reason and who',
  )
  await p.goto(BASE + '/reports')
  await p.getByRole('heading', { name: 'No charge (1)' }).waitFor()
  check((await p.getByRole('heading', { name: /Seen without a bill/ }).count()) === 0, 'the day close lists it under No charge instead')

  // ---- Receipts ----
  await openNav(p, 'Today')
  await card('P-0003').getByRole('link', { name: 'Bill' }).click()
  await p.getByRole('heading', { name: 'New bill' }).waitFor()
  await p.getByRole('button', { name: /^Save/ }).click()
  await p.getByRole('heading', { name: "Today's OP" }).waitFor()
  await p.getByRole('link', { name: 'Receipt' }).click()
  await p.getByRole('heading', { name: /^Bill B-0001/ }).waitFor()
  await p.getByText('WhatsApp opens with +91 98765 00002.', { exact: false }).waitFor()
  const wa = await p.getByRole('link', { name: 'Send on WhatsApp' }).getAttribute('href')
  const text = decodeURIComponent(wa.split('text=')[1])
  check(wa.startsWith('https://wa.me/919876500002?'), 'WhatsApp receipt goes to the patient’s number')
  check(
    text.includes('Receipt B-0001') &&
      text.includes('Ravi Kumar (P-0003)') &&
      text.includes('*Total: ₹200*') &&
      text.includes('Paid: ₹200 (Cash)'),
    'receipt text has bill no., patient, total and payment',
  )
  check(await p.getByRole('button', { name: 'Print receipt' }).isVisible(), 'Print receipt button on the bill')
  await p.emulateMedia({ media: 'print' })
  const printed = p.getByRole('article', { name: 'Receipt' })
  check(await printed.isVisible(), 'printing shows the receipt')
  const ptext = await printed.innerText()
  check(
    ptext.includes('Sri Lakshmi Clinic') &&
      ptext.includes('Dr. Priya Raman') &&
      ptext.includes('No. B-0001') &&
      ptext.includes('Paid · Cash'),
    'printed receipt: clinic, doctor, bill no., payment',
  )
  check(!(await p.getByRole('button', { name: 'Print receipt' }).isVisible()), 'buttons and forms are not printed')
  await p.screenshot({ path: REPO + '/docs/screenshots/receipt-print.png' })
  await p.emulateMedia({ media: 'screen' })

  // Pharmacy walk-in sale: receipt without a number.
  await p.goto(BASE + '/pharmacy/new')
  await p.getByRole('button', { name: /Walk-in/ }).click()
  await p.getByLabel('Price of Medicines').fill('340')
  await p.getByRole('button', { name: /^Save sale/ }).click()
  await p.getByRole('link', { name: 'Receipt' }).click()
  const wa2 = await p.getByRole('link', { name: 'Send on WhatsApp' }).getAttribute('href')
  check(
    wa2.startsWith('https://wa.me/?text=') && decodeURIComponent(wa2).includes('Pharmacy receipt'),
    'walk-in sale: WhatsApp receipt lets you choose the chat',
  )

  check(errors.length === 0, `no page errors ${JSON.stringify(errors)}`)
  await browser.close()
  if (failed) {
    console.log(`${failed} check(s) failed`)
    process.exit(1)
  }
  console.log('firstuse e2e passed')
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
