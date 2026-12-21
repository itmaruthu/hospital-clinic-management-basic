import { Timestamp } from 'firebase/firestore'
import { describe, expect, it } from 'vitest'
import { planAccess, planLabel } from './plan'

const DAY = 86_400_000
const NOW = Date.UTC(2026, 11, 21, 6)
const at = (days: number) => Timestamp.fromMillis(NOW + days * DAY)

describe('planAccess', () => {
  it('counts down a trial and warns in its last week', () => {
    expect(planAccess({ status: 'trial', trialEndsAt: at(20) }, NOW)).toMatchObject({ state: 'ok', kind: 'trial', daysLeft: 20 })
    expect(planAccess({ status: 'trial', trialEndsAt: at(3) }, NOW)).toMatchObject({ state: 'ending', daysLeft: 3 })
    expect(planAccess({ status: 'trial', trialEndsAt: at(0.2) }, NOW)).toMatchObject({ state: 'ending', daysLeft: 1 })
    expect(planAccess({ status: 'trial', trialEndsAt: at(-1) }, NOW)).toEqual({ state: 'locked', reason: 'trialEnded' })
  })

  it('gives paid clinics a week of grace before locking', () => {
    const paid = (d: number) => ({ status: 'active' as const, trialEndsAt: at(-100), paidUntil: at(d) })
    expect(planAccess(paid(200), NOW)).toMatchObject({ state: 'ok', kind: 'paid' })
    expect(planAccess(paid(5), NOW)).toMatchObject({ state: 'ending', daysLeft: 5 })
    expect(planAccess(paid(-2), NOW)).toMatchObject({ state: 'grace', lockDaysLeft: 5 })
    expect(planAccess(paid(-8), NOW)).toEqual({ state: 'locked', reason: 'unpaid' })
  })

  it('locks a suspended clinic straight away', () => {
    expect(planAccess({ status: 'suspended', trialEndsAt: at(10), paidUntil: at(100) }, NOW)).toEqual({ state: 'locked', reason: 'suspended' })
  })

  it('labels each state in plain words', () => {
    expect(planLabel(planAccess({ status: 'trial', trialEndsAt: at(1) }, NOW))).toBe('Free trial · 1 day left')
    expect(planLabel(planAccess({ status: 'active', trialEndsAt: at(-1), paidUntil: at(-1) }, NOW))).toBe('Payment due · locks in 6 days')
    expect(planLabel({ state: 'locked', reason: 'trialEnded' })).toBe('Trial ended')
  })
})
