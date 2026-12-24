import { istDate, TODAY } from './dates'
import { readFileSync } from 'node:fs'
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { doc, getDoc, getDocs, collection, setDoc, Timestamp, updateDoc, serverTimestamp, type Firestore } from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import { acceptInvite, createClinic, findInvitesForPhone, inviteStaff } from '../../src/data/clinicRepo'
import {
  addEmployee,
  cancelPayslip,
  checkIn,
  giveAdvance,
  markDay,
  payPayslip,
  setEmployeeLeft,
  setPayTerms,
  setStaffCanMarkAttendance,
  updateEmployee,
} from '../../src/data/staffRepo'
import { buildPayslip, monthSummary, type Payslip } from '../../src/domain/staff'
import { query, where, writeBatch } from 'firebase/firestore'
import type { Employee, EmployeeInput } from '../../src/domain/staff'
import type { ClinicProfile } from '../../src/domain/types'

let env: RulesTestEnvironment
const OWNER = { uid: 'owner-1', phone: '+919800000001' }
const STAFF = { uid: 'staff-1', phone: '+919800000003' }
const OTHER = { uid: 'owner-2', phone: '+919800000002' }
const OWNER_ACTOR = { uid: OWNER.uid, name: 'Dr. A' }
const STAFF_ACTOR = { uid: STAFF.uid, name: 'Ravi' }
const profile: ClinicProfile = {
  name: 'Clinic',
  doctorName: 'Dr. A',
  specialty: 'general',
  address: '',
  phone: '',
  upiId: '',
  sessionSplitHour: 14,
}
const nurse: EmployeeInput = { name: 'Selvi', job: 'nurse', jobNote: '', phone: '', joinedOn: '', weeklyOff: 0, uid: '' }

const dbFor = (u: { uid: string; phone: string }) =>
  env.authenticatedContext(u.uid, { phone_number: u.phone }).firestore() as unknown as Firestore

async function setup() {
  const ownerDb = dbFor(OWNER)
  const clinicId = await createClinic(ownerDb, { ...OWNER, profile })
  await inviteStaff(ownerDb, { id: clinicId, name: 'Clinic' }, OWNER_ACTOR, { name: 'Ravi', phone: STAFF.phone })
  const staffDb = dbFor(STAFF)
  await acceptInvite(staffDb, STAFF.uid, (await findInvitesForPhone(staffDb, STAFF.phone))[0])
  return { ownerDb, staffDb, clinicId }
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

async function employee(db: Firestore, clinicId: string, id: string) {
  const s = await getDoc(doc(db, 'clinics', clinicId, 'employees', id))
  return { id: s.id, ...s.data() } as Employee
}

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-clinicdesk', firestore: { rules: readFileSync('firestore.rules', 'utf8') } })
})
afterAll(async () => env?.cleanup())
beforeEach(async () => env.clearFirestore())

