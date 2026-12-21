import { readFileSync } from 'node:fs'
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { deleteDoc, doc, getDoc, serverTimestamp, setDoc, updateDoc, type Firestore } from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { acceptInvite, createClinic, findInvitesForPhone, inviteStaff, updateMember } from '../../src/data/clinicRepo'
import { createPatient, findPatientsByPhone, searchPatients, updatePatient } from '../../src/data/patientRepo'
import { EMPTY_PATIENT, parseSearch, type PatientInput } from '../../src/domain/patients'
import type { ClinicProfile, Patient } from '../../src/domain/types'

let env: RulesTestEnvironment

const OWNER = { uid: 'owner-1', phone: '+919800000001' }
const STAFF = { uid: 'staff-1', phone: '+919800000003' }
const OTHER = { uid: 'owner-2', phone: '+919800000002' }

const profile: ClinicProfile = {
  name: 'Clinic', doctorName: 'Dr. A', specialty: 'general', address: '', phone: '', upiId: '', sessionSplitHour: 14,
}
const lakshmi: PatientInput = { ...EMPTY_PATIENT, name: 'Lakshmi Devi', phone: '9876543210', address: 'Anna Nagar', gender: 'female', ageYears: '34' }

const dbFor = (u: { uid: string; phone: string }) =>
  env.authenticatedContext(u.uid, { phone_number: u.phone }).firestore() as unknown as Firestore

async function register(db: Firestore, clinicId: string, uid: string, input: PatientInput) {
  const created = await createPatient(db, clinicId, uid, input, true)
  await created.committed
  return created
}

async function clinicWithStaff() {
  const ownerDb = dbFor(OWNER)
  const clinicId = await createClinic(ownerDb, { ...OWNER, profile })
  await inviteStaff(ownerDb, { id: clinicId, name: 'Clinic' }, { uid: OWNER.uid, name: 'Dr. A' }, { name: 'Ravi', phone: STAFF.phone })
  const staffDb = dbFor(STAFF)
  const [invite] = await findInvitesForPhone(staffDb, STAFF.phone)
  await acceptInvite(staffDb, STAFF.uid, invite)
  return { ownerDb, staffDb, clinicId }
}

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-clinicdesk', firestore: { rules: readFileSync('firestore.rules', 'utf8') } })
})
afterAll(async () => env?.cleanup())
beforeEach(async () => env.clearFirestore())

