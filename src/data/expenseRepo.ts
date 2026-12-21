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
  updateDoc,
  where,
  type Firestore,
  type QueryConstraint,
  type Unsubscribe,
} from 'firebase/firestore'
import type { Expense, ExpenseInput } from '../domain/expenses'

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

export function cancelExpense(db: Firestore, clinicId: string, uid: string, id: string, reason: string): Promise<void> {
  return updateDoc(doc(col(db, clinicId), id), {
    status: 'cancelled',
    cancelReason: reason.trim(),
    cancelledBy: uid,
    cancelledAt: serverTimestamp(),
  })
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
export function setStaffCanAddExpenses(db: Firestore, clinicId: string, allowed: boolean): Promise<void> {
  return updateDoc(doc(db, 'clinics', clinicId), { staffCanAddExpenses: allowed })
}