describe('staff register', () => {
  it('only the owner adds and changes staff; the desk can read names', async () => {
    const { ownerDb, staffDb, clinicId } = await setup()
    await assertFails(addEmployee(staffDb, clinicId, STAFF_ACTOR, nurse))
    const id = await addEmployee(ownerDb, clinicId, OWNER_ACTOR, nurse, { payType: 'monthly', amount: 12000_00, freeLeaves: 1 })
    await assertSucceeds(getDoc(doc(staffDb, 'clinics', clinicId, 'employees', id)))
    const e = await employee(ownerDb, clinicId, id)
    await assertFails(updateEmployee(staffDb, clinicId, STAFF_ACTOR, e, { ...nurse, name: 'X' }))
    await assertSucceeds(updateEmployee(ownerDb, clinicId, OWNER_ACTOR, e, { ...nurse, name: 'Selvi R' }))
    await assertSucceeds(setEmployeeLeft(ownerDb, clinicId, OWNER_ACTOR, e, TODAY))
    // Never deleted, and another clinic cannot read it.
    await assertFails(getDoc(doc(dbFor(OTHER), 'clinics', clinicId, 'employees', id)))
  })

  it('keeps pay private to the owner', async () => {
    const { ownerDb, staffDb, clinicId } = await setup()
    const id = await addEmployee(ownerDb, clinicId, OWNER_ACTOR, nurse, { payType: 'monthly', amount: 12000_00, freeLeaves: 1 })
    await assertSucceeds(getDoc(doc(ownerDb, 'clinics', clinicId, 'employeePay', id)))
    await assertFails(getDoc(doc(staffDb, 'clinics', clinicId, 'employeePay', id)))
    await assertFails(getDocs(collection(staffDb, 'clinics', clinicId, 'employeePay')))
    const e = await employee(ownerDb, clinicId, id)
    await assertFails(setPayTerms(staffDb, clinicId, STAFF_ACTOR, e, { payType: 'monthly', amount: 50000_00, freeLeaves: 1 }))
  })

  it('checks the details and the pay', async () => {
    const { ownerDb, clinicId } = await setup()
    await assertFails(addEmployee(ownerDb, clinicId, OWNER_ACTOR, { ...nurse, name: '' }))
    await assertFails(addEmployee(ownerDb, clinicId, OWNER_ACTOR, { ...nurse, job: 'pilot' as never }))
    await assertFails(addEmployee(ownerDb, clinicId, OWNER_ACTOR, { ...nurse, job: 'other', jobNote: '' }))
    await assertFails(addEmployee(ownerDb, clinicId, OWNER_ACTOR, { ...nurse, phone: '12345' }))
    await assertFails(addEmployee(ownerDb, clinicId, OWNER_ACTOR, { ...nurse, weeklyOff: 7 }))
    // A linked login must be a member of this clinic.
    await assertFails(addEmployee(ownerDb, clinicId, OWNER_ACTOR, { ...nurse, uid: OTHER.uid }))
    await assertSucceeds(addEmployee(ownerDb, clinicId, OWNER_ACTOR, { ...nurse, uid: STAFF.uid }))
    await assertFails(addEmployee(ownerDb, clinicId, OWNER_ACTOR, nurse, { payType: 'monthly', amount: 12000_50, freeLeaves: 1 }))
    await assertFails(addEmployee(ownerDb, clinicId, OWNER_ACTOR, nurse, { payType: 'monthly', amount: 12000_00, freeLeaves: 11 }))
    await assertFails(addEmployee(ownerDb, clinicId, OWNER_ACTOR, nurse, { payType: 'weekly' as never, amount: 12000_00, freeLeaves: 1 }))
  })

  it('is a Pro feature after the trial', async () => {
    const { ownerDb, clinicId } = await setup()
    await setPlan(clinicId, 'plus')
    await assertFails(addEmployee(ownerDb, clinicId, OWNER_ACTOR, nurse))
    await setPlan(clinicId, 'pro')
    await assertSucceeds(addEmployee(ownerDb, clinicId, OWNER_ACTOR, nurse))
  })
})

