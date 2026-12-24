import { collection, doc, limit, onSnapshot, orderBy, query, serverTimestamp, setDoc, updateDoc, where, type Firestore, type Unsubscribe } from 'firebase/firestore'
import type { Prescription, RxItem } from '../domain/rx'
import type { Visit } from '../domain/visits'
import type { Actor } from './audit'

const rxCol = (db: Firestore, clinicId: string) => collection(db, 'clinics', clinicId, 'prescriptions')

export interface RxInput {
  items: RxItem[]
  advice: string
  followUp?: string
}

/** First save of a visit's prescription. */
export function createRx(db: Firestore, clinicId: string, by: Actor, doctorName: string, visit: Visit, input: RxInput): Promise<void> {
  return setDoc(doc(rxCol(db, clinicId), visit.id), {
    visitId: visit.id,
    patientId: visit.patientId,
    patientName: visit.patientName,
    patientCode: visit.patientCode,
    ...(visit.patientPhone ? { patientPhone: visit.patientPhone } : {}),
    date: visit.date,
    session: visit.session,
    items: input.items,
    advice: input.advice.trim(),
    ...(input.followUp ? { followUp: input.followUp } : {}),
    doctorName,
    createdAt: serverTimestamp(),
    createdBy: by.uid,
    createdByName: by.name,
    updatedAt: serverTimestamp(),
  })
}

/** Changes on the day (allowed for 24 hours). */
export function updateRx(db: Firestore, clinicId: string, by: Actor, visitId: string, input: RxInput): Promise<void> {
  return updateDoc(doc(rxCol(db, clinicId), visitId), {
    updatedByName: by.name,
    items: input.items,
    advice: input.advice.trim(),
    followUp: input.followUp ?? '',
    updatedAt: serverTimestamp(),
  })
}

const toRx = (id: string, d: Record<string, unknown>) => ({ id, ...d }) as Prescription

export function watchRx(db: Firestore, clinicId: string, visitId: string, cb: (rx: Prescription | null) => void, onError?: (e: Error) => void): Unsubscribe {
  return onSnapshot(doc(rxCol(db, clinicId), visitId), (s) => cb(s.exists() ? toRx(s.id, s.data({ serverTimestamps: 'estimate' })) : null), onError)
}

/** Prescriptions with a review date between two dates (both included). */
/** All prescriptions written on a day (for the pharmacy's waiting list). */
export function watchDayRx(db: Firestore, clinicId: string, date: string, cb: (rx: Prescription[]) => void, onError?: (e: Error) => void): Unsubscribe {
  return onSnapshot(query(rxCol(db, clinicId), where('date', '==', date), limit(200)), (s) => cb(s.docs.map((d) => toRx(d.id, d.data()))), onError)
}

export function watchFollowUps(db: Firestore, clinicId: string, from: string, to: string, cb: (rx: Prescription[]) => void, onError?: (e: Error) => void): Unsubscribe {
  return onSnapshot(
    query(rxCol(db, clinicId), where('followUp', '>=', from), where('followUp', '<=', to), limit(300)),
    (s) => cb(s.docs.map((d) => toRx(d.id, d.data({ serverTimestamps: 'estimate' })))),
    onError,
  )
}

/** A patient's prescriptions, newest first. */
export function watchPatientRx(db: Firestore, clinicId: string, patientId: string, max: number, cb: (rx: Prescription[]) => void, onError?: (e: Error) => void): Unsubscribe {
  return onSnapshot(
    query(rxCol(db, clinicId), where('patientId', '==', patientId), orderBy('createdAt', 'desc'), limit(max)),
    (s) => cb(s.docs.map((d) => toRx(d.id, d.data({ serverTimestamps: 'estimate' })))),
    onError,
  )
}
