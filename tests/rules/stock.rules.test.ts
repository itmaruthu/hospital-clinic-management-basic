import { TODAY } from './dates'
import { readFileSync } from 'node:fs'
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { doc, getDoc, increment, serverTimestamp, Timestamp, updateDoc, writeBatch, type Firestore } from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { cancelBill, createBill, type BillFor } from '../../src/data/billingRepo'
import { acceptInvite, createClinic, findInvitesForPhone, inviteStaff } from '../../src/data/clinicRepo'
import { createPatient } from '../../src/data/patientRepo'
import { addMedicine, addStock, correctStock, setStockTracking, updateMedicine } from '../../src/data/stockRepo'
import { computeBill, type DraftItem } from '../../src/domain/billing'
import { MAX_MEDICINES_PER_SALE } from '../../src/domain/stock'
import { EMPTY_PATIENT } from '../../src/domain/patients'
import type { ClinicProfile } from '../../src/domain/types'

let env: RulesTestEnvironment
const OWNER = { uid: 'owner-1', phone: '+919800000001' }
const STAFF = { uid: 'staff-1', phone: '+919800000003' }
const OTHER = { uid: 'owner-2', phone: '+919800000002' }
const OWNER_A = { uid: OWNER.uid, name: 'Dr. A' }
const STAFF_A = { uid: STAFF.uid, name: 'Ravi' }
const OTHER_A = { uid: OTHER.uid, name: 'Dr. B' }
const KEY = { date: TODAY, session: 'morning' as const }
const profile: ClinicProfile = { name: 'Clinic', doctorName: 'Dr. A', specialty: 'general', address: '', phone: '', upiId: '', sessionSplitHour: 14 }
const dbFor = (u: { uid: string; phone: string }) => env.authenticatedContext(u.uid, { phone_number: u.phone }).firestore() as unknown as Firestore

async function setup() {
  const ownerDb = dbFor(OWNER)
  const clinicId = await createClinic(ownerDb, { ...OWNER, profile })
  await inviteStaff(ownerDb, { id: clinicId, name: 'Clinic' }, OWNER_A, { name: 'Ravi', phone: STAFF.phone })
  const staffDb = dbFor(STAFF)
  await acceptInvite(staffDb, STAFF.uid, (await findInvitesForPhone(staffDb, STAFF.phone))[0])
  const p = await createPatient(ownerDb, clinicId, OWNER.uid, { ...EMPTY_PATIENT, name: 'Lakshmi', phone: '9876543210' }, true)
  await p.committed
  const target: BillFor = { kind: 'pharmacy', visitId: null, patientId: p.id, patientName: 'Lakshmi', patientCode: p.code }
  const para = addMedicine(staffDb, clinicId, STAFF_A, { name: 'Paracetamol 500', price: 200, stock: 100, lowAt: 20 }, TODAY)
  await para.committed
  return { ownerDb, staffDb, clinicId, target, paraId: para.id }
}

const stockOf = async (db: Firestore, clinicId: string, id: string) => (await getDoc(doc(db, 'clinics', clinicId, 'medicines', id))).data()!.stock as number
const line = (key: string, medicineId: string, name: string, qty: number, price = '2'): DraftItem => ({ key, serviceId: null, medicineId, name, qty, price })

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-clinicdesk', firestore: { rules: readFileSync('firestore.rules', 'utf8') } })
})
afterAll(async () => env?.cleanup())
beforeEach(async () => env.clearFirestore())

