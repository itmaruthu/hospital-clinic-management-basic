import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { readFileSync } from 'node:fs'
import { initializeApp } from 'firebase/app'
import { collection, doc, getDoc, getDocs, setDoc, Timestamp, updateDoc, type Firestore } from 'firebase/firestore'
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { selfTokenCode, SELF_TOKENS_PER_HOUR } from '../../src/domain/selfToken'
import { sessionKeyFor } from '../../src/lib/session'

// Dates as the function sees them: India time.
process.env.TZ = 'Asia/Kolkata'

let env: RulesTestEnvironment
const fns = getFunctions(initializeApp({ projectId: 'demo-clinicdesk', apiKey: 'demo' }, 'fns'), 'asia-south1')
connectFunctionsEmulator(fns, '127.0.0.1', 5001)
const info = httpsCallable<Record<string, unknown>, { clinicName: string; doctors: { id: string }[] }>(fns, 'selfTokenInfo')
const takeRaw = httpsCallable<
  Record<string, unknown>,
  { token: number; again: boolean; doctor: { name: string; qualification: string; specialisation: string } }
>(fns, 'selfToken')
// The seeded clinic has two doctors, so a doctor must be chosen; the main one unless a test says otherwise.
const take = (d: Record<string, unknown>) => takeRaw({ doctorId: 'main', ...d })
const SECRET = 'x'.repeat(32)
const C = 'clinic1'
const today = sessionKeyFor(new Date()).date

async function admin<T>(fn: (db: Firestore) => Promise<T>): Promise<T> {
  let out: T
  await env.withSecurityRulesDisabled(async (ctx) => {
    out = await fn(ctx.firestore() as unknown as Firestore)
  })
  return out!
}

async function seed(tier: 'trial' | 'plus' | 'pro' = 'trial', on = true) {
  const now = Date.now()
  const plan =
    tier === 'trial'
      ? { status: 'trial', trialEndsAt: Timestamp.fromMillis(now + 10 * 864e5), paidUntil: null, changedAt: Timestamp.now() }
      : {
          status: 'active',
          tier,
          trialEndsAt: Timestamp.fromMillis(now - 40 * 864e5),
          paidUntil: Timestamp.fromMillis(now + 20 * 864e5),
          changedAt: Timestamp.now(),
        }
  await admin(async (db) => {
    await setDoc(doc(db, 'clinics', C), {
      name: 'Sri Lakshmi Clinic',
      doctorName: 'Dr. Priya',
      doctorQualification: 'MBBS, MD',
      doctorSpecialisation: 'General physician',
      doctorRegNo: 'TNMC 1',
      sessionSplitHour: 14,
      plan,
      doctors: [{ id: 'd1', name: 'Dr. Arun', room: 'Room 2', active: true }],
    })
    await setDoc(doc(db, 'clinics', C, 'private', 'selfToken'), { on, secret: SECRET })
  })
}

const errorOf = (p: Promise<unknown>) =>
  p.then(
    () => 'ok',
    (e: { code: string; message: string }) => `${e.code}: ${e.message}`,
  )

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-clinicdesk', firestore: { rules: readFileSync('firestore.rules', 'utf8') } })
})
afterAll(async () => env?.cleanup())
beforeEach(async () => env.clearFirestore())

