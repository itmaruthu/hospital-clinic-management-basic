#!/usr/bin/env node
/**
 * Makes a login a platform admin (or removes it), by phone number.
 * The person must have signed in to the app at least once.
 *
 *   Live project (needs `gcloud auth login` as a project owner):
 *     node scripts/set-admin.cjs --project YOUR_PROJECT_ID 9812345678
 *   Local emulator:
 *     node scripts/set-admin.cjs --emulator 9812345678
 *   Remove:
 *     node scripts/set-admin.cjs --project YOUR_PROJECT_ID 9812345678 --remove
 *
 * After this, the person signs out and in again (or taps "Check again" on /admin).
 */
const { execSync } = require('node:child_process')

const args = process.argv.slice(2)
const flag = (name) => args.includes(name)
const value = (name) => {
  const i = args.indexOf(name)
  return i >= 0 ? args[i + 1] : undefined
}
const emulator = flag('--emulator')
const remove = flag('--remove')
const project = value('--project') || (emulator ? 'demo-clinicdesk' : undefined)
const digits = (args.find((a) => /^\+?\d[\d\s-]{8,}$/.test(a)) || '').replace(/\D/g, '').slice(-10)

if (!project || digits.length !== 10) {
  console.error('Usage: node scripts/set-admin.cjs (--project ID | --emulator) PHONE [--remove]')
  process.exit(1)
}
const phone = `+91${digits}`

const base = emulator
  ? `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9099'}/identitytoolkit.googleapis.com/v1/projects/${project}`
  : `https://identitytoolkit.googleapis.com/v1/projects/${project}`
const headers = { 'content-type': 'application/json' }
if (emulator) headers.authorization = 'Bearer owner'
else {
  headers.authorization = `Bearer ${execSync('gcloud auth print-access-token', { encoding: 'utf8' }).trim()}`
  headers['x-goog-user-project'] = project
}

async function call(path, body) {
  const res = await fetch(`${base}/${path}`, { method: 'POST', headers, body: JSON.stringify(body) })
  const json = await res.json()
  if (!res.ok) throw new Error(`${path}: ${res.status} ${JSON.stringify(json.error || json)}`)
  return json
}

;(async () => {
  const found = await call('accounts:lookup', { phoneNumber: [phone] })
  const user = found.users && found.users[0]
  if (!user) throw new Error(`No login with ${phone}. Sign in to the app with this number once, then run this again.`)
  const claims = JSON.parse(user.customAttributes || '{}')
  if (remove) delete claims.admin
  else claims.admin = true
  await call('accounts:update', { localId: user.localId, customAttributes: JSON.stringify(claims) })
  console.log(`${phone} is ${remove ? 'no longer' : 'now'} an admin on ${project}.`)
})().catch((e) => {
  console.error(e.message)
  process.exit(1)
})
