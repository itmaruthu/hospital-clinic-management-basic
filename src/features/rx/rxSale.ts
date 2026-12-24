import { rupeesText, type DraftItem } from '../../domain/billing'
import type { RxItem } from '../../domain/rx'
import type { Medicine } from '../../domain/stock'
import { newLineKey } from '../billing/draft'

/** Sale lines for a prescription: stock medicines at their price; others with the amount to type. */
export function rxSaleItems(items: RxItem[], medicines: Medicine[]): DraftItem[] {
  return items.map((i) => {
    const m = i.medicineId ? medicines.find((x) => x.id === i.medicineId && x.active) : undefined
    const qty = Math.max(1, i.qty || 1)
    return m
      ? { key: newLineKey(), serviceId: null, medicineId: m.id, name: m.name, qty: Math.min(qty, 9999), price: rupeesText(m.price) }
      : { key: newLineKey(), serviceId: null, name: i.name, qty: Math.min(qty, 99), price: '', focusPrice: false }
  })
}
