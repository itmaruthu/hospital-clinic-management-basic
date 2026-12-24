import { TODAY } from './dates'
import { readFileSync } from 'node:fs'
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { doc, getDoc, serverTimestamp, Timestamp, updateDoc, writeBatch, type Firestore } from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { addPayment, createBill, type BillFor } from '../../src/data/billingRepo'
import {
  acceptInvite,
  createClinic,
  findInvitesForPhone,
  inviteStaff,
  saveMainDoctor,
  setDoctors,
  updateMember,
} from '../../src/data/clinicRepo'
import { createPatient } from '../../src/data/patientRepo'
import { giveToken } from '../../src/data/visitRepo'
import { computeBill, type Bill } from '../../src/domain/billing'
import { EMPTY_PATIENT } from '../../src/domain/patients'
import type { ClinicProfile } from '../../src/domain/types'

let env: RulesTestEnvironment
const OWNER = { uid: 'owner-1', phone: '+919800000001' }
const STAFF = { uid: 'staff-1', phone: '+919800000003' }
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
const ARUN = { id: 'd1', name: 'Dr. Arun', active: true }
const totals = computeBill([{ key: 'a', serviceId: null, name: 'Consultation', qty: 1, price: '300' }], '').totals!

async function setup() {
  const ownerDb = dbFor(OWNER)
  const clinicId = await createClinic(ownerDb, { ...OWNER, profile })
  await inviteStaff(ownerDb, { id: clinicId, name: 'Clinic' }, { uid: OWNER.uid, name: 'Dr. A' }, { name: 'Ravi', phone: STAFF.phone })
  const staffDb = dbFor(STAFF)
  await acceptInvite(staffDb, STAFF.uid, (await findInvitesForPhone(staffDb, STAFF.phone))[0])
  const p = await createPatient(ownerDb, clinicId, OWNER.uid, { ...EMPTY_PATIENT, name: 'Lakshmi', phone: '9876543210' }, true)
  await p.committed
  const patient = { id: p.id, name: 'Lakshmi', code: p.code, phone: '9876543210', dob: null, gender: null }
  return { ownerDb, staffDb, clinicId, patient }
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

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-clinicdesk', firestore: { rules: readFileSync('firestore.rules', 'utf8') } })
})
afterAll(async () => env?.cleanup())
beforeEach(async () => env.clearFirestore())

