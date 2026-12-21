import { readFileSync } from 'node:fs'
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { collection, doc, getDocs, query, setDoc, updateDoc, where, type Firestore } from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { acceptInvite, createClinic, findInvitesForPhone, inviteStaff } from '../../src/data/clinicRepo'
import { addExpense, cancelExpense, setStaffCanAddExpenses, type Reader } from '../../src/data/expenseRepo'
import type { Expense, ExpenseInput } from '../../src/domain/expenses'
import type { ClinicProfile } from '../../src/domain/types'

let env: RulesTestEnvironment
const OWNER = { uid: 'owner-1', phone: '+919800000001' }
const STAFF = { uid: 'staff-1', phone: '+919800000003' }
const OTHER = { uid: 'owner-2', phone: '+919800000002' }
const profile: ClinicProfile = { name: 'Clinic', doctorName: 'Dr. A', specialty: 'general', address: '', phone: '', upiId: '', sessionSplitHour: 14 }
const supplies: ExpenseInput = { date: '2026-12-21', category: 'supplies', amount: 45000, mode: 'cash', paidTo: 'Medplus', note: '' }
const rent: ExpenseInput = { date: '2026-12-21', category: 'rent', amount: 1500000, mode: 'upi', paidTo: 'Landlord', note: 'December' }

const dbFor = (u: { uid: string; phone: string }) => env.authenticatedContext(u.uid, { phone_number: u.phone }).firestore() as unknown as Firestore
const expensesOf = (db: Firestore, clinicId: string) => collection(db, 'clinics', clinicId, 'expenses')

async function setup() {
  const ownerDb = dbFor(OWNER)
  const clinicId = await createClinic(ownerDb, { ...OWNER, profile })
  await inviteStaff(ownerDb, { id: clinicId, name: 'Clinic' }, { uid: OWNER.uid, name: 'Dr. A' }, { name: 'Ravi', phone: STAFF.phone })
  const staffDb = dbFor(STAFF)
  await acceptInvite(staffDb, STAFF.uid, (await findInvitesForPhone(staffDb, STAFF.phone))[0])
  return { ownerDb, staffDb, clinicId }
}

/** Reads from the server with the same filters the app uses (staff must filter on createdBy). */
async function dayExpenses(db: Firestore, clinicId: string, reader: Reader, date: string) {
  const mine = reader.isOwner ? [] : [where('createdBy', '==', reader.uid)]
  const snap = await getDocs(query(expensesOf(db, clinicId), ...mine, where('date', '==', date)))
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Expense)
}

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-clinicdesk', firestore: { rules: readFileSync('firestore.rules', 'utf8') } })
})
afterAll(async () => env?.cleanup())
beforeEach(async () => env.clearFirestore())

describe('expenses', () => {
  it('lets staff record expenses but see only their own', async () => {
    const { ownerDb, staffDb, clinicId } = await setup()
    await assertSucceeds(addExpense(staffDb, clinicId, { uid: STAFF.uid, name: 'Ravi' }, supplies))
    await assertSucceeds(addExpense(ownerDb, clinicId, { uid: OWNER.uid, name: 'Dr. A' }, rent))

    expect((await dayExpenses(ownerDb, clinicId, { uid: OWNER.uid, isOwner: true }, '2026-12-21')).map((e) => e.category).sort()).toEqual(['rent', 'supplies'])
    expect((await dayExpenses(staffDb, clinicId, { uid: STAFF.uid, isOwner: false }, '2026-12-21')).map((e) => e.category)).toEqual(['supplies'])
    // A staff query without the createdBy filter is refused (it could return the owner's rent).
    await assertFails(getDocs(query(expensesOf(staffDb, clinicId), where('date', '==', '2026-12-21'))))
  })

  it('checks the entry: category, amount, note for "other", and who wrote it', async () => {
    const { staffDb, clinicId } = await setup()
    const by = { uid: STAFF.uid, name: 'Ravi' }
    await assertFails(addExpense(staffDb, clinicId, by, { ...supplies, amount: 0 }))
    await assertFails(addExpense(staffDb, clinicId, by, { ...supplies, category: 'party' as never }))
    await assertFails(addExpense(staffDb, clinicId, by, { ...supplies, category: 'other', note: '' }))
    await assertFails(addExpense(staffDb, clinicId, { uid: OWNER.uid, name: 'Ravi' }, supplies))
    await assertFails(addExpense(staffDb, clinicId, { uid: STAFF.uid, name: 'Dr. A' }, supplies))
    await assertFails(setDoc(doc(expensesOf(staffDb, clinicId)), { ...supplies, status: 'cancelled', createdBy: STAFF.uid, createdByName: 'Ravi' }))
  })

  it('lets the owner stop staff recording expenses', async () => {
    const { ownerDb, staffDb, clinicId } = await setup()
    await assertFails(updateDoc(doc(staffDb, 'clinics', clinicId), { staffCanAddExpenses: false }))
    await assertSucceeds(setStaffCanAddExpenses(ownerDb, clinicId, { uid: OWNER.uid, name: 'Dr. A' }, false))
    await assertFails(addExpense(staffDb, clinicId, { uid: STAFF.uid, name: 'Ravi' }, supplies))
    await assertSucceeds(addExpense(ownerDb, clinicId, { uid: OWNER.uid, name: 'Dr. A' }, supplies))
    await assertSucceeds(setStaffCanAddExpenses(ownerDb, clinicId, { uid: OWNER.uid, name: 'Dr. A' }, true))
    await assertSucceeds(addExpense(staffDb, clinicId, { uid: STAFF.uid, name: 'Ravi' }, supplies))
  })

  it('never deletes: cancelling needs a reason, staff only their own', async () => {
    const { ownerDb, staffDb, clinicId } = await setup()
    await addExpense(ownerDb, clinicId, { uid: OWNER.uid, name: 'Dr. A' }, rent)
    await addExpense(staffDb, clinicId, { uid: STAFF.uid, name: 'Ravi' }, supplies)
    const [rentE] = (await dayExpenses(ownerDb, clinicId, { uid: OWNER.uid, isOwner: true }, '2026-12-21')).filter((e) => e.category === 'rent')
    const [mineE] = await dayExpenses(staffDb, clinicId, { uid: STAFF.uid, isOwner: false }, '2026-12-21')

    await assertFails(cancelExpense(staffDb, clinicId, { uid: STAFF.uid, name: 'Ravi' }, rentE, 'Wrong'))
    await assertFails(cancelExpense(staffDb, clinicId, { uid: STAFF.uid, name: 'Ravi' }, mineE, ' '))
    await assertFails(updateDoc(doc(staffDb, 'clinics', clinicId, 'expenses', mineE.id), { amount: 100 }))
    await assertSucceeds(cancelExpense(staffDb, clinicId, { uid: STAFF.uid, name: 'Ravi' }, mineE, 'Entered twice'))
    await assertSucceeds(cancelExpense(ownerDb, clinicId, { uid: OWNER.uid, name: 'Dr. A' }, rentE, 'Paid next month'))
  })

  it("keeps one clinic's expenses from another", async () => {
    const { ownerDb, clinicId } = await setup()
    await addExpense(ownerDb, clinicId, { uid: OWNER.uid, name: 'Dr. A' }, rent)
    const other = dbFor(OTHER)
    await createClinic(other, { ...OTHER, profile })
    await assertFails(getDocs(query(expensesOf(other, clinicId), where('createdBy', '==', OTHER.uid))))
    await assertFails(addExpense(other, clinicId, { uid: OTHER.uid, name: 'Dr. A' }, rent))
  })
})
