/**
 * Subscription status of a clinic, decided from its plan and today's time.
 * Checked in the app (banner and lock screen); the clinic's data is never
 * deleted when a plan lapses, and the owner can always download a backup.
 */
import type { Timestamp } from 'firebase/firestore'

export type PlanStatus = 'trial' | 'active' | 'suspended'

export interface Plan {
  status: PlanStatus
  trialEndsAt: Timestamp
  /** For paid clinics: access is paid up to this moment. */
  paidUntil?: Timestamp
  /** Paid plan: Basic, Plus or Pro. Missing on a paid plan means Basic. */
  tier?: 'basic' | 'plus' | 'pro'
  /** Admin's note, e.g. "Paid ₹3,000 by UPI for 1 year". */
  note?: string
  changedAt?: Timestamp
}

/** Days after a paid period ends before the app locks. */
export const GRACE_DAYS = 7
/** Show a reminder this many days before the end. */
export const WARN_DAYS = 7
const DAY = 86_400_000

export type PlanAccess =
  | { state: 'ok'; kind: 'trial' | 'paid'; endsAt: number; daysLeft: number }
  | { state: 'ending'; kind: 'trial' | 'paid'; endsAt: number; daysLeft: number }
  | { state: 'grace'; kind: 'paid'; endsAt: number; lockDaysLeft: number }
  | { state: 'locked'; reason: 'trialEnded' | 'unpaid' | 'suspended' }

const daysUntil = (end: number, now: number) => Math.max(0, Math.ceil((end - now) / DAY))

export function planAccess(plan: Pick<Plan, 'status' | 'trialEndsAt' | 'paidUntil'>, now: number): PlanAccess {
  if (plan.status === 'suspended') return { state: 'locked', reason: 'suspended' }
  if (plan.status === 'trial') {
    const end = plan.trialEndsAt.toMillis()
    if (now >= end) return { state: 'locked', reason: 'trialEnded' }
    const daysLeft = daysUntil(end, now)
    return { state: daysLeft <= WARN_DAYS ? 'ending' : 'ok', kind: 'trial', endsAt: end, daysLeft }
  }
  const end = plan.paidUntil?.toMillis() ?? plan.trialEndsAt.toMillis()
  if (now < end) {
    const daysLeft = daysUntil(end, now)
    return { state: daysLeft <= WARN_DAYS ? 'ending' : 'ok', kind: 'paid', endsAt: end, daysLeft }
  }
  const lockAt = end + GRACE_DAYS * DAY
  if (now < lockAt) return { state: 'grace', kind: 'paid', endsAt: end, lockDaysLeft: daysUntil(lockAt, now) }
  return { state: 'locked', reason: 'unpaid' }
}

export const isLocked = (a: PlanAccess) => a.state === 'locked'

/** One line for the admin list and the More page. */
export function planLabel(a: PlanAccess, tierName?: string): string {
  const date = (ms: number) => new Date(ms).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
  switch (a.state) {
    case 'ok':
    case 'ending':
      return a.kind === 'trial' ? `Free trial · ${a.daysLeft} ${a.daysLeft === 1 ? 'day' : 'days'} left` : `${tierName ? `${tierName} · ` : ''}Paid until ${date(a.endsAt)}`
    case 'grace':
      return `Payment due · locks in ${a.lockDaysLeft} ${a.lockDaysLeft === 1 ? 'day' : 'days'}`
    case 'locked':
      return a.reason === 'suspended' ? 'Suspended' : a.reason === 'trialEnded' ? 'Trial ended' : 'Unpaid · locked'
  }
}
