import { TODAY } from './dates'
import { readFileSync } from 'node:fs'
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { collection, deleteDoc, doc, getDoc, getDocs, increment, query, where, serverTimestamp, setDoc, updateDoc, writeBatch, type Firestore } from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { addPayment, cancelBill, cancelPayment, createBill, watchOpenBills, type BillFor } from '../../src/data/billingRepo'
import { acceptInvite, createClinic, findInvitesForPhone, inviteStaff } from '../../src/data/clinicRepo'
import { createPatient } from '../../src/data/patientRepo'
import { computeBill, type Bill, type Payment } from '../../src/domain/billing'
import { EMPTY_PATIENT } from '../../src/domain/patients'
import type { ClinicProfile } from '../../src/domain/types'

let env: RulesTestEnvironment
const OWNER = { uid: 'owner-1', phone: '+919800000001' }
const STAFF = { uid: 'staff-1', phone: '+919800000003' }
const OTHER = { uid: 'owner-2', phone: '+919800000002' }
const OWNER_A = { uid: OWNER.uid, name: 'Dr. A' }
const STAFF_A = { uid: STAFF.uid, name: 'Ravi' }
const OLD = { id: 'old', billNo: 'B-0099', total: 40000, patientName: 'Lakshmi', items: [] }
const KEY = { date: TODAY, session: 'morning' as const }
const profile: ClinicProfile = { name: 'Clinic', doctorName: 'Dr. A', specialty: 'general', address: '', phone: '', upiId: '', sessionSplitHour: 14 }

const dbFor = (u: { uid: string; phone: string }) => env.authenticatedContext(u.uid, { phone_number: u.phone }).firestore() as unknown as Firestore
const totals = computeBill(
  [
    { key: 'a', serviceId: null, name: 'Consultation', qty: 1, price: '300' },
    { key: 'b', serviceId: null, name: 'Injection', qty: 2, price: '50' },
  ],
  '',
).totals! // ₹400

async function setup() {
  const ownerDb = dbFor(OWNER)
  const clinicId = await createClinic(ownerDb, { ...OWNER, profile })
  await inviteStaff(ownerDb, { id: clinicId, name: 'Clinic' }, { uid: OWNER.uid, name: 'Dr. A' }, { name: 'Ravi', phone: STAFF.phone })
  const staffDb = dbFor(STAFF)
  await acceptInvite(staffDb, STAFF.uid, (await findInvitesForPhone(staffDb, STAFF.phone))[0])
  const p = await createPatient(ownerDb, clinicId, OWNER.uid, { ...EMPTY_PATIENT, name: 'Lakshmi', phone: '9876543210' }, true)
  await p.committed
  const target: BillFor = { kind: 'op', visitId: null, patientId: p.id, patientName: 'Lakshmi', patientCode: p.code }
  return { ownerDb, staffDb, clinicId, target }
}

async function readBill(db: Firestore, clinicId: string, id: string) {
  return { id, ...(await getDoc(doc(db, 'clinics', clinicId, 'bills', id))).data() } as Bill
}
async function readPayment(db: Firestore, clinicId: string, id: string) {
  return { id, ...(await getDoc(doc(db, 'clinics', clinicId, 'payments', id))).data() } as Payment
}

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-clinicdesk', firestore: { rules: readFileSync('firestore.rules', 'utf8') } })
})
afterAll(async () => env?.cleanup())
beforeEach(async () => env.clearFirestore())