describe('attendance', () => {
  it('the desk marks today and yesterday; the owner any day', async () => {
    const { ownerDb, staffDb, clinicId } = await setup()
    const id = await addEmployee(ownerDb, clinicId, OWNER_ACTOR, nurse)
    await assertSucceeds(markDay(staffDb, clinicId, STAFF_ACTOR, TODAY, [{ employeeId: id, code: 'A' }]))
    await assertSucceeds(markDay(staffDb, clinicId, STAFF_ACTOR, istDate(-1), [{ employeeId: id, code: 'H' }]))
    await assertSucceeds(markDay(staffDb, clinicId, STAFF_ACTOR, TODAY, [{ employeeId: id, code: null }]))
    await assertFails(markDay(staffDb, clinicId, STAFF_ACTOR, istDate(-3), [{ employeeId: id, code: 'A' }]))
    await assertSucceeds(markDay(ownerDb, clinicId, OWNER_ACTOR, istDate(-3), [{ employeeId: id, code: 'L' }]))
  })

  it('refuses unknown codes, other people’s names and made-up staff', async () => {
    const { ownerDb, staffDb, clinicId } = await setup()
    const id = await addEmployee(ownerDb, clinicId, OWNER_ACTOR, nurse)
    await assertFails(markDay(staffDb, clinicId, STAFF_ACTOR, TODAY, [{ employeeId: id, code: 'Z' as never }]))
    await assertFails(markDay(staffDb, clinicId, { uid: STAFF.uid, name: 'Dr. A' }, TODAY, [{ employeeId: id, code: 'P' }]))
    await assertFails(markDay(ownerDb, clinicId, OWNER_ACTOR, TODAY, [{ employeeId: 'nobody', code: 'P' }]))
    const month = TODAY.slice(0, 7)
    await assertFails(
      setDoc(doc(ownerDb, 'clinics', clinicId, 'attendance', `${month}_wrong`), {
        employeeId: id,
        month,
        days: {},
        updatedAt: serverTimestamp(),
        updatedByName: 'Dr. A',
      }),
    )
  })

  it('the owner can stop the desk marking attendance', async () => {
    const { ownerDb, staffDb, clinicId } = await setup()
    const id = await addEmployee(ownerDb, clinicId, OWNER_ACTOR, nurse)
    await assertFails(setStaffCanMarkAttendance(staffDb, clinicId, STAFF_ACTOR, false))
    await assertSucceeds(setStaffCanMarkAttendance(ownerDb, clinicId, OWNER_ACTOR, false))
    await assertFails(markDay(staffDb, clinicId, STAFF_ACTOR, TODAY, [{ employeeId: id, code: 'P' }]))
    await assertSucceeds(markDay(ownerDb, clinicId, OWNER_ACTOR, TODAY, [{ employeeId: id, code: 'P' }]))
  })

  it('"I\'m here" only for yourself, for today, once', async () => {
    const { ownerDb, staffDb, clinicId } = await setup()
    const mine = await addEmployee(ownerDb, clinicId, OWNER_ACTOR, { ...nurse, name: 'Ravi', uid: STAFF.uid })
    const someoneElse = await addEmployee(ownerDb, clinicId, OWNER_ACTOR, nurse)
    await assertFails(checkIn(staffDb, clinicId, STAFF.uid, someoneElse, TODAY))
    await assertFails(checkIn(staffDb, clinicId, STAFF.uid, mine, istDate(-2)))
    await assertSucceeds(checkIn(staffDb, clinicId, STAFF.uid, mine, TODAY))
    await assertFails(checkIn(staffDb, clinicId, STAFF.uid, mine, TODAY)) // no changing the time later
  })
})

