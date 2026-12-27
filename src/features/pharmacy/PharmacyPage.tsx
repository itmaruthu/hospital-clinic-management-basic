import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { PageHeader } from '../../components/PageHeader'
import { collectionByMode, due, formatPaise, modeBreakdown } from '../../domain/billing'
import { sessionKeyFor, SESSION_LABEL } from '../../lib/session'
import { useNow } from '../../lib/useNow'
import { Card } from '../../ui/Card'
import { Stat, Stats } from '../../ui/Stats'
import { useClinic } from '../auth/AuthContext'
import { BillStateBadge } from '../billing/BillStateBadge'
import { useDayBills, useDayPayments } from '../billing/useBilling'
import { stockLevel } from '../../domain/stock'
import { StockTrackingCard } from '../stock/StockTrackingCard'
import { useMedicines } from '../stock/useStock'
import { useFeatures } from '../plan/useFeatures'
import type { SaleSaved } from './NewSalePage'
import { PharmacyQueueCard } from './PharmacyQueueCard'
import { pharmacyQueue } from '../../domain/pharmacyQueue'
import { doctorName } from '../../domain/doctors'
import { setPharmacySkipped } from '../../data/visitRepo'
import { db } from '../../lib/firebase'
import { useOnlineStatus } from '../../lib/useOnlineStatus'
import { friendlyError, runWrite } from '../../lib/writes'
import { Notice } from '../../ui/Notice'
import { useDayRx } from '../rx/useRx'
import { useDayVisits } from '../queue/useVisits'
import { useDoctors } from '../queue/useDoctors'

/** Today's pharmacy sales, kept apart from OP money. */
export function PharmacyPage() {
  const { clinic, isOwner } = useClinic()
  const { stockOn: tracking, plus } = useFeatures()
  const medicines = useMedicines(tracking)
  const low = (medicines ?? []).filter((m) => m.active && stockLevel(m) !== 'ok')
  const today = sessionKeyFor(useNow(), clinic.sessionSplitHour).date
  const bills = useDayBills(today)
  const payments = useDayPayments(today)
  const dayRx = useDayRx(today, plus)
  const dayVisits = useDayVisits(today)
  const doctors = useDoctors()
  const online = useOnlineStatus()
  const [error, setError] = useState('')
  const queue = pharmacyQueue(dayVisits ?? [], dayRx ?? [], bills ?? [])

  async function skip(visitId: string) {
    if (!db) return
    setError('')
    try {
      await runWrite(setPharmacySkipped(db, clinic.id, visitId, true), online)
    } catch (err) {
      setError(friendlyError(err))
    }
  }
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

  return (
    <div className="max-w-3xl">
      <PageHeader
        title="Pharmacy"
        subtitle="Today's medicine sales, kept separate from OP"
        action={
          <div className="flex gap-2">
            {tracking && (
              <Link
                to="/pharmacy/stock"
                className="inline-flex min-h-11 shrink-0 items-center rounded-lg border border-stone-300 bg-white px-4 text-sm font-semibold text-stone-800 hover:bg-stone-50"
              >
                Stock
              </Link>
            )}
            <Link
              to="/pharmacy/new"
              className="inline-flex min-h-11 shrink-0 items-center rounded-lg bg-brand-700 px-4 text-sm font-semibold text-white hover:bg-brand-800"
            >
              New sale
            </Link>
          </div>
        }
      />

      {error && (
        <div className="mb-4">
          <Notice tone="error">{error}</Notice>
        </div>
      )}
      {dayVisits !== undefined && (
        <PharmacyQueueCard
          queue={queue}
          rxOn={plus}
          doctorName={(id) => doctorName(doctors, id, clinic.doctorName)}
          onSkip={(id) => void skip(id)}
        />
      )}

      {low.length > 0 && (
        <Link
          to="/pharmacy/stock"
          className="mb-4 flex min-h-11 items-center gap-2 rounded-lg bg-amber-50 px-3 py-2.5 text-sm text-amber-900 ring-1 ring-amber-200 hover:bg-amber-100"
        >
          <span className="min-w-0 flex-1">
            <span className="font-semibold">
              {low.length} medicine{low.length === 1 ? '' : 's'} low or out of stock
            </span>
            <span className="block truncate">
              {low
                .slice(0, 4)
                .map((m) => m.name)
                .join(', ')}
              {low.length > 4 ? '…' : ''}
            </span>
          </span>
          <span className="font-medium underline">View</span>
        </Link>
      )}

      {saved && (
        <div className="mb-4 flex items-center gap-3 rounded-lg bg-emerald-50 p-4 text-emerald-900 ring-1 ring-emerald-200" role="status">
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
            Receipt
          </Link>
          <button type="button" className="min-h-11 px-1 text-sm underline" onClick={() => setSaved(null)}>
            Dismiss
          </button>
        </div>
      )}

      <Stats count={4} className="mb-4">
        <Stat label="Sales" value={active.length} />
        <Stat label="Sales value" value={formatPaise(active.reduce((sum, b) => sum + b.total, 0))} />
        <Stat label="Collected" value={formatPaise(collected.total)}>
          {modeBreakdown(collected)}
        </Stat>
        <Stat label="On credit" value={formatPaise(credit)} tone={credit > 0 ? 'warn' : undefined} />
      </Stats>

      <Card title="Today's sales">
        {bills === undefined ? (
          <p className="py-2 text-sm text-stone-600">Loading…</p>
        ) : sales.length === 0 ? (
          <p className="py-2 text-sm text-stone-600">No sales yet today. Tap New sale to record one.</p>
        ) : (
          <ul className="divide-y divide-stone-100">
            {sales.map((b) => (
              <li key={b.id}>
                <Link to={`/bills/${b.id}`} className="flex min-h-12 items-center gap-3 py-2 text-sm hover:bg-stone-50">
                  <span className="w-16 shrink-0 font-medium">{b.billNo}</span>
                  <span className="min-w-0 flex-1 truncate">
                    {b.patientName}
                    <span className="hidden text-stone-600 sm:inline"> · {SESSION_LABEL[b.session]}</span>
                  </span>
                  <span className="tabular-nums">{formatPaise(b.total)}</span>
                  <BillStateBadge bill={b} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {!tracking && isOwner && (
        <div className="mt-4">
          <StockTrackingCard />
        </div>
      )}

      <p className="mt-4 text-sm text-stone-600">
        Patients who owe money (OP and pharmacy) are listed under{' '}
        <Link to="/dues" className="font-medium text-brand-700 underline">
          Dues
        </Link>
        .
      </p>
    </div>
  )
}
