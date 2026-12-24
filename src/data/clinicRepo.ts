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
  type Firestore,
  type Unsubscribe,
} from 'firebase/firestore'
import { formatPaise, toPaise } from '../domain/billing'
import { getSpecialty } from '../domain/specialties'
import { mainDoctorUpdate, type Doctor, type DoctorValue } from '../domain/doctors'
import type { Clinic, ClinicProfile, Invite, Member, Role, Service, UserClinic } from '../domain/types'
import { formatLocalPhone } from '../lib/format'
import { logInBatch, type Actor } from './audit'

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

const PROFILE_LABEL: Record<keyof ClinicProfile, string> = {
  name: 'clinic name',
  doctorName: "doctor's name",
  specialty: 'specialty',
  address: 'address',
  phone: 'clinic phone',
  upiId: 'UPI ID',
  upiUri: 'UPI QR',
  sessionSplitHour: 'evening session time',
  doctorQualification: "doctor's qualification",
  doctorSpecialisation: "doctor's specialisation",
  doctorRegNo: "doctor's registration number",
  doctorRoom: "doctor's room",
}

export async function updateClinicProfile(db: Firestore, clinicId: string, by: Actor, before: ClinicProfile, profile: ClinicProfile): Promise<void> {
  const batch = writeBatch(db)
  batch.update(clinicRef(db, clinicId), { ...profile })
  const changed = (Object.keys(PROFILE_LABEL) as (keyof ClinicProfile)[]).filter((k) => (before[k] ?? '') !== (profile[k] ?? ''))
  if (changed.length) {
    const detail = changed.map((k) => (k === 'upiId' || k === 'name' || k === 'phone' ? `${PROFILE_LABEL[k]} → ${profile[k] || '(none)'}` : PROFILE_LABEL[k]))
    logInBatch(batch, db, clinicId, by, { action: 'settings.clinic', refId: clinicId, summary: `Changed ${detail.join(', ')}` })
  }
  await batch.commit()
}

// ---------- staff ----------

export async function inviteStaff(
  db: Firestore,
  clinic: Pick<Clinic, 'id' | 'name'>,
  by: Actor,
  { name, phone }: { name: string; phone: string },
): Promise<void> {
  const batch = writeBatch(db)
  batch.set(inviteRef(db, clinic.id, phone), {
    name,
    phone,
    role: 'staff' satisfies Role,
    clinicId: clinic.id,
    clinicName: clinic.name,
    invitedBy: by.uid,
    invitedAt: serverTimestamp(),
  })
  logInBatch(batch, db, clinic.id, by, { action: 'staff.invite', refId: phone, summary: `${name} · ${formatLocalPhone(phone)}` })
  await batch.commit()
}

export async function cancelInvite(db: Firestore, clinicId: string, by: Actor, invite: Pick<Invite, 'name' | 'phone'>): Promise<void> {
  const batch = writeBatch(db)
  batch.delete(inviteRef(db, clinicId, invite.phone))
  logInBatch(batch, db, clinicId, by, { action: 'staff.inviteCancel', refId: invite.phone, summary: `${invite.name} · ${formatLocalPhone(invite.phone)}` })
  await batch.commit()
}

export async function updateMember(
  db: Firestore,
  clinicId: string,
  by: Actor,
  member: Pick<Member, 'uid' | 'name'>,
  changes: Partial<Pick<Member, 'name' | 'role' | 'active' | 'doctorId'>>,
  /** The doctor's name, for the activity log, when doctorId changes. */
  doctorLabel?: string,
): Promise<void> {
  const batch = writeBatch(db)
  batch.update(memberRef(db, clinicId, member.uid), changes)
  const what = [
    changes.active === false && 'access turned off',
    changes.active === true && 'access turned on',
    changes.role && `role → ${changes.role}`,
    changes.name && changes.name !== member.name && `renamed to ${changes.name}`,
    changes.doctorId !== undefined && (changes.doctorId ? `signs in as ${doctorLabel ?? 'a doctor'}` : 'not a doctor login'),
  ].filter(Boolean)
  if (what.length) logInBatch(batch, db, clinicId, by, { action: 'staff.access', refId: member.uid, summary: `${member.name}: ${what.join(', ')}` })
  await batch.commit()
}

// ---------- services (fee master) ----------

export async function addService(db: Firestore, clinicId: string, by: Actor, service: Omit<Service, 'id'>): Promise<void> {
  const batch = writeBatch(db)
  const ref = doc(servicesCol(db, clinicId))
  batch.set(ref, service)
  logInBatch(batch, db, clinicId, by, { action: 'settings.service', refId: ref.id, summary: `Added ${service.name} · ${formatPaise(toPaise(service.price))}` })
  await batch.commit()
}

export async function updateService(
  db: Firestore,
  clinicId: string,
  by: Actor,
  service: Service,
  changes: Partial<Omit<Service, 'id'>>,
): Promise<void> {
  const batch = writeBatch(db)
  batch.update(doc(servicesCol(db, clinicId), service.id), changes)
  const what = [
    changes.name !== undefined && changes.name !== service.name && `renamed to ${changes.name}`,
    changes.price !== undefined && changes.price !== service.price && `price ${formatPaise(toPaise(service.price))} → ${formatPaise(toPaise(changes.price))}`,
    changes.active === false && service.active && 'hidden from billing',
    changes.active === true && !service.active && 'shown again',
  ].filter(Boolean)
  if (what.length) logInBatch(batch, db, clinicId, by, { action: 'settings.service', refId: service.id, summary: `${service.name}: ${what.join(', ')}` })
  await batch.commit()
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

/** Owner: the clinic's other doctors (Pro). Removing sets active: false, so old tokens keep their doctor's name. */
export function setDoctors(db: Firestore, clinicId: string, doctors: Doctor[]): Promise<void> {
  const keep = (d: Doctor) => {
    const out: Doctor = { id: d.id, name: d.name, active: d.active }
    for (const k of ['room', 'qualification', 'specialisation', 'regNo'] as const) if (d[k]) out[k] = d[k]
    return out
  }
  return updateDoc(doc(db, 'clinics', clinicId), { doctors: doctors.map(keep) })
}

/** The main doctor's name and details, kept on the clinic. */
export async function saveMainDoctor(db: Firestore, clinicId: string, by: Actor, value: DoctorValue): Promise<void> {
  const batch = writeBatch(db)
  batch.update(clinicRef(db, clinicId), mainDoctorUpdate(value))
  logInBatch(batch, db, clinicId, by, { action: 'settings.clinic', refId: clinicId, summary: `Changed the main doctor's details (${value.name})` })
  await batch.commit()
}
