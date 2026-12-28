// Gaps from docs/SECURITY-REVIEW.md: entry dates checked against server time,
// discounts need a reason, and a locked plan blocks changes but not reading.
import { readFileSync } from 'node:fs'
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { doc, getDoc, getDocs, collection, Timestamp, updateDoc, type Firestore } from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import { addPayment, createBill, type BillFor } from '../../src/data/billingRepo'
import { acceptInvite, createClinic, findInvitesForPhone, inviteStaff } from '../../src/data/clinicRepo'
import { addExpense } from '../../src/data/expenseRepo'
import { createPatient } from '../../src/data/patientRepo'
import { computeBill, type Bill } from '../../src/domain/billing'
import type { ExpenseInput } from '../../src/domain/expenses'
import { EMPTY_PATIENT } from '../../src/domain/patients'
import type { ClinicProfile } from '../../src/domain/types'
import { istDate, TODAY } from './dates'

let env: RulesTestEnvironment
const OWNER = { uid: 'owner-1', phone: '+919800000001' }
const STAFF = { uid: 'staff-1', phone: '+919800000003' }
const profile: ClinicProfile = { name: 'Clinic', doctorName: 'Dr. A', specialty: 'general', address: '', phone: '', upiId: '', sessionSplitHour: 14 }
const dbFor = (u: { uid: string; phone: string }) => env.authenticatedContext(u.uid, { phone_number: u.phone }).firestore() as unknown as Firestore
const day = (date: string) => ({ date, session: 'morning' as const })
const lines = [{ key: 'a', serviceId: null, name: 'Consultation', qty: 1, price: '300' }]
const plain = computeBill(lines, '').totals!
const expense = (date: string): ExpenseInput => ({ date, category: 'supplies', amount: 45000, mode: 'cash', paidTo: 'Medplus', note: '' })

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

async function setPlan(clinicId: string, plan: Record<string, unknown>) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await updateDoc(doc(ctx.firestore() as unknown as Firestore, 'clinics', clinicId), { plan })
  })
}
const daysFromNow = (n: number) => Timestamp.fromMillis(Date.now() + n * 86_400_000)

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-clinicdesk', firestore: { rules: readFileSync('firestore.rules', 'utf8') } })
})
afterAll(async () => env?.cleanup())
beforeEach(async () => env.clearFirestore())

describe('entry dates', () => {
  it('takes bills and payments for today and the last 2 days (offline sync), not older or future days', async () => {
    const { staffDb, clinicId, target } = await setup()
    await assertSucceeds(createBill(staffDb, clinicId, STAFF.uid, target, plain, { amount: 30000, mode: 'cash' }, day(TODAY), true).then((s) => s.committed))
    await assertSucceeds(createBill(staffDb, clinicId, STAFF.uid, target, plain, null, day(istDate(-2)), true).then((s) => s.committed))
    await assertFails(createBill(staffDb, clinicId, STAFF.uid, target, plain, null, day(istDate(-4)), true).then((s) => s.committed))
    // Two days ahead, not one: the rules allow tomorrow in the last hour of the Indian day (a phone clock
    // running fast at midnight), so "tomorrow" would pass between 23:00 and 24:00 IST.
    await assertFails(createBill(staffDb, clinicId, STAFF.uid, target, plain, null, day(istDate(2)), true).then((s) => s.committed))
  })

  it('refuses a payment moved to an earlier day', async () => {
    const { staffDb, clinicId, target } = await setup()
    const saved = await createBill(staffDb, clinicId, STAFF.uid, target, plain, null, day(TODAY), true)
    await saved.committed
    const bill = { id: saved.id, ...(await getDoc(doc(staffDb, 'clinics', clinicId, 'bills', saved.id))).data() } as Bill
    await assertFails(addPayment(staffDb, clinicId, STAFF.uid, bill, { amount: 10000, mode: 'cash' }, day(istDate(-5))))
    await assertSucceeds(addPayment(staffDb, clinicId, STAFF.uid, bill, { amount: 10000, mode: 'cash' }, day(TODAY)))
  })

  it('lets staff record expenses from the last week only; the owner any past day; nobody a future day', async () => {
    const { ownerDb, staffDb, clinicId } = await setup()
    await assertSucceeds(addExpense(staffDb, clinicId, { uid: STAFF.uid, name: 'Ravi' }, expense(istDate(-6))))
    await assertFails(addExpense(staffDb, clinicId, { uid: STAFF.uid, name: 'Ravi' }, expense(istDate(-10))))
    await assertSucceeds(addExpense(ownerDb, clinicId, { uid: OWNER.uid, name: 'Dr. A' }, expense(istDate(-40))))
    await assertFails(addExpense(ownerDb, clinicId, { uid: OWNER.uid, name: 'Dr. A' }, expense(istDate(2))))
  })
})

describe('discounts', () => {
  it('needs a reason for any discount', async () => {
    const { staffDb, clinicId, target } = await setup()
    const discounted = computeBill(lines, '300', 'Staff family').totals!
    const { discountReason: _dropped, ...noReason } = discounted
    void _dropped
    await assertFails(createBill(staffDb, clinicId, STAFF.uid, target, noReason, null, day(TODAY), true).then((s) => s.committed))
    await assertFails(createBill(staffDb, clinicId, STAFF.uid, target, { ...discounted, discountReason: '' }, null, day(TODAY), true).then((s) => s.committed))
    await assertSucceeds(createBill(staffDb, clinicId, STAFF.uid, target, discounted, null, day(TODAY), true).then((s) => s.committed))
  })
})

describe('plan lock', () => {
  it('blocks new records once a trial has ended, but the clinic can still read its data', async () => {
    const { staffDb, ownerDb, clinicId, target } = await setup()
    await setPlan(clinicId, { status: 'trial', trialEndsAt: daysFromNow(-3), changedAt: Timestamp.now() })
    await assertFails(createBill(staffDb, clinicId, STAFF.uid, target, plain, null, day(TODAY), true).then((s) => s.committed))
    await assertFails(createPatient(ownerDb, clinicId, OWNER.uid, { ...EMPTY_PATIENT, name: 'Meena', phone: '9840012345' }, true).then((p) => p.committed))
    await assertFails(addExpense(ownerDb, clinicId, { uid: OWNER.uid, name: 'Dr. A' }, expense(TODAY)))
    await assertSucceeds(getDocs(collection(ownerDb, 'clinics', clinicId, 'patients')))
    await assertSucceeds(getDocs(collection(ownerDb, 'clinics', clinicId, 'bills')))
  })

  it('keeps working during the 7-day grace after a paid plan ends, then locks; suspended locks at once', async () => {
    const { staffDb, clinicId, target } = await setup()
    await setPlan(clinicId, { status: 'active', trialEndsAt: daysFromNow(-60), paidUntil: daysFromNow(-5), changedAt: Timestamp.now() })
    await assertSucceeds(createBill(staffDb, clinicId, STAFF.uid, target, plain, null, day(TODAY), true).then((s) => s.committed))
    await setPlan(clinicId, { status: 'active', trialEndsAt: daysFromNow(-60), paidUntil: daysFromNow(-10), changedAt: Timestamp.now() })
    await assertFails(createBill(staffDb, clinicId, STAFF.uid, target, plain, null, day(TODAY), true).then((s) => s.committed))
    await setPlan(clinicId, { status: 'suspended', trialEndsAt: daysFromNow(20), changedAt: Timestamp.now() })
    await assertFails(createBill(staffDb, clinicId, STAFF.uid, target, plain, null, day(TODAY), true).then((s) => s.committed))
  })
})
