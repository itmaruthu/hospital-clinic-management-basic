/**
 * Prescriptions (Pro). One per visit, saved under the visit's id, so "the Rx for
 * this token" is one read. Medicines can come from the stock list (then the
 * pharmacy can turn the prescription into a sale) or be typed.
 */
import type { Timestamp } from 'firebase/firestore'
import type { OpSession } from '../lib/session'

export type Timing = 'after' | 'before' | ''

export interface RxItem {
  name: string
  medicineId?: string
  /** "1-0-1" (morning-noon-night), "SOS", or free text. */
  dose: string
  timing: Timing
  days: number
  /** Units to buy; worked out from dose × days when the dose is a 1-0-1 pattern. */
  qty: number
}

export interface Prescription {
  id: string // = visitId
  visitId: string
  patientId: string
  patientName: string
  patientCode: string
  /** For the review reminder on WhatsApp. */
  patientPhone?: string
  date: string
  session: OpSession
  items: RxItem[]
  advice: string
  /** Review visit date (YYYY-MM-DD), if the doctor asked the patient to come back. */
  followUp?: string
  doctorName: string
  /** Who typed it in: the doctor, or staff writing it for a busy doctor. */
  createdByName?: string
  /** Who last changed it (same day only). */
  updatedByName?: string
  createdAt?: Timestamp
  createdBy: string
  updatedAt?: Timestamp
}

export const DOSES = ['1-0-1', '1-0-0', '0-0-1', '1-1-1', '0-1-0', '1-1-0', 'SOS']
export const TIMING_LABEL: Record<Timing, string> = { after: 'After food', before: 'Before food', '': '' }
export const ADVICE_CHIPS = [
  'Drink plenty of water',
  'Take rest',
  'Avoid oily and spicy food',
  'Steam inhalation twice a day',
  'Come back if fever continues',
]
export const MAX_RX_ITEMS = 20

/** Doses a day from a 1-0-1 style pattern (½ allowed), or null if it isn't one. */
export function dosesPerDay(dose: string): number | null {
  const parts = dose.trim().split('-')
  if (parts.length < 2 || parts.length > 4) return null
  let sum = 0
  for (const p of parts) {
    const v = p === '½' || p === '1/2' ? 0.5 : /^\d$/.test(p) ? Number(p) : NaN
    if (Number.isNaN(v)) return null
    sum += v
  }
  return sum
}

/** Units for the course: doses a day × days, rounded up; 0 if it can't be worked out. */
export function courseQty(dose: string, days: number): number {
  const perDay = dosesPerDay(dose)
  return perDay && days > 0 ? Math.ceil(perDay * days) : 0
}

