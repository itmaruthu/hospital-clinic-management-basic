/**
 * Clinics run two OP sessions a day. Tokens restart from 1 in each session.
 * Each clinic sets the hour the evening session starts (default 2 PM).
 */
export type OpSession = 'morning' | 'evening'

export const DEFAULT_SESSION_SPLIT_HOUR = 14

export function sessionFor(date: Date, splitHour = DEFAULT_SESSION_SPLIT_HOUR): OpSession {
  return date.getHours() < splitHour ? 'morning' : 'evening'
}

/** Local calendar date as YYYY-MM-DD (not UTC, so late-evening entries stay on the right day). */
export function localDateKey(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** Identifies one OP session, e.g. 2026-12-20 evening. Token numbers restart for each. */
export interface SessionKey {
  date: string
  session: OpSession
}

export function sessionKeyFor(date: Date, splitHour = DEFAULT_SESSION_SPLIT_HOUR): SessionKey {
  return { date: localDateKey(date), session: sessionFor(date, splitHour) }
}

export const SESSION_LABEL: Record<OpSession, string> = { morning: 'Morning', evening: 'Evening' }