describe('more than one doctor', () => {
  it('gives each doctor their own token numbers, and carries the doctor to bills and payments', async () => {
    const { ownerDb, staffDb, clinicId, patient } = await setup()
    await assertFails(setDoctors(staffDb, clinicId, [ARUN])) // owner only
    await assertSucceeds(setDoctors(ownerDb, clinicId, [ARUN]))
    const a1 = await giveToken(staffDb, clinicId, STAFF.uid, patient, KEY, true)
    const b1 = await giveToken(staffDb, clinicId, STAFF.uid, patient, KEY, true, '', 'd1')
    await assertSucceeds(b1.committed)
    await a1.committed
    expect([a1.token, b1.token]).toEqual([1, 1])
    const b2 = await giveToken(staffDb, clinicId, STAFF.uid, patient, KEY, true, '', 'd1')
    await b2.committed
    expect(b2.token).toBe(2)

    const target: BillFor = {
      kind: 'op',
      visitId: b1.id,
      patientId: patient.id,
      patientName: 'Lakshmi',
      patientCode: patient.code,
      doctorId: 'd1',
    }
    const saved = await createBill(staffDb, clinicId, STAFF.uid, target, totals, { amount: 10000, mode: 'cash' }, KEY, true)
    await assertSucceeds(saved.committed)
    const bill = { id: saved.id, ...(await getDoc(doc(staffDb, 'clinics', clinicId, 'bills', saved.id))).data() } as Bill
    expect(bill.doctorId).toBe('d1')
    await assertSucceeds(addPayment(staffDb, clinicId, STAFF.uid, bill, { amount: 5000, mode: 'upi' }, KEY))

    // A payment can't be put under another doctor.
    const after = { id: saved.id, ...(await getDoc(doc(staffDb, 'clinics', clinicId, 'bills', saved.id))).data() } as Bill
    const batch = writeBatch(staffDb)
    const pay = doc(staffDb, 'clinics', clinicId, 'payments', 'p-x')
    batch.set(pay, {
      billId: saved.id,
      billNo: bill.billNo,
      billKind: 'op',
      patientId: patient.id,
      patientName: 'Lakshmi',
      doctorId: 'd9',
      amount: 1000,
      mode: 'cash',
      date: TODAY,
      session: 'morning',
      status: 'active',
      createdAt: serverTimestamp(),
      createdBy: STAFF.uid,
    })
    batch.update(doc(staffDb, 'clinics', clinicId, 'bills', saved.id), {
      paid: after.paid + 1000,
      open: true,
      lastPaymentId: 'p-x',
      updatedAt: serverTimestamp(),
    })
    await assertFails(batch.commit())
  })

  it("saves the doctors' qualification, specialisation and registration number on any plan", async () => {
    const { ownerDb, staffDb, clinicId } = await setup()
    await setPlan(clinicId, 'basic')
    const by = { uid: OWNER.uid, name: 'Dr. A' }
    await assertSucceeds(
      saveMainDoctor(ownerDb, clinicId, by, {
        name: 'Dr. A',
        qualification: 'MBBS, MD',
        specialisation: 'General physician',
        regNo: 'TNMC 1',
      }),
    )
    const c = (await getDoc(doc(ownerDb, 'clinics', clinicId))).data()!
    expect(c).toMatchObject({
      doctorQualification: 'MBBS, MD',
      doctorSpecialisation: 'General physician',
      doctorRegNo: 'TNMC 1',
      doctorRoom: '',
    })
    await assertFails(saveMainDoctor(staffDb, clinicId, by, { name: 'Dr. A' })) // owner only
    await assertFails(updateDoc(doc(ownerDb, 'clinics', clinicId), { doctorRegNo: 'x'.repeat(41) }))
    await setPlan(clinicId, 'pro')
    await assertSucceeds(
      setDoctors(ownerDb, clinicId, [{ ...ARUN, qualification: 'MBBS, DCH', specialisation: 'Child specialist', regNo: 'TNMC 2' }]),
    )
    expect((await getDoc(doc(ownerDb, 'clinics', clinicId))).data()!.doctors[0]).toMatchObject({
      qualification: 'MBBS, DCH',
      regNo: 'TNMC 2',
    })
  })

  it('lets the owner mark a staff login as one of the doctors', async () => {
    const { ownerDb, staffDb, clinicId } = await setup()
    const by = { uid: OWNER.uid, name: 'Dr. A' }
    const ravi = { uid: STAFF.uid, name: 'Ravi' }
    await assertSucceeds(updateMember(ownerDb, clinicId, by, ravi, { doctorId: 'd1' }, 'Dr. Arun'))
    expect((await getDoc(doc(ownerDb, 'clinics', clinicId, 'members', STAFF.uid))).data()!.doctorId).toBe('d1')
    await assertFails(updateMember(staffDb, clinicId, ravi, ravi, { doctorId: '' })) // not by themself
    await assertFails(updateMember(ownerDb, clinicId, by, ravi, { doctorId: 'x'.repeat(21) }))
  })

  it('is a Pro feature after the trial', async () => {
    const { ownerDb, staffDb, clinicId, patient } = await setup()
    await setPlan(clinicId, 'plus')
    await assertFails(setDoctors(ownerDb, clinicId, [ARUN]))
    await assertFails(giveToken(staffDb, clinicId, STAFF.uid, patient, KEY, true, '', 'd1').then((t) => t.committed))
    await assertSucceeds(giveToken(staffDb, clinicId, STAFF.uid, patient, KEY, true).then((t) => t.committed))
    await assertSucceeds(setDoctors(ownerDb, clinicId, []))
    await setPlan(clinicId, 'pro')
    await assertSucceeds(setDoctors(ownerDb, clinicId, [ARUN]))
  })
})
