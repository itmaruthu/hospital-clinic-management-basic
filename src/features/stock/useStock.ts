import { useCallback } from 'react'
import { addMedicine, addStock, correctStock, setStockTracking, updateMedicine, watchMedicines, watchMoves } from '../../data/stockRepo'
import type { Medicine, MedicineValues, StockMove } from '../../domain/stock'
import { db } from '../../lib/firebase'
import { sessionKeyFor } from '../../lib/session'
import { useLive } from '../../lib/useLive'
import { useOnlineStatus } from '../../lib/useOnlineStatus'
import { runWrite } from '../../lib/writes'
import { useClinic } from '../auth/AuthContext'

/** Every medicine on the list (also ones no longer sold), A–Z. */
export function useMedicines(enabled = true) {
  const { clinic } = useClinic()
  return useLive<Medicine[]>(db && enabled ? `${clinic.id}/medicines` : null, (set) => watchMedicines(db!, clinic.id, set))
}

export function useMoves(medicineId: string | undefined) {
  const { clinic } = useClinic()
  return useLive<StockMove[]>(db && medicineId ? `${clinic.id}/moves/${medicineId}` : null, (set) => watchMoves(db!, clinic.id, medicineId!, 50, set))
}

/** Stock changes, each working offline ("queued") as well as online. */
export function useStockActions() {
  const { clinic, actor } = useClinic()
  const online = useOnlineStatus()
  const today = () => sessionKeyFor(new Date(), clinic.sessionSplitHour).date

  return {
    setTracking: useCallback((on: boolean) => runWrite(setStockTracking(db!, clinic.id, on), online), [clinic.id, online]),
    add: useCallback(
      async (v: MedicineValues) => {
        const saved = addMedicine(db!, clinic.id, actor, v, today())
        return { id: saved.id, result: await runWrite(saved.committed, online) }
      },
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [clinic.id, clinic.sessionSplitHour, actor, online],
    ),
    update: useCallback(
      (id: string, change: Partial<Pick<Medicine, 'name' | 'price' | 'lowAt' | 'active'>>) => runWrite(updateMedicine(db!, clinic.id, id, change), online),
      [clinic.id, online],
    ),
    addStock: useCallback(
      (m: Medicine, units: number) => runWrite(addStock(db!, clinic.id, actor, m, units, today()), online),
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [clinic.id, clinic.sessionSplitHour, actor, online],
    ),
    correct: useCallback(
      (m: Medicine, counted: number, reason: string) => runWrite(correctStock(db!, clinic.id, actor, m, counted, reason, today()), online),
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [clinic.id, clinic.sessionSplitHour, actor, online],
    ),
  }
}
