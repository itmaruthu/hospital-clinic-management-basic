/**
 * Staff register, attendance and pay (Pro).
 *
 * The register lists everyone who works at the clinic, including people who
 * never sign in to the app (nurse, helper, cleaner). A register entry can be
 * linked to an app login so that person can mark "I'm here" and see their own
 * payslips.
 *
 * Attendance is one document per person per month, with a code per day. Days
 * nobody marked count as worked (that is how the notebook works: only
 * absences are written down), and payroll shows how many were not marked.
 */
import type { Timestamp } from 'firebase/firestore'
import type { Paise } from './billing'

export type Job = 'reception' | 'nurse' | 'pharmacist' | 'labtech' | 'helper' | 'doctor' | 'accountant' | 'other'

export const JOBS: Job[] = ['reception', 'nurse', 'pharmacist', 'labtech', 'helper', 'doctor', 'accountant', 'other']

export const JOB_LABEL: Record<Job, string> = {
  reception: 'Receptionist',
  nurse: 'Nurse',
  pharmacist: 'Pharmacist',
  labtech: 'Lab technician',
  helper: 'Helper / cleaner',
  doctor: 'Doctor',
  accountant: 'Accountant',
  other: 'Other',
}

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

export interface Employee {
  id: string
  name: string
  job: Job
  /** What the job is, when job is 'other'. */
  jobNote: string
  /** 10-digit mobile, or ''. */
  phone: string
  /** YYYY-MM-DD, or '' if not known. */
  joinedOn: string
  /** 0 = Sunday … 6 = Saturday; -1 = no fixed weekly off. */
  weeklyOff: number
  /** App login linked to this person, or ''. */
  uid: string
  active: boolean
  /** Last working day, YYYY-MM-DD, or '' while still working. */
  leftOn: string
  createdAt: Timestamp
  updatedAt: Timestamp
}

export interface EmployeeForm {
  name: string
  job: Job | ''
  jobNote: string
  phone: string
  joinedOn: string
  weeklyOff: string
  uid: string
}

export type EmployeeInput = Pick<Employee, 'name' | 'job' | 'jobNote' | 'phone' | 'joinedOn' | 'weeklyOff' | 'uid'>

export const EMPTY_EMPLOYEE: EmployeeForm = { name: '', job: '', jobNote: '', phone: '', joinedOn: '', weeklyOff: '0', uid: '' }

export function employeeToForm(e: Employee): EmployeeForm {
  return { name: e.name, job: e.job, jobNote: e.jobNote, phone: e.phone, joinedOn: e.joinedOn, weeklyOff: String(e.weeklyOff), uid: e.uid }
}

const isDay = (s: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z')) && new Date(s + 'T00:00:00Z').toISOString().startsWith(s)

export function validateEmployee(
  f: EmployeeForm,
  today: string,
): { input?: EmployeeInput; errors: Partial<Record<keyof EmployeeForm, string>> } {
  const errors: Partial<Record<keyof EmployeeForm, string>> = {}
  const name = f.name.trim().replace(/\s+/g, ' ')
  if (!name) errors.name = 'Enter the name'
  else if (name.length > 80) errors.name = 'Keep the name under 80 letters'
  if (!f.job) errors.job = 'Choose the job'
  const jobNote = f.jobNote.trim()
  if (f.job === 'other' && !jobNote) errors.jobNote = 'Write the job'
  if (jobNote.length > 40) errors.jobNote = 'Keep it under 40 letters'
  const phone = f.phone.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '')
  if (phone && !/^[6-9]\d{9}$/.test(phone)) errors.phone = 'Enter a 10-digit mobile number, or leave it empty'
  if (f.joinedOn && !isDay(f.joinedOn)) errors.joinedOn = 'Choose the joining date'
  else if (f.joinedOn && f.joinedOn > today) errors.joinedOn = 'Joining date cannot be in the future'
  const weeklyOff = Number(f.weeklyOff)
  if (!Number.isInteger(weeklyOff) || weeklyOff < -1 || weeklyOff > 6) errors.weeklyOff = 'Choose the weekly off'
  if (Object.keys(errors).length) return { errors }
  return {
    errors,
    input: { name, job: f.job as Job, jobNote: f.job === 'other' ? jobNote : '', phone, joinedOn: f.joinedOn, weeklyOff, uid: f.uid },
  }
}

// ---------- attendance ----------

/** Present, Absent, Half day, Paid leave, Weekly off, Holiday. */
export type DayCode = 'P' | 'A' | 'H' | 'L' | 'O' | 'X'

export const DAY_CODES: DayCode[] = ['P', 'A', 'H', 'L', 'O', 'X']

export const DAY_LABEL: Record<DayCode, string> = {
  P: 'Present',
  A: 'Absent',
  H: 'Half day',
  L: 'Paid leave',
  O: 'Weekly off',
  X: 'Holiday',
}

