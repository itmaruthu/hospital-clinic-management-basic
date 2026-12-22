import { TODAY } from './dates'
import { readFileSync } from 'node:fs'
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc, updateDoc, writeBatch, type Firestore } from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { cancelPayment, createBill, type BillFor } from '../../src/data/billingRepo'
import { acceptInvite, createClinic, findInvitesForPhone, inviteStaff } from '../../src/data/clinicRepo'
import { setStaffCanAddExpenses } from '../../src/data/expenseRepo'
import { createPatient } from '../../src/data/patientRepo'
import { computeBill, type Bill, type Payment } from '../../src/domain/billing'
import { EMPTY_PATIENT } from '../../src/domain/patients'
import type { ClinicProfile } from '../../src/domain/types'

let env: RulesTestEnvironment
const OWNER = { uid: 'owner-1', phone: '+919800000001' }
const STAFF = { uid: 'staff-1', phone: '+919800000003' }
const OWNER_A = { uid: OWNER.uid, name: 'Dr. A' }
const STAFF_A = { uid: STAFF.uid, name: 'Ravi' }
const KEY = { date: TODAY, session: 'morning' as const }
const profile: ClinicProfile = { name: 'Clinic', doctorName: 'Dr. A', specialty: 'general', address: '', phone: '', upiId: '', sessionSplitHour: 14 }
const dbFor = (u: { uid: string; phone: string }) => env.authenticatedContext(u.uid, { phone_number: u.phone }).firestore() as unknown as Firestore
const totals = computeBill([{ key: 'a', serviceId: null, name: 'Consultation', qty: 1, price: '300' }], '').totals!

async function setup() {
  const ownerDb = dbFor(OWNER)
  const clinicId = await createClinic(ownerDb, { ...OWNER, profile })
  await inviteStaff(ownerDb, { id: clinicId, name: 'Clinic' }, OWNER_A, { name: 'Ravi', phone: STAFF.phone })
  const staffDb = dbFor(STAFF)
  await acceptInvite(staffDb, STAFF.uid, (await findInvitesForPhone(staffDb, STAFF.phone))[0])
  const p = await createPatient(ownerDb, clinicId, OWNER.uid, { ...EMPTY_PATIENT, name: 'Lakshmi', phone: '9876543210' }, true)
  await p.committed
  const target: BillFor = { kind: 'op', visitId: null, patientId: p.id, patientName: 'Lakshmi', patientCode: p.code }
  const saved = await createBill(staffDb, clinicId, STAFF.uid, target, totals, { amount: 30000, mode: 'cash' }, KEY, true)
  await saved.committed
  const bill = { id: saved.id, ...(await getDoc(doc(staffDb, 'clinics', clinicId, 'bills', saved.id))).data() } as Bill
  const payment = { id: bill.lastPaymentId!, ...(await getDoc(doc(staffDb, 'clinics', clinicId, 'payments', bill.lastPaymentId!))).data() } as Payment
  return { ownerDb, staffDb, clinicId, bill, payment }
}

const entry = (by: { uid: string; name: string }, over: Record<string, unknown> = {}) => ({
  action: 'patient.edit', summary: 'Lakshmi · phone changed', refId: 'p1', by: by.uid, byName: by.name, at: serverTimestamp(), ...over,
})

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-clinicdesk', firestore: { rules: readFileSync('firestore.rules', 'utf8') } })
})
afterAll(async () => env?.cleanup())
beforeEach(async () => env.clearFirestore())

describe('activity log', () => {
  it('records who cancelled a payment, readable by the owner only', async () => {
    const { ownerDb, staffDb, clinicId, payment } = await setup()
    await assertSucceeds(cancelPayment(staffDb, clinicId, STAFF_A, payment, 'Wrong amount'))
    const log = await getDocs(collection(ownerDb, 'clinics', clinicId, 'audit'))
    const cancel = log.docs.find((d) => d.id === `payment-${payment.id}`)?.data()
    expect(cancel).toMatchObject({ action: 'payment.cancel', by: STAFF.uid, byName: 'Ravi', amount: 30000, reason: 'Wrong amount', refId: payment.id })
    await assertFails(getDocs(collection(staffDb, 'clinics', clinicId, 'audit')))
  })

  it('refuses a payment cancellation that skips the log', async () => {
    const { staffDb, clinicId, bill, payment } = await setup()
    const batch = writeBatch(staffDb)
    batch.update(doc(staffDb, 'clinics', clinicId, 'payments', payment.id), {
      status: 'cancelled', cancelReason: 'x', cancelledAt: serverTimestamp(), cancelledBy: STAFF.uid,
    })
    batch.update(doc(staffDb, 'clinics', clinicId, 'bills', bill.id), {
      paid: 0, open: true, lastPaymentId: payment.id, updatedAt: serverTimestamp(),
    })
    await assertFails(batch.commit())
  })

  it('cannot be edited or deleted, even by the owner', async () => {
    const { ownerDb, staffDb, clinicId, payment } = await setup()
    await cancelPayment(staffDb, clinicId, STAFF_A, payment, 'Wrong amount')
    const ref = doc(ownerDb, 'clinics', clinicId, 'audit', `payment-${payment.id}`)
    await assertFails(updateDoc(ref, { reason: 'changed' }))
    await assertFails(deleteDoc(ref))
  })

  it('checks who wrote each entry and what staff may log', async () => {
    const { ownerDb, staffDb, clinicId } = await setup()
    const col = (db: Firestore) => collection(db, 'clinics', clinicId, 'audit')
    await assertSucceeds(setDoc(doc(col(staffDb)), entry(STAFF_A)))
    await assertFails(setDoc(doc(col(staffDb)), entry({ uid: STAFF.uid, name: 'Dr. A' }))) // wrong name
    await assertFails(setDoc(doc(col(staffDb)), entry({ uid: OWNER.uid, name: 'Dr. A' }))) // pretending to be the owner
    await assertFails(setDoc(doc(col(staffDb)), entry(STAFF_A, { action: 'settings.clinic' })))
    await assertFails(setDoc(doc(col(staffDb)), entry(STAFF_A, { action: 'made.up' })))
    await assertFails(setDoc(doc(col(staffDb)), entry(STAFF_A, { extra: true })))
    await assertSucceeds(setDoc(doc(col(ownerDb)), entry(OWNER_A, { action: 'settings.clinic' })))
    await assertSucceeds(setStaffCanAddExpenses(ownerDb, clinicId, OWNER_A, false))
  })
})