/** "1-0-1 · After food · 5 days" */
export function itemLine(i: RxItem): string {
  return [i.dose, TIMING_LABEL[i.timing], i.days ? `${i.days} day${i.days === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · ')
}

export interface RxDraftItem {
  key: string
  name: string
  medicineId?: string
  dose: string
  timing: Timing
  days: string
  qty: string
}

export type RxErrors = { items?: string; lines: Record<string, string>; advice?: string }

/** Checks the prescription form. Blank rows are ignored. */
export function checkRx(rows: RxDraftItem[], advice: string): { items: RxItem[] | null; errors: RxErrors } {
  const errors: RxErrors = { lines: {} }
  const items: RxItem[] = []
  for (const r of rows) {
    const name = r.name.trim().replace(/\s+/g, ' ')
    if (!name && !r.dose.trim() && !r.days.trim()) continue
    const days = r.days.trim() ? Number(r.days) : 0
    const qty = r.qty.trim() ? Number(r.qty) : courseQty(r.dose, days)
    if (!name) errors.lines[r.key] = 'Enter the medicine name'
    else if (name.length > 80) errors.lines[r.key] = 'Keep the name under 80 letters'
    else if (!r.dose.trim()) errors.lines[r.key] = 'Choose how to take it, e.g. 1-0-1'
    else if (r.dose.trim().length > 30) errors.lines[r.key] = 'Keep the dose short'
    else if (!Number.isInteger(days) || days < 0 || days > 365) errors.lines[r.key] = 'Days must be 0–365'
    else if (!Number.isInteger(qty) || qty < 0 || qty > 9999) errors.lines[r.key] = 'Quantity must be 0–9999'
    else items.push({ name, ...(r.medicineId ? { medicineId: r.medicineId } : {}), dose: r.dose.trim(), timing: r.timing, days, qty })
  }
  if (items.length === 0 && Object.keys(errors.lines).length === 0) errors.items = 'Add at least one medicine'
  if (items.length > MAX_RX_ITEMS) errors.items = `Up to ${MAX_RX_ITEMS} medicines`
  if (advice.length > 1000) errors.advice = 'Keep advice under 1000 letters'
  const ok = !errors.items && !errors.advice && Object.keys(errors.lines).length === 0
  return { items: ok ? items : null, errors }
}

/** Days from `from` to `to` (both YYYY-MM-DD). */
export function daysBetween(from: string, to: string): number {
  const d = (s: string) => Date.UTC(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)))
  return Math.round((d(to) - d(from)) / 86_400_000)
}

export interface FollowUp {
  rx: Prescription
  /** Days until the review: negative when overdue. */
  inDays: number
}

/**
 * Review visits to remind about: overdue up to a week, today and tomorrow, newest
 * prescription per patient, leaving out patients who already have a token today.
 */
export function dueFollowUps(list: Prescription[], today: string, cameToday: Set<string>): FollowUp[] {
  const latest = new Map<string, Prescription>()
  for (const rx of list) {
    if (!rx.followUp) continue
    const prev = latest.get(rx.patientId)
    if (!prev || prev.date < rx.date) latest.set(rx.patientId, rx)
  }
  return [...latest.values()]
    .map((rx) => ({ rx, inDays: daysBetween(today, rx.followUp!) }))
    .filter((f) => f.inDays >= -7 && f.inDays <= 1 && !cameToday.has(f.rx.patientId))
    .sort((a, b) => a.inDays - b.inDays || a.rx.patientName.localeCompare(b.rx.patientName))
}

/** The reminder message, in the patient's words of the day. */
export function reminderText(clinic: { name: string; doctorName: string; phone?: string }, f: FollowUp, longDate: string): string {
  const when = f.inDays === 0 ? 'today' : f.inDays === 1 ? 'tomorrow' : `on ${longDate}`
  return [
    `Hello ${f.rx.patientName},`,
    `This is a reminder from ${clinic.name}. ${clinic.doctorName} asked you to come back for a review visit ${f.inDays < 0 ? `(it was due ${longDate})` : when}.`,
    clinic.phone ? `For any questions, call ${clinic.phone}.` : '',
  ]
    .filter(Boolean)
    .join('\n')
}

/** Text for WhatsApp. */
export function rxText(
  clinic: { name: string; doctorName: string; phone?: string },
  rx: Pick<Prescription, 'patientName' | 'date' | 'items' | 'advice' | 'followUp'> & { doctorName?: string },
  /** "MBBS, MD · Child specialist · Reg. No. TNMC 1", if the doctor's details are filled in. */
  credentials = '',
): string {
  const doctor = [rx.doctorName || clinic.doctorName, credentials].filter(Boolean).join(', ')
  const lines = [`*${clinic.name}*`, doctor, `Prescription for ${rx.patientName} · ${rx.date}`, '']
  rx.items.forEach((i, n) => lines.push(`${n + 1}. ${i.name}: ${itemLine(i)}${i.qty ? ` (${i.qty})` : ''}`))
  if (rx.advice.trim()) lines.push('', `Advice: ${rx.advice.trim()}`)
  if (rx.followUp) lines.push('', `Review visit: ${rx.followUp}`)
  if (clinic.phone) lines.push('', `Clinic: ${clinic.phone}`)
  return lines.join('\n')
}

/** Prescriptions written today whose medicines haven't been sold yet (a sale from a prescription carries its visitId). */
export function waitingForPharmacy(
  dayRx: Prescription[],
  dayBills: { kind: string; status: string; visitId: string | null }[],
): Prescription[] {
  const given = new Set(dayBills.filter((b) => b.kind === 'pharmacy' && b.status === 'active' && b.visitId).map((b) => b.visitId))
  return dayRx
    .filter((rx) => !given.has(rx.visitId))
    .sort((a, b) => (a.createdAt?.toMillis() ?? Infinity) - (b.createdAt?.toMillis() ?? Infinity))
}
