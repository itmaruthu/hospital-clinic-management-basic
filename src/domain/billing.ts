import type { Timestamp } from 'firebase/firestore'
import type { OpSession } from '../lib/session'

/**
 * Money is stored as whole paise (₹1 = 100 paise) so totals never suffer
 * floating-point rounding. Convert only at the screen edge.
 */
export type Paise = number

export function toPaise(rupees: number): Paise {
  return Math.round(rupees * 100)
}

export function rupeesText(p: Paise): string {
  const r = p / 100
  return Number.isInteger(r) ? String(r) : r.toFixed(2)
}

/** Parses what staff type ("250", "250.5", "1,250") into paise, or null if invalid. */
export function parseRupees(input: string): Paise | null {
  const clean = input.replace(/[,\s₹]/g, '')
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(clean)) return null
  return toPaise(Number(clean))
}

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 0, maximumFractionDigits: 0 })
const inrPaise = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** ₹1,250 / ₹12.50 (paise shown only when there are some) */
export function formatPaise(p: Paise): string {
  return (p % 100 === 0 ? inr : inrPaise).format(p / 100)
}

export type PaymentMode = 'cash' | 'upi' | 'card' | 'other'
export const PAYMENT_MODES: PaymentMode[] = ['cash', 'upi', 'card', 'other']
export const MODE_LABEL: Record<PaymentMode, string> = { cash: 'Cash', upi: 'UPI', card: 'Card', other: 'Other' }

export type BillKind = 'op' | 'pharmacy' | 'lab'

export interface BillItem {
  serviceId: string | null
  /** A medicine from the clinic's stock list: selling it takes the units off stock. */
  medicineId?: string
  name: string
  qty: number
  /** Price of one unit, in paise. */
  price: Paise
  amount: Paise
}

export interface Bill {
  id: string
  billNo: string
  kind: BillKind
  visitId: string | null
  patientId: string
  patientName: string
  patientCode: string
  date: string
  session: OpSession
  items: BillItem[]
  subtotal: Paise
  discount: Paise
  /** Why the discount was given; required by the security rules when there is one. */
  discountReason?: string
  total: Paise
  /** An added doctor (Pro); missing means the clinic's main doctor. */
  doctorId?: string
  /** Sum of active payments; kept in step with them by the security rules. */
  paid: Paise
  /** Active and not fully paid: the dues list queries on this. */
  open: boolean
  lastPaymentId: string | null
  status: 'active' | 'cancelled'
  cancelReason?: string
  cancelledBy?: string
  cancelledAt?: Timestamp
  createdAt: Timestamp
  createdBy: string
  updatedAt: Timestamp
}

export interface Payment {
  id: string
  billId: string
  billNo: string
  billKind: BillKind
  patientId: string
  patientName: string
  amount: Paise
  mode: PaymentMode
  /** Day and session the money was received (for the cash book). */
  date: string
  session: OpSession
  status: 'active' | 'cancelled'
  cancelReason?: string
  cancelledBy?: string
  cancelledAt?: Timestamp
  createdAt: Timestamp
  createdBy: string
  /** The bill's doctor (Pro); missing means the clinic's main doctor. */
  doctorId?: string
}

export function due(bill: Pick<Bill, 'total' | 'paid' | 'status'>): Paise {
  return bill.status === 'cancelled' ? 0 : Math.max(0, bill.total - bill.paid)
}

export type BillState = 'paid' | 'partly_paid' | 'unpaid' | 'cancelled'

export function billState(bill: Pick<Bill, 'total' | 'paid' | 'status'>): BillState {
  if (bill.status === 'cancelled') return 'cancelled'
  if (bill.paid >= bill.total) return 'paid'
  return bill.paid > 0 ? 'partly_paid' : 'unpaid'
}

// ---------- bill drafts (what the billing screen edits) ----------

export interface DraftItem {
  key: string
  serviceId: string | null
  name: string
  qty: number
  /** Unit price as typed, in rupees text. Blank until entered; type 0 for a free item. */
  price: string
  /** Put the cursor in this line's amount box when it appears (a service added without a fee). */
  focusPrice?: boolean
  /** A medicine from the clinic's stock list. */
  medicineId?: string
}

export interface BillTotals {
  items: BillItem[]
  subtotal: Paise
  discount: Paise
  /** Set only when there is a discount. */
  discountReason?: string
  total: Paise
}

export interface DraftErrors {
  items?: string
  discount?: string
  discountReason?: string
  lines: Record<string, string>
}

/**
 * Validates the draft and works out the totals. Totals are null when the lines or discount are invalid.
 * A missing discount reason is reported in `errors.discountReason` but still gives totals, so the
 * screen can show the amount while the reason is typed; don't save while it is set.
 */