describe('medicine stock', () => {
  it('staff add a medicine and new stock; a sale takes units off; cancelling puts them back', async () => {
    const { staffDb, clinicId, target, paraId } = await setup()
    expect(await stockOf(staffDb, clinicId, paraId)).toBe(100)
    await assertSucceeds(addStock(staffDb, clinicId, STAFF_A, { id: paraId, name: 'Paracetamol 500' }, 50, TODAY))
    expect(await stockOf(staffDb, clinicId, paraId)).toBe(150)

    const cough = addMedicine(staffDb, clinicId, STAFF_A, { name: 'Cough syrup', price: 8500, stock: 10, lowAt: 2 }, TODAY)
    await cough.committed
    // Paracetamol on two lines counts once, as 15 units.
    const totals = computeBill([line('a', paraId, 'Paracetamol 500', 10), line('b', cough.id, 'Cough syrup', 1, '85'), line('c', paraId, 'Paracetamol 500', 5)], '').totals!
    const saved = await createBill(staffDb, clinicId, STAFF.uid, target, totals, null, KEY, true, STAFF_A)
    await assertSucceeds(saved.committed)
    expect(await stockOf(staffDb, clinicId, paraId)).toBe(135)
    expect(await stockOf(staffDb, clinicId, cough.id)).toBe(9)

    await assertSucceeds(cancelBill(staffDb, clinicId, STAFF_A, { id: saved.id, billNo: saved.billNo, total: totals.total, patientName: 'Lakshmi', items: totals.items }, 'Wrong patient', TODAY))
    expect(await stockOf(staffDb, clinicId, paraId)).toBe(150)
    expect(await stockOf(staffDb, clinicId, cough.id)).toBe(10)
  })

  it('refuses a count change without a matching move', async () => {
    const { staffDb, clinicId, paraId } = await setup()
    const ref = doc(staffDb, 'clinics', clinicId, 'medicines', paraId)
    // No move at all.
    const b1 = writeBatch(staffDb)
    b1.update(ref, { stock: increment(500), updatedAt: serverTimestamp() })
    await assertFails(b1.commit())
    // A move that says +5 while the count goes up by 500.
    const b2 = writeBatch(staffDb)
    const mv = doc(staffDb, 'clinics', clinicId, 'stockMoves', 'fake-1')
    b2.set(mv, { medicineId: paraId, medicineName: 'Paracetamol 500', change: 5, kind: 'add', date: TODAY, by: STAFF.uid, byName: 'Ravi', at: serverTimestamp() })
    b2.update(ref, { stock: increment(500), lastMoveId: 'fake-1', updatedAt: serverTimestamp() })
    await assertFails(b2.commit())
  })

  it('lets only the owner correct the count, with a reason', async () => {
    const { ownerDb, staffDb, clinicId, paraId } = await setup()
    const m = { id: paraId, name: 'Paracetamol 500', stock: 100 }
    await assertFails(correctStock(staffDb, clinicId, STAFF_A, m, 80, 'Counted shelf', TODAY))
    await assertFails(correctStock(ownerDb, clinicId, OWNER_A, m, 80, '', TODAY))
    await assertSucceeds(correctStock(ownerDb, clinicId, OWNER_A, m, 80, 'Counted shelf', TODAY))
    expect(await stockOf(ownerDb, clinicId, paraId)).toBe(80)
  })

  it('does not let staff take stock off as a "delivery", or put stock back without a cancelled sale', async () => {
    const { staffDb, clinicId, paraId } = await setup()
    await assertFails(addStock(staffDb, clinicId, STAFF_A, { id: paraId, name: 'Paracetamol 500' }, -30, TODAY))
    const b = writeBatch(staffDb)
    const mv = doc(staffDb, 'clinics', clinicId, 'stockMoves', 'return-nobill-' + paraId)
    b.set(mv, { medicineId: paraId, medicineName: 'Paracetamol 500', change: 30, kind: 'return', billId: 'nobill', date: TODAY, by: STAFF.uid, byName: 'Ravi', at: serverTimestamp() })
    b.update(doc(staffDb, 'clinics', clinicId, 'medicines', paraId), { stock: increment(30), lastMoveId: mv.id, updatedAt: serverTimestamp() })
    await assertFails(b.commit())
  })

  it('keeps price and name changes to the owner, and other clinics out', async () => {
    const { ownerDb, staffDb, clinicId, paraId } = await setup()
    await assertFails(updateMedicine(staffDb, clinicId, paraId, { price: 100 }))
    await assertSucceeds(updateMedicine(ownerDb, clinicId, paraId, { price: 250, lowAt: 30 }))
    await assertSucceeds(updateMedicine(ownerDb, clinicId, paraId, { active: false }))
    const otherDb = dbFor(OTHER)
    await assertFails(getDoc(doc(otherDb, 'clinics', clinicId, 'medicines', paraId)))
    await assertFails(addStock(otherDb, clinicId, OTHER_A, { id: paraId, name: 'Paracetamol 500' }, 5, TODAY))
  })

  it(`saves and cancels a sale of ${MAX_MEDICINES_PER_SALE} different medicines in one go`, async () => {
    const { staffDb, clinicId, target } = await setup()
    const ids: string[] = []
    for (let i = 0; i < MAX_MEDICINES_PER_SALE; i++) {
      const m = addMedicine(staffDb, clinicId, STAFF_A, { name: `Med ${i}`, price: 100, stock: 10, lowAt: 0 }, TODAY)
      await m.committed
      ids.push(m.id)
    }
    const totals = computeBill(ids.map((id, i) => line(`k${i}`, id, `Med ${i}`, 1, '1')), '').totals!
    const saved = await createBill(staffDb, clinicId, STAFF.uid, target, totals, null, KEY, true, STAFF_A)
    await assertSucceeds(saved.committed)
    expect(await stockOf(staffDb, clinicId, ids[MAX_MEDICINES_PER_SALE - 1])).toBe(9)
    await assertSucceeds(cancelBill(staffDb, clinicId, STAFF_A, { id: saved.id, billNo: saved.billNo, total: totals.total, patientName: 'Lakshmi', items: totals.items }, 'Mistake', TODAY))
    expect(await stockOf(staffDb, clinicId, ids[MAX_MEDICINES_PER_SALE - 1])).toBe(10)
  })
})

