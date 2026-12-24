import { TODAY } from './dates'
import { readFileSync } from 'node:fs'
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { doc, getDoc, serverTimestamp, setDoc, Timestamp, updateDoc, writeBatch, type Firestore } from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { cancelBill } from '../../src/data/billingRepo'
import { acceptInvite, createClinic, findInvitesForPhone, inviteStaff } from '../../src/data/clinicRepo'
import {
  createLabOrder,
  markCollected,
  markGiven,
  saveLabTest,
  saveResults,
  setLabOn,
  verifyResults,
  type NewLabOrder,
} from '../../src/data/labRepo'
import { createPatient } from '../../src/data/patientRepo'
import { computeBill, type Bill } from '../../src/domain/billing'
import { offeredTests, orderTests, type LabOrder } from '../../src/domain/lab'
import { EMPTY_PATIENT } from '../../src/domain/patients'
import type { ClinicProfile } from '../../src/domain/types'

let env: RulesTestEnvironment
const OWNER = { uid: 'owner-1', phone: '+919800000001' }
const STAFF = { uid: 'staff-1', phone: '+919800000003' }
const OWNER_A = { uid: OWNER.uid, name: 'Dr. A' }
const STAFF_A = { uid: STAFF.uid, name: 'Ravi' }
const KEY = { date: TODAY, session: 'morning' as const }
const profile: ClinicProfile = {
  name: 'Clinic',
  doctorName: 'Dr. A',
  specialty: 'general',
  address: '',
  phone: '',
  upiId: '',
  sessionSplitHour: 14,
}
const dbFor = (u: { uid: string; phone: string }) =>
  env.authenticatedContext(u.uid, { phone_number: u.phone }).firestore() as unknown as Firestore

const offered = offeredTests([
  { code: 'cbc', price: 300_00, active: true },
  { code: 'hiv', price: 400_00, active: true },
])

function totalsFor(codes: string[]) {
  const tests = orderTests(offered, codes)
  return computeBill(
    tests.map((t) => ({ key: t.code, serviceId: null, name: t.name, qty: 1, price: String(t.price / 100) })),
    '',
  ).totals!
}

async function setup() {
  const ownerDb = dbFor(OWNER)
  const clinicId = await createClinic(ownerDb, { ...OWNER, profile })
  await inviteStaff(ownerDb, { id: clinicId, name: 'Clinic' }, OWNER_A, { name: 'Ravi', phone: STAFF.phone })
  const staffDb = dbFor(STAFF)
  await acceptInvite(staffDb, STAFF.uid, (await findInvitesForPhone(staffDb, STAFF.phone))[0])
  const p = await createPatient(ownerDb, clinicId, OWNER.uid, { ...EMPTY_PATIENT, name: 'Lakshmi', phone: '9876543210' }, true)
  await p.committed
  const order = (codes: string[], extra: Partial<NewLabOrder> = {}): NewLabOrder => ({
    patientId: p.id,
    patientName: 'Lakshmi',
    patientCode: p.code,
    patientPhone: '9876543210',
    patientSex: 'female',
    patientAge: '34 y',
    visitId: null,
    doctorName: 'Dr. A',
    tests: orderTests(offered, codes),
    confidential: codes.includes('hiv'),
    consent: codes.includes('hiv'),
    outsideLab: '',
    ...extra,
  })
  return { ownerDb, staffDb, clinicId, order }
}

async function setPlan(clinicId: string, tier: string) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await updateDoc(doc(ctx.firestore() as unknown as Firestore, 'clinics', clinicId), {
      plan: {
        status: 'active',
        tier,
        trialEndsAt: Timestamp.fromMillis(Date.now() - 40 * 864e5),
        paidUntil: Timestamp.fromMillis(Date.now() + 30 * 864e5),
        changedAt: Timestamp.now(),
      },
    })
  })
}

async function readOrder(db: Firestore, clinicId: string, id: string) {
  return { id, ...(await getDoc(doc(db, 'clinics', clinicId, 'labOrders', id))).data() } as LabOrder
}

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-clinicdesk', firestore: { rules: readFileSync('firestore.rules', 'utf8') } })
})
afterAll(async () => env?.cleanup())
beforeEach(async () => env.clearFirestore())

