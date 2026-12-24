import { readFileSync } from 'node:fs'
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { addDoc, collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, Timestamp, updateDoc, type Firestore } from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { changePlan, listClinics } from '../../src/data/adminRepo'
import { recentFeedback, recentProblems, sendFeedback } from '../../src/data/feedbackRepo'
import { createClinic } from '../../src/data/clinicRepo'
import { createPatient } from '../../src/data/patientRepo'
import { EMPTY_PATIENT } from '../../src/domain/patients'
import type { Clinic, ClinicProfile } from '../../src/domain/types'

let env: RulesTestEnvironment
const OWNER = { uid: 'owner-1', phone: '+919800000001' }
const profile: ClinicProfile = { name: 'Sri Clinic', doctorName: 'Dr. A', specialty: 'general', address: '', phone: '', upiId: '', sessionSplitHour: 14 }
const ownerDb = () => env.authenticatedContext(OWNER.uid, { phone_number: OWNER.phone }).firestore() as unknown as Firestore
const adminDb = () => env.authenticatedContext('admin-1', { phone_number: '+919800000099', admin: true }).firestore() as unknown as Firestore

async function setup() {
  const db = ownerDb()
  const clinicId = await createClinic(db, { ...OWNER, profile })
  const p = await createPatient(db, clinicId, OWNER.uid, { ...EMPTY_PATIENT, name: 'Lakshmi', phone: '9876543210' }, true)
  await p.committed
  const clinic = { id: clinicId, ...(await getDoc(doc(db, 'clinics', clinicId))).data() } as Clinic
  return { db, clinicId, patientId: p.id, clinic }
}

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-clinicdesk', firestore: { rules: readFileSync('firestore.rules', 'utf8') } })
})
afterAll(async () => env?.cleanup())
beforeEach(async () => env.clearFirestore())

describe('platform admin', () => {
  it('lists clinics with owner and counts, but cannot read patients or money', async () => {
    const { clinicId, patientId } = await setup()
    const rows = await listClinics(adminDb())
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ patients: 1, opBills: 0, owner: { phone: OWNER.phone, role: 'owner' } })
    await assertFails(getDoc(doc(adminDb(), 'clinics', clinicId, 'patients', patientId)))
    await assertFails(getDocs(collection(adminDb(), 'clinics', clinicId, 'bills')))
    await assertFails(getDocs(collection(adminDb(), 'clinics', clinicId, 'audit')))
    // Ordinary users cannot list clinics.
    await assertFails(getDocs(collection(ownerDb(), 'clinics')))
  })

  it('changes the plan, and only the plan', async () => {
    const { clinicId, clinic } = await setup()
    const until = new Date(Date.now() + 365 * 86_400_000)
    await assertSucceeds(changePlan(adminDb(), clinic, { kind: 'paidUntil', until, note: 'UPI ref 42', tier: 'plus' }))
    const plan = (await getDoc(doc(ownerDb(), 'clinics', clinicId))).data()!.plan
    expect(plan).toMatchObject({ status: 'active', note: 'UPI ref 42', tier: 'plus' })
    await assertFails(updateDoc(doc(adminDb(), 'clinics', clinicId), { plan: { ...plan, tier: 'gold', changedAt: serverTimestamp() } }))
    await assertSucceeds(changePlan(adminDb(), { id: clinicId, plan }, { kind: 'suspend', note: '' }))

    const ref = doc(adminDb(), 'clinics', clinicId)
    await assertFails(updateDoc(ref, { name: 'Renamed' }))
    await assertFails(updateDoc(ref, { plan: { status: 'gold', trialEndsAt: Timestamp.now(), changedAt: serverTimestamp() } }))
    await assertFails(updateDoc(ref, { plan: { status: 'active', trialEndsAt: Timestamp.now(), changedAt: serverTimestamp() } })) // active needs paidUntil
  })

  it('does not let owners extend their own plan', async () => {
    const { clinicId, clinic } = await setup()
    await assertFails(changePlan(ownerDb(), clinic, { kind: 'extendTrial', days: 365 }))
    await assertFails(updateDoc(doc(ownerDb(), 'clinics', clinicId), { 'plan.status': 'active' }))
  })

  it('takes feedback from clinic members; only the admin reads it', async () => {
    const { clinicId } = await setup()
    const by = { uid: OWNER.uid, name: 'Dr. A', role: 'owner' as const }
    await assertSucceeds(sendFeedback(ownerDb(), { id: clinicId, name: 'Sri Clinic' }, by, 'Please add receipts'))
    await assertFails(sendFeedback(ownerDb(), { id: clinicId, name: 'Sri Clinic' }, { ...by, name: 'Someone else' }, 'x'))
    await assertFails(sendFeedback(ownerDb(), { id: clinicId, name: 'Sri Clinic' }, by, ''))
    const stranger = env.authenticatedContext('stranger', { phone_number: '+919800000077' }).firestore() as unknown as Firestore
    await assertFails(sendFeedback(stranger, { id: clinicId, name: 'Sri Clinic' }, { ...by, uid: 'stranger' }, 'spam'))
    await assertFails(getDocs(collection(ownerDb(), 'feedback')))
    const rows = await recentFeedback(adminDb())
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ message: 'Please add receipts', name: 'Dr. A', clinicName: 'Sri Clinic' })
    await assertFails(deleteDoc(doc(adminDb(), 'feedback', rows[0].id)))
  })

  it('accepts problem reports from any login, readable by the admin only', async () => {
    const report = (uid: string, over: Record<string, unknown> = {}) => ({
      message: 'TypeError: x is undefined', stack: 'at y', path: '/bill/new', version: '0.9.0 (abc1234)', clinicId: '', uid, userAgent: 'test', at: serverTimestamp(), ...over,
    })
    await assertSucceeds(addDoc(collection(ownerDb(), 'problems'), report(OWNER.uid)))
    await assertFails(addDoc(collection(ownerDb(), 'problems'), report('someone-else')))
    await assertFails(addDoc(collection(ownerDb(), 'problems'), report(OWNER.uid, { patientName: 'Lakshmi' })))
    await assertFails(addDoc(collection(ownerDb(), 'problems'), report(OWNER.uid, { stack: 'x'.repeat(2001) })))
    await assertFails(getDocs(collection(ownerDb(), 'problems')))
    expect(await recentProblems(adminDb())).toHaveLength(1)
  })
})
