import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import type { ExpenseInput } from '../../domain/expenses'
import { sessionKeyFor } from '../../lib/session'
import { useNow } from '../../lib/useNow'
import { friendlyError } from '../../lib/writes'
import { Notice } from '../../ui/Notice'
import { useClinic } from '../auth/AuthContext'
import { ExpenseForm } from './ExpenseForm'
import { useCanAddExpense, useExpenseActions } from './useExpenses'

export function NewExpensePage() {
  const { clinic } = useClinic()
  const today = sessionKeyFor(useNow(), clinic.sessionSplitHour).date
  const canAdd = useCanAddExpense()
  const { add } = useExpenseActions()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (!canAdd) return <Navigate to="/expenses" replace />

  async function save(input: ExpenseInput) {
    setBusy(true)
    setError('')
    try {
      const r = await add(input)
      navigate(`/expenses?date=${input.date}`, { replace: true, state: { expenseSaved: { amount: input.amount, queued: r === 'queued' } } })
    } catch (err) {
      setError(friendlyError(err))
      setBusy(false)
    }
  }

  return (
    <div className="max-w-xl">
      <Link to="/expenses" className="mb-2 inline-flex min-h-11 items-center text-sm font-medium text-brand-700">
        ‹ Expenses
      </Link>
      <h1 className="mb-4 text-xl font-semibold md:text-2xl">Add expense</h1>
      {error && (
        <div className="mb-4">
          <Notice tone="error">{error}</Notice>
        </div>
      )}
      <ExpenseForm today={today} busy={busy} onSave={(e) => void save(e)} />
    </div>
  )
}