describe('lab test list', () => {
  it('only the owner sets prices; everyone reads them; own tests need an own- code', async () => {
    const { ownerDb, staffDb, clinicId } = await setup()
    await assertFails(saveLabTest(staffDb, clinicId, { code: 'cbc', price: 300_00, active: true }))
    await assertSucceeds(
      saveLabTest(ownerDb, clinicId, { code: 'cbc', price: 300_00, active: true, ranges: { hb: { low: 12, high: 16 } } }),
    )
    await assertSucceeds(getDoc(doc(staffDb, 'clinics', clinicId, 'labTests', 'cbc')))
    await assertFails(saveLabTest(ownerDb, clinicId, { code: 'cbc', price: -5, active: true }))
    const custom = { name: 'Serum iron', sample: 'Blood' as const, kind: 'number' as const, unit: 'µg/dL', low: 60, high: 170 }
    await assertFails(saveLabTest(ownerDb, clinicId, { code: 'iron', price: 150_00, active: true, custom }))
    await assertSucceeds(saveLabTest(ownerDb, clinicId, { code: 'own-iron', price: 150_00, active: true, custom }))
  })

  it('is Pro: Plus cannot set prices or turn the lab on', async () => {
    const { ownerDb, clinicId } = await setup()
    await setPlan(clinicId, 'plus')
    await assertFails(saveLabTest(ownerDb, clinicId, { code: 'cbc', price: 300_00, active: true }))
    await assertFails(setLabOn(ownerDb, clinicId, true))
    await setPlan(clinicId, 'pro')
    await assertSucceeds(setLabOn(ownerDb, clinicId, true))
  })
})