export function computeBill(
  draft: DraftItem[],
  discountText: string,
  discountReasonText = '',
): { totals: BillTotals | null; errors: DraftErrors } {
  const errors: DraftErrors = { lines: {} }
  const items: BillItem[] = []
  for (const d of draft) {
    const price = parseRupees(d.price)
    if (!d.name.trim()) errors.lines[d.key] = 'Enter what this charge is for'
    else if (!d.price.trim()) errors.lines[d.key] = 'Enter the amount'
    else if (price === null) errors.lines[d.key] = 'Enter a valid price'
    else if (!Number.isInteger(d.qty) || d.qty < 1 || d.qty > (d.medicineId ? 9999 : 99))
      errors.lines[d.key] = d.medicineId ? 'Enter how many units (1–9999)' : 'Quantity must be 1–99'
    else
      items.push({
        serviceId: d.serviceId,
        ...(d.medicineId ? { medicineId: d.medicineId } : {}),
        name: d.name.trim(),
        qty: d.qty,
        price,
        amount: price * d.qty,
      })
  }
  if (draft.length === 0) errors.items = 'Add at least one item'
  if (draft.length > 30) errors.items = 'A bill can have at most 30 lines'

  const subtotal = items.reduce((s, i) => s + i.amount, 0)
  const discount = discountText.trim() ? parseRupees(discountText) : 0
  if (discount === null) errors.discount = 'Enter a valid discount'
  else if (discount > subtotal) errors.discount = 'Discount cannot be more than the bill'
  const discountReason = discountReasonText.trim()
  if (discount && !discountReason) errors.discountReason = 'Enter why the discount is given'
  else if (discountReason.length > 120) errors.discountReason = 'Keep the reason under 120 letters'

  const ok = !errors.items && !errors.discount && Object.keys(errors.lines).length === 0 && discount !== null
  const totals: BillTotals = { items, subtotal, discount: discount ?? 0, total: subtotal - (discount ?? 0) }
  if (discount) totals.discountReason = discountReason
  return { totals: ok ? totals : null, errors }
}

/** Amount being received now: must be between ₹0 and what is still due. */
export function validateReceive(text: string, maxDue: Paise): { amount: Paise | null; error?: string } {
  if (!text.trim()) return { amount: 0 }
  const amount = parseRupees(text)
  if (amount === null) return { amount: null, error: 'Enter the amount received' }
  if (amount > maxDue) return { amount: null, error: `Cannot be more than ${formatPaise(maxDue)}` }
  return { amount }
}

const BILL_PREFIX: Record<BillKind, string> = { op: 'B', pharmacy: 'PH', lab: 'LB' }

/** OP bills B-0001…, pharmacy sales PH-0001… (separate running numbers). */
export function formatBillNo(n: number, kind: BillKind = 'op'): string {
  return `${BILL_PREFIX[kind]}-${String(n).padStart(4, '0')}`
}

export function billCounterId(kind: BillKind): string {
  return kind === 'op' ? 'bills' : kind === 'pharmacy' ? 'pharmacyBills' : 'labBills'
}

/** The `open` flag a bill must carry for these amounts. */
export function isOpen(bill: Pick<Bill, 'total' | 'paid' | 'status'>): boolean {
  return bill.status === 'active' && bill.paid < bill.total
}

/** A walk-in pharmacy customer: no patient record, so no credit. */
export const WALK_IN = 'Walk-in'

export interface PatientDues {
  patientId: string
  patientName: string
  patientCode: string
  due: Paise
  bills: Bill[]
  /** Date (YYYY-MM-DD) of the oldest bill still owing. */
  since: string
}

/** Groups open bills by patient, biggest amount first. */
export function groupDues(bills: Bill[]): { patients: PatientDues[]; total: Paise } {
  const byPatient = new Map<string, PatientDues>()
  let total = 0
  for (const b of bills) {
    const owed = due(b)
    if (owed <= 0) continue
    total += owed
    const key = b.patientId || `walk-in:${b.id}`
    const entry = byPatient.get(key) ?? {
      patientId: b.patientId,
      patientName: b.patientName,
      patientCode: b.patientCode,
      due: 0,
      bills: [],
      since: b.date,
    }
    entry.due += owed
    entry.bills.push(b)
    if (b.date < entry.since) entry.since = b.date
    byPatient.set(key, entry)
  }
  const patients = [...byPatient.values()]
  for (const p of patients) p.bills.sort((a, b) => a.date.localeCompare(b.date) || a.billNo.localeCompare(b.billNo))
  patients.sort((a, b) => b.due - a.due || a.since.localeCompare(b.since))
  return { patients, total }
}

/** Whole days between two YYYY-MM-DD dates. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000)
}

/** Collected money split by mode, from active payments (optionally of one kind). */
export function collectionByMode(payments: Payment[], kind?: BillKind): Record<PaymentMode, Paise> & { total: Paise } {
  const out = { cash: 0, upi: 0, card: 0, other: 0, total: 0 }
  for (const p of payments) {
    if (p.status !== 'active' || (kind && p.billKind !== kind)) continue
    out[p.mode] += p.amount
    out.total += p.amount
  }
  return out
}

/** "Cash ₹400 · UPI ₹400": the modes that have money, in a fixed order. Empty when nothing was collected. */
export function modeBreakdown(m: Record<PaymentMode, Paise>): string {
  return PAYMENT_MODES.filter((k) => m[k] > 0)
    .map((k) => `${MODE_LABEL[k]} ${formatPaise(m[k])}`)
    .join(' · ')
}
