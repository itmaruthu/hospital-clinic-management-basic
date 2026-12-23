import { readFileSync } from 'node:fs'
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type Firestore,
} from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import {
  acceptInvite,
  addService,
  cancelInvite,
  createClinic,
  findInvitesForPhone,
  inviteStaff,
  updateClinicProfile,
  updateMember,
  updateService,
} from '../../src/data/clinicRepo'
import type { ClinicProfile, Service } from '../../src/domain/types'

let env: RulesTestEnvironment

const OWNER = { uid: 'owner-1', phone: '+919800000001' }
const OTHER_OWNER = { uid: 'owner-2', phone: '+919800000002' }
const STAFF = { uid: 'staff-1', phone: '+919800000003' }
const STRANGER = { uid: 'stranger', phone: '+919800000009' }
const OWNER_A = { uid: OWNER.uid, name: 'Dr. Priya' }
const STAFF_A = { uid: STAFF.uid, name: 'Ravi' }

const profile: ClinicProfile = {
  name: 'Sri Lakshmi Clinic',
  doctorName: 'Dr. Priya',
  specialty: 'pediatrics',
  address: 'Main Road, Madurai',
  phone: '9800000001',
  upiId: 'clinic@okaxis',
  sessionSplitHour: 14,
}

function dbFor(user: { uid: string; phone: string }): Firestore {
  return env.authenticatedContext(user.uid, { phone_number: user.phone }).firestore() as unknown as Firestore
}

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-clinicdesk',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  })
})
afterAll(async () => env?.cleanup())
beforeEach(async () => env.clearFirestore())

describe('clinic onboarding', () => {
  it('creates a clinic with the owner, pointer and specialty services', async () => {
    const db = dbFor(OWNER)
    const clinicId = await assertSucceeds(createClinic(db, { ...OWNER, profile }))

    const clinic = await getDoc(doc(db, 'clinics', clinicId))
    expect(clinic.data()?.plan.status).toBe('trial')
    const member = await getDoc(doc(db, 'clinics', clinicId, 'members', OWNER.uid))
    expect(member.data()?.role).toBe('owner')
    const services = await getDocs(collection(db, 'clinics', clinicId, 'services'))
    expect(services.size).toBeGreaterThan(0)
  })

  it('allows only one clinic per login', async () => {
    const db = dbFor(OWNER)
    await createClinic(db, { ...OWNER, profile })
    await assertFails(createClinic(db, { ...OWNER, profile: { ...profile, name: 'Second' } }))
  })

  it('rejects creating a clinic that starts on a paid plan', async () => {
    const db = dbFor(OWNER)
    const ref = doc(collection(db, 'clinics'))
    const batch = writeBatch(db)
    batch.set(ref, {
      ...profile,
      ownerUid: OWNER.uid,
      plan: { status: 'active', trialEndsAt: Timestamp.fromMillis(Date.now() + 86400000) },
      createdAt: serverTimestamp(),
    })
    batch.set(doc(db, 'clinics', ref.id, 'members', OWNER.uid), {
      name: 'x', phone: OWNER.phone, role: 'owner', active: true, joinedAt: serverTimestamp(),
    })
    batch.set(doc(db, 'userClinics', OWNER.uid), { clinicId: ref.id, role: 'owner' })
    await assertFails(batch.commit())
  })

  it('rejects a trial longer than 31 days', async () => {
    const db = dbFor(OWNER)
    const ref = doc(collection(db, 'clinics'))
    const batch = writeBatch(db)
    batch.set(ref, {
      ...profile,
      ownerUid: OWNER.uid,
      plan: { status: 'trial', trialEndsAt: Timestamp.fromMillis(Date.now() + 365 * 86400000) },
      createdAt: serverTimestamp(),
    })
    batch.set(doc(db, 'clinics', ref.id, 'members', OWNER.uid), {
      name: 'x', phone: OWNER.phone, role: 'owner', active: true, joinedAt: serverTimestamp(),
    })
    batch.set(doc(db, 'userClinics', OWNER.uid), { clinicId: ref.id, role: 'owner' })
    await assertFails(batch.commit())
  })

  it('rejects signed-out users', async () => {
    const db = env.unauthenticatedContext().firestore() as unknown as Firestore
    await assertFails(createClinic(db, { ...OWNER, profile }))
  })
})