/** attendance/{month}_{employeeId}: one person's month. Day keys are d1…d31. */
export interface AttendanceMonth {
  id: string
  employeeId: string
  month: string
  days: Record<string, DayCode>
}

/** A staff member's own "I'm here" tap: checkins/{date}_{employeeId}. */
export interface CheckIn {
  id: string
  employeeId: string
  date: string
  uid: string
  at: Timestamp | null
}

export const monthOf = (date: string) => date.slice(0, 7)
export const dayKey = (date: string) => 'd' + Number(date.slice(8, 10))
export const attendanceId = (month: string, employeeId: string) => `${month}_${employeeId}`

export function daysInMonth(month: string): number {
  const [y, m] = month.split('-').map(Number)
  return new Date(Date.UTC(y, m, 0)).getUTCDate()
}

export function dateIn(month: string, day: number): string {
  return `${month}-${String(day).padStart(2, '0')}`
}

export function weekdayOf(date: string): number {
  return new Date(date + 'T00:00:00Z').getUTCDay()
}

export function addMonths(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number)
  const d = new Date(Date.UTC(y, m - 1 + n, 1))
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}

export function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' })
}

/** Was this person working at the clinic on this day? */
export function employedOn(e: Pick<Employee, 'joinedOn' | 'leftOn'>, date: string): boolean {
  return (!e.joinedOn || date >= e.joinedOn) && (!e.leftOn || date <= e.leftOn)
}

export interface DayStatus {
  code: DayCode
  /** false: nobody marked this day; the code is what it counts as. */
  marked: boolean
  checkedIn: boolean
}

/**
 * What a day counts as. Marked days use the mark. Otherwise the weekly off is
 * a weekly off, and any other day counts as present (with a check-in or not).
 */
export function dayStatus(
  e: Pick<Employee, 'weeklyOff'>,
  date: string,
  marks: Record<string, DayCode> | undefined,
  checkedIn: boolean,
): DayStatus {
  const mark = marks?.[dayKey(date)]
  if (mark) return { code: mark, marked: true, checkedIn }
  if (checkedIn) return { code: 'P', marked: false, checkedIn }
  if (weekdayOf(date) === e.weeklyOff) return { code: 'O', marked: false, checkedIn }
  return { code: 'P', marked: false, checkedIn }
}

export interface MonthSummary {
  /** Days in the month this person was working here (joining/leaving dates). */
  employedDays: number
  counts: Record<DayCode, number>
  /** Working days nobody marked (counted as present). */
  unmarked: number
}

/** Totals for one person's month, up to and including `upTo` (default: the whole month). */
export function monthSummary(
  e: Pick<Employee, 'weeklyOff' | 'joinedOn' | 'leftOn'>,
  month: string,
  marks: Record<string, DayCode> | undefined,
  checkinDays: ReadonlySet<string> = new Set(),
  upTo?: string,
): MonthSummary {
  const counts: Record<DayCode, number> = { P: 0, A: 0, H: 0, L: 0, O: 0, X: 0 }
  let employedDays = 0
  let unmarked = 0
  for (let d = 1; d <= daysInMonth(month); d++) {
    const date = dateIn(month, d)
    if (upTo && date > upTo) break
    if (!employedOn(e, date)) continue
    employedDays++
    const s = dayStatus(e, date, marks, checkinDays.has(date))
    counts[s.code]++
    if (!s.marked && !s.checkedIn && s.code === 'P') unmarked++
  }
  return { employedDays, counts, unmarked }
}

// ---------- pay ----------

export type PayType = 'monthly' | 'daily'

/** employeePay/{employeeId}: owner only. */
export interface PayTerms {
  payType: PayType
  /** Monthly salary, or wage for one day, in paise (whole rupees). */
  amount: Paise
  /** Absent days in a month that are not cut from a monthly salary. */
  freeLeaves: number
}

export interface PayForm {
  payType: PayType
  amount: string
  freeLeaves: string
}

export const EMPTY_PAY: PayForm = { payType: 'monthly', amount: '', freeLeaves: '0' }

export function payToForm(p: PayTerms | undefined): PayForm {
  return p ? { payType: p.payType, amount: String(p.amount / 100), freeLeaves: String(p.freeLeaves) } : EMPTY_PAY
}

