/**
 * Staff register, pay terms, attendance and check-ins (Pro).
 * Pay terms are readable by the owner only; the rest by every member.
 */
import {
  collection,
  deleteField,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
  type Firestore,
  type Unsubscribe,
} from 'firebase/firestore'
import {
  attendanceId,
  dayKey,
  JOB_LABEL,
  monthOf,
  type AttendanceMonth,
  type CheckIn,
  type DayCode,
  type Employee,
  type EmployeeInput,
  type PayTerms,
  monthLabel,
  type Advance,
  type Payslip,
  type PayslipDraft,
} from '../domain/staff'
import { cancelAuditId } from '../domain/audit'
import { formatPaise } from '../domain/billing'
import { logInBatch, type Actor } from './audit'

const col = (db: Firestore, clinicId: string, name: string) => collection(db, 'clinics', clinicId, name)

const byName = (a: Employee, b: Employee) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name)

export function watchEmployees(db: Firestore, clinicId: string, cb: (e: Employee[]) => void, onError?: (e: Error) => void): Unsubscribe {
  return onSnapshot(
    col(db, clinicId, 'employees'),
    (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data() }) as Employee).sort(byName)),
    onError,
  )
}

/** Owner only. */
export function watchPayTerms(
  db: Firestore,
  clinicId: string,
  cb: (p: Record<string, PayTerms>) => void,
  onError?: (e: Error) => void,
): Unsubscribe {
  return onSnapshot(
    col(db, clinicId, 'employeePay'),
    (s) => cb(Object.fromEntries(s.docs.map((d) => [d.id, d.data() as PayTerms]))),
    onError,
  )
}

/** Adds a person to the register (and their pay, if given). Returns the new id. */
export async function addEmployee(db: Firestore, clinicId: string, by: Actor, input: EmployeeInput, pay?: PayTerms): Promise<string> {
  const ref = doc(col(db, clinicId, 'employees'))
  const batch = writeBatch(db)
  batch.set(ref, { ...input, active: true, leftOn: '', createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
  if (pay) batch.set(doc(col(db, clinicId, 'employeePay'), ref.id), { ...pay, updatedAt: serverTimestamp() })
  logInBatch(batch, db, clinicId, by, { action: 'employee.add', refId: ref.id, summary: `${input.name} (${JOB_LABEL[input.job]})` })
  await batch.commit()
  return ref.id
}

export function updateEmployee(db: Firestore, clinicId: string, by: Actor, e: Employee, input: EmployeeInput): Promise<void> {
  const batch = writeBatch(db)
  batch.update(doc(col(db, clinicId, 'employees'), e.id), { ...input, updatedAt: serverTimestamp() })
  logInBatch(batch, db, clinicId, by, { action: 'employee.edit', refId: e.id, summary: `${input.name} (${JOB_LABEL[input.job]})` })
  return batch.commit()
}

/** Marks someone as left (last working day) or brings them back. */
export function setEmployeeLeft(db: Firestore, clinicId: string, by: Actor, e: Employee, leftOn: string): Promise<void> {
  const batch = writeBatch(db)
  batch.update(doc(col(db, clinicId, 'employees'), e.id), { active: !leftOn, leftOn, updatedAt: serverTimestamp() })
  logInBatch(batch, db, clinicId, by, {
    action: 'employee.left',
    refId: e.id,
    summary: leftOn ? `${e.name}: last working day ${leftOn}` : `${e.name} is working here again`,
  })
  return batch.commit()
}

export function setPayTerms(db: Firestore, clinicId: string, by: Actor, e: Employee, pay: PayTerms): Promise<void> {
  const batch = writeBatch(db)
  batch.set(doc(col(db, clinicId, 'employeePay'), e.id), { ...pay, updatedAt: serverTimestamp() })
  logInBatch(batch, db, clinicId, by, {
    action: 'employee.pay',
    refId: e.id,
    summary: `${e.name}: ${formatPaise(pay.amount)} ${pay.payType === 'monthly' ? 'a month' : 'a day'}`,
  })
  return batch.commit()
}

// ---------- attendance ----------

export function watchMonthAttendance(
  db: Firestore,
  clinicId: string,
  month: string,
  cb: (a: Record<string, AttendanceMonth>) => void,
  onError?: (e: Error) => void,
): Unsubscribe {
  return onSnapshot(
    query(col(db, clinicId, 'attendance'), where('month', '==', month)),
    (s) => cb(Object.fromEntries(s.docs.map((d) => [d.data().employeeId as string, { id: d.id, ...d.data() } as AttendanceMonth]))),
    onError,
  )
}

/**
 * Marks one day for several people at once (code null clears the mark).
 * One document per person and month; only that day's key changes.
 */
export function markDay(
  db: Firestore,
  clinicId: string,
  by: Actor,
  date: string,
  marks: { employeeId: string; code: DayCode | null }[],
): Promise<void> {
  const batch = writeBatch(db)
  const month = monthOf(date)
  for (const m of marks) {
    batch.set(
      doc(col(db, clinicId, 'attendance'), attendanceId(month, m.employeeId)),
      {
        employeeId: m.employeeId,
        month,
        days: { [dayKey(date)]: m.code ?? deleteField() },
        updatedAt: serverTimestamp(),
        updatedByName: by.name,
      },
      { merge: true },
    )
  }
  return batch.commit()
}

export function watchCheckIns(
  db: Firestore,
  clinicId: string,
  from: string,
  to: string,
  cb: (c: CheckIn[]) => void,
  onError?: (e: Error) => void,
): Unsubscribe {
  return onSnapshot(
    query(col(db, clinicId, 'checkins'), where('date', '>=', from), where('date', '<=', to)),
    (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }) as CheckIn)),
    onError,
  )
}

