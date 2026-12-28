/**
 * Day close and period reports, worked out from the raw entries so the
 * numbers always agree with the screens they came from.
 */
import type { OpSession } from '../lib/session'
import {
  due,
  formatPaise,
  MODE_LABEL,
  modeBreakdown,
  PAYMENT_MODES,
  type Bill,
  type BillKind,
  type Paise,
  type Payment,
  type PaymentMode,
} from './billing'
import { addDays, CATEGORY_LABEL, type Expense } from './expenses'
import { billedVisitIds, isUnbilled, type Visit } from './visits'

export type ByMode = Record<PaymentMode, Paise> & { total: Paise }

const zero = (): ByMode => ({ cash: 0, upi: 0, card: 0, other: 0, total: 0 })
const add = (m: ByMode, mode: PaymentMode, amount: Paise) => {
  m[mode] += amount
  m.total += amount
}

export interface Totals {
  patients: number
  patientsBySession: Record<OpSession, number>
  opBilled: Paise
  pharmacyBilled: Paise
  labBilled: Paise
  op: ByMode
  pharmacy: ByMode
  lab: ByMode
  collected: ByMode
  /** Part of `collected` that paid off bills made on an earlier day. */
  duesCollected: Paise
  expenses: ByMode
  net: Paise
  cashInHand: Paise
  /** Still owing today on the bills made in this period. */
  stillDue: Paise
  /** Discounts on active bills made in this period. */
  discounts: Paise
  /** Patients seen with no bill and not marked "no charge". */
  notBilled: number
}

export interface DayRow extends Totals {
  date: string
}

/** One discounted bill, so the owner sees who gave what and why. */
export interface DiscountLine {
  billNo: string
  date: string
  patientName: string
  amount: Paise
  reason: string
}

/** A visit seen without a bill, or marked free, for the owner to check. */
export interface VisitLine {
  visitId: string
  date: string
  token: number
  session: OpSession
  patientName: string
  patientCode: string
  /** Why it was free, and who said so (no-charge lines only). */
  reason?: string
  byName?: string
}

export interface Report {
  from: string
  to: string
  totals: Totals
  /** Discounted bills in the period, newest first. */
  discountLines: DiscountLine[]
  /** Seen with no bill and not marked free, oldest first. */
  notBilledLines: VisitLine[]
  /** Marked "no charge", oldest first. */
  noChargeLines: VisitLine[]
  /** One row per day, oldest first (days with no activity included). */
  days: DayRow[]
}

function emptyTotals(): Totals {
  return {
    patients: 0,
    patientsBySession: { morning: 0, evening: 0 },
    opBilled: 0,
    pharmacyBilled: 0,
    labBilled: 0,
    op: zero(),
    pharmacy: zero(),
    lab: zero(),
    collected: zero(),
    duesCollected: 0,
    expenses: zero(),
    net: 0,
    cashInHand: 0,
    stillDue: 0,
    discounts: 0,
    notBilled: 0,
  }
}

function finish(t: Totals) {
  t.net = t.collected.total - t.expenses.total
  t.cashInHand = t.collected.cash - t.expenses.cash
}

export function datesBetween(from: string, to: string): string[] {
  const out: string[] = []
  for (let d = from; d <= to && out.length < 400; d = addDays(d, 1)) out.push(d)
  return out
}

export interface ReportInput {
  from: string
  to: string
  visits: Visit[]
  bills: Bill[]
  payments: Payment[]
  expenses: Expense[]
}

