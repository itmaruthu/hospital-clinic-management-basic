/**
 * Clinic expenses. Like all money entries they are never deleted, only
 * cancelled with a reason. Owners see every expense; staff see only the
 * ones they entered (salaries and rent stay private), so staff queries
 * must filter on createdBy.
 */
import {
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
  type Firestore,
  type QueryConstraint,
  type Unsubscribe,
} from 'firebase/firestore'
import { cancelAuditId, moneySummary } from '../domain/audit'
import { CATEGORY_LABEL, type Expense, type ExpenseInput } from '../domain/expenses'
import { logInBatch, type Actor } from './audit'

const col = (db: Firestore, clinicId: string) => collection(db, 'clinics', clinicId, 'expenses')

/** Who is asking: owners read all expenses, staff only their own. */
export interface Reader {
  uid: string
  isOwner: boolean
}

export function addExpense(db: Firestore, clinicId: string, by: { uid: string; name: string }, input: ExpenseInput): Promise<void> {
  return setDoc(doc(col(db, clinicId)), {
    ...input,
    status: 'active',
    createdAt: serverTimestamp(),
    createdBy: by.uid,
    createdByName: by.name,
  })
}

export function cancelExpense(db: Firestore, clinicId: string, by: Actor, expense: Expense, reason: string): Promise<void> {
  const batch = writeBatch(db)
  batch.update(doc(col(db, clinicId), expense.id), {
    status: 'cancelled',
    cancelReason: reason.trim(),
    cancelledBy: by.uid,
    cancelledAt: serverTimestamp(),
  })
  logInBatch(
    batch, db, clinicId, by,
    {
      action: 'expense.cancel', refId: expense.id, amount: expense.amount, reason: reason.trim(),
      summary: moneySummary(`${CATEGORY_LABEL[expense.category]} on ${expense.date}`, expense.amount, expense.paidTo || expense.createdByName),
    },
    cancelAuditId('expense', expense.id),
  )
  return batch.commit()
}

const toExpense = (id: string, d: Record<string, unknown>) => ({ id, ...d }) as Expense
const newestFirst = (a: Expense, b: Expense) =>
  b.date.localeCompare(a.date) || (b.createdAt?.toMillis() ?? Infinity) - (a.createdAt?.toMillis() ?? Infinity)

function watch(db: Firestore, clinicId: string, reader: Reader, constraints: QueryConstraint[], cb: (e: Expense[]) => void, onError?: (e: Error) => void) {
  const mine = reader.isOwner ? [] : [where('createdBy', '==', reader.uid)]
  return onSnapshot(query(col(db, clinicId), ...mine, ...constraints), (s) => cb(s.docs.map((d) => toExpense(d.id, d.data())).sort(newestFirst)), onError)
}

export function watchDayExpenses(db: Firestore, clinicId: string, reader: Reader, date: string, cb: (e: Expense[]) => void, onError?: (e: Error) => void): Unsubscribe {
  return watch(db, clinicId, reader, [where('date', '==', date)], cb, onError)
}

/** Expenses between two dates, inclusive (owner: month to date). Staff need the createdBy + date index. */
export function watchExpensesBetween(
  db: Firestore,
  clinicId: string,
  reader: Reader,
  from: string,
  to: string,
  cb: (e: Expense[]) => void,
  onError?: (e: Error) => void,
): Unsubscribe {
  return watch(db, clinicId, reader, [where('date', '>=', from), where('date', '<=', to)], cb, onError)
}

/** Owner setting: may staff record expenses? (Defaults to yes.) */
export function setStaffCanAddExpenses(db: Firestore, clinicId: string, by: Actor, allowed: boolean): Promise<void> {
  const batch = writeBatch(db)
  batch.update(doc(db, 'clinics', clinicId), { staffCanAddExpenses: allowed })
  logInBatch(batch, db, clinicId, by, {
    action: 'settings.staffExpenses', refId: clinicId,
    summary: allowed ? 'Staff can record expenses' : 'Staff can no longer record expenses',
  })
  return batch.commit()
}