describe('advances and payslips', () => {
  const terms = { payType: 'monthly' as const, amount: 12000_00, freeLeaves: 1 }
  const month = TODAY.slice(0, 7)
  const extras = { bonus: '', advanceRecovered: '', otherDeduction: '', deductionNote: '', mode: 'cash' as const, paidOn: TODAY }

  async function draftFor(ownerDb: Firestore, clinicId: string, id: string, x = extras, outstanding = 0) {
    const e = await employee(ownerDb, clinicId, id)
    return buildPayslip(e, terms, month, monthSummary(e, month, undefined, new Set(), TODAY), x, outstanding, TODAY).draft!
  }

  it('an advance is saved with its salary expense; owner only', async () => {
    const { ownerDb, staffDb, clinicId } = await setup()
    const id = await addEmployee(ownerDb, clinicId, OWNER_ACTOR, nurse, terms)
    const e = await employee(ownerDb, clinicId, id)
    await assertFails(giveAdvance(staffDb, clinicId, STAFF_ACTOR, e, { date: TODAY, amount: 2000_00, mode: 'cash', note: '' }))
    await assertSucceeds(giveAdvance(ownerDb, clinicId, OWNER_ACTOR, e, { date: TODAY, amount: 2000_00, mode: 'cash', note: 'Festival' }))
    await assertFails(getDocs(collection(staffDb, 'clinics', clinicId, 'advances')))
    // Without the expense, or with a different amount, it is refused.
    await assertFails(
      setDoc(doc(collection(ownerDb, 'clinics', clinicId, 'advances')), {
        employeeId: id,
        employeeName: 'Selvi',
        date: TODAY,
        amount: 2000_00,
        mode: 'cash',
        note: '',
        expenseId: 'none',
        createdAt: serverTimestamp(),
      }),
    )
  })

  it('paying books the net salary as an expense; the sums must add up', async () => {
    const { ownerDb, staffDb, clinicId } = await setup()
    const id = await addEmployee(ownerDb, clinicId, OWNER_ACTOR, nurse, terms)
    const draft = await draftFor(ownerDb, clinicId, id, { ...extras, otherDeduction: '135', deductionNote: 'Professional tax' })
    await assertFails(payPayslip(staffDb, clinicId, STAFF_ACTOR, draft))
    await assertFails(payPayslip(ownerDb, clinicId, OWNER_ACTOR, { ...draft, net: draft.net + 100_00 }))
    await assertFails(payPayslip(ownerDb, clinicId, OWNER_ACTOR, { ...draft, deductionNote: '' }))
    await assertFails(payPayslip(ownerDb, clinicId, OWNER_ACTOR, { ...draft, bonus: 50 }))
    // A payslip without its expense is refused.
    await assertFails(
      setDoc(doc(collection(ownerDb, 'clinics', clinicId, 'payslips')), {
        ...draft,
        expenseId: 'nothing',
        status: 'paid',
        createdAt: serverTimestamp(),
        createdBy: OWNER.uid,
        createdByName: 'Dr. A',
      }),
    )
    await assertSucceeds(payPayslip(ownerDb, clinicId, OWNER_ACTOR, draft))
  })

  it('a nil payslip (all recovered as advance) needs no expense', async () => {
    const { ownerDb, clinicId } = await setup()
    const id = await addEmployee(ownerDb, clinicId, OWNER_ACTOR, nurse, terms)
    const full = await draftFor(ownerDb, clinicId, id)
    const draft = await draftFor(ownerDb, clinicId, id, { ...extras, advanceRecovered: String(full.gross / 100) }, full.gross)
    await assertSucceeds(payPayslip(ownerDb, clinicId, OWNER_ACTOR, draft))
  })

  it('staff read only their own payslips; cancelling needs a reason and cancels the expense', async () => {
    const { ownerDb, staffDb, clinicId } = await setup()
    const mine = await addEmployee(ownerDb, clinicId, OWNER_ACTOR, { ...nurse, name: 'Ravi', uid: STAFF.uid }, terms)
    const other = await addEmployee(ownerDb, clinicId, OWNER_ACTOR, nurse, terms)
    const myId = await payPayslip(ownerDb, clinicId, OWNER_ACTOR, await draftFor(ownerDb, clinicId, mine))
    const otherId = await payPayslip(ownerDb, clinicId, OWNER_ACTOR, await draftFor(ownerDb, clinicId, other))
    await assertSucceeds(getDocs(query(collection(staffDb, 'clinics', clinicId, 'payslips'), where('uid', '==', STAFF.uid))))
    await assertFails(getDocs(collection(staffDb, 'clinics', clinicId, 'payslips')))
    await assertFails(getDoc(doc(staffDb, 'clinics', clinicId, 'payslips', otherId)))

    const snap = await getDoc(doc(ownerDb, 'clinics', clinicId, 'payslips', myId))
    const p = { id: snap.id, ...snap.data() } as Payslip
    await assertFails(cancelPayslip(staffDb, clinicId, STAFF_ACTOR, p, 'Wrong'))
    await assertFails(cancelPayslip(ownerDb, clinicId, OWNER_ACTOR, p, ' '))
    // Cancelling the payslip alone, leaving the expense, is refused.
    const b = writeBatch(ownerDb)
    b.update(doc(ownerDb, 'clinics', clinicId, 'payslips', myId), { status: 'cancelled', cancelReason: 'Wrong' })
    await assertFails(b.commit())
    await assertSucceeds(cancelPayslip(ownerDb, clinicId, OWNER_ACTOR, p, 'Paid twice'))
  })
})
