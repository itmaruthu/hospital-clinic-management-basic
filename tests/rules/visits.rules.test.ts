import { readFileSync } from 'node:fs'
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { deleteDoc, doc, getDoc, serverTimestamp, setDoc, updateDoc, type Firestore } from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createClinic } from '../../src/data/clinicRepo'
import { createPatient } from '../../src/data/patientRepo'
import { giveToken, setVisitComplaint, setVisitStatus } from '../../src/data/visitRepo'
import { EMPTY_PATIENT } from '../../src/domain/patients'
import type { ClinicProfile, Patient } from '../../src/domain/types'
import type { Visit } from '../../src/domain/visits'

let env: RulesTestEnvironment
const OWNER = { uid: 'owner-1', phone: '+919800000001' }
const OTHER = { uid: 'owner-2', phone: '+919800000002' }
const profile: ClinicProfile = { name: 'Clinic', doctorName: 'Dr. A', specialty: 'general', address: '', phone: '', upiId: '', sessionSplitHour: 14 }
const MORNING: { date: string; session: 'morning' | 'evening' } = { date: '2026-12-21', session: 'morning' }
const EVENING = { date: '2026-12-21', session: 'evening' as const }
const ACTOR = { uid: OWNER.uid, name: 'Dr. A' }

const dbFor = (u: { uid: string; phone: string }) => env.authenticatedContext(u.uid, { phone_number: u.phone }).firestore() as unknown as Firestore

async function setup() {
  const db = dbFor(OWNER)
  const clinicId = await createClinic(db, { ...OWNER, profile })
  const created = await createPatient(db, clinicId, OWNER.uid, { ...EMPTY_PATIENT, name: 'Lakshmi', phone: '9876543210', gender: 'female' }, true)
  await created.committed
  const patient = { id: created.id, ...(await getDoc(doc(db, 'clinics', clinicId, 'patients', created.id))).data() } as Patient
  return { db, clinicId, patient }
}

async function visit(db: Firestore, clinicId: string, id: string) {
  return { id, ...(await getDoc(doc(db, 'clinics', clinicId, 'visits', id))).data() } as Visit
}

async function token(db: Firestore, clinicId: string, patient: Patient, key = MORNING) {
  const t = await giveToken(db, clinicId, OWNER.uid, patient, key, true)
  await t.committed
  return t
}

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-clinicdesk', firestore: { rules: readFileSync('firestore.rules', 'utf8') } })
})
afterAll(async () => env?.cleanup())
beforeEach(async () => env.clearFirestore())

describe('OP tokens', () => {
  it('numbers tokens from 1 in each session separately', async () => {
    const { db, clinicId, patient } = await setup()
    const m1 = await token(db, clinicId, patient)
    const m2 = await token(db, clinicId, patient)
    const e1 = await token(db, clinicId, patient, EVENING)
    const next = await token(db, clinicId, patient, { date: '2026-12-22', session: 'morning' })
    expect([m1.token, m2.token, e1.token, next.token]).toEqual([1, 2, 1, 1])

    const v = (await getDoc(doc(db, 'clinics', clinicId, 'visits', m1.id))).data()
    expect(v).toMatchObject({ patientName: 'Lakshmi', patientCode: 'P-0001', status: 'waiting', session: 'morning' })
  })

  it('moves a token through the queue and records the reason for visit', async () => {
    const { db, clinicId, patient } = await setup()
    const { id } = await token(db, clinicId, patient)
    await assertSucceeds(setVisitStatus(db, clinicId, ACTOR, await visit(db, clinicId, id), 'with_doctor'))
    await assertSucceeds(setVisitComplaint(db, clinicId, id, 'Fever for 3 days'))
    await assertSucceeds(setVisitStatus(db, clinicId, ACTOR, await visit(db, clinicId, id), 'done'))
    await assertSucceeds(setVisitStatus(db, clinicId, ACTOR, await visit(db, clinicId, id), 'waiting')) // undo a mistaken tap
    await assertSucceeds(setVisitStatus(db, clinicId, ACTOR, await visit(db, clinicId, id), 'cancelled'))
  })

  it('does not allow changing the token number, patient or session afterwards', async () => {
    const { db, clinicId, patient } = await setup()
    const { id } = await token(db, clinicId, patient)
    const ref = doc(db, 'clinics', clinicId, 'visits', id)
    await assertFails(updateDoc(ref, { token: 99, updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(ref, { patientName: 'Someone else', updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(ref, { session: 'evening', updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(ref, { status: 'paid', updatedAt: serverTimestamp() }))
    await assertFails(deleteDoc(ref))
  })

  it('rejects tokens for patients that do not exist or that start already done', async () => {
    const { db, clinicId, patient } = await setup()
    await assertFails(giveToken(db, clinicId, OWNER.uid, { ...patient, id: 'ghost' }, MORNING, true).then((t) => t.committed))
    const base = {
      patientId: patient.id, patientName: 'Lakshmi', patientCode: 'P-0001', patientPhone: '', patientDob: null, patientGender: null,
      date: MORNING.date, session: 'morning', token: 1, status: 'done', complaint: '',
      createdAt: serverTimestamp(), createdBy: OWNER.uid, updatedAt: serverTimestamp(),
    }
    await assertFails(setDoc(doc(db, 'clinics', clinicId, 'visits', 'x'), base))
    await assertFails(setDoc(doc(db, 'clinics', clinicId, 'visits', 'y'), { ...base, status: 'waiting', token: 0 }))
  })

  it("keeps a clinic's queue private", async () => {
    const { db, clinicId, patient } = await setup()
    const { id } = await token(db, clinicId, patient)
    const other = dbFor(OTHER)
    await createClinic(other, { ...OTHER, profile })
    await assertFails(getDoc(doc(other, 'clinics', clinicId, 'visits', id)))
    await assertFails(setVisitStatus(other, clinicId, { uid: OTHER.uid, name: 'Dr. A' }, await visit(db, clinicId, id), 'done'))
    await assertFails(giveToken(other, clinicId, OTHER.uid, patient, MORNING, true).then((t) => t.committed))
  })
})