describe('lab orders', () => {
  it('the desk orders tests with a lab bill of the same number; Plus cannot', async () => {
    const { ownerDb, staffDb, clinicId, order } = await setup()
    const saved = await createLabOrder(
      staffDb,
      clinicId,
      STAFF_A,
      order(['cbc']),
      totalsFor(['cbc']),
      { amount: 300_00, mode: 'cash' },
      KEY,
      true,
    )
    await assertSucceeds(saved.committed)
    const o = await readOrder(ownerDb, clinicId, saved.id)
    expect(o.orderNo).toBe('LB-0001')
    expect(o.status).toBe('ordered')
    const bill = (await getDoc(doc(ownerDb, 'clinics', clinicId, 'bills', saved.id))).data() as Bill
    expect(bill.kind).toBe('lab')
    await setPlan(clinicId, 'plus')
    await assertFails((await createLabOrder(staffDb, clinicId, STAFF_A, order(['cbc']), totalsFor(['cbc']), null, KEY, true)).committed)
  })

  it('a lab bill needs its order', async () => {
    const { staffDb, clinicId, order } = await setup()
    // a lab bill on its own
    const b = writeBatch(staffDb)
    b.set(doc(staffDb, 'clinics', clinicId, 'bills', 'lonely'), {
      billNo: 'LB-0001',
      kind: 'lab',
      visitId: null,
      patientId: order([]).patientId,
      patientName: 'Lakshmi',
      patientCode: order([]).patientCode,
      date: TODAY,
      session: 'morning',
      items: totalsFor(['cbc']).items,
      subtotal: 300_00,
      discount: 0,
      total: 300_00,
      paid: 0,
      open: true,
      lastPaymentId: null,
      status: 'active',
      createdAt: serverTimestamp(),
      createdBy: STAFF.uid,
      updatedAt: serverTimestamp(),
    })
    await assertFails(b.commit())
  })

  it('HIV needs consent, and only the owner and doctors see its result', async () => {
    const { ownerDb, staffDb, clinicId, order } = await setup()
    await assertFails(
      (await createLabOrder(staffDb, clinicId, STAFF_A, order(['hiv'], { consent: false }), totalsFor(['hiv']), null, KEY, true)).committed,
    )
    await assertFails(
      (
        await createLabOrder(
          staffDb,
          clinicId,
          STAFF_A,
          order(['hiv'], { confidential: false, consent: false }),
          totalsFor(['hiv']),
          null,
          KEY,
          true,
        )
      ).committed,
    )
    const saved = await createLabOrder(staffDb, clinicId, STAFF_A, order(['hiv']), totalsFor(['hiv']), null, KEY, true)
    await assertSucceeds(saved.committed)
    await assertSucceeds(markCollected(staffDb, clinicId, STAFF_A, saved.id, ''))
    const o = await readOrder(ownerDb, clinicId, saved.id)
    await assertFails(saveResults(staffDb, clinicId, STAFF_A, o, { hiv: { hiv: 'Non-reactive' } }, ''))
    await assertSucceeds(saveResults(ownerDb, clinicId, OWNER_A, o, { hiv: { hiv: 'Non-reactive' } }, ''))
    await assertFails(getDoc(doc(staffDb, 'clinics', clinicId, 'labResults', saved.id)))
    await assertSucceeds(getDoc(doc(ownerDb, 'clinics', clinicId, 'labResults', saved.id)))
  })

  it('steps in order: collect, results, verify (owner or doctor), give; a correction needs a reason', async () => {
    const { ownerDb, staffDb, clinicId, order } = await setup()
    const saved = await createLabOrder(staffDb, clinicId, STAFF_A, order(['cbc']), totalsFor(['cbc']), null, KEY, true)
    await saved.committed
    // cannot verify before results
    await assertFails(verifyResults(ownerDb, clinicId, OWNER_A, saved.id))
    // results doc cannot be written without the order step
    await assertFails(
      setDoc(doc(staffDb, 'clinics', clinicId, 'labResults', saved.id), {
        results: {},
        comment: '',
        updatedByName: 'Ravi',
        updatedAt: serverTimestamp(),
      }),
    )
    await assertSucceeds(markCollected(staffDb, clinicId, STAFF_A, saved.id, ''))
    await assertFails(markCollected(staffDb, clinicId, STAFF_A, saved.id, ''))
    let o = await readOrder(ownerDb, clinicId, saved.id)
    await assertSucceeds(saveResults(staffDb, clinicId, STAFF_A, o, { cbc: { hb: '11.2' } }, 'Repeat in 1 month'))
    await assertSucceeds(getDoc(doc(staffDb, 'clinics', clinicId, 'labResults', saved.id)))
    // the desk cannot verify, or sign as someone else
    await assertFails(verifyResults(staffDb, clinicId, STAFF_A, saved.id))
    await assertFails(verifyResults(ownerDb, clinicId, { uid: OWNER.uid, name: 'Someone' }, saved.id))
    await assertSucceeds(verifyResults(ownerDb, clinicId, OWNER_A, saved.id))
    await assertSucceeds(markGiven(staffDb, clinicId, saved.id))
    o = await readOrder(ownerDb, clinicId, saved.id)
    await assertFails(saveResults(staffDb, clinicId, STAFF_A, o, { cbc: { hb: '12.2' } }, '', ''))
    await assertSucceeds(saveResults(staffDb, clinicId, STAFF_A, o, { cbc: { hb: '12.2' } }, '', 'Typing mistake'))
    o = await readOrder(ownerDb, clinicId, saved.id)
    expect(o.status).toBe('ready')
    expect(o.verifiedByName).toBeUndefined()
  })

  it('an order is cancelled only with its bill', async () => {
    const { ownerDb, staffDb, clinicId, order } = await setup()
    const saved = await createLabOrder(staffDb, clinicId, STAFF_A, order(['cbc']), totalsFor(['cbc']), null, KEY, true)
    await saved.committed
    await assertFails(
      updateDoc(doc(staffDb, 'clinics', clinicId, 'labOrders', saved.id), {
        status: 'cancelled',
        cancelReason: 'x',
        updatedAt: serverTimestamp(),
      }),
    )
    const bill = { id: saved.id, ...(await getDoc(doc(ownerDb, 'clinics', clinicId, 'bills', saved.id))).data() } as Bill
    await assertSucceeds(cancelBill(staffDb, clinicId, STAFF_A, bill, 'Patient left', TODAY, false))
    expect((await readOrder(ownerDb, clinicId, saved.id)).status).toBe('cancelled')
  })
})