describe('medicine stock and plans', () => {
  async function setPlan(clinicId: string, plan: Record<string, unknown>) {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await updateDoc(doc(ctx.firestore() as unknown as Firestore, 'clinics', clinicId), { plan })
    })
  }
  const paid = (tier?: string) => {
    return { status: 'active', trialEndsAt: Timestamp.fromMillis(Date.now() - 40 * 86400000), paidUntil: Timestamp.fromMillis(Date.now() + 30 * 86400000), ...(tier ? { tier } : {}), changedAt: Timestamp.now() }
  }

  it('is in the trial and Plus, but not Basic', async () => {
    const { ownerDb, staffDb, clinicId, paraId } = await setup()
    await setPlan(clinicId, paid('basic'))
    await assertFails(addStock(staffDb, clinicId, STAFF_A, { id: paraId, name: 'Paracetamol 500' }, 5, TODAY))
    await assertFails(setStockTracking(ownerDb, clinicId, true))
    await setPlan(clinicId, paid()) // a paid plan with no tier counts as Basic
    await assertFails(addMedicine(staffDb, clinicId, STAFF_A, { name: 'ORS', price: 2000, stock: 5, lowAt: 0 }, TODAY).committed)
    await setPlan(clinicId, paid('plus'))
    await assertSucceeds(addStock(staffDb, clinicId, STAFF_A, { id: paraId, name: 'Paracetamol 500' }, 5, TODAY))
    await assertSucceeds(setStockTracking(ownerDb, clinicId, true))
  })

  it('still lets a Basic clinic cancel an old stock sale (without restocking) and turn stock off', async () => {
    const { ownerDb, staffDb, clinicId, target, paraId } = await setup()
    await setStockTracking(ownerDb, clinicId, true)
    const totals = computeBill([line('a', paraId, 'Paracetamol 500', 4)], '').totals!
    const saved = await createBill(staffDb, clinicId, STAFF.uid, target, totals, null, KEY, true, STAFF_A)
    await saved.committed
    await setPlan(clinicId, paid('basic'))
    const bill = { id: saved.id, billNo: saved.billNo, total: totals.total, patientName: 'Lakshmi', items: totals.items }
    await assertFails(cancelBill(staffDb, clinicId, STAFF_A, bill, 'Mistake', TODAY, true))
    await assertSucceeds(cancelBill(staffDb, clinicId, STAFF_A, bill, 'Mistake', TODAY, false))
    await assertSucceeds(setStockTracking(ownerDb, clinicId, false))
  })

  it('keeps purchase details (batch, expiry, supplier, price paid) to the trial, Plus and Pro, and to deliveries', async () => {
    const { ownerDb, staffDb, clinicId, paraId } = await setup()
    const med = { id: paraId, name: 'Paracetamol 500' }
    const buy = { batch: 'B12', expiry: '2027-06', supplier: 'Sri Balaji', cost: 120 }
    // Trial: delivery with details sets the medicine's cost too.
    await assertSucceeds(addStock(staffDb, clinicId, STAFF_A, med, 10, TODAY, buy))
    expect((await getDoc(doc(staffDb, 'clinics', clinicId, 'medicines', paraId))).data()!.cost).toBe(120)
    await assertSucceeds(addMedicine(staffDb, clinicId, STAFF_A, { name: 'ORS', price: 2000, stock: 5, lowAt: 0 }, TODAY, { expiry: '2027-01', cost: 1500 }).committed)
    // A cost on the medicine that the delivery doesn't carry is refused.
    const batch = writeBatch(staffDb)
    const moveRef = doc(staffDb, 'clinics', clinicId, 'stockMoves', 'm-x')
    batch.set(moveRef, { medicineId: paraId, medicineName: 'Paracetamol 500', change: 1, kind: 'add', cost: 100, date: TODAY, by: STAFF.uid, byName: 'Ravi', at: serverTimestamp() })
    batch.update(doc(staffDb, 'clinics', clinicId, 'medicines', paraId), { stock: increment(1), lastMoveId: 'm-x', cost: 1, updatedAt: serverTimestamp() })
    await assertFails(batch.commit())
    // Bad expiry, and details on a correction, are refused.
    await assertFails(addStock(staffDb, clinicId, STAFF_A, med, 1, TODAY, { expiry: '2027-13' }))
    // A full expiry date is accepted; an impossible day is refused.
    await assertSucceeds(addStock(staffDb, clinicId, STAFF_A, med, 1, TODAY, { expiry: '2027-06-15' }))
    await assertFails(addStock(staffDb, clinicId, STAFF_A, med, 1, TODAY, { expiry: '2027-06-32' }))
    const fix = writeBatch(ownerDb)
    const fixRef = doc(ownerDb, 'clinics', clinicId, 'stockMoves', 'm-y')
    fix.set(fixRef, { medicineId: paraId, medicineName: 'Paracetamol 500', change: -1, kind: 'correct', reason: 'Broken', batch: 'B1', date: TODAY, by: OWNER.uid, byName: 'Dr. A', at: serverTimestamp() })
    fix.update(doc(ownerDb, 'clinics', clinicId, 'medicines', paraId), { stock: increment(-1), lastMoveId: 'm-y', updatedAt: serverTimestamp() })
    await assertFails(fix.commit())
    // Plus: stock and purchase details both allowed.
    await setPlan(clinicId, paid('plus'))
    await assertSucceeds(addStock(staffDb, clinicId, STAFF_A, med, 1, TODAY))
    await assertSucceeds(addStock(staffDb, clinicId, STAFF_A, med, 1, TODAY, { expiry: '2027-06' }))
    await assertSucceeds(updateMedicine(ownerDb, clinicId, paraId, { cost: 105 }))
    await setPlan(clinicId, paid('pro'))
    await assertSucceeds(addStock(staffDb, clinicId, STAFF_A, med, 1, TODAY, { expiry: '2027-06' }))
    await assertSucceeds(updateMedicine(ownerDb, clinicId, paraId, { cost: 110 }))
  })
})
