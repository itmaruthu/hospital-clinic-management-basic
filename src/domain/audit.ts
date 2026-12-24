/**
 * Activity log: one line per sensitive change, written in the same batch as
 * the change itself. Entries are never edited or deleted; only owners read them.
 */
import type { Timestamp } from 'firebase/firestore'
import { formatLocalPhone } from '../lib/format'
import type { Paise } from './billing'
import { formatAge, GENDER_LABEL } from './patients'
import type { Patient } from './types'

export type AuditAction =
  | 'payment.cancel'
  | 'bill.cancel'
  | 'expense.cancel'
  | 'patient.edit'
  | 'token.cancel'
  | 'token.restore'
  | 'staff.invite'
  | 'staff.inviteCancel'
  | 'staff.access'
  | 'settings.clinic'
  | 'settings.service'
  | 'settings.staffExpenses'
  | 'settings.staffAttendance'
  | 'employee.add'
  | 'employee.edit'
  | 'employee.pay'
  | 'employee.left'

export const AUDIT_ACTIONS: AuditAction[] = [
  'payment.cancel', 'bill.cancel', 'expense.cancel', 'patient.edit', 'token.cancel', 'token.restore',
  'staff.invite', 'staff.inviteCancel', 'staff.access', 'settings.clinic', 'settings.service', 'settings.staffExpenses',
  'settings.staffAttendance', 'employee.add', 'employee.edit', 'employee.pay', 'employee.left',
]

export type AuditGroup = 'money' | 'patients' | 'staff'

export const AUDIT_GROUP: Record<AuditAction, AuditGroup> = {
  'payment.cancel': 'money',
  'bill.cancel': 'money',
  'expense.cancel': 'money',
  'patient.edit': 'patients',
  'token.cancel': 'patients',
  'token.restore': 'patients',
  'staff.invite': 'staff',
  'staff.inviteCancel': 'staff',
  'staff.access': 'staff',
  'settings.clinic': 'staff',
  'settings.service': 'staff',
  'settings.staffExpenses': 'staff',
  'settings.staffAttendance': 'staff',
  'employee.add': 'staff',
  'employee.edit': 'staff',
  'employee.pay': 'staff',
  'employee.left': 'staff',
}

export const AUDIT_TITLE: Record<AuditAction, string> = {
  'payment.cancel': 'Payment cancelled',
  'bill.cancel': 'Bill cancelled',
  'expense.cancel': 'Expense cancelled',
  'patient.edit': 'Patient details changed',
  'token.cancel': 'Token cancelled',
  'token.restore': 'Token restored',
  'staff.invite': 'Staff invited',
  'staff.inviteCancel': 'Invite cancelled',
  'staff.access': 'Staff access changed',
  'settings.clinic': 'Clinic details changed',
  'settings.service': 'Fee list changed',
  'settings.staffExpenses': 'Staff expense entry changed',
  'settings.staffAttendance': 'Desk attendance marking changed',
  'employee.add': 'Added to staff register',
  'employee.edit': 'Staff details changed',
  'employee.pay': 'Salary changed',
  'employee.left': 'Staff left or rejoined',
}

/** What the screens pass in; who and when are added by the data layer. */
export interface AuditInput {
  action: AuditAction
  summary: string
  /** The id of the record changed (bill, payment, patient…). */
  refId: string
  amount?: Paise
  reason?: string
}

export interface AuditEntry extends AuditInput {
  id: string
  by: string
  byName: string
  at: Timestamp
}

/** Fixed ids for money cancellations, so the rules can insist the log entry exists. */
export const cancelAuditId = (kind: 'payment' | 'bill' | 'expense', id: string) => `${kind}-${id}`

const clip = (s: string, max = 300) => (s.length > max ? `${s.slice(0, max - 1)}…` : s)

/** Plain words for what changed on a patient's record, or null if nothing did. */
export function describePatientChange(before: Pick<Patient, 'name' | 'phone' | 'address' | 'gender' | 'dob' | 'code'>, after: Pick<Patient, 'name' | 'phone' | 'address' | 'gender' | 'dob'>): string | null {
  const parts: string[] = []
  const show = (v: string) => v || '(none)'
  if (before.name !== after.name) parts.push(`name ${before.name} → ${after.name}`)
  if (before.phone !== after.phone) parts.push(`mobile ${show(before.phone && formatLocalPhone(before.phone))} → ${show(after.phone && formatLocalPhone(after.phone))}`)
  if (before.address !== after.address) parts.push(`address ${show(before.address)} → ${show(after.address)}`)
  if (before.gender !== after.gender) parts.push(`gender ${show(before.gender ? GENDER_LABEL[before.gender] : '')} → ${show(after.gender ? GENDER_LABEL[after.gender] : '')}`)
  if (before.dob !== after.dob) parts.push(`age ${show(formatAge(before.dob))} → ${show(formatAge(after.dob))}`)
  if (parts.length === 0) return null
  return clip(`${after.name} (${before.code}): ${parts.join('; ')}`)
}

/** "B-0012 · Lakshmi". The amount is stored on the entry and shown beside it. */
export function moneySummary(what: string, who: string) {
  return clip(who ? `${what} · ${who}` : what)
}

/** "2026-12-21" → "21 Dec 2026". */
export function shortDate(date: string) {
  const [y, m, d] = date.split('-').map(Number)
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  return `${d} ${MONTHS[m - 1]} ${y}`
}
