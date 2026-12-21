import { doc, getDoc, getDocFromCache, increment, type Firestore, type WriteBatch } from 'firebase/firestore'

/**
 * Running numbers (patient codes, OP tokens) live in clinics/{id}/counters/{name}.
 * Online the last value is read from the server; offline, from this device's copy.
 * Two phones taking a number at the same moment while both are offline could
 * get the same number; the records themselves are never lost.
 */
export const counterRef = (db: Firestore, clinicId: string, name: string) => doc(db, 'clinics', clinicId, 'counters', name)

export async function nextCounterValue(db: Firestore, clinicId: string, name: string, online: boolean): Promise<number> {
  const ref = counterRef(db, clinicId, name)
  try {
    const snap = online ? await getDoc(ref) : await getDocFromCache(ref)
    return ((snap.data()?.value as number | undefined) ?? 0) + 1
  } catch {
    return 1
  }
}

/** Adds the +1 to a batch that also writes the numbered record. */
export function bumpCounter(batch: WriteBatch, db: Firestore, clinicId: string, name: string): void {
  batch.set(counterRef(db, clinicId, name), { value: increment(1) }, { merge: true })
}
