/**
 * All Firestore reads/writes for clinics, members, staff invites and services.
 * Functions take the Firestore instance as an argument so they can be tested
 * against the emulator with any signed-in user.
 */
import {
  Timestamp,
  collection,
  collectionGroup,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
  setDoc,
  deleteDoc,
  type Firestore,
  type Unsubscribe,
} from 'firebase/firestore'
import { getSpecialty } from '../domain/specialties'
import type { Clinic, ClinicProfile, Invite, Member, Role, Service, UserClinic } from '../domain/types'

export const TRIAL_DAYS = 30

const clinicRef = (db: Firestore, clinicId: string) => doc(db, 'clinics', clinicId)
const memberRef = (db: Firestore, clinicId: string, uid: string) => doc(db, 'clinics', clinicId, 'members', uid)
const userClinicRef = (db: Firestore, uid: string) => doc(db, 'userClinics', uid)
const inviteRef = (db: Firestore, clinicId: string, phone: string) => doc(db, 'clinics', clinicId, 'invites', phone)
const servicesCol = (db: Firestore, clinicId: string) => collection(db, 'clinics', clinicId, 'services')

// ---------- onboarding ----------

export interface CreateClinicInput {
  uid: string
  /** Verified login phone, +91XXXXXXXXXX. */
  phone: string
  profile: ClinicProfile
}

/**
 * Creates a clinic with the signed-in user as owner, on a free trial, and loads
 * the specialty's default services. Everything is written in one batch.
 */
export async function createClinic(db: Firestore, { uid, phone, profile }: CreateClinicInput): Promise<string> {
  const ref = doc(collection(db, 'clinics'))
  const batch = writeBatch(db)

  batch.set(ref, {
    ...profile,
    ownerUid: uid,
    plan: {
      status: 'trial',
      trialEndsAt: Timestamp.fromMillis(Date.now() + TRIAL_DAYS * 24 * 60 * 60 * 1000),
    },
    createdAt: serverTimestamp(),
  })
  batch.set(memberRef(db, ref.id, uid), {
    name: profile.doctorName,
    phone,
    role: 'owner',
    active: true,
    joinedAt: serverTimestamp(),
  })
  batch.set(userClinicRef(db, uid), { clinicId: ref.id, role: 'owner' })

  getSpecialty(profile.specialty).services.forEach((s, i) => {
    batch.set(doc(servicesCol(db, ref.id)), { name: s.name, price: s.price, active: true, sortOrder: i })
  })

  await batch.commit()
  return ref.id
}

/** Pending staff invites addressed to this phone number, from any clinic. */
export async function findInvitesForPhone(db: Firestore, phone: string): Promise<Invite[]> {
  const snap = await getDocs(query(collectionGroup(db, 'invites'), where('phone', '==', phone)))
  return snap.docs.map((d) => d.data() as Invite)
}

/** Joins the inviting clinic as staff and removes the invite, in one batch. */
export async function acceptInvite(db: Firestore, uid: string, invite: Invite): Promise<void> {
  const batch = writeBatch(db)
  batch.set(memberRef(db, invite.clinicId, uid), {
    name: invite.name,
    phone: invite.phone,
    role: invite.role,
    active: true,
    joinedAt: serverTimestamp(),
  })
  batch.set(userClinicRef(db, uid), { clinicId: invite.clinicId, role: invite.role })
  batch.delete(inviteRef(db, invite.clinicId, invite.phone))
  await batch.commit()
}

// ---------- clinic profile ----------

export async function updateClinicProfile(db: Firestore, clinicId: string, profile: ClinicProfile): Promise<void> {
  await updateDoc(clinicRef(db, clinicId), { ...profile })
}

// ---------- staff ----------

export async function inviteStaff(
  db: Firestore,
  clinic: Pick<Clinic, 'id' | 'name'>,
  invitedBy: string,
  { name, phone }: { name: string; phone: string },
): Promise<void> {
  await setDoc(inviteRef(db, clinic.id, phone), {
    name,
    phone,
    role: 'staff' satisfies Role,
    clinicId: clinic.id,
    clinicName: clinic.name,
    invitedBy,
    invitedAt: serverTimestamp(),
  })
}

export async function cancelInvite(db: Firestore, clinicId: string, phone: string): Promise<void> {
  await deleteDoc(inviteRef(db, clinicId, phone))
}

export async function updateMember(
  db: Firestore,
  clinicId: string,
  uid: string,
  changes: Partial<Pick<Member, 'name' | 'role' | 'active'>>,
): Promise<void> {
  await updateDoc(memberRef(db, clinicId, uid), changes)
}

// ---------- services (fee master) ----------

export async function addService(
  db: Firestore,
  clinicId: string,
  service: Omit<Service, 'id'>,
): Promise<void> {
  await setDoc(doc(servicesCol(db, clinicId)), service)
}

export async function updateService(
  db: Firestore,
  clinicId: string,
  serviceId: string,
  changes: Partial<Omit<Service, 'id'>>,
): Promise<void> {
  await updateDoc(doc(servicesCol(db, clinicId), serviceId), changes)
}

// ---------- live subscriptions ----------

type Listener<T> = (value: T) => void
type ErrorListener = (error: Error) => void

/**
 * Waits for the server to confirm the pointer before reporting it. Right after
 * sign-up the pointer exists only on this device for a moment; opening the
 * clinic before the server has the membership would be refused.
 */
export function watchUserClinic(db: Firestore, uid: string, cb: Listener<UserClinic | null>, onError?: ErrorListener): Unsubscribe {
  return onSnapshot(
    userClinicRef(db, uid),
    { includeMetadataChanges: true },
    (s) => {
      if (s.metadata.hasPendingWrites) return
      cb(s.exists() ? (s.data() as UserClinic) : null)
    },
    onError,
  )
}

export function watchClinic(db: Firestore, clinicId: string, cb: Listener<Clinic | null>, onError?: ErrorListener): Unsubscribe {
  return onSnapshot(clinicRef(db, clinicId), (s) => cb(s.exists() ? ({ id: s.id, ...s.data() } as Clinic) : null), onError)
}

export function watchMember(db: Firestore, clinicId: string, uid: string, cb: Listener<Member | null>, onError?: ErrorListener): Unsubscribe {
  return onSnapshot(memberRef(db, clinicId, uid), (s) => cb(s.exists() ? ({ uid: s.id, ...s.data() } as Member) : null), onError)
}

export function watchMembers(db: Firestore, clinicId: string, cb: Listener<Member[]>, onError?: ErrorListener): Unsubscribe {
  return onSnapshot(
    collection(db, 'clinics', clinicId, 'members'),
    (s) => cb(s.docs.map((d) => ({ uid: d.id, ...d.data() }) as Member)),
    onError,
  )
}

export function watchInvites(db: Firestore, clinicId: string, cb: Listener<Invite[]>, onError?: ErrorListener): Unsubscribe {
  return onSnapshot(collection(db, 'clinics', clinicId, 'invites'), (s) => cb(s.docs.map((d) => d.data() as Invite)), onError)
}

export function watchServices(db: Firestore, clinicId: string, cb: Listener<Service[]>, onError?: ErrorListener): Unsubscribe {
  return onSnapshot(
    query(servicesCol(db, clinicId), orderBy('sortOrder')),
    (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data() }) as Service)),
    onError,
  )
}

export async function getClinic(db: Firestore, clinicId: string): Promise<Clinic | null> {
  const s = await getDoc(clinicRef(db, clinicId))
  return s.exists() ? ({ id: s.id, ...s.data() } as Clinic) : null
}
