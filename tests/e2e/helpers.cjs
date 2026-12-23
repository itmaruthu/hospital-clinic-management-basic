// Shared helpers for the end-to-end browser scripts (emulators + `npm run dev:local`).
const BASE = process.env.E2E_BASE_URL || 'http://localhost:5173'
const PROJECT = 'demo-clinicdesk'
const OTP_URL = `http://127.0.0.1:9099/emulator/v1/projects/${PROJECT}/verificationCodes`

async function resetEmulators() {
  await fetch(`http://127.0.0.1:8080/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: 'DELETE' })
  await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${PROJECT}/accounts`, { method: 'DELETE' })
}

async function otpFor(phone) {
  for (let i = 0; i < 20; i++) {
    const r = await (await fetch(OTP_URL)).json()
    const hit = (r.verificationCodes || []).filter((c) => c.phoneNumber === phone).pop()
    if (hit) return hit.code
    await new Promise((res) => setTimeout(res, 300))
  }
  throw new Error('no OTP for ' + phone)
}

async function login(page, local) {
  await page.goto(BASE + '/signin')
  await page.getByLabel('Mobile number').fill(local)
  await page.getByRole('button', { name: 'Send OTP' }).click()
  await page.getByLabel('OTP').waitFor()
  await page.getByLabel('OTP').fill(await otpFor('+91' + local))
  await page.getByRole('button', { name: 'Verify and sign in' }).click()
}

async function signUpClinic(page, local, { name = 'Sri Lakshmi Clinic', doctor = 'Dr. Priya Raman', specialty = 'general' } = {}) {
  await login(page, local)
  await page.getByRole('heading', { name: 'Set up your clinic' }).waitFor()
  await page.getByLabel('Clinic name').fill(name)
  await page.getByLabel("Doctor's name").fill(doctor)
  await page.getByLabel('Specialty').selectOption(specialty)
  await page.getByRole('button', { name: 'Create clinic' }).click()
  await page.getByRole('heading', { name: "Today's OP" }).waitFor({ timeout: 15000 })
}

function trackErrors(page, label, errors) {
  page.on('pageerror', (e) => errors.push(`${label}: ${e.message}`))
}

// Moves inside the app (no page reload), the way staff use it, so it also works offline.
async function openNav(page, label) {
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: label, exact: true }).last().click()
}

async function registerPatient(page, { phone = '', name, years = '', months = '', gender, address = '' }) {
  await openNav(page, 'Patients')
  await page.getByRole('link', { name: 'New patient' }).click()
  if (phone) await page.getByLabel('Mobile number').fill(phone)
  await page.getByLabel('Patient name').fill(name)
  if (years) await page.getByLabel('Years').fill(years)
  if (months) await page.getByLabel('Months').fill(months)
  if (gender) await page.getByRole('radio', { name: gender, exact: true }).click()
  if (address) await page.getByLabel('Address / area (optional)').fill(address)
  await page.getByRole('button', { name: 'Register patient' }).click()
  await page.getByText(/Registered as P-\d{4}/).waitFor({ timeout: 15000 })
}

function check(cond, msg) {
  if (!cond) throw new Error('Assertion failed: ' + msg)
  console.log('✓', msg)
}

module.exports = { BASE, resetEmulators, login, signUpClinic, trackErrors, openNav, registerPatient, check }
