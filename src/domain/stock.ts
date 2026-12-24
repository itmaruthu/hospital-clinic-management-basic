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
  /** Purchase price of one unit at the last delivery, in paise (Pro). */
  cost?: Paise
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
  /** Purchase details of a delivery (opening stock or stock added; Pro). */
  batch?: string
  /** Expiry month, YYYY-MM. */
  expiry?: string
  supplier?: string
  /** Purchase price of one unit, in paise. */
  cost?: Paise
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
export function validateMedicine(
  f: MedicineForm,
  existing: string[],
  withStock: boolean,
): { values: MedicineValues | null; errors: MedicineErrors } {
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
export function shortfalls(
  items: { medicineId?: string | null; qty: number }[],
  medicines: Pick<Medicine, 'id' | 'stock'>[],
): Map<string, number> {
  const out = new Map<string, number>()
  for (const [id, units] of unitsByMedicine(items)) {
    const m = medicines.find((x) => x.id === id)
    if (m && units > m.stock) out.set(id, Math.max(0, m.stock))
  }
  return out
}

// ---------- purchase details and expiry (Plus) ----------

export interface Purchase {
  batch?: string
  expiry?: string
  supplier?: string
  cost?: Paise
}

export interface PurchaseForm {
  batch: string
  expiry: string
  supplier: string
  cost: string
}

export const EMPTY_PURCHASE: PurchaseForm = { batch: '', expiry: '', supplier: '', cost: '' }

/** Checks the optional purchase details; `today` (YYYY-MM-DD) catches an expiry typed long ago by mistake. */
export function validatePurchase(
  f: PurchaseForm,
  today: string,
): { value: Purchase | null; errors: Partial<Record<keyof PurchaseForm, string>> } {
  const errors: Partial<Record<keyof PurchaseForm, string>> = {}
  const value: Purchase = {}
  const batch = f.batch.trim()
  if (batch.length > 30) errors.batch = 'Keep the batch number under 30 letters'
  else if (batch) value.batch = batch
  if (f.expiry) {
    const range = expiryRange(today)
    if (!isRealDate(f.expiry)) errors.expiry = 'Choose the expiry date'
    else if (f.expiry < range.min || f.expiry > range.max) errors.expiry = 'Check the expiry year'
    else value.expiry = f.expiry
  }
  const supplier = f.supplier.trim().replace(/\s+/g, ' ')
  if (supplier.length > 80) errors.supplier = 'Keep the name under 80 letters'
  else if (supplier) value.supplier = supplier
  if (f.cost.trim()) {
    const cost = parseRupees(f.cost)
    if (cost === null) errors.cost = 'Enter a valid price'
    else value.cost = cost
  }
  return { value: Object.keys(errors).length ? null : value, errors }
}

/** A real calendar date written YYYY-MM-DD (no 31 June). */
export function isRealDate(s: string): boolean {
  if (!/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(s)) return false
  const [y, m, d] = s.split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1, d))
  return t.getUTCMonth() === m - 1 && t.getUTCDate() === d
}

/** Dates the expiry picker allows: a year back (old stock being entered) to ten years ahead. */
export function expiryRange(today: string): { min: string; max: string } {
  return { min: addMonths(today.slice(0, 7), -12) + '-01', max: addMonths(today.slice(0, 7), 121) + '-01' }
}

/** The day a batch expires. Older records kept only the month: those last to the month's end. */
export function expiryDay(expiry: string): string {
  if (expiry.length !== 7) return expiry
  const [y, m] = expiry.split('-').map(Number)
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10)
}

/** "15 Jun 2027", or "Jun 2027" for an old month-only record. */
export function expiryLabel(expiry: string): string {
  if (expiry.length === 7) return monthLabel(expiry)
  const [y, m, d] = expiry.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}

/** YYYY-MM-DD plus n days. */
export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}

/** YYYY-MM plus n months. */
export function addMonths(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number)
  const d = new Date(Date.UTC(y, m - 1 + n, 1))
  return d.toISOString().slice(0, 7)
}

/** "Mar 2027" */
export function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })
}

export interface BatchLeft {
  move: StockMove
  /** Units of this delivery likely still on the shelf (oldest are sold first). */
  left: number
}

/**
 * Deliveries with an expiry, and how much of each is likely still on the shelf:
 * the medicine's count is filled from the newest delivery backwards, as the
 * oldest units are sold first. `deliveries` are one medicine's open/add moves.
 */
export function batchesLeft(stock: number, deliveries: StockMove[]): BatchLeft[] {
  const newestFirst = [...deliveries]
    .filter((m) => m.change > 0)
    .sort((a, b) => (b.at?.toMillis() ?? Infinity) - (a.at?.toMillis() ?? Infinity))
  let remaining = Math.max(0, stock)
  const out: BatchLeft[] = []
  for (const move of newestFirst) {
    const left = Math.min(move.change, remaining)
    remaining -= left
    if (move.expiry && left > 0) out.push({ move, left })
  }
  return out.sort((a, b) => expiryDay(a.move.expiry!).localeCompare(expiryDay(b.move.expiry!)))
}

export interface ExpiryAlert {
  medicine: Medicine
  batch: BatchLeft
  /** Expired already (the expiry day has passed). */
  expired: boolean
}

/** Stock on the shelf that has expired or expires within about `months` months (60 days for 2). */
export function expiryAlerts(medicines: Medicine[], deliveries: StockMove[], today: string, months = 2): ExpiryAlert[] {
  const until = addDays(today, months * 30)
  const byMed = new Map<string, StockMove[]>()
  for (const d of deliveries) byMed.set(d.medicineId, [...(byMed.get(d.medicineId) ?? []), d])
  const out: ExpiryAlert[] = []
  for (const m of medicines) {
    if (!m.active || m.stock <= 0) continue
    for (const b of batchesLeft(m.stock, byMed.get(m.id) ?? [])) {
      const day = expiryDay(b.move.expiry!)
      if (day <= until) out.push({ medicine: m, batch: b, expired: day < today })
    }
  }
  return out.sort(
    (a, b) =>
      expiryDay(a.batch.move.expiry!).localeCompare(expiryDay(b.batch.move.expiry!)) || a.medicine.name.localeCompare(b.medicine.name),
  )
}

/** Margin on one unit at the last purchase price, or null if the price paid is not known. */
export function unitMargin(m: Pick<Medicine, 'price' | 'cost'>): { amount: Paise; percent: number } | null {
  if (m.cost === undefined || m.price <= 0) return null
  return { amount: m.price - m.cost, percent: Math.round(((m.price - m.cost) / m.price) * 100) }
}
