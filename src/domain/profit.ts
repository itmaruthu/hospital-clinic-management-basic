/**
 * Profit report (Pro): where the money came from, where it went, and how the
 * period compares with the one before. Worked out from the same entries as
 * the day close, so the totals agree with it.
 */
import { MODE_LABEL, type Bill, type Paise, type Payment } from './billing'
import { addDays, CATEGORY_LABEL, EXPENSE_CATEGORIES, type Expense, type ExpenseCategory } from './expenses'
import { datesBetween, type Report } from './reports'
import type { Medicine } from './stock'

export interface EarnerLine {
  name: string
  kind: 'op' | 'pharmacy' | 'lab'
  qty: number
  amount: Paise
}

export interface Profit {
  income: { op: Paise; pharmacy: Paise; total: Paise }
  expenses: { category: ExpenseCategory; label: string; amount: Paise }[]
  expenseTotal: Paise
  profit: Paise
  /** Profit as a whole percentage of money in; null when nothing came in. */
  margin: number | null
  /** What the bills in the period were for, biggest first (billed value, after no discount split). */
  earners: EarnerLine[]
}

export function buildProfit(report: Report, bills: Bill[], expenses: Expense[]): Profit {
  const t = report.totals
  const byCat = new Map<ExpenseCategory, Paise>()
  for (const e of expenses) {
    if (e.status !== 'active' || e.date < report.from || e.date > report.to) continue
    byCat.set(e.category, (byCat.get(e.category) ?? 0) + e.amount)
  }
  const lines = EXPENSE_CATEGORIES.filter((c) => byCat.get(c)).map((c) => ({
    category: c,
    label: CATEGORY_LABEL[c],
    amount: byCat.get(c)!,
  }))
  lines.sort((a, b) => b.amount - a.amount)

  const earners = new Map<string, EarnerLine>()
  for (const b of bills) {
    if (b.status !== 'active' || b.date < report.from || b.date > report.to) continue
    for (const i of b.items) {
      const key = `${b.kind}|${i.name.toLowerCase()}`
      const line = earners.get(key) ?? { name: i.name, kind: b.kind, qty: 0, amount: 0 }
      line.qty += i.qty
      line.amount += i.amount
      earners.set(key, line)
    }
  }

  return {
    income: { op: t.op.total, pharmacy: t.pharmacy.total, total: t.collected.total },
    expenses: lines,
    expenseTotal: t.expenses.total,
    profit: t.net,
    margin: t.collected.total > 0 ? Math.round((t.net / t.collected.total) * 100) : null,
    earners: [...earners.values()].sort((a, b) => b.amount - a.amount),
  }
}

/**
 * The period to compare with. A period starting on the 1st (this month so far,
 * last month) compares with the same dates of the month before; any other
 * period with the same number of days just before it.
 */
export function previousPeriod(from: string, to: string): { from: string; to: string } {
  const n = datesBetween(from, to).length
  if (from.endsWith('-01') && n <= 31) {
    const [y, m] = from.split('-').map(Number)
    const start = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 10)
    const lastDay = new Date(Date.UTC(y, m - 1, 0)).toISOString().slice(0, 10)
    const end = addDays(start, n - 1)
    return { from: start, to: end < lastDay ? end : lastDay }
  }
  return { from: addDays(from, -n), to: addDays(from, -1) }
}

/** Money in minus money out for a period, from payments and expenses alone. */
export function periodNet(
  payments: Payment[],
  expenses: Expense[],
  from: string,
  to: string,
): { income: Paise; expenses: Paise; profit: Paise } {
  const inRange = (d: string) => d >= from && d <= to
  const income = payments.filter((p) => p.status === 'active' && inRange(p.date)).reduce((s, p) => s + p.amount, 0)
  const out = expenses.filter((e) => e.status === 'active' && inRange(e.date)).reduce((s, e) => s + e.amount, 0)
  return { income, expenses: out, profit: income - out }
}

/** "+12%" / "−8%" against the previous period; null when it had nothing to compare with. */
export function change(now: Paise, before: Paise): string | null {
  if (before <= 0) return null
  const pct = Math.round(((now - before) / before) * 100)
  return pct === 0 ? 'same' : `${pct > 0 ? '+' : '−'}${Math.abs(pct)}%`
}

