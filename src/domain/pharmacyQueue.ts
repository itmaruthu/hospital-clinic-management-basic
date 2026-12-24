import type { Prescription } from './rx'
import type { Visit } from './visits'

export interface PharmacyQueueEntry {
  visit: Visit
  /** The prescription entered in the app, if any; otherwise the patient brings the paper one. */
  rx?: Prescription
}

/** Milliseconds of a Firestore time, or null while it is still pending on this device. */
const ms = (t?: { toMillis: () => number } | null) => t?.toMillis() ?? null

/**
 * Patients waiting at the pharmacy today, in the order the doctor finished with them:
 * every visit marked done (and any visit with a prescription), minus those already
 * given medicines (an active pharmacy bill for the visit), those the pharmacy marked as
 * not buying, and cancelled tokens.
 */
export function pharmacyQueue(
  dayVisits: Visit[],
  dayRx: Prescription[],
  dayBills: { kind: string; status: string; visitId: string | null }[],
): PharmacyQueueEntry[] {
  const given = new Set(dayBills.filter((b) => b.kind === 'pharmacy' && b.status === 'active' && b.visitId).map((b) => b.visitId))
  const rxByVisit = new Map(dayRx.map((rx) => [rx.visitId, rx]))
  const entries = dayVisits
    .filter((v) => v.status !== 'cancelled' && (v.status === 'done' || rxByVisit.has(v.id)) && !given.has(v.id) && v.pharmacy !== 'skipped')
    .map((visit) => ({ visit, rx: rxByVisit.get(visit.id) }))
  // Order: when the consultation was marked done; a prescription without "done" counts from when it was written.
  // A time not yet confirmed by the server (just now, on this device) goes last.
  const when = (e: PharmacyQueueEntry) => ms(e.visit.doneAt) ?? ms(e.rx?.createdAt) ?? Infinity
  const byTime = (a: PharmacyQueueEntry, b: PharmacyQueueEntry) => {
    const x = when(a)
    const y = when(b)
    return x === y ? 0 : x < y ? -1 : 1
  }
  const byToken = (a: PharmacyQueueEntry, b: PharmacyQueueEntry) =>
    a.visit.session === b.visit.session ? a.visit.token - b.visit.token : a.visit.session === 'morning' ? -1 : 1
  return entries.sort((a, b) => byTime(a, b) || byToken(a, b))
}
