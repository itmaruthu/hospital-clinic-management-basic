/**
 * Paid plans. The free trial has every feature; after it, the clinic picks Basic,
 * Plus or Pro. Prices are set against what similar Indian clinic software asks
 * (see docs/PRICING.md) (entry plans about ₹399–₹999/month, pharmacy stock from about ₹799).
 */
import { planAccess, type Plan } from './plan'

export type Tier = 'basic' | 'plus' | 'pro'
export const TIERS: Tier[] = ['basic', 'plus', 'pro']

export interface TierInfo {
  name: string
  /** Rupees per month, paid monthly. */
  monthly: number
  /** Rupees for 12 months, paid at once (2 months free). */
  yearly: number
  /** Staff logins besides the owner; null = no limit. */
  staff: number | null
  stock: boolean
  tagline: string
}

export const TIER_INFO: Record<Tier, TierInfo> = {
  basic: { name: 'Basic', monthly: 499, yearly: 4990, staff: 1, stock: false, tagline: 'OP register and money, for a doctor with one helper' },
  plus: { name: 'Plus', monthly: 799, yearly: 7990, staff: 3, stock: true, tagline: 'Adds medicine stock for clinics with their own pharmacy' },
  pro: { name: 'Pro', monthly: 999, yearly: 9990, staff: null, stock: true, tagline: 'Any number of staff, and we set it up with you' },
}

/** Rows of the comparison table: what each plan has. `true`/`false` or a short text. */
export const COMPARISON: { label: string; values: Record<Tier, boolean | string> }[] = [
  { label: 'Patient register, OP tokens, visit history', values: { basic: true, plus: true, pro: true } },
  { label: 'Bills, dues, pharmacy sales, expenses', values: { basic: true, plus: true, pro: true } },
  { label: 'UPI QR with the bill amount', values: { basic: true, plus: true, pro: true } },
  { label: 'Day close and reports, backup download', values: { basic: true, plus: true, pro: true } },
  { label: 'Works offline, on phone and computer', values: { basic: true, plus: true, pro: true } },
  { label: 'Staff logins (besides the owner)', values: { basic: '1', plus: 'Up to 3', pro: 'Any number' } },
  { label: 'Medicine stock: counts, low-stock alerts, history', values: { basic: false, plus: true, pro: true } },
  { label: 'Help moving old notebook records in', values: { basic: false, plus: false, pro: true } },
  { label: 'Priority WhatsApp support', values: { basic: false, plus: false, pro: true } },
]

export interface Features {
  /** 'trial' while the free trial runs (every feature). */
  tier: Tier | 'trial'
  stock: boolean
  staff: number | null
}

/** What this clinic can use now. A paid plan with no tier recorded counts as Basic. */
export function featuresOf(plan: Pick<Plan, 'status' | 'trialEndsAt' | 'paidUntil' | 'tier'>, now: number): Features {
  const access = planAccess(plan, now)
  if (access.state !== 'locked' && access.kind === 'trial') return { tier: 'trial', stock: true, staff: null }
  const tier = plan.tier ?? 'basic'
  return { tier, stock: TIER_INFO[tier].stock, staff: TIER_INFO[tier].staff }
}

/** The cheapest plan that has stock tracking. */
export const STOCK_TIER: Tier = 'plus'

export const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`