export function validatePay(f: PayForm): { terms?: PayTerms; errors: Partial<Record<keyof PayForm, string>> } {
  const errors: Partial<Record<keyof PayForm, string>> = {}
  const clean = f.amount.replace(/[,\s₹]/g, '')
  const rupees = Number(clean)
  if (!clean) errors.amount = f.payType === 'monthly' ? 'Enter the monthly salary' : 'Enter the wage for one day'
  else if (!/^\d+$/.test(clean) || rupees <= 0) errors.amount = 'Enter whole rupees, like 12000'
  else if (rupees > (f.payType === 'monthly' ? 1000000 : 50000)) errors.amount = 'Check the amount'
  const free = Number(f.freeLeaves)
  if (f.payType === 'monthly' && (!/^\d+(\.5)?$/.test(f.freeLeaves.trim()) || free > 10))
    errors.freeLeaves = 'Enter 0 to 10 days (half days allowed, like 1.5)'
  if (Object.keys(errors).length) return { errors }
  return { errors, terms: { payType: f.payType, amount: rupees * 100, freeLeaves: f.payType === 'monthly' ? free : 0 } }
}

export interface PayWorking {
  /** Days paid for (half days count ½). */
  payableDays: number
  /** Days cut from a monthly salary (absences beyond the free leave). */
  unpaidDays: number
  /** Full salary for the days employed this month, before any cut (monthly), or wage × days (daily). */
  base: Paise
  /** Cut for unpaid days (monthly salary only). */
  cut: Paise
  /** base − cut, in whole rupees. */
  gross: Paise
}

const toRupee = (p: number): Paise => Math.round(p / 100) * 100

/**
 * Pay for one month, by calendar days (the usual way in small clinics):
 * - Monthly: one day = salary ÷ days in the month. Weekly offs, holidays and
 *   paid leave are paid. Absences (half days count ½) beyond the free leave
 *   are cut. Someone who joined or left during the month is paid for the days
 *   they were here.
 * - Daily wage: paid for days present, half days (½), paid leave and holidays.
 */
export function payFor(terms: PayTerms, month: string, s: MonthSummary): PayWorking {
  const dim = daysInMonth(month)
  const c = s.counts
  if (terms.payType === 'daily') {
    const payableDays = c.P + c.H / 2 + c.L + c.X
    const gross = toRupee(terms.amount * payableDays)
    return { payableDays, unpaidDays: 0, base: gross, cut: 0, gross }
  }
  const away = c.A + c.H / 2
  const unpaidDays = Math.max(0, away - terms.freeLeaves)
  const payableDays = s.employedDays - unpaidDays
  const base = s.employedDays === dim ? terms.amount : toRupee((terms.amount * s.employedDays) / dim)
  const gross = Math.max(0, s.employedDays === dim && unpaidDays === 0 ? terms.amount : toRupee((terms.amount * payableDays) / dim))
  return { payableDays, unpaidDays, base, cut: base - gross, gross }
}

/** "Present 24 · Half day 1 · Absent 2 · Weekly off 4" (zero counts left out). */
export function summaryText(s: MonthSummary): string {
  return DAY_CODES.filter((k) => s.counts[k] > 0)
    .map((k) => `${DAY_LABEL[k]} ${s.counts[k]}`)
    .join(' · ')
}

/** Early in the month, the salary being paid is last month's. */
export function defaultPayrollMonth(today: string): string {
  return Number(today.slice(8, 10)) <= 15 ? addMonths(monthOf(today), -1) : monthOf(today)
}

/** Salary for a month is due by the 7th of the next month (Code on Wages, 2019). */
export function salaryDueDate(month: string): string {
  return dateIn(addMonths(month, 1), 7)
}

// ---------- advances and payslips ----------

/** advances/{id}: money given ahead of salary. Booked as a salary expense the day it is given. */
export interface Advance {
  id: string
  employeeId: string
  employeeName: string
  date: string
  amount: Paise
  mode: 'cash' | 'upi' | 'card' | 'other'
  note: string
  expenseId: string
  createdAt: Timestamp
}

/** payslips/{id}: one person's paid month. Figures are kept as paid, even if attendance changes later. */
export interface Payslip {
  id: string
  employeeId: string
  employeeName: string
  job: string
  /** The person's app login, so they can read their own payslips ('' if none). */
  uid: string
  month: string
  payType: PayType
  rate: Paise
  freeLeaves: number
  daysInMonth: number
  employedDays: number
  counts: Record<DayCode, number>
  unmarked: number
  payableDays: number
  unpaidDays: number
  base: Paise
  cut: Paise
  gross: Paise
  bonus: Paise
  advanceRecovered: Paise
  otherDeduction: Paise
  /** What the other deduction is for (e.g. professional tax). Required when there is one. */
  deductionNote: string
  net: Paise
  mode: 'cash' | 'upi' | 'card' | 'other'
  paidOn: string
  /** The salary expense booked for the net pay ('' when the net was nil). */
  expenseId: string
  status: 'paid' | 'cancelled'
  cancelReason?: string
  createdAt: Timestamp
  createdByName: string
}

