import { useCallback } from 'react'
import {
  addPayment,
  cancelBill,
  cancelPayment,
  createBill,
  watchBill,
  watchBillPayments,
  watchDayBills,
  watchDayPayments,
  watchOpenBills,
  watchPatientBills,
  watchServicesForBilling,
  type BillFor,
  type Receive,
} from '../../data/billingRepo'
import type { Bill, BillTotals, Payment } from '../../domain/billing'
import type { Service } from '../../domain/types'
import { db } from '../../lib/firebase'
import { sessionKeyFor } from '../../lib/session'
import { useLive } from '../../lib/useLive'
import { useOnlineStatus } from '../../lib/useOnlineStatus'
import { runWrite, type WriteResult } from '../../lib/writes'
import { useClinic } from '../auth/AuthContext'

export function useDayBills(date: string) {
  const { clinic } = useClinic()
  return useLive<Bill[]>(db ? `${clinic.id}/bills/${date}` : null, (set) => watchDayBills(db!, clinic.id, date, set))
}

export function useDayPayments(date: string) {
  const { clinic } = useClinic()
  return useLive<Payment[]>(db ? `${clinic.id}/payments/${date}` : null, (set) => watchDayPayments(db!, clinic.id, date, set))
}

export function useBill(id: string | undefined) {
  const { clinic } = useClinic()
  return useLive<Bill | null>(db && id ? `${clinic.id}/bill/${id}` : null, (set) => watchBill(db!, clinic.id, id!, set, () => set(null)))
}

export function useBillPayments(billId: string | undefined) {
  const { clinic } = useClinic()
  return useLive<Payment[]>(db && billId ? `${clinic.id}/bill-pay/${billId}` : null, (set) => watchBillPayments(db!, clinic.id, billId!, set))
}

export function usePatientBills(patientId: string) {
  const { clinic } = useClinic()
  return useLive<Bill[]>(db ? `${clinic.id}/patient-bills/${patientId}` : null, (set) => watchPatientBills(db!, clinic.id, patientId, set))
}

/** Every bill still owing money (the dues list). */
export function useOpenBills() {
  const { clinic } = useClinic()
  return useLive<Bill[]>(db ? `${clinic.id}/open-bills` : null, (set) => watchOpenBills(db!, clinic.id, set))
}

export function useActiveServices() {
  const { clinic } = useClinic()
  return useLive<Service[]>(db ? `${clinic.id}/services` : null, (set) => watchServicesForBilling(db!, clinic.id, set))
}

/** All money actions, each working offline ("queued") as well as online. */
export function useBillingActions() {
  const { clinic, user } = useClinic()
  const online = useOnlineStatus()
  const key = () => sessionKeyFor(new Date(), clinic.sessionSplitHour)

  const create = useCallback(
    async (target: BillFor, totals: BillTotals, receive: Receive | null) => {
      if (!db) throw new Error('Not connected')
      const saved = await createBill(db, clinic.id, user.uid, target, totals, receive, key(), online)
      const result = await runWrite(saved.committed, online)
      return { ...saved, queued: result === 'queued' }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [clinic.id, clinic.sessionSplitHour, user.uid, online],
  )

  const receive = useCallback(
    (bill: Bill, r: Receive): Promise<WriteResult> => runWrite(addPayment(db!, clinic.id, user.uid, bill, r, key()), online),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [clinic.id, clinic.sessionSplitHour, user.uid, online],
  )

  const voidPayment = useCallback(
    (p: Payment, reason: string): Promise<WriteResult> => runWrite(cancelPayment(db!, clinic.id, user.uid, p, reason), online),
    [clinic.id, user.uid, online],
  )

  const voidBill = useCallback(
    (billId: string, reason: string): Promise<WriteResult> => runWrite(cancelBill(db!, clinic.id, user.uid, billId, reason), online),
    [clinic.id, user.uid, online],
  )

  return { create, receive, voidPayment, voidBill }
}
