import { useState } from 'react'
import { Link } from 'react-router-dom'
import { PageHeader } from '../../components/PageHeader'
import { daysBetween, due, formatPaise, groupDues } from '../../domain/billing'
import { sessionKeyFor } from '../../lib/session'
import { useNow } from '../../lib/useNow'
import { Card } from '../../ui/Card'
import { LoadingScreen } from '../../ui/FullScreen'
import { useClinic } from '../auth/AuthContext'
import { useOpenBills } from '../billing/useBilling'

function shortDate(date: string) {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
}

function age(days: number) {
  return days <= 0 ? 'today' : days === 1 ? '1 day' : `${days} days`
}

/** Everyone who owes the clinic money, OP and pharmacy together, biggest first. */
export function DuesPage() {
  const { clinic } = useClinic()
  const today = sessionKeyFor(useNow(), clinic.sessionSplitHour).date
  const bills = useOpenBills()
  const [openId, setOpenId] = useState<string | null>(null)

  if (bills === undefined) return <LoadingScreen />
  const { patients, total } = groupDues(bills)

  return (
    <div className="max-w-2xl">
      <PageHeader title="Dues" subtitle="Money patients still owe, from OP bills and pharmacy sales" />

      <div className="mb-4 grid grid-cols-2 gap-3">
        <div className="rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-200" data-stat="Total due">
          <p className="text-xs text-slate-500">Total due</p>
          <p className="mt-1 text-2xl font-semibold text-amber-800 tabular-nums">{formatPaise(total)}</p>
        </div>
        <div className="rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-200" data-stat="Patients">
          <p className="text-xs text-slate-500">Patients</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{patients.length}</p>
        </div>
      </div>

      {patients.length === 0 ? (
        <Card>
          <p className="py-4 text-center text-sm text-slate-600">Nobody owes anything. Bills saved with “Pay later” or a part payment show up here.</p>
        </Card>
      ) : (
        <ul className="space-y-2">
          {patients.map((p) => {
            const key = p.patientId || p.bills[0].id
            const expanded = openId === key
            const days = daysBetween(p.since, today)
            return (
              <li key={key} className="rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => setOpenId(expanded ? null : key)}
                  className="flex w-full items-center gap-3 p-3 text-left md:p-4"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{p.patientName}</p>
                    <p className="truncate text-sm text-slate-500">
                      {p.patientCode && `${p.patientCode} · `}
                      {p.bills.length} {p.bills.length === 1 ? 'bill' : 'bills'} · since {shortDate(p.since)}
                      {days > 0 && <span className={days >= 30 ? 'font-medium text-red-700' : ''}> ({age(days)})</span>}
                    </p>
                  </div>
                  <span className="text-lg font-semibold text-amber-800 tabular-nums">{formatPaise(p.due)}</span>
                  <span aria-hidden className={`text-slate-400 transition-transform ${expanded ? 'rotate-90' : ''}`}>
                    ›
                  </span>
                </button>
                {expanded && (
                  <div className="border-t border-slate-100 px-3 pb-3 md:px-4">
                    <ul className="divide-y divide-slate-100">
                      {p.bills.map((b) => (
                        <li key={b.id}>
                          <Link to={`/bills/${b.id}`} className="flex min-h-12 items-center gap-3 py-2 text-sm hover:bg-slate-50">
                            <span className="font-medium">{b.billNo}</span>
                            <span className="text-slate-500">
                              {b.kind === 'pharmacy' ? 'Pharmacy' : 'OP'} · {shortDate(b.date)}
                            </span>
                            <span className="ml-auto font-semibold text-amber-800 tabular-nums">{formatPaise(due(b))}</span>
                            <span className="font-medium text-brand-700">Receive ›</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                    {p.patientId && (
                      <Link to={`/patients/${p.patientId}`} className="mt-1 inline-flex min-h-11 items-center text-sm font-medium text-brand-700 underline">
                        Open patient (phone, all bills)
                      </Link>
                    )}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