describe('clinic isolation', () => {
  it("does not let another clinic's owner read or edit this clinic", async () => {
    const clinicId = await createClinic(dbFor(OWNER), { ...OWNER, profile })
    await createClinic(dbFor(OTHER_OWNER), { ...OTHER_OWNER, profile: { ...profile, name: 'Other' } })
    const other = dbFor(OTHER_OWNER)

    await assertFails(getDoc(doc(other, 'clinics', clinicId)))
    await assertFails(getDocs(collection(other, 'clinics', clinicId, 'members')))
    await assertFails(getDocs(collection(other, 'clinics', clinicId, 'services')))
    await assertFails(updateClinicProfile(other, clinicId, { uid: 'owner-2', name: 'Dr. Priya' }, profile, { ...profile, name: 'Hacked' }))
  })

  it('does not let a stranger add themselves as a member', async () => {
    const clinicId = await createClinic(dbFor(OWNER), { ...OWNER, profile })
    const db = dbFor(STRANGER)
    await assertFails(
      setDoc(doc(db, 'clinics', clinicId, 'members', STRANGER.uid), {
        name: 'Intruder', phone: STRANGER.phone, role: 'owner', active: true, joinedAt: serverTimestamp(),
      }),
    )
  })

  it("does not let a user read someone else's clinic pointer", async () => {
    await createClinic(dbFor(OWNER), { ...OWNER, profile })
    await assertFails(getDoc(doc(dbFor(STRANGER), 'userClinics', OWNER.uid)))
  })
})

describe('owner settings', () => {
  it('lets the owner edit the profile but not the plan or ownership', async () => {
    const db = dbFor(OWNER)
    const clinicId = await createClinic(db, { ...OWNER, profile })
    await assertSucceeds(updateClinicProfile(db, clinicId, OWNER_A, profile, { ...profile, sessionSplitHour: 15 }))
    await assertFails(updateDoc(doc(db, 'clinics', clinicId), { 'plan.status': 'active' }))
    await assertFails(updateDoc(doc(db, 'clinics', clinicId), { ownerUid: STRANGER.uid }))
  })

  it('rejects invalid profile values', async () => {
    const db = dbFor(OWNER)
    const clinicId = await createClinic(db, { ...OWNER, profile })
    await assertFails(updateClinicProfile(db, clinicId, OWNER_A, profile, { ...profile, name: '' }))
    await assertFails(updateClinicProfile(db, clinicId, OWNER_A, profile, { ...profile, sessionSplitHour: 23 }))
    // The link read from a UPI QR photo must be a UPI payment link (or empty, for none).
    await assertFails(updateClinicProfile(db, clinicId, OWNER_A, profile, { ...profile, upiId: 'q1@ybl', upiUri: 'https://evil.example/pay' }))
    await assertSucceeds(updateClinicProfile(db, clinicId, OWNER_A, profile, { ...profile, upiId: 'q1@ybl', upiUri: 'upi://pay?pa=q1@ybl&mc=8011' }))
    await assertSucceeds(updateClinicProfile(db, clinicId, OWNER_A, profile, { ...profile, upiId: 'q1@ybl', upiUri: '' }))
  })

  it('lets the owner add and edit services, with valid prices only', async () => {
    const db = dbFor(OWNER)
    const clinicId = await createClinic(db, { ...OWNER, profile })
    await assertSucceeds(addService(db, clinicId, OWNER_A, { name: 'ECG', price: 250, active: true, sortOrder: 99 }))
    const [snap] = (await getDocs(collection(db, 'clinics', clinicId, 'services'))).docs
    const first = { id: snap.id, ...snap.data() } as Service
    await assertSucceeds(updateService(db, clinicId, OWNER_A, first, { price: 350, active: false }))
    await assertFails(updateService(db, clinicId, OWNER_A, first, { price: -10 }))
  })
})