/** "I'm here" for today, by the staff member linked to this register entry. */
export function checkIn(db: Firestore, clinicId: string, uid: string, employeeId: string, date: string): Promise<void> {
  return setDoc(doc(col(db, clinicId, 'checkins'), `${date}_${employeeId}`), { employeeId, date, uid, at: serverTimestamp() })
}

export function setStaffCanMarkAttendance(db: Firestore, clinicId: string, by: Actor, allowed: boolean): Promise<void> {
  const batch = writeBatch(db)
  batch.update(doc(db, 'clinics', clinicId), { staffCanMarkAttendance: allowed })
  logInBatch(batch, db, clinicId, by, {
    action: 'settings.staffAttendance',
    refId: clinicId,
    summary: allowed ? 'The desk can mark attendance' : 'Only the owner marks attendance',
  })
  return batch.commit()
}

// ---------- advances and payslips (owner) ----------

export interface AdvanceInput {
  date: string
  amount: number
  mode: Advance['mode']
  note: string
}

function salaryExpense(by: Actor, date: string, amount: number, mode: Advance['mode'], paidTo: string, note: string) {
  return {
    date,
    category: 'salary',
    amount,
    mode,
    paidTo: paidTo.slice(0, 80),
    note: note.slice(0, 200),
    status: 'active',
    createdAt: serverTimestamp(),
    createdBy: by.uid,
    createdByName: by.name,
  }
}

/** Gives an advance: the advance and its salary expense are saved together. */
export function giveAdvance(db: Firestore, clinicId: string, by: Actor, e: Pick<Employee, 'id' | 'name'>, a: AdvanceInput): Promise<void> {
  const batch = writeBatch(db)
  const exp = doc(col(db, clinicId, 'expenses'))
  batch.set(exp, salaryExpense(by, a.date, a.amount, a.mode, e.name, a.note ? `Advance: ${a.note}` : 'Salary advance'))
  batch.set(doc(col(db, clinicId, 'advances')), {
    employeeId: e.id,
    employeeName: e.name,
    date: a.date,
    amount: a.amount,
    mode: a.mode,
    note: a.note,
    expenseId: exp.id,
    createdAt: serverTimestamp(),
  })
  return batch.commit()
}

export function watchAdvances(db: Firestore, clinicId: string, cb: (a: Advance[]) => void, onError?: (e: Error) => void): Unsubscribe {
  return onSnapshot(
    col(db, clinicId, 'advances'),
    (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data() }) as Advance).sort((x, y) => y.date.localeCompare(x.date))),
    onError,
  )
}

/** Marks a month paid: the payslip and the salary expense for the net pay are saved together. */
export async function payPayslip(db: Firestore, clinicId: string, by: Actor, draft: PayslipDraft): Promise<string> {
  const batch = writeBatch(db)
  let expenseId = ''
  if (draft.net > 0) {
    const exp = doc(col(db, clinicId, 'expenses'))
    expenseId = exp.id
    batch.set(exp, salaryExpense(by, draft.paidOn, draft.net, draft.mode, draft.employeeName, `Salary for ${monthLabel(draft.month)}`))
  }
  const ref = doc(col(db, clinicId, 'payslips'))
  batch.set(ref, { ...draft, expenseId, status: 'paid', createdAt: serverTimestamp(), createdBy: by.uid, createdByName: by.name })
  await batch.commit()
  return ref.id
}

/** Cancels a payslip paid by mistake, with its salary expense (logged like any cancelled expense). */
export function cancelPayslip(db: Firestore, clinicId: string, by: Actor, p: Payslip, reason: string): Promise<void> {
  const batch = writeBatch(db)
  batch.update(doc(col(db, clinicId, 'payslips'), p.id), { status: 'cancelled', cancelReason: reason.trim() })
  if (p.expenseId) {
    batch.update(doc(col(db, clinicId, 'expenses'), p.expenseId), {
      status: 'cancelled',
      cancelReason: reason.trim(),
      cancelledBy: by.uid,
      cancelledAt: serverTimestamp(),
    })
    logInBatch(
      batch,
      db,
      clinicId,
      by,
      {
        action: 'expense.cancel',
        refId: p.expenseId,
        amount: p.net,
        reason: reason.trim(),
        summary: `Salary for ${monthLabel(p.month)} · ${p.employeeName}`,
      },
      cancelAuditId('expense', p.expenseId),
    )
  }
  return batch.commit()
}

const toPayslip = (id: string, d: Record<string, unknown>) => ({ id, ...d }) as Payslip

/** Owner: every payslip. */
export function watchPayslips(db: Firestore, clinicId: string, cb: (p: Payslip[]) => void, onError?: (e: Error) => void): Unsubscribe {
  return onSnapshot(
    col(db, clinicId, 'payslips'),
    (s) => cb(s.docs.map((d) => toPayslip(d.id, d.data())).sort((a, b) => b.month.localeCompare(a.month))),
    onError,
  )
}

/** A staff member: only their own (the rules insist on this filter). */
export function watchMyPayslips(
  db: Firestore,
  clinicId: string,
  uid: string,
  cb: (p: Payslip[]) => void,
  onError?: (e: Error) => void,
): Unsubscribe {
  return onSnapshot(
    query(col(db, clinicId, 'payslips'), where('uid', '==', uid)),
    (s) => cb(s.docs.map((d) => toPayslip(d.id, d.data())).sort((a, b) => b.month.localeCompare(a.month))),
    onError,
  )
}
