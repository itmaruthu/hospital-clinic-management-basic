/**
 * OP visits and the token queue. One visit = one token in one session.
 * Works offline: tokens are given from this device's copy and sync later.
 */
import { logInBatch, type Actor } from './audit'
import {
  collection,
  deleteField,
  doc,
  limit,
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
import { doctorField } from '../domain/doctors'
import { tokenCounterId, type Visit, type VisitStatus } from '../domain/visits'
import type { Vitals } from '../domain/vitals'
import type { SessionKey } from '../lib/session'
import { bumpCounter, nextCounterValue } from './counters'
import type { TokenPatient } from './patientRepo'

const visitsCol = (db: Firestore, clinicId: string) => collection(db, 'clinics', clinicId, 'visits')

export interface GivenToken {
  id: string
  token: number
  /** Resolves when the server has the visit (may take long offline). */
  committed: Promise<void>
}

export async function giveToken(
  db: Firestore,
  clinicId: string,
  uid: string,
  patient: TokenPatient,
  { date, session }: SessionKey,
  online: boolean,
  complaint = '',
  doctorId?: string,
  vitals?: Vitals,
): Promise<GivenToken> {
  const counter = tokenCounterId(date, session, doctorId)
  const token = await nextCounterValue(db, clinicId, counter, online)
  const ref = doc(visitsCol(db, clinicId))
  const batch = writeBatch(db)
  batch.set(ref, {
    patientId: patient.id,
    patientName: patient.name,
    patientCode: patient.code,
    patientPhone: patient.phone,
    patientDob: patient.dob,
    patientGender: patient.gender,
    date,
    session,
    token,
    status: 'waiting' satisfies VisitStatus,
    complaint: complaint.trim(),
    ...(vitals && Object.keys(vitals).length ? { vitals } : {}),
    ...doctorField(doctorId),
    createdAt: serverTimestamp(),
    createdBy: uid,
    updatedAt: serverTimestamp(),
  })
  bumpCounter(batch, db, clinicId, counter)
  return { id: ref.id, token, committed: batch.commit() }
}

export function setVisitStatus(
  db: Firestore,
  clinicId: string,
  by: Actor,
  visit: Pick<Visit, 'id' | 'status' | 'token' | 'patientName' | 'patientCode' | 'date' | 'session'>,
  status: VisitStatus,
): Promise<void> {
  const batch = writeBatch(db)
  // When the consultation ends is kept, so the pharmacy sees patients in the order they finished.
  const doneAt = status === 'done' ? { doneAt: serverTimestamp() } : visit.status === 'done' ? { doneAt: deleteField() } : {}
  batch.update(doc(visitsCol(db, clinicId), visit.id), { status, ...doneAt, updatedAt: serverTimestamp() })
  // Cancelling a token, or bringing one back, goes in the activity log.
  if (status === 'cancelled' || visit.status === 'cancelled') {
    logInBatch(batch, db, clinicId, by, {
      action: status === 'cancelled' ? 'token.cancel' : 'token.restore',
      refId: visit.id,
      summary: `Token ${visit.token} (${visit.session}, ${visit.date}) · ${visit.patientName} (${visit.patientCode})`,
    })
  }
  return batch.commit()
}

export function setVisitComplaint(db: Firestore, clinicId: string, visitId: string, complaint: string): Promise<void> {
  return updateDoc(doc(visitsCol(db, clinicId), visitId), { complaint: complaint.trim(), updatedAt: serverTimestamp() })
}

/** Marks a visit as free, with why and who (or, with no reason, takes the mark off). */
export function setVisitNoCharge(db: Firestore, clinicId: string, visitId: string, reason: string | null, byName: string): Promise<void> {
  const r = reason?.trim()
  return updateDoc(doc(visitsCol(db, clinicId), visitId), {
    noCharge: r ? r : deleteField(),
    noChargeByName: r ? byName : deleteField(),
    updatedAt: serverTimestamp(),
  })
}

/** The pharmacy marks a patient as not buying medicines here (or undoes it). */
export function setPharmacySkipped(db: Firestore, clinicId: string, visitId: string, skipped: boolean): Promise<void> {
  return updateDoc(doc(visitsCol(db, clinicId), visitId), { pharmacy: skipped ? 'skipped' : deleteField(), updatedAt: serverTimestamp() })
}

/** Saves the reason for visit and the desk readings together; no readings removes them. */
export function setVisitDetails(db: Firestore, clinicId: string, visitId: string, complaint: string, vitals: Vitals): Promise<void> {
  return updateDoc(doc(visitsCol(db, clinicId), visitId), {
    complaint: complaint.trim(),
    vitals: Object.keys(vitals).length ? vitals : deleteField(),
    updatedAt: serverTimestamp(),
  })
}

function toVisit(id: string, data: Record<string, unknown>): Visit {
  return { id, ...data } as Visit
}

/** All visits on a date (both sessions). About 100 a day, filtered on the device. */
export function watchDayVisits(
  db: Firestore,
  clinicId: string,
  date: string,
  cb: (v: Visit[]) => void,
  onError?: (e: Error) => void,
): Unsubscribe {
  return onSnapshot(
    query(visitsCol(db, clinicId), where('date', '==', date)),
    (s) => cb(s.docs.map((d) => toVisit(d.id, d.data()))),
    onError,
  )
}

/** Visits between two dates, inclusive (reports). */
export function watchVisitsBetween(
  db: Firestore,
  clinicId: string,
  from: string,
  to: string,
  cb: (v: Visit[]) => void,
  onError?: (e: Error) => void,
): Unsubscribe {
  return onSnapshot(
    query(visitsCol(db, clinicId), where('date', '>=', from), where('date', '<=', to)),
    (s) => cb(s.docs.map((d) => toVisit(d.id, d.data()))),
    onError,
  )
}

/** A patient's visits, newest first (needs the patientId + createdAt index). */
export function watchPatientVisits(
  db: Firestore,
  clinicId: string,
  patientId: string,
  cb: (v: Visit[]) => void,
  onError?: (e: Error) => void,
): Unsubscribe {
  return onSnapshot(
    query(visitsCol(db, clinicId), where('patientId', '==', patientId), orderBy('createdAt', 'desc'), limit(50)),
    (s) => cb(s.docs.map((d) => toVisit(d.id, d.data()))),
    onError,
  )
}

export function watchVisit(
  db: Firestore,
  clinicId: string,
  id: string,
  cb: (v: Visit | null) => void,
  onError?: (e: Error) => void,
): Unsubscribe {
  return onSnapshot(doc(visitsCol(db, clinicId), id), (s) => cb(s.exists() ? toVisit(s.id, s.data()) : null), onError)
}
