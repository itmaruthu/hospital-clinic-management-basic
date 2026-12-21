import { collection, doc, limit, onSnapshot, orderBy, query, serverTimestamp, type Firestore, type Unsubscribe, type WriteBatch } from 'firebase/firestore'
import type { AuditEntry, AuditInput } from '../domain/audit'

/** Who is making a change, as shown in the activity log. */
export interface Actor {
  uid: string
  name: string
}

const auditCol = (db: Firestore, clinicId: string) => collection(db, 'clinics', clinicId, 'audit')

/** Adds an activity-log entry to a batch, so it is saved together with the change it describes. */
export function logInBatch(batch: WriteBatch, db: Firestore, clinicId: string, by: Actor, entry: AuditInput, id?: string): void {
  const data: Record<string, unknown> = { action: entry.action, summary: entry.summary, refId: entry.refId, by: by.uid, byName: by.name, at: serverTimestamp() }
  if (entry.amount !== undefined) data.amount = entry.amount
  if (entry.reason !== undefined) data.reason = entry.reason
  batch.set(id ? doc(auditCol(db, clinicId), id) : doc(auditCol(db, clinicId)), data)
}

/** Newest first (owners only). */
export function watchAudit(db: Firestore, clinicId: string, max: number, cb: (e: AuditEntry[]) => void, onError?: (e: Error) => void): Unsubscribe {
  return onSnapshot(
    query(auditCol(db, clinicId), orderBy('at', 'desc'), limit(max)),
    (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }) as AuditEntry)),
    onError,
  )
}