export function buildReport({ from, to, visits, bills, payments, expenses }: ReportInput): Report {
  const days = new Map(datesBetween(from, to).map((d) => [d, emptyTotals()]))
  const totals = emptyTotals()
  const inRange = (d: string) => d >= from && d <= to
  const both = (date: string, fn: (t: Totals) => void) => {
    const day = days.get(date)
    if (day) fn(day)
    fn(totals)
  }

  const billed = billedVisitIds(bills)
  const notBilledLines: VisitLine[] = []
  const noChargeLines: VisitLine[] = []
  const line = (v: Visit): VisitLine => ({
    visitId: v.id,
    date: v.date,
    token: v.token,
    session: v.session,
    patientName: v.patientName,
    patientCode: v.patientCode,
  })
  for (const v of visits) {
    if (v.status === 'cancelled' || !inRange(v.date)) continue
    const missed = isUnbilled(v, billed)
    both(v.date, (t) => {
      t.patients++
      t.patientsBySession[v.session]++
      if (missed) t.notBilled++
    })
    if (missed) notBilledLines.push(line(v))
    else if (v.noCharge && !billed.has(v.id)) noChargeLines.push({ ...line(v), reason: v.noCharge, byName: v.noChargeByName })
  }
  const byWhen = (a: VisitLine, b: VisitLine) =>
    a.date.localeCompare(b.date) || (a.session === b.session ? 0 : a.session === 'morning' ? -1 : 1) || a.token - b.token
  notBilledLines.sort(byWhen)
  noChargeLines.sort(byWhen)

  const billDate = new Map<string, string>()
  const discountLines: DiscountLine[] = []
  for (const b of bills) {
    billDate.set(b.id, b.date)
    if (b.status !== 'active' || !inRange(b.date)) continue
    both(b.date, (t) => {
      if (b.kind === 'op') t.opBilled += b.total
      else if (b.kind === 'lab') t.labBilled += b.total
      else t.pharmacyBilled += b.total
      t.stillDue += due(b)
      t.discounts += b.discount
    })
    if (b.discount > 0) {
      discountLines.push({ billNo: b.billNo, date: b.date, patientName: b.patientName, amount: b.discount, reason: b.discountReason ?? '' })
    }
  }
  discountLines.sort((a, b) => b.date.localeCompare(a.date) || b.billNo.localeCompare(a.billNo))

  for (const p of payments) {
    if (p.status !== 'active' || !inRange(p.date)) continue
    // A bill not loaded here was made before the period, so it is an old due.
    const madeOn = billDate.get(p.billId)
    const oldDue = madeOn === undefined || madeOn < p.date
    both(p.date, (t) => {
      add(p.billKind === 'op' ? t.op : p.billKind === 'lab' ? t.lab : t.pharmacy, p.mode, p.amount)
      add(t.collected, p.mode, p.amount)
      if (oldDue) t.duesCollected += p.amount
    })
  }

  for (const e of expenses) {
    if (e.status !== 'active' || !inRange(e.date)) continue
    both(e.date, (t) => add(t.expenses, e.mode, e.amount))
  }

  finish(totals)
  const rows: DayRow[] = []
  for (const [date, t] of days) {
    finish(t)
    rows.push({ date, ...t })
  }
  return { from, to, totals, discountLines, notBilledLines, noChargeLines, days: rows }
}

// ---------- text for WhatsApp ----------

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "Mon, 21 Dec 2026", the same on every phone. */
export function longDate(date: string) {
  const [y, m, d] = date.split('-').map(Number)
  return `${DAYS[new Date(y, m - 1, d).getDay()]}, ${d} ${MONTHS[m - 1]} ${y}`
}

/** "Mon, 21 Dec 2026", "1 – 21 Dec 2026", "25 Nov – 21 Dec 2026", "28 Dec 2026 – 3 Jan 2027". */
export function periodLabel(from: string, to: string) {
  if (from === to) return longDate(from)
  const [y1, m1, d1] = from.split('-').map(Number)
  const [y2, m2, d2] = to.split('-').map(Number)
  const end = `${d2} ${MONTHS[m2 - 1]} ${y2}`
  if (y1 !== y2) return `${d1} ${MONTHS[m1 - 1]} ${y1} – ${end}`
  if (m1 !== m2) return `${d1} ${MONTHS[m1 - 1]} – ${end}`
  return `${d1} – ${end}`
}

function modes(m: ByMode) {
  const used = PAYMENT_MODES.filter((k) => m[k] > 0)
  if (used.length === 0) return ''
  if (used.length === 1) return ` (${MODE_LABEL[used[0]]})`
  return ` (${modeBreakdown(m)})`
}

/** Plain-text summary for WhatsApp (*bold* is WhatsApp's own markup). */
export function shareText(clinicName: string, r: Report, includeExpenses: boolean): string {
  const t = r.totals
  const lines = [
    `*${clinicName}*`,
    `${r.from === r.to ? 'Day close' : 'Summary'}: ${periodLabel(r.from, r.to)}`,
    '',
    `Patients: ${t.patients}${r.from === r.to ? ` (Morning ${t.patientsBySession.morning} · Evening ${t.patientsBySession.evening})` : ''}`,
    `OP collected: ${formatPaise(t.op.total)}${modes(t.op)}`,
    `Pharmacy collected: ${formatPaise(t.pharmacy.total)}${modes(t.pharmacy)}`,
  ]
  if (t.lab.total > 0 || t.labBilled > 0) lines.push(`Lab collected: ${formatPaise(t.lab.total)}${modes(t.lab)}`)
  if (t.duesCollected > 0) lines.push(`(includes old dues ${formatPaise(t.duesCollected)})`)
  lines.push(`*Total collected: ${formatPaise(t.collected.total)}*`)
  if (includeExpenses) {
    lines.push(
      `Expenses: ${formatPaise(t.expenses.total)}${modes(t.expenses)}`,
      `*Net: ${formatPaise(t.net)}*`,
      `Cash in hand: ${formatPaise(t.cashInHand)}`,
    )
  }
  if (t.discounts > 0) lines.push(`Discounts given: ${formatPaise(t.discounts)}`)
  if (t.stillDue > 0) lines.push(`Still due on these bills: ${formatPaise(t.stillDue)}`)
  if (t.notBilled > 0) lines.push(`Seen without a bill: ${t.notBilled}`)
  if (r.noChargeLines.length > 0) lines.push(`No charge: ${r.noChargeLines.length}`)
  return lines.join('\n')
}