describe('staff invites', () => {
  async function setupInvite() {
    const ownerDb = dbFor(OWNER)
    const clinicId = await createClinic(ownerDb, { ...OWNER, profile })
    await inviteStaff(ownerDb, { id: clinicId, name: profile.name }, OWNER_A, { name: 'Ravi', phone: STAFF.phone })
    return { ownerDb, clinicId }
  }

  it('lets invited staff find and accept the invite, then use the clinic', async () => {
    const { clinicId } = await setupInvite()
    const staffDb = dbFor(STAFF)

    const invites = await findInvitesForPhone(staffDb, STAFF.phone)
    expect(invites).toHaveLength(1)
    await assertSucceeds(acceptInvite(staffDb, STAFF.uid, invites[0]))

    await assertSucceeds(getDoc(doc(staffDb, 'clinics', clinicId)))
    await assertSucceeds(getDocs(collection(staffDb, 'clinics', clinicId, 'services')))
    const left = await getDocs(collection(dbFor(OWNER), 'clinics', clinicId, 'invites'))
    expect(left.size).toBe(0)
  })

  it('does not let someone else accept an invite meant for another phone', async () => {
    const { clinicId } = await setupInvite()
    const db = dbFor(STRANGER)
    await assertFails(findInvitesForPhone(db, STAFF.phone))
    await assertFails(
      acceptInvite(db, STRANGER.uid, {
        name: 'Ravi', phone: STAFF.phone, role: 'staff', clinicId, clinicName: profile.name,
        invitedBy: OWNER.uid, invitedAt: Timestamp.now(),
      }),
    )
  })

  it('does not let staff promote themselves to owner when accepting', async () => {
    const { clinicId } = await setupInvite()
    const staffDb = dbFor(STAFF)
    const [invite] = await findInvitesForPhone(staffDb, STAFF.phone)
    await assertFails(acceptInvite(staffDb, STAFF.uid, { ...invite, role: 'owner' }))
    expect(clinicId).toBeTruthy()
  })

  it('stops staff from changing settings, services or members', async () => {
    const { clinicId } = await setupInvite()
    const staffDb = dbFor(STAFF)
    const [invite] = await findInvitesForPhone(staffDb, STAFF.phone)
    await acceptInvite(staffDb, STAFF.uid, invite)

    await assertFails(updateClinicProfile(staffDb, clinicId, STAFF_A, profile, { ...profile, name: 'Changed' }))
    await assertFails(addService(staffDb, clinicId, STAFF_A, { name: 'X', price: 1, active: true, sortOrder: 0 }))
    await assertFails(updateMember(staffDb, clinicId, STAFF_A, OWNER_A, { active: false }))
    await assertFails(inviteStaff(staffDb, { id: clinicId, name: 'x' }, STAFF_A, { name: 'Y', phone: STRANGER.phone }))
  })

  it('lets the owner deactivate staff, which removes their access', async () => {
    const { ownerDb, clinicId } = await setupInvite()
    const staffDb = dbFor(STAFF)
    const [invite] = await findInvitesForPhone(staffDb, STAFF.phone)
    await acceptInvite(staffDb, STAFF.uid, invite)

    await assertSucceeds(updateMember(ownerDb, clinicId, OWNER_A, STAFF_A, { active: false }))
    await assertFails(getDoc(doc(staffDb, 'clinics', clinicId)))
  })

  it('does not let the owner deactivate themselves', async () => {
    const { ownerDb, clinicId } = await setupInvite()
    await assertFails(updateMember(ownerDb, clinicId, OWNER_A, OWNER_A, { active: false }))
  })

  it('lets the owner cancel an invite', async () => {
    const { ownerDb, clinicId } = await setupInvite()
    await assertSucceeds(cancelInvite(ownerDb, clinicId, OWNER_A, { name: 'Ravi', phone: STAFF.phone }))
    expect(await findInvitesForPhone(dbFor(STAFF), STAFF.phone)).toHaveLength(0)
  })

  it('rejects invites to non-Indian or malformed numbers', async () => {
    const ownerDb = dbFor(OWNER)
    const clinicId = await createClinic(ownerDb, { ...OWNER, profile })
    await assertFails(inviteStaff(ownerDb, { id: clinicId, name: 'x' }, OWNER_A, { name: 'A', phone: '+1555123456' }))
    await assertFails(inviteStaff(ownerDb, { id: clinicId, name: 'x' }, OWNER_A, { name: 'A', phone: '9800000003' }))
  })
})
