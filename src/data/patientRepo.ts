/**
 * Patient register: create, edit, find. Works offline: new patients are saved
 * to the on-device cache immediately and sync when the connection returns.
 */
import {
  collection,
  doc,
  getDoc,
  getDocFromCache,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  where,
  writeBatch,
  type Firestore,
  type Unsubscribe,
} from 'firebase/firestore'
import { dobFromAge, formatPatientCode, nameWords, patientKeywords, type PatientInput, type SearchQuery } from '../domain/patients'
import type { Patient } from '../domain/types'
import { normalizeIndianPhone } from '../lib/format'

const patientsCol = (db: Firestore, clinicId: string) => collection(db, 'clinics', clinicId, 'patients')
const counterRef = (db: Firestore, clinicId: string) => doc(db, 'clinics', clinicId, 'counters', 'patients')

const SEARCH_LIMIT = 25

function toPatient(id: string, data: Record<string, unknown>): Patient {
  return { id, ...data } as Patient
}

function cleanFields(input: PatientInput) {
  return {
    name: input.name.trim().replace(/\s+/g, ' '),
    phone: normalizeIndianPhone(input.phone) ?? '',
    address: input.address.trim(),
    gender: input.gender,
  }
}

/**
 * Reads the last patient number. Online it asks the server; offline it uses
 * the copy on this device. Two phones registering at the exact same moment
 * while offline could get the same P- number; the patient record itself is
 * never lost (each has its own unique id).
 */
async function lastPatientNumber(db: Firestore, clinicId: string, online: boolean): Promise<number> {
  try {
    const snap = online ? await getDoc(counterRef(db, clinicId)) : await getDocFromCache(counterRef(db, clinicId))
    return (snap.data()?.value as number | undefined) ?? 0
  } catch {
    return 0
  }
}

export interface CreatedPatient {
  id: string
  code: string
  /** Resolves when the server has the record (may take long offline). */
  committed: Promise<void>
}

export async function createPatient(
  db: Firestore,
  clinicId: string,
  uid: string,
  input: PatientInput,
  online: boolean,
): Promise<CreatedPatient> {
  const code = formatPatientCode((await lastPatientNumber(db, clinicId, online)) + 1)
  const fields = cleanFields(input)
  const ref = doc(patientsCol(db, clinicId))
  const batch = writeBatch(db)
  batch.set(ref, {
    ...fields,
    code,
    dob: dobFromAge(input.ageYears, input.ageMonths),
    keywords: patientKeywords(fields.name, fields.phone, code),
    createdAt: serverTimestamp(),
    createdBy: uid,
    updatedAt: serverTimestamp(),
  })
  batch.set(counterRef(db, clinicId), { value: increment(1) }, { merge: true })
  return { id: ref.id, code, committed: batch.commit() }
}

/**
 * Saves edits. `ageChanged` keeps the stored date of birth unless the age
 * fields were edited, so an old age isn't recalculated from a rounded value.
 */
export function updatePatient(
  db: Firestore,
  clinicId: string,
  patient: Patient,
  input: PatientInput,
  ageChanged: boolean,
): Promise<void> {
  const fields = cleanFields(input)
  const batch = writeBatch(db)
  batch.update(doc(patientsCol(db, clinicId), patient.id), {
    ...fields,
    dob: ageChanged ? dobFromAge(input.ageYears, input.ageMonths) : patient.dob,
    keywords: patientKeywords(fields.name, fields.phone, patient.code),
    updatedAt: serverTimestamp(),
  })
  return batch.commit()
}

export function watchPatient(db: Firestore, clinicId: string, id: string, cb: (p: Patient | null) => void, onError?: (e: Error) => void): Unsubscribe {
  return onSnapshot(doc(patientsCol(db, clinicId), id), (s) => cb(s.exists() ? toPatient(s.id, s.data()) : null), onError)
}

/** Most recently registered patients, newest first. */
export function watchRecentPatients(db: Firestore, clinicId: string, cb: (p: Patient[]) => void, onError?: (e: Error) => void): Unsubscribe {
  return onSnapshot(
    query(patientsCol(db, clinicId), orderBy('createdAt', 'desc'), limit(20)),
    (s) => cb(s.docs.map((d) => toPatient(d.id, d.data()))),
    onError,
  )
}

export async function searchPatients(db: Firestore, clinicId: string, q: SearchQuery): Promise<Patient[]> {
  if (q.kind === 'none') return []
  const snap = await getDocs(query(patientsCol(db, clinicId), where('keywords', 'array-contains', q.keyword), limit(SEARCH_LIMIT)))
  return snap.docs
    .map((d) => toPatient(d.id, d.data()))
    .filter((p) => q.mustMatch.every((w) => nameWords(p.name).some((nw) => nw.startsWith(w))))
    .sort((a, b) => a.name.localeCompare(b.name))
}

/** Everyone registered with this mobile number (often a whole family). */
export async function findPatientsByPhone(db: Firestore, clinicId: string, phone: string): Promise<Patient[]> {
  const snap = await getDocs(query(patientsCol(db, clinicId), where('phone', '==', phone), limit(SEARCH_LIMIT)))
  return snap.docs.map((d) => toPatient(d.id, d.data()))
}
