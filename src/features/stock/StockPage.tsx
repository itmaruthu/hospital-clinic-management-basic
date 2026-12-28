import { useState } from 'react'
import { Link } from 'react-router-dom'
import { PageHeader } from '../../components/PageHeader'
import { formatPaise } from '../../domain/billing'
import { expiryAlerts, expiryLabel, stockLevel, type Medicine, type Purchase } from '../../domain/stock'
import { sessionKeyFor } from '../../lib/session'
import { useNow } from '../../lib/useNow'
import { friendlyError } from '../../lib/writes'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { Notice } from '../../ui/Notice'
import { useClinic } from '../auth/AuthContext'
import { useFeatures } from '../plan/useFeatures'
import { MedicineForm } from './MedicineForm'
import { StockCount } from './StockBadge'
import { StockTrackingCard } from './StockTrackingCard'
import { UnitsForm } from './UnitsForm'
import { suppliersOf, useDeliveries, useMedicines, useStockActions } from './useStock'

type Filter = 'all' | 'low' | 'expiry'

/** /pharmacy/stock: the medicine list with what is left of each. */
export function StockPage() {
  const { clinic, isOwner } = useClinic()
  const { stockOn, plus } = useFeatures()
  const today = sessionKeyFor(useNow(), clinic.sessionSplitHour).date
  const medicines = useMedicines(stockOn)
  const deliveries = useDeliveries(stockOn && plus)
  const purchase = plus ? { today, suppliers: suppliersOf(deliveries) } : undefined
  const actions = useStockActions()
  const [adding, setAdding] = useState(false)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [restocking, setRestocking] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)

  if (!stockOn) {
    return (
      <div className="max-w-3xl">
        <PageHeader title="Medicine stock" />
        <StockTrackingCard />
      </div>
    )
  }

  async function run(work: () => Promise<unknown>, success: string) {
    setBusy(true)
    setMessage(null)
    try {
      const result = await work()
      setMessage({ tone: 'success', text: success + (result === 'queued' ? ' Saved on this device, will sync.' : '') })
      return true
    } catch (e) {
      setMessage({ tone: 'error', text: friendlyError(e) })
      return false
    } finally {
      setBusy(false)
    }
  }

  const all = medicines ?? []
  const sold = all.filter((m) => m.active)
  const low = sold.filter((m) => stockLevel(m) !== 'ok')
  const q = search.trim().toLowerCase()
  const alerts = plus && deliveries ? expiryAlerts(all, deliveries, today) : []
  const expiredCount = alerts.filter((a) => a.expired).length
  const shown = (filter === 'low' ? low : all)
    .filter((m) => !q || m.name.toLowerCase().includes(q))
    .sort((a, b) => Number(b.active) - Number(a.active))

  return (
    <div className="max-w-3xl">
      <Link to="/pharmacy" className="mb-2 inline-flex min-h-11 items-center text-sm font-medium text-brand-700 hover:underline">
        ‹ Pharmacy
      </Link>
      <PageHeader
        title="Medicine stock"
        subtitle={
          medicines
            ? `${sold.length} medicine${sold.length === 1 ? '' : 's'}${low.length ? ` · ${low.length} low or out` : ''}${alerts.length ? ` · ${alerts.length} expiring` : ''}`
            : undefined
        }
        action={
          !adding && (
            <Button onClick={() => setAdding(true)} className="shrink-0">
              Add medicine
            </Button>
          )
        }
      />

      {message && (
        <div className="mb-4">
          <Notice tone={message.tone}>{message.text}</Notice>
        </div>
      )}

      {alerts.length > 0 && filter !== 'expiry' && (
        <div className="mb-4">
          <Notice tone={expiredCount ? 'error' : 'info'}>
            {expiredCount ? `${expiredCount} batch${expiredCount === 1 ? ' has' : 'es have'} expired. ` : ''}
            {alerts.length - expiredCount > 0
              ? `${alerts.length - expiredCount} expire${alerts.length - expiredCount === 1 ? 's' : ''} within 2 months. `
              : ''}
            <button type="button" className="min-h-11 font-semibold underline" onClick={() => setFilter('expiry')}>
              See the list
            </button>
          </Notice>
        </div>
      )}

      {adding && (
        <Card title="Add a medicine" className="mb-4">
          <MedicineForm
            otherNames={all.map((m) => m.name)}
            busy={busy}
            purchase={purchase}
            onCancel={() => setAdding(false)}
            onSave={(v, p) =>
              void run(() => actions.add(v, p).then((r) => r.result), `${v.name} added with ${v.stock} in stock.`).then(
                (ok) => ok && setAdding(false),
              )
            }
          />
        </Card>
      )}

      <Card>
        {medicines === undefined ? (
          <p className="py-2 text-sm text-stone-600">Loading…</p>
        ) : all.length === 0 ? (
          <div className="py-2 text-sm text-stone-700">
            <p className="font-medium">No medicines yet.</p>
            <p className="mt-1 text-stone-600">Add the medicines you sell, with how many you have now. Each sale will take them off.</p>
          </div>
        ) : (
          <>
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <label htmlFor="stock-search" className="basis-full text-sm font-medium text-stone-700">
                Find a medicine
              </label>
              <input
                id="stock-search"
                type="search"
                value={search}
                placeholder="Paracetamol"
                onChange={(e) => setSearch(e.target.value)}
                className="min-h-11 min-w-0 flex-1 rounded-lg border border-stone-300 px-3 text-base outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
              />
              <div className="flex rounded-lg ring-1 ring-stone-300" role="group" aria-label="Show">
                {(plus ? (['all', 'low', 'expiry'] as const) : (['all', 'low'] as const)).map((f) => (
                  <button
                    key={f}
                    type="button"
                    aria-pressed={filter === f}
                    onClick={() => setFilter(f)}
                    className={`min-h-11 px-3 text-sm font-medium first:rounded-l-lg last:rounded-r-lg ${filter === f ? 'bg-brand-700 text-white' : 'text-stone-700 hover:bg-stone-50'}`}
                  >
                    {f === 'all' ? 'All' : f === 'low' ? `Low or out (${low.length})` : `Expiring (${alerts.length})`}
                  </button>
                ))}
              </div>
            </div>
            {filter === 'expiry' ? (
              alerts.length === 0 ? (
                <p className="py-2 text-sm text-stone-600">
                  Nothing expires in the next 2 months. Add the expiry date when you add stock to see it here.
                </p>
              ) : (
                <ul className="divide-y divide-stone-100">
                  {alerts.map((a) => (
                    <li key={a.batch.move.id} className="flex items-center gap-3 py-3">
                      <Link to={`/pharmacy/stock/${a.medicine.id}`} className="min-w-0 flex-1 hover:underline">
                        <p className="truncate font-medium">{a.medicine.name}</p>
                        <p className={`text-xs ${a.expired ? 'font-semibold text-red-700' : 'text-stone-600'}`}>
                          {a.expired ? 'Expired' : 'Expires'} {expiryLabel(a.batch.move.expiry!)}
                          {a.batch.move.batch ? ` · Batch ${a.batch.move.batch}` : ''}
                          {a.batch.move.supplier ? ` · ${a.batch.move.supplier}` : ''}
                        </p>
                      </Link>
                      <span className="shrink-0 text-sm tabular-nums">about {a.batch.left}</span>
                    </li>
                  ))}
                </ul>
              )
            ) : shown.length === 0 ? (
              <p className="py-2 text-sm text-stone-600">{filter === 'low' && !q ? 'Nothing is running low.' : 'No medicine matches.'}</p>
            ) : (
              <ul className="divide-y divide-stone-100">
                {shown.map((m) => (
                  <Row
                    key={m.id}
                    medicine={m}
                    open={restocking === m.id}
                    busy={busy}
                    purchase={purchase}
                    onOpen={() => setRestocking(m.id)}
                    onClose={() => setRestocking(null)}
                    onAdd={(units, p) =>
                      void run(() => actions.addStock(m, units, p), `${units} added to ${m.name}.`).then((ok) => ok && setRestocking(null))
                    }
                  />
                ))}
              </ul>
            )}
          </>
        )}
      </Card>

      {isOwner && (
        <p className="mt-6 text-sm text-stone-600">
          Don't need this?{' '}
          <button
            type="button"
            className="min-h-11 font-medium text-stone-800 underline"
            onClick={() => void run(() => actions.setTracking(false), 'Stock tracking is off. Your list is kept if you turn it on again.')}
          >
            Turn off stock tracking
          </button>
        </p>
      )}
    </div>
  )
}