describe('bills and payments', () => {
  it('creates a bill with a part payment, then collects the rest later', async () => {
    const { staffDb, clinicId, target } = await setup()
    const saved = await createBill(staffDb, clinicId, STAFF.uid, target, totals, { amount: 15000, mode: 'cash' }, KEY, true)
    await assertSucceeds(saved.committed)
    expect(saved.billNo).toBe('B-0001')
    let bill = await readBill(staffDb, clinicId, saved.id)
    expect(bill).toMatchObject({ total: 40000, paid: 15000, status: 'active' })

    await assertSucceeds(addPayment(staffDb, clinicId, STAFF.uid, bill, { amount: 25000, mode: 'upi' }, KEY))
    bill = await readBill(staffDb, clinicId, saved.id)
    expect(bill.paid).toBe(40000)
  })

  it('creates an unpaid bill (pay later)', async () => {
    const { staffDb, clinicId, target } = await setup()
    const saved = await createBill(staffDb, clinicId, STAFF.uid, target, totals, null, KEY, true)
    await assertSucceeds(saved.committed)
    expect((await readBill(staffDb, clinicId, saved.id)).paid).toBe(0)
  })

  it('refuses to collect more than is due', async () => {
    const { staffDb, clinicId, target } = await setup()
    const saved = await createBill(staffDb, clinicId, STAFF.uid, target, totals, { amount: 30000, mode: 'cash' }, KEY, true)
    await saved.committed
    const bill = await readBill(staffDb, clinicId, saved.id)
    await assertFails(addPayment(staffDb, clinicId, STAFF.uid, bill, { amount: 20000, mode: 'cash' }, KEY))
  })

  it('refuses a bill whose total does not add up', async () => {
    const { staffDb, clinicId, target } = await setup()
    await assertFails(createBill(staffDb, clinicId, STAFF.uid, target, { ...totals, total: 100 }, null, KEY, true).then((s) => s.committed))
    await assertFails(createBill(staffDb, clinicId, STAFF.uid, target, { ...totals, discount: 50000, total: -10000 }, null, KEY, true).then((s) => s.committed))
  })

  it('refuses to mark a bill paid without a matching payment', async () => {
    const { staffDb, clinicId, target } = await setup()
    const saved = await createBill(staffDb, clinicId, STAFF.uid, target, totals, null, KEY, true)
    await saved.committed
    const ref = doc(staffDb, 'clinics', clinicId, 'bills', saved.id)
    // Bump `paid` directly.
    await assertFails(updateDoc(ref, { paid: 40000, updatedAt: serverTimestamp() }))
    // Point at a fake payment id that is not written.
    await assertFails(updateDoc(ref, { paid: increment(40000), lastPaymentId: 'fake', updatedAt: serverTimestamp() }))
    // Write a ₹10 payment but add ₹400 to the bill.
    const batch = writeBatch(staffDb)
    const payRef = doc(staffDb, 'clinics', clinicId, 'payments', 'p-small')
    batch.set(payRef, {
      billId: saved.id, billNo: saved.billNo, billKind: 'op', patientId: target.patientId, patientName: 'Lakshmi',
      amount: 1000, mode: 'cash', date: KEY.date, session: KEY.session, status: 'active', createdAt: serverTimestamp(), createdBy: STAFF.uid,
    })
    batch.update(ref, { paid: increment(40000), lastPaymentId: 'p-small', updatedAt: serverTimestamp() })
    await assertFails(batch.commit())
  })

  it('refuses a payment that is not added to its bill', async () => {
    const { staffDb, clinicId, target } = await setup()
    const saved = await createBill(staffDb, clinicId, STAFF.uid, target, totals, null, KEY, true)
    await saved.committed
    await assertFails(
      setDoc(doc(staffDb, 'clinics', clinicId, 'payments', 'orphan'), {
        billId: saved.id, billNo: saved.billNo, billKind: 'op', patientId: target.patientId, patientName: 'Lakshmi',
        amount: 1000, mode: 'cash', date: KEY.date, session: KEY.session, status: 'active', createdAt: serverTimestamp(), createdBy: STAFF.uid,
      }),
    )
  })

  it('cancels a payment with a reason, taking it off the bill', async () => {
    const { staffDb, clinicId, target } = await setup()
    const saved = await createBill(staffDb, clinicId, STAFF.uid, target, totals, { amount: 40000, mode: 'cash' }, KEY, true)
    await saved.committed
    const bill = await readBill(staffDb, clinicId, saved.id)
    const payment = await readPayment(staffDb, clinicId, bill.lastPaymentId!)
    await assertFails(cancelPayment(staffDb, clinicId, STAFF_A, payment, ''))
    await assertSucceeds(cancelPayment(staffDb, clinicId, STAFF_A, payment, 'Wrong amount entered'))
    expect((await readBill(staffDb, clinicId, saved.id)).paid).toBe(0)
    // Cannot cancel twice.
    await assertFails(cancelPayment(staffDb, clinicId, STAFF_A, { ...payment }, 'again'))
  })

  it('only cancels a bill once nothing is paid on it, and never deletes', async () => {
    const { staffDb, clinicId, target } = await setup()
    const saved = await createBill(staffDb, clinicId, STAFF.uid, target, totals, { amount: 10000, mode: 'cash' }, KEY, true)
    await saved.committed
    await assertFails(cancelBill(staffDb, clinicId, STAFF_A, { id: saved.id, billNo: saved.billNo, total: 40000, patientName: 'Lakshmi', items: [] }, 'Duplicate', TODAY))
    const bill = await readBill(staffDb, clinicId, saved.id)
    await cancelPayment(staffDb, clinicId, STAFF_A, await readPayment(staffDb, clinicId, bill.lastPaymentId!), 'Duplicate')
    await assertSucceeds(cancelBill(staffDb, clinicId, STAFF_A, { id: saved.id, billNo: saved.billNo, total: 40000, patientName: 'Lakshmi', items: [] }, 'Duplicate', TODAY))
    await assertFails(addPayment(staffDb, clinicId, STAFF.uid, { ...bill, paid: 0 }, { amount: 100, mode: 'cash' }, KEY))
    await assertFails(deleteDoc(doc(staffDb, 'clinics', clinicId, 'bills', saved.id)))
    await assertFails(deleteDoc(doc(staffDb, 'clinics', clinicId, 'payments', bill.lastPaymentId!)))
  })

  it('stops staff cancelling old money entries; the owner still can', async () => {
    const { ownerDb, staffDb, clinicId, target } = await setup()
    // A bill made 2 days ago, written with rules disabled.
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore() as unknown as Firestore
      const old = new Date(Date.now() - 2 * 86_400_000)
      await setDoc(doc(db, 'clinics', clinicId, 'bills', 'old'), {
        billNo: 'B-0099', kind: 'op', visitId: null, ...target, date: '2026-12-19', session: 'morning',
        items: totals.items, subtotal: 40000, discount: 0, total: 40000, paid: 0, open: true, lastPaymentId: null,
        status: 'active', createdAt: old, createdBy: STAFF.uid, updatedAt: old,
      })
    })
    await assertFails(cancelBill(staffDb, clinicId, STAFF_A, OLD, 'Mistake', TODAY))
    await assertSucceeds(cancelBill(ownerDb, clinicId, OWNER_A, OLD, 'Mistake', TODAY))
  })

  it("keeps a clinic's bills and payments private", async () => {
    const { staffDb, clinicId, target } = await setup()
    const saved = await createBill(staffDb, clinicId, STAFF.uid, target, totals, { amount: 40000, mode: 'cash' }, KEY, true)
    await saved.committed
    const other = dbFor(OTHER)
    await createClinic(other, { ...OTHER, profile })
    await assertFails(getDoc(doc(other, 'clinics', clinicId, 'bills', saved.id)))
    await assertFails(createBill(other, clinicId, OTHER.uid, target, totals, null, KEY, true).then((s) => s.committed))
  })

  it('keeps the open (owing) flag in step with payments', async () => {
    const { staffDb, clinicId, target } = await setup()
    const saved = await createBill(staffDb, clinicId, STAFF.uid, target, totals, { amount: 10000, mode: 'cash' }, KEY, true)
    await assertSucceeds(saved.committed)
    let bill = await readBill(staffDb, clinicId, saved.id)
    expect(bill.open).toBe(true)
    await assertSucceeds(addPayment(staffDb, clinicId, STAFF.uid, bill, { amount: 30000, mode: 'upi' }, KEY))
    bill = await readBill(staffDb, clinicId, saved.id)
    expect(bill.open).toBe(false)

    // Cannot hide a due by flipping the flag alone, or with a payment that does not clear it.
    const unpaid = await createBill(staffDb, clinicId, STAFF.uid, target, totals, null, KEY, true)
    await unpaid.committed
    await assertFails(updateDoc(doc(staffDb, 'clinics', clinicId, 'bills', unpaid.id), { open: false, updatedAt: serverTimestamp() }))
    const half = await readBill(staffDb, clinicId, unpaid.id)
    await assertFails(addPayment(staffDb, clinicId, STAFF.uid, { ...half, total: 10000 }, { amount: 10000, mode: 'cash' }, KEY))

    // The dues list query is allowed for staff and sees only owing bills.
    const open = await getDocs(query(collection(staffDb, 'clinics', clinicId, 'bills'), where('open', '==', true)))
    expect(open.docs.map((d) => d.id)).toEqual([unpaid.id])
    await new Promise<void>((resolve, reject) => {
      const stop = watchOpenBills(staffDb, clinicId, (b) => {
        stop()
        if (b.length === 1) resolve()
        else reject(new Error(`expected 1 open bill, got ${b.length}`))
      }, reject)
    })
  })

  it('numbers pharmacy sales separately and allows paid-up walk-ins only', async () => {
    const { staffDb, clinicId, target } = await setup()
    const sale = await createBill(staffDb, clinicId, STAFF.uid, { ...target, kind: 'pharmacy' }, totals, null, KEY, true)
    await assertSucceeds(sale.committed)
    expect(sale.billNo).toBe('PH-0001')
    const op = await createBill(staffDb, clinicId, STAFF.uid, target, totals, null, KEY, true)
    expect(op.billNo).toBe('B-0001')
    await op.committed

    const walkIn: BillFor = { kind: 'pharmacy', visitId: null, patientId: '', patientName: 'Walk-in', patientCode: '' }
    await assertSucceeds(createBill(staffDb, clinicId, STAFF.uid, walkIn, totals, { amount: 40000, mode: 'cash' }, KEY, true).then((s) => s.committed))
    // No credit without a patient record.
    await assertFails(createBill(staffDb, clinicId, STAFF.uid, walkIn, totals, { amount: 10000, mode: 'cash' }, KEY, true).then((s) => s.committed))
    // An OP bill always needs a patient, and a pharmacy sale cannot name a patient who does not exist.
    await assertFails(createBill(staffDb, clinicId, STAFF.uid, { ...walkIn, kind: 'op' }, totals, { amount: 40000, mode: 'cash' }, KEY, true).then((s) => s.committed))
    await assertFails(createBill(staffDb, clinicId, STAFF.uid, { ...walkIn, patientId: 'nobody' }, totals, null, KEY, true).then((s) => s.committed))
  })
})