// ---------- spreadsheet rows ----------

const rupees = (p: Paise) => (p / 100).toFixed(2)

export function dayRowsCsv(r: Report): string[][] {
  const header = [
    'Date',
    'Patients',
    'OP cash',
    'OP UPI',
    'OP card/other',
    'OP total',
    'Pharmacy cash',
    'Pharmacy UPI',
    'Pharmacy card/other',
    'Pharmacy total',
    'Lab total',
    'Total collected',
    'Of which old dues',
    'Expenses',
    'Net',
    'Cash in hand',
    'Still due on bills',
  ]
  const row = (label: string, t: Totals) => [
    label,
    String(t.patients),
    rupees(t.op.cash),
    rupees(t.op.upi),
    rupees(t.op.card + t.op.other),
    rupees(t.op.total),
    rupees(t.pharmacy.cash),
    rupees(t.pharmacy.upi),
    rupees(t.pharmacy.card + t.pharmacy.other),
    rupees(t.pharmacy.total),
    rupees(t.lab.total),
    rupees(t.collected.total),
    rupees(t.duesCollected),
    rupees(t.expenses.total),
    rupees(t.net),
    rupees(t.cashInHand),
    rupees(t.stillDue),
  ]
  return [header, ...r.days.map((d) => row(d.date, d)), row('Total', r.totals)]
}

const KIND: Record<BillKind, string> = { op: 'OP payment', pharmacy: 'Pharmacy payment', lab: 'Lab payment' }

/** Every money entry, money in as positive and expenses as negative; cancelled ones kept for the audit. */
export function entryRowsCsv(payments: Payment[], expenses: Expense[], from: string, to: string): string[][] {
  const rows: { date: string; ms: number; cells: string[] }[] = []
  const time = (ms: number | undefined) => (ms ? new Date(ms).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '')
  for (const p of payments) {
    if (p.date < from || p.date > to) continue
    const ms = p.createdAt?.toMillis()
    rows.push({
      date: p.date,
      ms: ms ?? 0,
      cells: [
        p.date,
        time(ms),
        p.session,
        KIND[p.billKind],
        p.billNo,
        p.patientName,
        MODE_LABEL[p.mode],
        rupees(p.amount),
        p.status,
        p.cancelReason ?? '',
      ],
    })
  }
  for (const e of expenses) {
    if (e.date < from || e.date > to) continue
    const ms = e.createdAt?.toMillis()
    const what = [e.paidTo, e.note].filter(Boolean).join(' · ')
    rows.push({
      date: e.date,
      ms: ms ?? 0,
      cells: [
        e.date,
        time(ms),
        '',
        `Expense: ${CATEGORY_LABEL[e.category]}`,
        '',
        what,
        MODE_LABEL[e.mode],
        rupees(-e.amount),
        e.status,
        e.cancelReason ?? '',
      ],
    })
  }
  rows.sort((a, b) => a.date.localeCompare(b.date) || a.ms - b.ms)
  return [
    ['Date', 'Time', 'Session', 'Type', 'Bill no.', 'Patient / paid to', 'Mode', 'Amount (₹)', 'Status', 'Cancel reason'],
    ...rows.map((r) => r.cells),
  ]
}

/** CSV text that Excel opens correctly (UTF-8 BOM for ₹ and Indian names). */
export function toCsv(rows: string[][]): string {
  const cell = (raw: string) => {
    // Text that Excel would run as a formula (a name typed as "=..."), made plain text.
    const v = /^[=+\-@\t\r]/.test(raw) && !/^-?\d+(\.\d+)?$/.test(raw) ? `'${raw}` : raw
    return /[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v
  }
  return '\uFEFF' + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n'
}

// ---------- period presets ----------

export type Preset = 'today' | 'yesterday' | 'week' | 'month' | 'lastMonth'

export const PRESET_LABEL: Record<Preset, string> = {
  today: 'Today',
  yesterday: 'Yesterday',
  week: 'This week',
  month: 'This month',
  lastMonth: 'Last month',
}

export const MAX_DAYS = 92

export function presetRange(p: Preset, today: string): { from: string; to: string } {
  switch (p) {
    case 'today':
      return { from: today, to: today }
    case 'yesterday': {
      const y = addDays(today, -1)
      return { from: y, to: y }
    }
    case 'week': {
      const [y, m, d] = today.split('-').map(Number)
      const dow = (new Date(y, m - 1, d).getDay() + 6) % 7 // Monday = 0
      return { from: addDays(today, -dow), to: today }
    }
    case 'month':
      return { from: `${today.slice(0, 7)}-01`, to: today }
    case 'lastMonth': {
      const last = addDays(`${today.slice(0, 7)}-01`, -1)
      return { from: `${last.slice(0, 7)}-01`, to: last }
    }
  }
}
