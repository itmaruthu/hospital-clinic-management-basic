import { useCallback } from 'react'
import {
  createLabOrder,
  markCollected,
  markGiven,
  saveLabTest,
  saveResults,
  setLabOn,
  verifyResults,
  watchDayLabOrders,
  watchLabOrder,
  watchLabResults,
  watchLabTests,
  watchOpenLabOrders,
  watchPatientLabOrders,
  type NewLabOrder,
} from '../../data/labRepo'
import type { BillTotals } from '../../domain/billing'
import type { LabOrder, LabResults, LabTestSetting, Results } from '../../domain/lab'
import { db } from '../../lib/firebase'
import { sessionKeyFor } from '../../lib/session'
import { useLive } from '../../lib/useLive'
import { useOnlineStatus } from '../../lib/useOnlineStatus'
import { runWrite } from '../../lib/writes'
import { useClinic } from '../auth/AuthContext'
import { useFeatures } from '../plan/useFeatures'
import type { Receive } from '../../data/billingRepo'

export function useLabTests(on = true) {
  const { clinic } = useClinic()
  return useLive<LabTestSetting[]>(db && on ? `${clinic.id}/lab-tests` : null, (set) => watchLabTests(db!, clinic.id, set))
}

export function useOpenLabOrders(on = true) {
  const { clinic } = useClinic()
  return useLive<LabOrder[]>(db && on ? `${clinic.id}/lab-open` : null, (set) => watchOpenLabOrders(db!, clinic.id, set))
}

export function useDayLabOrders(date: string, on = true) {
  const { clinic } = useClinic()
  return useLive<LabOrder[]>(db && on ? `${clinic.id}/lab-day/${date}` : null, (set) => watchDayLabOrders(db!, clinic.id, date, set))
}

export function usePatientLabOrders(patientId: string, on = true) {
  const { clinic } = useClinic()
  return useLive<LabOrder[]>(db && on ? `${clinic.id}/lab-patient/${patientId}` : null, (set) =>
    watchPatientLabOrders(db!, clinic.id, patientId, set),
  )
}

export function useLabOrder(id: string | undefined) {
  const { clinic } = useClinic()
  return useLive<LabOrder | null>(db && id ? `${clinic.id}/lab-order/${id}` : null, (set) => watchLabOrder(db!, clinic.id, id!, set))
}

/** Results; null when none yet, or when this login may not see them (confidential). */
export function useLabResults(id: string | undefined, on: boolean) {
  const { clinic } = useClinic()
  return useLive<LabResults | null>(db && id && on ? `${clinic.id}/lab-results/${id}` : null, (set) =>
    watchLabResults(db!, clinic.id, id!, set, () => set(null)),
  )
}

/** The lab is open: Pro, and turned on by the owner. */
export function useLabOn(): boolean {
  const { clinic } = useClinic()
  const { pro } = useFeatures()
  return pro && !!clinic.labOn
}

/** The owner and doctors' logins verify results and see confidential ones. */
export function useCanVerifyLab(): boolean {
  const { isOwner, member } = useClinic()
  return isOwner || !!member.doctorId
}

export function useLabActions() {
  const { clinic, actor } = useClinic()
  const online = useOnlineStatus()
  const id = clinic.id
  return {
    saveTest: useCallback((t: LabTestSetting) => runWrite(saveLabTest(db!, id, t), online), [id, online]),
    setOn: useCallback((on: boolean) => runWrite(setLabOn(db!, id, on), online), [id, online]),
    order: useCallback(
      async (o: NewLabOrder, totals: BillTotals, receive: Receive | null) => {
        const saved = await createLabOrder(db!, id, actor, o, totals, receive, sessionKeyFor(new Date(), clinic.sessionSplitHour), online)
        const result = await runWrite(saved.committed, online)
        return { ...saved, queued: result === 'queued' }
      },
      [id, actor, online, clinic.sessionSplitHour],
    ),
    collect: useCallback(
      (orderId: string, outsideLab: string) => runWrite(markCollected(db!, id, actor, orderId, outsideLab), online),
      [id, actor, online],
    ),
    saveResults: useCallback(
      (order: Pick<LabOrder, 'id' | 'status'>, results: Results, comment: string, amendReason?: string) =>
        runWrite(saveResults(db!, id, actor, order, results, comment, amendReason), online),
      [id, actor, online],
    ),
    verify: useCallback((orderId: string) => runWrite(verifyResults(db!, id, actor, orderId), online), [id, actor, online]),
    give: useCallback((orderId: string) => runWrite(markGiven(db!, id, orderId), online), [id, online]),
  }
}
