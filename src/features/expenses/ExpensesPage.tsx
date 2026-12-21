import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { PageHeader } from '../../components/PageHeader'
import { formatPaise, MODE_LABEL, PAYMENT_MODES } from '../../domain/billing'
import { addDays, CATEGORY_LABEL, EXPENSE_CATEGORIES, expenseTotals, monthStart, type Expense } from '../../domain/expenses'
import { sessionKeyFor } from '../../lib/session'
import { useNow } from '../../lib/useNow'
import { friendlyError } from '../../lib/writes'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { Notice } from '../../ui/Notice'
import { useClinic } from '../auth/AuthContext'
import { ReasonPrompt } from '../billing/ReasonPrompt'
import { useCanAddExpense, useDayExpenses, useExpenseActions, useExpensesBetween } from './useExpenses'

function dayLabel(date: string, today: string) {
  if (date === today) return 'Today'
  if (date === addDays(today, -1)) return 'Yesterday'
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })
}

function monthLabel(date: string) {
  const [y, m] = date.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'long' })
}

/** Expense book: one day at a time, with the month so far for the owner. */
export function ExpensesPage() {
  const { clinic, isOwner, user } = useClinic()
  const now = useNow()
  const today = sessionKeyFor(now, clinic.sessionSplitHour).date
  const [params, setParams] = useSearchParams()
  const asked = params.get('date')
  const date = asked && /^\d{4}-\d{2}-\d{2}$/.test(asked) && asked <= today ? asked : today
  const day = useDayExpenses(date)
  const month = useExpensesBetween(monthStart(date), date)
  const canAdd = useCanAddExpense()
  const { cancel } = useExpenseActions()
  const location = useLocation()
  const navigate = useNavigate()
  const [flash, setFlash] = useState<{ tone: 'success' | 'error'; text: string } | null>(() => {
    const saved = (location.state as { expenseSaved?: { amount: number; queued: boolean } } | null)?.expenseSaved
    return saved ? { tone: 'success', text: `Expense of ${formatPaise(saved.amount)} saved.${saved.queued ? ' Saved on this device; will sync when online.' : ''}` } : null
  })
  const [cancelling, setCancelling] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (location.state) navigate(`${location.pathname}${location.search}`, { replace: true, state: null })
  }, [location.state, location.pathname, location.search, navigate])

  const go = (d: string) => {
    setFlash(null)
    setCancelling(null)
    setParams(d === today ? {} : { date: d }, { replace: true })
  }
  const dayTotals = expenseTotals(day ?? [])
  const monthTotals = expenseTotals(month ?? [])

  async function doCancel(e: Expense, reason: string) {
    setBusy(true)
    try {
      const r = await cancel(e.id, reason)
      setFlash({ tone: 'success', text: `Expense of ${formatPaise(e.amount)} cancelled.${r === 'queued' ? ' Will sync when online.' : ''}` })
      setCancelling(null)
    } catch (err) {
      setFlash({ tone: 'error', text: friendlyError(err) })
    } finally {
      setBusy(false)
    }
  }

  const ownCancelWindow = (e: Expense) => isOwner || (e.createdBy === user.uid && (e.createdAt ? now.getTime() - e.createdAt.toMillis() < 12 * 3_600_000 : true))

  return (
    <div className="max-w-2xl">
      <PageHeader
        title="Expenses"
        subtitle={isOwner ? 'Money spent by the clinic' : 'Expenses you have recorded'}
        action={
          canAdd ? (
            <Link to="/expenses/new" className="inline-flex min-h-11 shrink-0 items-center rounded-lg bg-brand-700 px-4 text-sm font-semibold text-white hover:bg-brand-800">
              Add expense
            </Link>
          ) : undefined
        }
      />

      {!canAdd && (
        <div className="mb-4">
          <Notice tone="info">The clinic owner has turned off expense entry for staff.</Notice>
        </div>
      )}
      {flash && (
        <div className="mb-4">
          <Notice tone={flash.tone}>{flash.text}</Notice>
        </div>
      )}

      <div className="mb-4 flex items-center justify-between gap-2 rounded-xl bg-white p-1 ring-1 ring-slate-200">
        <button type="button" aria-label="Previous day" className="h-11 w-11 rounded-lg text-xl hover:bg-slate-100" onClick={() => go(addDays(date, -1))}>
          ‹
        </button>
        <p className="font-semibold" aria-live="polite">
          {dayLabel(date, today)}
        </p>
        <button
          type="button"
          aria-label="Next day"
          disabled={date >= today}
          className="h-11 w-11 rounded-lg text-xl hover:bg-slate-100 disabled:text-slate-300 disabled:hover:bg-transparent"
          onClick={() => go(addDays(date, 1))}
        >
          ›
        </button>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3">
        <div className="rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-200" data-stat="Spent">
          <p className="text-xs text-slate-500">Spent {date === today ? 'today' : 'this day'}</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{formatPaise(dayTotals.total)}</p>
          <p className="mt-0.5 truncate text-xs text-slate-500">
            {PAYMENT_MODES.filter((m) => dayTotals.byMode[m] > 0)
              .map((m) => `${MODE_LABEL[m]} ${formatPaise(dayTotals.byMode[m])}`)
              .join(' · ')}
          </p>
        </div>
        <div className="rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-200" data-stat="Month">
          <p className="text-xs text-slate-500">{monthLabel(date)} so far</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{formatPaise(monthTotals.total)}</p>
        </div>
      </div>

      <Card title="Entries" className="mb-4">
        {day === undefined ? (
          <p className="py-2 text-sm text-slate-500">Loading…</p>
        ) : day.length === 0 ? (
          <p className="py-2 text-sm text-slate-500">No expenses on this day.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {day.map((e) => {
              const detail = [e.paidTo, e.note].filter(Boolean).join(' · ')
              return (
                <li key={e.id} className="py-2.5">
                  <div className="flex items-start gap-3">
                    <div className={`min-w-0 flex-1 ${e.status === 'cancelled' ? 'text-slate-400 line-through' : ''}`}>
                      <p className="font-medium">{CATEGORY_LABEL[e.category]}</p>
                      <p className="text-sm text-slate-500">
                        {MODE_LABEL[e.mode]}
                        {detail && ` · ${detail}`}
                        {isOwner && e.createdBy !== user.uid && ` · by ${e.createdByName}`}
                      </p>
                    </div>
                    <span className={`font-semibold tabular-nums ${e.status === 'cancelled' ? 'text-slate-400 line-through' : ''}`}>{formatPaise(e.amount)}</span>
                    {e.status === 'active' && ownCancelWindow(e) && cancelling !== e.id && (
                      <Button variant="ghost" aria-label={`Cancel ${CATEGORY_LABEL[e.category]} ${formatPaise(e.amount)}`} onClick={() => setCancelling(e.id)}>
                        Cancel
                      </Button>
                    )}
                  </div>
                  {e.status === 'cancelled' && <p className="text-xs text-slate-500">Cancelled: {e.cancelReason}</p>}
                  {cancelling === e.id && (
                    <ReasonPrompt
                      label={`Why cancel this ${formatPaise(e.amount)} expense?`}
                      confirmLabel="Cancel expense"
                      busy={busy}
                      onCancel={() => setCancelling(null)}
                      onConfirm={(reason) => void doCancel(e, reason)}
                    />
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </Card>

      {monthTotals.total > 0 && (
        <Card title={`${monthLabel(date)} by category`}>
          <ul className="space-y-2 text-sm">
            {EXPENSE_CATEGORIES.filter((c) => monthTotals.byCategory[c]).map((c) => {
              const amount = monthTotals.byCategory[c]!
              return (
                <li key={c}>
                  <div className="flex justify-between">
                    <span>{CATEGORY_LABEL[c]}</span>
                    <span className="tabular-nums">{formatPaise(amount)}</span>
                  </div>
                  <div className="mt-1 h-1.5 rounded-full bg-slate-100">
                    <div className="h-1.5 rounded-full bg-brand-600" style={{ width: `${Math.max(2, (amount / monthTotals.total) * 100)}%` }} />
                  </div>
                </li>
              )
            })}
          </ul>
        </Card>
      )}
    </div>
  )
}