describe('patient self-token', () => {
  it("gives a token for today's QR, joins an existing patient, and repeats the same token", async () => {
    await seed()
    const code = await selfTokenCode(SECRET, C, today)
    const i = await info({ clinicId: C, code })
    expect(i.data.clinicName).toBe('Sri Lakshmi Clinic')
    expect(i.data.doctors.map((d) => d.id)).toEqual(['main', 'd1'])

    // A patient the reception registered earlier.
    await admin((db) =>
      setDoc(doc(db, 'clinics', C, 'patients', 'p1'), {
        name: 'Lakshmi Devi',
        phone: '9876543210',
        code: 'P-0001',
        dob: '1980-01-01',
        gender: 'female',
      }),
    )
    const a = await take({ clinicId: C, code, name: 'lakshmi devi', phone: '98765 43210' })
    expect(a.data).toMatchObject({
      token: 1,
      again: false,
      doctor: { name: 'Dr. Priya', qualification: 'MBBS, MD', specialisation: 'General physician' },
    })
    const again = await take({ clinicId: C, code, name: 'Lakshmi Devi', phone: '9876543210' })
    expect(again.data).toMatchObject({ token: 1, again: true })

    // Someone else on the same phone this session: ask at the reception.
    expect(await errorOf(take({ clinicId: C, code, name: 'Ravi', phone: '9876543210' }))).toMatch(/^functions\/already-exists/)
    // A new patient, for the second doctor: their own numbers, and a new patient record.
    const b = await take({ clinicId: C, code, name: 'Ravi Kumar', phone: '9944556677', doctorId: 'd1' })
    expect(b.data).toMatchObject({ token: 1, doctor: { name: 'Dr. Arun', qualification: '' } })
    // With two doctors the patient has to pick one.
    expect(await errorOf(takeRaw({ clinicId: C, code, name: 'Meena', phone: '9123456780' }))).toMatch(/^functions\/invalid-argument: Choose the doctor you want to see/)

    const visits = await admin(async (db) => (await getDocs(collection(db, 'clinics', C, 'visits'))).docs.map((d) => d.data()))
    expect(visits).toHaveLength(2)
    const lakshmi = visits.find((v) => v.patientId === 'p1')!
    expect(lakshmi).toMatchObject({ patientCode: 'P-0001', patientDob: '1980-01-01', source: 'self', status: 'waiting', token: 1 })
    expect(lakshmi.doctorId).toBeUndefined()
    const ravi = visits.find((v) => v.patientName === 'Ravi Kumar')!
    expect(ravi).toMatchObject({ doctorId: 'd1', patientCode: 'P-0001', source: 'self' })
    // The new patient continues the clinic's numbering (the old one was seeded without the counter).
    const p = await admin((db) => getDoc(doc(db, 'clinics', C, 'patients', ravi.patientId)))
    expect(p.data()).toMatchObject({ name: 'Ravi Kumar', phone: '9944556677', createdBy: 'self-token' })
  })

  it('refuses an old QR, a clinic that turned it off, and a plan without Pro', async () => {
    await seed()
    const yesterday = await selfTokenCode(SECRET, C, '2020-01-01')
    expect(await errorOf(take({ clinicId: C, code: yesterday, name: 'Ravi', phone: '9944556677' }))).toMatch(
      /^functions\/permission-denied: This QR code is old/,
    )
    expect(await errorOf(take({ clinicId: C, code: 'guess', name: 'Ravi', phone: '9944556677' }))).toMatch(/^functions\/permission-denied/)
    const code = await selfTokenCode(SECRET, C, today)
    expect(await errorOf(take({ clinicId: C, code, name: '<b>', phone: '12' }))).toMatch(/^functions\/invalid-argument/)

    await seed('plus')
    expect(await errorOf(take({ clinicId: C, code, name: 'Ravi', phone: '9944556677' }))).toMatch(/^functions\/failed-precondition/)
    await seed('pro', false)
    expect(await errorOf(take({ clinicId: C, code, name: 'Ravi', phone: '9944556677' }))).toMatch(/^functions\/failed-precondition/)
    await seed('pro')
    expect(await errorOf(take({ clinicId: C, code, name: 'Ravi', phone: '9944556677' }))).toBe('ok')
    expect(await errorOf(info({ clinicId: 'nope', code }))).toMatch(/^functions\/failed-precondition/)
  })

  it('stops after the hourly limit', async () => {
    await seed()
    const code = await selfTokenCode(SECRET, C, today)
    const hour = String(new Date().getHours()).padStart(2, '0')
    await admin((db) => setDoc(doc(db, 'clinics', C, 'selfTokens', `hour-${today}-${hour}`), { count: SELF_TOKENS_PER_HOUR }))
    expect(await errorOf(take({ clinicId: C, code, name: 'Ravi', phone: '9944556677' }))).toMatch(/^functions\/resource-exhausted/)
  })
})

describe('self-token rules', () => {
  it('lets members read the QR secret, only the owner change it, and nobody touch the limit records', async () => {
    await seed()
    await admin(async (db) => {
      await setDoc(doc(db, 'clinics', C, 'members', 'owner'), { role: 'owner', name: 'Dr', phone: '+919800000001', active: true })
      await setDoc(doc(db, 'clinics', C, 'members', 'staff'), { role: 'staff', name: 'Ravi', phone: '+919800000003', active: true })
      await setDoc(doc(db, 'clinics', C, 'selfTokens', 'x'), { count: 1 })
    })
    const owner = env.authenticatedContext('owner', { phone_number: '+919800000001' }).firestore() as unknown as Firestore
    const staff = env.authenticatedContext('staff', { phone_number: '+919800000003' }).firestore() as unknown as Firestore
    const anyone = env.unauthenticatedContext().firestore() as unknown as Firestore
    const cfg = (db: Firestore) => doc(db, 'clinics', C, 'private', 'selfToken')
    await expect(getDoc(cfg(staff))).resolves.toBeTruthy()
    await expect(getDoc(cfg(anyone))).rejects.toThrow()
    await expect(setDoc(cfg(staff), { on: false, secret: SECRET })).rejects.toThrow()
    await expect(setDoc(cfg(owner), { on: true, secret: 'y'.repeat(32) })).resolves.toBeUndefined()
    await expect(getDoc(doc(staff, 'clinics', C, 'selfTokens', 'x'))).rejects.toThrow()
    // Off the Pro plan the owner can only turn it off.
    await admin((db) =>
      updateDoc(doc(db, 'clinics', C), {
        'plan.status': 'active',
        'plan.tier': 'plus',
        'plan.paidUntil': Timestamp.fromMillis(Date.now() + 864e6),
        'plan.trialEndsAt': Timestamp.fromMillis(0),
      }),
    )
    await expect(setDoc(cfg(owner), { on: true, secret: SECRET })).rejects.toThrow()
    await expect(setDoc(cfg(owner), { on: false, secret: SECRET })).resolves.toBeUndefined()
  })
})
