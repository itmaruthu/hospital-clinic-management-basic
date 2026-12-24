import { Timestamp } from 'firebase/firestore'
import { describe, expect, it } from 'vitest'
import { nextPlan } from './adminRepo'

const DAY = 86_400_000
const NOW = Date.UTC(2026, 11, 21, 6)

describe('nextPlan', () => {
  it('extends a running trial from its end, and an ended one from today', () => {
    const running = nextPlan({ status: 'trial', trialEndsAt: Timestamp.fromMillis(NOW + 5 * DAY) }, { kind: 'extendTrial', days: 14 }, NOW)
    expect((running.trialEndsAt as Timestamp).toMillis()).toBe(NOW + 19 * DAY)
    const ended = nextPlan({ status: 'trial', trialEndsAt: Timestamp.fromMillis(NOW - 5 * DAY) }, { kind: 'extendTrial', days: 14 }, NOW)
    expect((ended.trialEndsAt as Timestamp).toMillis()).toBe(NOW + 14 * DAY)
  })

  it('marks paid to the end of the chosen day and keeps the trial date', () => {
    const trialEndsAt = Timestamp.fromMillis(NOW)
    const p = nextPlan({ status: 'trial', trialEndsAt }, { kind: 'paidUntil', until: new Date(2027, 11, 20), note: ' UPI ', tier: 'plus' }, NOW)
    expect(p.status).toBe('active')
    expect(p.tier).toBe('plus')
    expect(p.trialEndsAt).toBe(trialEndsAt)
    expect(p.note).toBe('UPI')
    const end = (p.paidUntil as Timestamp).toDate()
    expect([end.getFullYear(), end.getMonth(), end.getDate(), end.getHours()]).toEqual([2027, 11, 20, 23])
  })

  it('turns a suspended clinic back on as paid or trial', () => {
    const t = Timestamp.fromMillis(NOW)
    expect(nextPlan({ status: 'suspended', trialEndsAt: t }, { kind: 'reactivate' }, NOW).status).toBe('trial')
    expect(nextPlan({ status: 'suspended', trialEndsAt: t, paidUntil: t }, { kind: 'reactivate' }, NOW).status).toBe('active')
  })
})
