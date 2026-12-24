/**
 * Optional medicine stock for the clinic's pharmacy. Each medicine keeps a running
 * count; every change to it (stock added, sold, returned, corrected) is a stock move,
 * saved in the same batch, so the count can always be explained.
 */
import type { Timestamp } from 'firebase/firestore'
import { parseRupees, type Paise } from './billing'

export interface Medicine {
  id: string
  name: string
  /** Selling price of one unit (tablet, strip, bottle…), in paise. */
  price: Paise
  /** Units in stock now. Can go below 0 if sales were made before stock was entered. */
  stock: number
  /** Show "running low" at or below this many units. 0 = only when out. */
  lowAt: number
  active: boolean
  lastMoveId: string
  createdAt?: Timestamp
  updatedAt?: Timestamp
}

export type MoveKind = 'open' | 'add' | 'sale' | 'return' | 'correct'

export interface StockMove {
  id: string
  medicineId: string
  medicineName: string
  /** Units added (+) or taken off (−). */
  change: number
  kind: MoveKind
  billId?: string
  billNo?: string
  reason?: string
  date: string
  by: string
  byName: string
  at?: Timestamp
}

export const MOVE_LABEL: Record<MoveKind, string> = {
  open: 'Opening stock',
  add: 'Stock added',
  sale: 'Sold',
  return: 'Sale cancelled, back in stock',
  correct: 'Count corrected',
}

export const MAX_UNITS = 100000
/** Different stock medicines on one sale: each is checked by the security rules, which allow only so many reads per save. */
export const MAX_MEDICINES_PER_SALE = 8

export type StockLevel = 'ok' | 'low' | 'out'

export function stockLevel(m: Pick<Medicine, 'stock' | 'lowAt'>): StockLevel {
  if (m.stock <= 0) return 'out'
  return m.stock <= m.lowAt ? 'low' : 'ok'
}

/** Whole units typed by the user: 0 or more, or null if not a valid count. */
export function parseUnits(text: string): number | null {
  const t = text.trim()
  if (!/^\d{1,6}$/.test(t)) return null
  const n = Number(t)
  return n <= MAX_UNITS ? n : null
}

export interface MedicineForm {
  name: string
  price: string
  stock: string
  lowAt: string
}

export type MedicineErrors = Partial<Record<keyof MedicineForm, string>>

export interface MedicineValues {
  name: string
  price: Paise
  stock: number
  lowAt: number
}

/** Checks the add/edit medicine form; `existing` are other medicines' names, to avoid duplicates. */
export function validateMedicine(f: MedicineForm, existing: string[], withStock: boolean): { values: MedicineValues | null; errors: MedicineErrors } {
  const errors: MedicineErrors = {}
  const name = f.name.trim().replace(/\s+/g, ' ')
  if (!name) errors.name = 'Enter the medicine name'
  else if (name.length > 80) errors.name = 'Keep the name under 80 letters'
  else if (existing.some((n) => n.trim().toLowerCase() === name.toLowerCase())) errors.name = 'This medicine is already in the list'
  const price = parseRupees(f.price)
  if (!f.price.trim()) errors.price = 'Enter the selling price'
  else if (price === null) errors.price = 'Enter a valid price'
  const stock = withStock ? (f.stock.trim() ? parseUnits(f.stock) : 0) : 0
  if (stock === null) errors.stock = 'Enter a whole number of units'
  const lowAt = f.lowAt.trim() ? parseUnits(f.lowAt) : 0
  if (lowAt === null) errors.lowAt = 'Enter a whole number of units'
  const ok = Object.keys(errors).length === 0
  return { values: ok ? { name, price: price!, stock: stock!, lowAt: lowAt! } : null, errors }
}

/** Units of each medicine on a bill's lines (the same medicine can be on two lines). */
export function unitsByMedicine(items: { medicineId?: string | null; qty: number }[]): Map<string, number> {
  const units = new Map<string, number>()
  for (const i of items) if (i.medicineId) units.set(i.medicineId, (units.get(i.medicineId) ?? 0) + i.qty)
  return units
}

/** Lines asking for more than is in stock: medicineId → units in stock. */
export function shortfalls(items: { medicineId?: string | null; qty: number }[], medicines: Pick<Medicine, 'id' | 'stock'>[]): Map<string, number> {
  const out = new Map<string, number>()
  for (const [id, units] of unitsByMedicine(items)) {
    const m = medicines.find((x) => x.id === id)
    if (m && units > m.stock) out.set(id, Math.max(0, m.stock))
  }
  return out
}
