import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { PageHeader } from '../../components/PageHeader'
import { collectionByMode, due, formatPaise, MODE_LABEL, PAYMENT_MODES } from '../../domain/billing'
import { sessionKeyFor, SESSION_LABEL } from '../../lib/session'
import { useNow } from '../../lib/useNow'
import { Card } from '../../ui/Card'
import { useClinic } from '../auth/AuthContext'
import { BillStateBadge } from '../billing/BillStateBadge'
import { useDayBills, useDayPayments } from '../billing/useBilling'
import type { SaleSaved } from './NewSalePage'

/** Today's pharmacy sales, kept apart from OP money. */
export function PharmacyPage() {
  const { clinic } = useClinic()
  const today = sessionKeyFor(useNow(), clinic.sessionSplitHour).date
  const bills = useDayBills(today)
  const payments = useDayPayments(today)
  const location = useLocation()
  const navigate = useNavigate()
  const [saved, setSaved] = useState<SaleSaved | null>((location.state as { saleSaved?: SaleSaved } | null)?.saleSaved ?? null)

  useEffect(() => {
    if (location.state) navigate('.', { replace: true, state: null })
  }, [location.state, navigate])

  const sales = (bills ?? [])
    .filter((b) => b.kind === 'pharmacy')
    .sort((a, b) => (b.createdAt?.toMillis() ?? Infinity) - (a.createdAt?.toMillis() ?? Infinity))
  const active = sales.filter((b) => b.status === 'active')
  const collected = collectionByMode(payments ?? [], 'pharmacy')
  const credit = active.reduce((sum, b) => sum + due(b), 0)

  const tiles: [string, string, string?][] = [
    ['Sales', String(active.length)],
    ['Sales value', formatPaise(active.reduce((s, b) => s + b.total, 0))],
    [
      'Collected',
      formatPaise(collected.total),
      PAYMENT_MODES.filter((m) => collected[m] > 0)
        .map((m) => `${MODE_LABEL[m]} ${formatPaise(collected[m])}`)
        .join(' · '),
    ],
    ['On credit', formatPaise(credit)],
  ]

  return (
    <div className="max-w-3xl">
      <PageHeader
        title="Pharmacy"
        subtitle="Today's medicine sales, kept separate from OP"
        action={
          <Link to="/pharmacy/new" className="inline-flex min-h-11 shrink-0 items-center rounded-lg bg-brand-700 px-4 text-sm font-semibold text-white hover:bg-brand-800">
            New sale
          </Link>
        }
      />

      {saved && (
        <div className="mb-4 flex items-center gap-3 rounded-xl bg-emerald-50 p-4 text-emerald-900 ring-1 ring-emerald-200" role="status">
          <div className="min-w-0 flex-1">
            <p className="font-semibold">
              Sale {saved.billNo} saved · {saved.patientName}
            </p>
            <p className="text-sm">
              {formatPaise(saved.paid)} received
              {saved.total > saved.paid ? ` · ${formatPaise(saved.total - saved.paid)} on credit` : ''}
              {saved.queued ? ' · saved on this device, will sync' : ''}
            </p>
          </div>
          <Link to={`/bills/${saved.id}`} className="inline-flex min-h-11 items-center text-sm font-semibold underline">
            View
          </Link>
          <button type="button" className="min-h-11 px-1 text-sm underline" onClick={() => setSaved(null)}>
            Dismiss
          </button>
        </div>
      )}

      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        {tiles.map(([label, value, hint]) => (
          <div key={label} className="rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-200" data-stat={label}>
            <p className="text-xs text-slate-500">{label}</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
            {hint && <p className="mt-0.5 truncate text-xs text-slate-500">{hint}</p>}
          </div>
        ))}
      </div>

      <Card title="Today's sales">
        {bills === undefined ? (
          <p className="py-2 text-sm text-slate-500">Loading…</p>
        ) : sales.length === 0 ? (
          <p className="py-2 text-sm text-slate-500">No sales yet today. Tap New sale to record one.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {sales.map((b) => (
              <li key={b.id}>
                <Link to={`/bills/${b.id}`} className="flex min-h-12 items-center gap-3 py-2 text-sm hover:bg-slate-50">
                  <span className="w-16 shrink-0 font-medium">{b.billNo}</span>
                  <span className="min-w-0 flex-1 truncate">
                    {b.patientName}
                    <span className="hidden text-slate-500 sm:inline"> · {SESSION_LABEL[b.session]}</span>
                  </span>
                  <span className="tabular-nums">{formatPaise(b.total)}</span>
                  <BillStateBadge bill={b} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <p className="mt-4 text-sm text-slate-500">
        Patients who owe money (OP and pharmacy) are listed under{' '}
        <Link to="/dues" className="font-medium text-brand-700 underline">
          Dues
        </Link>
        .
      </p>
    </div>
  )
}