export interface PayslipExtras {
  bonus: string
  advanceRecovered: string
  otherDeduction: string
  deductionNote: string
  mode: Payslip['mode']
  paidOn: string
}

const parseWhole = (s: string): number | null => {
  const clean = s.replace(/[,\s₹]/g, '')
  if (!clean) return 0
  return /^\d{1,7}$/.test(clean) ? Number(clean) * 100 : null
}

/** Outstanding advance: given minus recovered on payslips that still stand. */
export function advanceOutstanding(advances: Pick<Advance, 'amount'>[], payslips: Pick<Payslip, 'advanceRecovered' | 'status'>[]): Paise {
  const given = advances.reduce((s, a) => s + a.amount, 0)
  const recovered = payslips.filter((p) => p.status === 'paid').reduce((s, p) => s + p.advanceRecovered, 0)
  return Math.max(0, given - recovered)
}

export type PayslipDraft = Omit<Payslip, 'id' | 'expenseId' | 'status' | 'cancelReason' | 'createdAt' | 'createdByName'>

/** Checks the extras typed on the payroll screen and builds the payslip to save. */
export function buildPayslip(
  e: Pick<Employee, 'id' | 'name' | 'job' | 'jobNote' | 'uid'>,
  terms: PayTerms,
  month: string,
  summary: MonthSummary,
  extras: PayslipExtras,
  outstanding: Paise,
  today: string,
): { draft?: PayslipDraft; errors: Partial<Record<keyof PayslipExtras, string>> } {
  const errors: Partial<Record<keyof PayslipExtras, string>> = {}
  const w = payFor(terms, month, summary)
  const bonus = parseWhole(extras.bonus)
  const adv = parseWhole(extras.advanceRecovered)
  const other = parseWhole(extras.otherDeduction)
  if (bonus === null) errors.bonus = 'Enter whole rupees'
  if (adv === null) errors.advanceRecovered = 'Enter whole rupees'
  else if (adv > outstanding) errors.advanceRecovered = `Only ${outstanding / 100} is outstanding`
  if (other === null) errors.otherDeduction = 'Enter whole rupees'
  const note = extras.deductionNote.trim()
  if (other && !note) errors.deductionNote = 'Write what it is for, like “Professional tax”'
  if (note.length > 80) errors.deductionNote = 'Keep it under 80 letters'
  if (!isDay(extras.paidOn)) errors.paidOn = 'Choose the date paid'
  else if (extras.paidOn > today) errors.paidOn = 'The date paid cannot be in the future'
  else if (extras.paidOn < dateIn(month, 1)) errors.paidOn = 'Paid before the month started? Check the date'
  if (Object.keys(errors).length) return { errors }
  const net = w.gross + bonus! - adv! - other!
  if (net < 0) return { errors: { otherDeduction: 'Deductions are more than the pay' } }
  return {
    errors,
    draft: {
      employeeId: e.id,
      employeeName: e.name,
      job: e.job === 'other' ? e.jobNote : JOB_LABEL[e.job],
      uid: e.uid,
      month,
      payType: terms.payType,
      rate: terms.amount,
      freeLeaves: terms.freeLeaves,
      daysInMonth: daysInMonth(month),
      employedDays: summary.employedDays,
      counts: summary.counts,
      unmarked: summary.unmarked,
      ...w,
      bonus: bonus!,
      advanceRecovered: adv!,
      otherDeduction: other!,
      deductionNote: other ? note : '',
      net,
      mode: extras.mode,
      paidOn: extras.paidOn,
    },
  }
}

const rs = (p: Paise) => '₹' + (p / 100).toLocaleString('en-IN')

/** Wage slip as plain text, for WhatsApp: the Form V contents a small clinic needs. */
export function payslipText(p: Pick<Payslip, Exclude<keyof Payslip, 'createdAt'>>, clinicName: string): string {
  const lines = [
    `*${clinicName}*`,
    `Salary slip · ${monthLabel(p.month)}`,
    `${p.employeeName} · ${p.job}`,
    '',
    p.payType === 'monthly' ? `Monthly salary: ${rs(p.rate)}` : `Daily wage: ${rs(p.rate)}`,
    `Days paid: ${p.payableDays} of ${p.employedDays}` + (p.unpaidDays ? ` (${p.unpaidDays} unpaid)` : ''),
    `Earned: ${rs(p.gross)}`,
  ]
  if (p.bonus) lines.push(`Bonus / incentive: ${rs(p.bonus)}`)
  if (p.advanceRecovered) lines.push(`Less advance: ${rs(p.advanceRecovered)}`)
  if (p.otherDeduction) lines.push(`Less ${p.deductionNote}: ${rs(p.otherDeduction)}`)
  lines.push(`*Paid: ${rs(p.net)}* (${p.mode.toUpperCase()}) on ${p.paidOn}`)
  return lines.join('\n')
}
