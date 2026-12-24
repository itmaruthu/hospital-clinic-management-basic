import { useCallback } from 'react'
import { addMedicine, addStock, correctStock, setStockTracking, updateMedicine, watchDeliveries, watchMedicines, watchMoves } from '../../data/stockRepo'
import type { Medicine, MedicineValues, Purchase, StockMove } from '../../domain/stock'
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

/** Recent deliveries of every medicine (for expiry and suppliers); Pro only. */
export function useDeliveries(enabled: boolean) {
  const { clinic } = useClinic()
  return useLive<StockMove[]>(db && enabled ? `${clinic.id}/deliveries` : null, (set) => watchDeliveries(db!, clinic.id, 500, set))
}

/** Suppliers used before, most recent first, for the supplier field. */
export function suppliersOf(deliveries: StockMove[] | undefined): string[] {
  return [...new Set((deliveries ?? []).map((d) => d.supplier).filter((s): s is string => !!s))].slice(0, 30)
}

/** Stock changes, each working offline ("queued") as well as online. */
export function useStockActions() {
  const { clinic, actor } = useClinic()
  const online = useOnlineStatus()
  const today = () => sessionKeyFor(new Date(), clinic.sessionSplitHour).date

  return {
    setTracking: useCallback((on: boolean) => runWrite(setStockTracking(db!, clinic.id, on), online), [clinic.id, online]),
    add: useCallback(
      async (v: MedicineValues, purchase: Purchase = {}) => {
        const saved = addMedicine(db!, clinic.id, actor, v, today(), purchase)
        return { id: saved.id, result: await runWrite(saved.committed, online) }
      },
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [clinic.id, clinic.sessionSplitHour, actor, online],
    ),
    update: useCallback(
      (id: string, change: Partial<Pick<Medicine, 'name' | 'price' | 'lowAt' | 'active' | 'cost'>>) => runWrite(updateMedicine(db!, clinic.id, id, change), online),
      [clinic.id, online],
    ),
    addStock: useCallback(
      (m: Medicine, units: number, purchase: Purchase = {}) => runWrite(addStock(db!, clinic.id, actor, m, units, today(), purchase), online),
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
