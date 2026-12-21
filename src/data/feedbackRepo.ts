/**
 * Pilot feedback and problem reports. Clinics write; only the platform admin reads.
 */
import { addDoc, collection, limit, orderBy, query, getDocs, serverTimestamp, type Firestore, type Timestamp } from 'firebase/firestore'
import { APP_VERSION } from '../config/app'
import type { Role } from '../domain/types'
import type { Actor } from './audit'

export interface Feedback {
  id: string
  clinicId: string
  clinicName: string
  uid: string
  name: string
  role: Role
  message: string
  version: string
  at: Timestamp
}

export interface Problem {
  id: string
  message: string
  stack: string
  path: string
  version: string
  clinicId: string
  uid: string
  userAgent: string
  at: Timestamp
}

export const FEEDBACK_MAX = 1000

export function sendFeedback(db: Firestore, clinic: { id: string; name: string }, by: Actor & { role: Role }, message: string): Promise<unknown> {
  return addDoc(collection(db, 'feedback'), {
    clinicId: clinic.id,
    clinicName: clinic.name.slice(0, 80),
    uid: by.uid,
    name: by.name,
    role: by.role,
    message: message.trim().slice(0, FEEDBACK_MAX),
    version: APP_VERSION.slice(0, 40),
    at: serverTimestamp(),
  })
}

export async function recentFeedback(db: Firestore, max = 100): Promise<Feedback[]> {
  const s = await getDocs(query(collection(db, 'feedback'), orderBy('at', 'desc'), limit(max)))
  return s.docs.map((d) => ({ id: d.id, ...d.data() }) as Feedback)
}

export async function recentProblems(db: Firestore, max = 100): Promise<Problem[]> {
  const s = await getDocs(query(collection(db, 'problems'), orderBy('at', 'desc'), limit(max)))
  return s.docs.map((d) => ({ id: d.id, ...d.data() }) as Problem)
}
