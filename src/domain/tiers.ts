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
  basic: {
    name: 'Basic',
    monthly: 499,
    yearly: 4990,
    staff: 1,
    stock: false,
    tagline: 'OP register and money, for a doctor with one helper',
  },
  plus: {
    name: 'Plus',
    monthly: 799,
    yearly: 7990,
    staff: 3,
    stock: true,
    tagline: 'Adds medicine stock, prescriptions and review reminders',
  },
  pro: { name: 'Pro', monthly: 999, yearly: 9990, staff: null, stock: true, tagline: 'Everything, with lab, payroll, reports and backups' },
}

/** Rows of the comparison table: what each plan has. `true`/`false` or a short text. */
export const COMPARISON: { label: string; values: Record<Tier, boolean | string> }[] = [
  { label: 'Patient register, OP tokens, visit history', values: { basic: true, plus: true, pro: true } },
  { label: 'Bills, dues, pharmacy sales, expenses', values: { basic: true, plus: true, pro: true } },
  { label: 'UPI QR with the bill amount', values: { basic: true, plus: true, pro: true } },
  { label: "Today's day close, shared on WhatsApp", values: { basic: true, plus: true, pro: true } },
  { label: 'Works offline, on phone and computer', values: { basic: true, plus: true, pro: true } },
  { label: 'Staff logins (besides the owner)', values: { basic: '1', plus: 'Up to 3', pro: 'Any number' } },
  { label: 'Medicine stock: counts, low-stock alerts, history', values: { basic: false, plus: true, pro: true } },
  { label: 'Prescriptions: print, WhatsApp, to pharmacy', values: { basic: false, plus: true, pro: true } },
  { label: 'Medicine expiry, batches, price paid, profit', values: { basic: false, plus: true, pro: true } },
  { label: 'Review-visit reminders on WhatsApp', values: { basic: false, plus: true, pro: true } },
  { label: 'Profit report, any period, Excel for accountant', values: { basic: false, plus: false, pro: true } },
  { label: 'Full backup download any time', values: { basic: false, plus: false, pro: true } },
  { label: 'More than one doctor, each with own queue', values: { basic: false, plus: false, pro: true } },
  { label: 'Patients take their own token by QR', values: { basic: false, plus: false, pro: true } },
  { label: 'Lab: tests, results, reports on WhatsApp', values: { basic: false, plus: false, pro: true } },
  { label: 'Staff attendance and payroll with payslips', values: { basic: false, plus: false, pro: true } },
  { label: 'Help moving old notebook records in', values: { basic: false, plus: false, pro: true } },
  { label: 'Priority WhatsApp support', values: { basic: false, plus: false, pro: true } },
]

export interface Features {
  /** 'trial' while the free trial runs (every feature). */
  tier: Tier | 'trial'
  stock: boolean
  staff: number | null
  /** Plus features: prescriptions, follow-up reminders, medicine expiry, batches and price paid. */
  plus: boolean
  /** Pro features: reports for any period, backups, more doctors, QR self-token, lab, staff and payroll. */
  pro: boolean
}

/** What this clinic can use now. A paid plan with no tier recorded counts as Basic. */
export function featuresOf(plan: Pick<Plan, 'status' | 'trialEndsAt' | 'paidUntil' | 'tier'>, now: number): Features {
  const access = planAccess(plan, now)
  if (access.state !== 'locked' && access.kind === 'trial') return { tier: 'trial', stock: true, staff: null, plus: true, pro: true }
  const tier = plan.tier ?? 'basic'
  return { tier, stock: TIER_INFO[tier].stock, staff: TIER_INFO[tier].staff, plus: tier !== 'basic', pro: tier === 'pro' }
}

/** The cheapest plan that has stock tracking. */
export const STOCK_TIER: Tier = 'plus'

export const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`
