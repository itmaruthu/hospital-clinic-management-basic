import { Timestamp } from 'firebase/firestore'
import { featuresOf, TIER_INFO } from './tiers'

const NOW = Date.UTC(2027, 0, 10)
const DAY = 86_400_000
const at = (ms: number) => Timestamp.fromMillis(ms)

describe('plans', () => {
  it('gives the trial every feature', () => {
    expect(featuresOf({ status: 'trial', trialEndsAt: at(NOW + 5 * DAY) }, NOW)).toEqual({ tier: 'trial', stock: true, staff: null, plus: true, pro: true })
  })

  it('gives each paid plan its own features; a paid plan with no tier is Basic', () => {
    const paid = { status: 'active' as const, trialEndsAt: at(NOW - 60 * DAY), paidUntil: at(NOW + 30 * DAY) }
    expect(featuresOf(paid, NOW)).toEqual({ tier: 'basic', stock: false, staff: 1, plus: false, pro: false })
    expect(featuresOf({ ...paid, tier: 'plus' }, NOW)).toEqual({ tier: 'plus', stock: true, staff: 3, plus: true, pro: false })
    expect(featuresOf({ ...paid, tier: 'pro' }, NOW)).toEqual({ tier: 'pro', stock: true, staff: null, plus: true, pro: true })
  })

  it('prices yearly plans at 10 months', () => {
    for (const t of Object.values(TIER_INFO)) expect(t.yearly).toBe(t.monthly * 10)
  })
})
