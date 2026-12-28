import type { Timestamp } from 'firebase/firestore'
import type { OpSession } from '../lib/session'
import type { Gender } from './patients'
import type { Vitals } from './vitals'

export type VisitStatus = 'waiting' | 'with_doctor' | 'done' | 'cancelled'

export const VISIT_STATUSES: VisitStatus[] = ['waiting', 'with_doctor', 'done', 'cancelled']

export const STATUS_LABEL: Record<VisitStatus, string> = {
  waiting: 'Waiting',
  with_doctor: 'With doctor',
  done: 'Done',
  cancelled: 'Cancelled',
}

/** One OP visit: a token given to a patient in a session. */
export interface Visit {
  id: string
  patientId: string
  /** Copied from the patient so the queue shows without extra lookups. */
  patientName: string
  patientCode: string
  patientPhone: string
  patientDob: string | null
  patientGender: Gender | null
  date: string
  session: OpSession
  token: number
  status: VisitStatus
  /** Reason for visit, e.g. "fever 3 days". */
  complaint: string
  /** Temperature, BP, sugar, height and weight taken at the desk (optional). */
  vitals?: Vitals
  /** An added doctor's id (Pro); missing means the clinic's main doctor. */
  doctorId?: string
  /** When the doctor marked the consultation done (cleared if undone). */
  doneAt?: Timestamp
  /** 'skipped' when the pharmacy noted the patient is not buying medicines here. */
  pharmacy?: 'skipped'
  /** Why the visit is free (e.g. "Free review visit"); seen without a bill on purpose. */
  noCharge?: string
  /** Who marked it free. */
  noChargeByName?: string
  /** 'self' when the patient took the token by scanning the waiting-room QR. */
  source?: 'self'
  createdAt: Timestamp
  createdBy: string
  updatedAt: Timestamp
}

export interface QueueGroups {
  withDoctor: Visit[]
  waiting: Visit[]
  done: Visit[]
  cancelled: Visit[]
}

/** Splits a session's visits into queue sections, each in token order. */
export function groupQueue(visits: Visit[]): QueueGroups {
  const sorted = [...visits].sort((a, b) => a.token - b.token)
  return {
    withDoctor: sorted.filter((v) => v.status === 'with_doctor'),
    waiting: sorted.filter((v) => v.status === 'waiting'),
    done: sorted.filter((v) => v.status === 'done'),
    cancelled: sorted.filter((v) => v.status === 'cancelled'),
  }
}

export interface QueueStats {
  /** Tokens given, not counting cancelled ones. */
  patients: number
  /** Still to be seen: waiting, or with the doctor now. */
  waiting: number
  done: number
}

export function queueStats(visits: Visit[]): QueueStats {
  return {
    patients: visits.filter((v) => v.status !== 'cancelled').length,
    waiting: visits.filter((v) => v.status === 'waiting' || v.status === 'with_doctor').length,
    done: visits.filter((v) => v.status === 'done').length,
  }
}

/** The patient's open token in this session (not done or cancelled), if any. */
export function openVisitFor(visits: Visit[], patientId: string): Visit | undefined {
  return visits.find((v) => v.patientId === patientId && (v.status === 'waiting' || v.status === 'with_doctor'))
}

/** Next waiting token to call in (lowest number). */
export function nextToCall(visits: Visit[]): Visit | undefined {
  return groupQueue(visits).waiting[0]
}

/** Token numbers run per session, and per doctor for added doctors (Pro). */
export function tokenCounterId(date: string, session: OpSession, doctorId?: string): string {
  return doctorId && doctorId !== 'main' ? `tokens-${date}-${session}-${doctorId}` : `tokens-${date}-${session}`
}

/** Visit ids that have an active OP bill. */
export function billedVisitIds(bills: { kind: string; visitId: string | null; status: string }[]): Set<string> {
  return new Set(bills.filter((b) => b.kind === 'op' && b.visitId && b.status === 'active').map((b) => b.visitId!))
}

/** Seen by the doctor, with no bill and not marked free: money the clinic may have missed. */
export function isUnbilled(v: Pick<Visit, 'id' | 'status' | 'noCharge'>, billed: Set<string>): boolean {
  return v.status === 'done' && !v.noCharge && !billed.has(v.id)
}