// ---------- accountant exports ----------

const rupees = (p: Paise) => (p / 100).toFixed(2)

/** Profit and loss in rows, for the accountant. */
export function profitCsv(clinicName: string, p: Profit, from: string, to: string): string[][] {
  return [
    [clinicName, `Profit and loss ${from} to ${to}`],
    [],
    ['Money in', 'Amount (₹)'],
    ['OP (consultation) collected', rupees(p.income.op)],
    ['Pharmacy collected', rupees(p.income.pharmacy)],
    ['Total money in', rupees(p.income.total)],
    [],
    ['Money out', 'Amount (₹)'],
    ...p.expenses.map((e) => [e.label, rupees(e.amount)]),
    ['Total money out', rupees(p.expenseTotal)],
    [],
    ['Profit', rupees(p.profit)],
  ]
}

/** Every bill in the period, one row per bill, cancelled ones kept and marked. */
export function billsRegisterCsv(bills: Bill[], payments: Payment[], from: string, to: string): string[][] {
  const modes = new Map<string, Set<string>>()
  for (const pay of payments) {
    if (pay.status !== 'active') continue
    const set = modes.get(pay.billId) ?? new Set<string>()
    set.add(MODE_LABEL[pay.mode])
    modes.set(pay.billId, set)
  }
  const rows = bills
    .filter((b) => b.date >= from && b.date <= to)
    .sort((a, b) => a.date.localeCompare(b.date) || a.billNo.localeCompare(b.billNo))
    .map((b) => [
      b.date,
      b.billNo,
      b.kind === 'op' ? 'OP' : b.kind === 'lab' ? 'Lab' : 'Pharmacy',
      b.patientCode,
      b.patientName,
      b.items.map((i) => (i.qty > 1 ? `${i.name} × ${i.qty}` : i.name)).join('; '),
      rupees(b.subtotal),
      rupees(b.discount),
      rupees(b.total),
      rupees(b.paid),
      rupees(b.status === 'active' ? b.total - b.paid : 0),
      [...(modes.get(b.id) ?? [])].join(' + '),
      b.status === 'active' ? 'Active' : 'Cancelled',
      b.cancelReason ?? b.discountReason ?? '',
    ])
  return [
    [
      'Date',
      'Bill no.',
      'Type',
      'Patient no.',
      'Patient',
      'Items',
      'Subtotal (₹)',
      'Discount (₹)',
      'Total (₹)',
      'Paid (₹)',
      'Due (₹)',
      'Paid by',
      'Status',
      'Note',
    ],
    ...rows,
  ]
}

export interface MedicineProfit {
  medicineId: string
  name: string
  units: number
  sales: Paise
  cost: Paise
  profit: Paise
}

/**
 * Profit on stock medicines sold in the period, at each medicine's last price
 * paid. Medicines with no price paid recorded are counted in `unpricedSales`.
 */
export function medicineProfit(bills: Bill[], medicines: Pick<Medicine, 'id' | 'name' | 'cost'>[], from: string, to: string) {
  const byId = new Map(medicines.map((m) => [m.id, m]))
  const lines = new Map<string, MedicineProfit>()
  let unpricedSales = 0
  for (const b of bills) {
    if (b.status !== 'active' || b.kind !== 'pharmacy' || b.date < from || b.date > to) continue
    // A bill discount is shared across its lines by value.
    const share = b.subtotal > 0 ? b.total / b.subtotal : 1
    for (const i of b.items) {
      if (!i.medicineId) continue
      const m = byId.get(i.medicineId)
      const sales = Math.round(i.amount * share)
      if (!m || m.cost === undefined) {
        unpricedSales += sales
        continue
      }
      const line = lines.get(m.id) ?? { medicineId: m.id, name: m.name, units: 0, sales: 0, cost: 0, profit: 0 }
      line.units += i.qty
      line.sales += sales
      line.cost += i.qty * m.cost
      line.profit = line.sales - line.cost
      lines.set(m.id, line)
    }
  }
  const list = [...lines.values()].sort((a, b) => b.profit - a.profit)
  const sum = (k: 'sales' | 'cost' | 'profit') => list.reduce((s, l) => s + l[k], 0)
  return { lines: list, sales: sum('sales'), cost: sum('cost'), profit: sum('profit'), unpricedSales }
}