describe('patient register', () => {
  it('lets staff register patients with running codes P-0001, P-0002…', async () => {
    const { staffDb, clinicId } = await clinicWithStaff()
    const a = await register(staffDb, clinicId, STAFF.uid, lakshmi)
    const b = await register(staffDb, clinicId, STAFF.uid, { ...EMPTY_PATIENT, name: 'Ravi Kumar', phone: '9944556677' })
    expect([a.code, b.code]).toEqual(['P-0001', 'P-0002'])

    const saved = (await getDoc(doc(staffDb, 'clinics', clinicId, 'patients', a.id))).data()
    expect(saved).toMatchObject({ name: 'Lakshmi Devi', phone: '9876543210', gender: 'female', createdBy: STAFF.uid })
    expect(saved?.dob).toMatch(/^\d{4}-\d{2}-01$/)
  })

  it('finds patients by name word, phone, last 4 digits and code', async () => {
    const { ownerDb, clinicId } = await clinicWithStaff()
    await register(ownerDb, clinicId, OWNER.uid, lakshmi)
    await register(ownerDb, clinicId, OWNER.uid, { ...EMPTY_PATIENT, name: 'Devi Priya', phone: '9876500000' })

    const names = async (q: string) => (await searchPatients(ownerDb, clinicId, parseSearch(q))).map((p) => p.name)
    expect(await names('devi')).toEqual(['Devi Priya', 'Lakshmi Devi'])
    expect(await names('lak dev')).toEqual(['Lakshmi Devi'])
    expect(await names('98765')).toEqual(['Devi Priya', 'Lakshmi Devi'])
    expect(await names('3210')).toEqual(['Lakshmi Devi'])
    expect(await names('p1')).toEqual(['Lakshmi Devi'])
    expect((await findPatientsByPhone(ownerDb, clinicId, '9876543210')).map((p) => p.name)).toEqual(['Lakshmi Devi'])
  })

  it('lets members edit details but not the code or who created it', async () => {
    const { staffDb, clinicId } = await clinicWithStaff()
    const { id } = await register(staffDb, clinicId, STAFF.uid, lakshmi)
    const patient = { id, ...(await getDoc(doc(staffDb, 'clinics', clinicId, 'patients', id))).data() } as Patient

    await assertSucceeds(updatePatient(staffDb, clinicId, { uid: STAFF.uid, name: 'Ravi' }, patient, { ...lakshmi, address: 'KK Nagar' }, false))
    const ref = doc(staffDb, 'clinics', clinicId, 'patients', id)
    await assertFails(updateDoc(ref, { code: 'P-9999', updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(ref, { createdBy: OWNER.uid, updatedAt: serverTimestamp() }))
  })

  it('never allows deleting a patient', async () => {
    const { ownerDb, clinicId } = await clinicWithStaff()
    const { id } = await register(ownerDb, clinicId, OWNER.uid, lakshmi)
    await assertFails(deleteDoc(doc(ownerDb, 'clinics', clinicId, 'patients', id)))
  })

  it('rejects invalid patient data', async () => {
    const { staffDb, clinicId } = await clinicWithStaff()
    const base = { code: 'P-0001', name: 'A', phone: '9876543210', address: '', gender: null, dob: null, keywords: [], createdAt: serverTimestamp(), createdBy: STAFF.uid, updatedAt: serverTimestamp() }
    const ref = (id: string) => doc(staffDb, 'clinics', clinicId, 'patients', id)
    await assertSucceeds(setDoc(ref('ok'), base))
    await assertFails(setDoc(ref('a'), { ...base, name: '' }))
    await assertFails(setDoc(ref('b'), { ...base, phone: '12345' }))
    await assertFails(setDoc(ref('b2'), { ...base, phone: '' })) // mobile number is required
    await assertFails(setDoc(ref('c'), { ...base, gender: 'x' }))
    await assertFails(setDoc(ref('d'), { ...base, createdBy: OWNER.uid }))
    await assertFails(setDoc(ref('e'), { ...base, diagnosis: 'not allowed yet' }))
  })

  it('only lets the patient counter go up by one', async () => {
    const { staffDb, clinicId } = await clinicWithStaff()
    await register(staffDb, clinicId, STAFF.uid, lakshmi)
    const counter = doc(staffDb, 'clinics', clinicId, 'counters', 'patients')
    await assertFails(setDoc(counter, { value: 100 }))
    await assertFails(setDoc(counter, { value: 0 }))
    await assertFails(deleteDoc(counter))
  })
})

describe('patient privacy', () => {
  it("keeps patients invisible to other clinics and to removed staff", async () => {
    const { ownerDb, staffDb, clinicId } = await clinicWithStaff()
    const { id } = await register(ownerDb, clinicId, OWNER.uid, lakshmi)

    const otherDb = dbFor(OTHER)
    await createClinic(otherDb, { ...OTHER, profile })
    await assertFails(getDoc(doc(otherDb, 'clinics', clinicId, 'patients', id)))
    await assertFails(searchPatients(otherDb, clinicId, parseSearch('lakshmi')))
    await assertFails(createPatient(otherDb, clinicId, OTHER.uid, lakshmi, true).then((c) => c.committed))

    await updateMember(ownerDb, clinicId, { uid: OWNER.uid, name: 'Dr. A' }, { uid: STAFF.uid, name: 'Ravi' }, { active: false })
    await assertFails(getDoc(doc(staffDb, 'clinics', clinicId, 'patients', id)))
    await assertFails(createPatient(staffDb, clinicId, STAFF.uid, lakshmi, true).then((c) => c.committed))
  })
})
