import type { BillFor } from '../../data/billingRepo'
import { WALK_IN } from '../../domain/billing'
import type { Visit } from '../../domain/visits'

/** Who a pharmacy sale is for: a registered patient, or a walk-in (patientId ''). */
export type Customer = Pick<BillFor, 'patientId' | 'patientName' | 'patientCode'>

export const WALK_IN_CUSTOMER: Customer = { patientId: '', patientName: WALK_IN, patientCode: '' }

export const isWalkIn = (c: Customer) => c.patientId === ''

/** Latest token per patient today, newest first: the people most likely at the pharmacy counter. */
export function recentFromVisits(visits: Visit[], max = 8): (Customer & { token: number })[] {
  const seen = new Set<string>()
  const out: (Customer & { token: number })[] = []
  const sorted = [...visits].filter((v) => v.status !== 'cancelled').sort((a, b) => (b.createdAt?.toMillis() ?? Infinity) - (a.createdAt?.toMillis() ?? Infinity))
  for (const v of sorted) {
    if (seen.has(v.patientId)) continue
    seen.add(v.patientId)
    out.push({ patientId: v.patientId, patientName: v.patientName, patientCode: v.patientCode, token: v.token })
    if (out.length === max) break
  }
  return out
}
