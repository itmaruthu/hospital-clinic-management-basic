import { useCallback } from 'react'
import { addExpense, cancelExpense, watchDayExpenses, watchExpensesBetween } from '../../data/expenseRepo'
import type { Expense, ExpenseInput } from '../../domain/expenses'
import { db } from '../../lib/firebase'
import { useLive } from '../../lib/useLive'
import { useOnlineStatus } from '../../lib/useOnlineStatus'
import { runWrite, type WriteResult } from '../../lib/writes'
import { useClinic } from '../auth/AuthContext'

function useReader() {
  const { user, isOwner } = useClinic()
  return { uid: user.uid, isOwner }
}

export function useDayExpenses(date: string) {
  const { clinic } = useClinic()
  const reader = useReader()
  return useLive<Expense[]>(db ? `${clinic.id}/exp/${reader.uid}/${reader.isOwner}/${date}` : null, (set) =>
    watchDayExpenses(db!, clinic.id, reader, date, set),
  )
}

export function useExpensesBetween(from: string, to: string, enabled = true) {
  const { clinic } = useClinic()
  const reader = useReader()
  return useLive<Expense[]>(db && enabled ? `${clinic.id}/exp/${reader.uid}/${reader.isOwner}/${from}/${to}` : null, (set) =>
    watchExpensesBetween(db!, clinic.id, reader, from, to, set),
  )
}

/** Whether this person may record expenses (owners always; staff unless the owner turned it off). */
export function useCanAddExpense() {
  const { clinic, isOwner } = useClinic()
  return isOwner || clinic.staffCanAddExpenses !== false
}

export function useExpenseActions() {
  const { clinic, user, member, actor } = useClinic()
  const online = useOnlineStatus()
  const add = useCallback(
    (input: ExpenseInput): Promise<WriteResult> => runWrite(addExpense(db!, clinic.id, { uid: user.uid, name: member.name }, input), online),
    [clinic.id, user.uid, member.name, online],
  )
  const cancel = useCallback(
    (expense: Expense, reason: string): Promise<WriteResult> => runWrite(cancelExpense(db!, clinic.id, actor, expense, reason), online),
    [clinic.id, actor, online],
  )
  return { add, cancel }
}
