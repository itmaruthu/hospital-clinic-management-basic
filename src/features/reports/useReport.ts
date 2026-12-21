import { watchBillsBetween, watchPaymentsBetween } from '../../data/billingRepo'
import { watchVisitsBetween } from '../../data/visitRepo'
import type { Bill, Payment } from '../../domain/billing'
import { buildReport } from '../../domain/reports'
import type { Visit } from '../../domain/visits'
import { db } from '../../lib/firebase'
import { useLive } from '../../lib/useLive'
import { useClinic } from '../auth/AuthContext'
import { useExpensesBetween } from '../expenses/useExpenses'

/** Live report for a period; undefined while any part is loading. Pass enabled=false for an invalid period. */
export function useReport(from: string, to: string, enabled: boolean) {
  const { clinic } = useClinic()
  const key = (what: string) => (db && enabled ? `${clinic.id}/${what}/${from}/${to}` : null)
  const visits = useLive<Visit[]>(key('r-visits'), (set) => watchVisitsBetween(db!, clinic.id, from, to, set))
  const bills = useLive<Bill[]>(key('r-bills'), (set) => watchBillsBetween(db!, clinic.id, from, to, set))
  const payments = useLive<Payment[]>(key('r-payments'), (set) => watchPaymentsBetween(db!, clinic.id, from, to, set))
  const expenses = useExpensesBetween(from, to, enabled)

  if (!enabled || !visits || !bills || !payments || !expenses) return undefined
  return { report: buildReport({ from, to, visits, bills, payments, expenses }), payments, expenses }
}
