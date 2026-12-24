import type { Timestamp } from 'firebase/firestore'
import { parseRupees, type Paise, type PaymentMode } from './billing'

export type ExpenseCategory =
  | 'medicines'
  | 'supplies'
  | 'salary'
  | 'rent'
  | 'utilities'
  | 'phone'
  | 'lab'
  | 'maintenance'
  | 'equipment'
  | 'cleaning'
  | 'tea'
  | 'transport'
  | 'printing'
  | 'marketing'
  | 'fees'
  | 'bank'
  | 'other'

/** In the order shown in the dropdown: most frequent first, Other last. */
export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'medicines',
  'supplies',
  'salary',
  'rent',
  'utilities',
  'phone',
  'lab',
  'maintenance',
  'equipment',
  'cleaning',
  'tea',
  'transport',
  'printing',
  'marketing',
  'fees',
  'bank',
  'other',
]

export const CATEGORY_LABEL: Record<ExpenseCategory, string> = {
  medicines: 'Medicine purchase',
  supplies: 'Supplies (gloves, syringes, cotton)',
  salary: 'Salary',
  rent: 'Rent',
  utilities: 'Electricity / water',
  phone: 'Phone / internet',
  lab: 'Lab / outside tests',
  maintenance: 'Repairs & maintenance',
  equipment: 'Equipment purchase',
  cleaning: 'Cleaning / housekeeping',
  tea: 'Tea / snacks',
  transport: 'Travel / courier',
  printing: 'Printing / stationery',
  marketing: 'Advertising / signboard',
  fees: 'Licence / council / professional fees',
  bank: 'Bank / UPI charges',
  other: 'Other',
}

export interface Expense {
  id: string
  date: string
  category: ExpenseCategory
  amount: Paise
  mode: PaymentMode
  /** Who was paid (supplier, landlord, staff name). Optional. */
  paidTo: string
  note: string
  status: 'active' | 'cancelled'
  cancelReason?: string
  cancelledBy?: string
  cancelledAt?: Timestamp
  createdAt: Timestamp
  createdBy: string
  createdByName: string
}

export interface ExpenseDraft {
  date: string
  category: ExpenseCategory | null
  amount: string
  mode: PaymentMode
  paidTo: string
  note: string
}

export type ExpenseInput = Pick<Expense, 'date' | 'category' | 'amount' | 'mode' | 'paidTo' | 'note'>

export function validateExpense(
  d: ExpenseDraft,
  today: string,
): { value: ExpenseInput | null; errors: Partial<Record<keyof ExpenseDraft, string>> } {
  const errors: Partial<Record<keyof ExpenseDraft, string>> = {}
  if (!d.category) errors.category = 'Choose what the money was spent on'
  const amount = parseRupees(d.amount)
  if (!d.amount.trim()) errors.amount = 'Enter the amount'
  else if (amount === null) errors.amount = 'Enter a valid amount'
  else if (amount === 0) errors.amount = 'Amount must be more than ₹0'
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date)) errors.date = 'Choose the date'
  else if (d.date > today) errors.date = 'Date cannot be in the future'
  if (d.category === 'other' && !d.note.trim()) errors.note = 'Write what the other expense was for'
  if (d.paidTo.trim().length > 80) errors.paidTo = 'Keep it under 80 characters'
  if (d.note.trim().length > 200) errors.note = 'Keep the note under 200 characters'
  const ok = Object.keys(errors).length === 0
  return {
    value: ok ? { date: d.date, category: d.category!, amount: amount!, mode: d.mode, paidTo: d.paidTo.trim(), note: d.note.trim() } : null,
    errors,
  }
}

/** Active expenses totalled overall, by payment mode and by category. */
export function expenseTotals(list: Expense[]) {
  const byMode: Record<PaymentMode, Paise> = { cash: 0, upi: 0, card: 0, other: 0 }
  const byCategory: Partial<Record<ExpenseCategory, Paise>> = {}
  let total = 0
  for (const e of list) {
    if (e.status !== 'active') continue
    total += e.amount
    byMode[e.mode] += e.amount
    byCategory[e.category] = (byCategory[e.category] ?? 0) + e.amount
  }
  return { total, byMode, byCategory }
}

/** YYYY-MM-DD moved by whole days (local calendar). */
export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number)
  const t = new Date(y, m - 1, d + days)
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`
}

export function monthStart(date: string): string {
  return `${date.slice(0, 7)}-01`
}