function Row({
  medicine: m,
  open,
  busy,
  purchase,
  onOpen,
  onClose,
  onAdd,
}: {
  medicine: Medicine
  open: boolean
  busy: boolean
  purchase?: { today: string; suppliers: string[] }
  onOpen: () => void
  onClose: () => void
  onAdd: (units: number, purchase: Purchase) => void
}) {
  return (
    <li className={`py-3 ${m.active ? '' : 'opacity-60'}`}>
      <div className="flex items-center gap-3">
        <Link to={`/pharmacy/stock/${m.id}`} className="min-w-0 flex-1 rounded hover:underline">
          <p className="truncate font-medium">{m.name}</p>
          <p className="text-xs text-stone-600">{m.active ? `${formatPaise(m.price)} each` : 'Not sold any more'}</p>
        </Link>
        <StockCount medicine={m} />
        {m.active && !open && (
          <Button variant="secondary" compact onClick={onOpen} aria-label={`Add stock of ${m.name}`}>
            + Stock
          </Button>
        )}
      </div>
      {open && (
        <UnitsForm
          label={`Units of ${m.name} received`}
          submitLabel="Add to stock"
          busy={busy}
          purchase={purchase}
          onSubmit={(u, _r, p) => onAdd(u, p)}
          onCancel={onClose}
        />
      )}
    </li>
  )
}
