import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { formatPaise } from '../../domain/billing'
import { MOVE_LABEL, type StockMove } from '../../domain/stock'
import { friendlyError } from '../../lib/writes'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { LoadingScreen } from '../../ui/FullScreen'
import { Notice } from '../../ui/Notice'
import { useClinic } from '../auth/AuthContext'
import { MedicineForm } from './MedicineForm'
import { StockCount } from './StockBadge'
import { UnitsForm } from './UnitsForm'
import { useMedicines, useMoves, useStockActions } from './useStock'

type Panel = 'add' | 'correct' | 'edit' | null

/** /pharmacy/stock/:id: one medicine, its count, and every change to it. */
export function MedicinePage() {
  const { id } = useParams()
  const { isOwner } = useClinic()
  const medicines = useMedicines()
  const moves = useMoves(id)
  const actions = useStockActions()
  const [panel, setPanel] = useState<Panel>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)

  if (medicines === undefined) return <LoadingScreen />
  const m = medicines.find((x) => x.id === id)
  if (!m) {
    return (
      <div className="max-w-2xl">
        <Notice tone="error">This medicine was not found.</Notice>
        <Link to="/pharmacy/stock" className="mt-3 inline-flex min-h-11 items-center text-sm font-medium text-brand-700 underline">
          Back to stock
        </Link>
      </div>
    )
  }

  async function run(work: () => Promise<unknown>, success: string) {
    setBusy(true)
    setMessage(null)
    try {
      const result = await work()
      setMessage({ tone: 'success', text: success + (result === 'queued' ? ' Saved on this device, will sync.' : '') })
      setPanel(null)
    } catch (e) {
      setMessage({ tone: 'error', text: friendlyError(e) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="max-w-2xl">
      <Link to="/pharmacy/stock" className="mb-2 inline-flex min-h-11 items-center text-sm font-medium text-brand-700 hover:underline">
        ‹ Stock
      </Link>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight md:text-2xl">{m.name}</h1>
          <p className="mt-0.5 text-sm text-stone-600">
            {formatPaise(m.price)} each{m.lowAt > 0 ? ` · warn at ${m.lowAt}` : ''}
            {m.active ? '' : ' · not sold any more'}
          </p>
        </div>
        <StockCount medicine={m} className="text-base" />
      </div>

      {message && (
        <div className="mb-4">
          <Notice tone={message.tone}>{message.text}</Notice>
        </div>
      )}

      <Card className="mb-4">
        {panel === 'edit' ? (
          <MedicineForm
            medicine={m}
            otherNames={medicines.filter((x) => x.id !== m.id).map((x) => x.name)}
            busy={busy}
            onCancel={() => setPanel(null)}
            onSave={(v) => void run(() => actions.update(m.id, { name: v.name, price: v.price, lowAt: v.lowAt }), 'Saved.')}
          />
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              {m.active && (
                <Button onClick={() => setPanel('add')} disabled={panel === 'add'}>
                  Add stock
                </Button>
              )}
              {isOwner && (
                <>
                  <Button variant="secondary" onClick={() => setPanel('correct')} disabled={panel === 'correct'}>
                    Correct count
                  </Button>
                  <Button variant="secondary" onClick={() => setPanel('edit')}>
                    Edit
                  </Button>
                  <Button variant="ghost" busy={busy && panel === null} onClick={() => void run(() => actions.update(m.id, { active: !m.active }), m.active ? `${m.name} removed from sales.` : `${m.name} is back on sale.`)}>
                    {m.active ? 'Stop selling' : 'Sell again'}
                  </Button>
                </>
              )}
            </div>
            {panel === 'add' && (
              <UnitsForm label="Units received" submitLabel="Add to stock" busy={busy} onSubmit={(u) => void run(() => actions.addStock(m, u), `${u} added.`)} onCancel={() => setPanel(null)} />
            )}
            {panel === 'correct' && (
              <UnitsForm
                label="Units on the shelf now"
                submitLabel="Save count"
                allowZero
                needReason
                busy={busy}
                onSubmit={(u, reason) =>
                  u === m.stock ? setMessage({ tone: 'success', text: 'The count is already right.' }) : void run(() => actions.correct(m, u, reason), `Count set to ${u}.`)
                }
                onCancel={() => setPanel(null)}
              />
            )}
          </>
        )}
      </Card>

      <Card title="History">
        {moves === undefined ? (
          <p className="text-sm text-stone-600">Loading…</p>
        ) : moves.length === 0 ? (
          <p className="text-sm text-stone-600">No changes yet.</p>
        ) : (
          <ul className="divide-y divide-stone-100">
            {moves.map((mv) => (
              <MoveRow key={mv.id} move={mv} />
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}

function MoveRow({ move: mv }: { move: StockMove }) {
  const when = mv.at?.toDate().toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) ?? mv.date
  return (
    <li className="flex items-start gap-3 py-2.5 text-sm">
      <div className="min-w-0 flex-1">
        <p className="font-medium">
          {MOVE_LABEL[mv.kind]}
          {mv.billId && mv.billNo && (
            <>
              {' · '}
              <Link to={`/bills/${mv.billId}`} className="text-brand-700 underline">
                {mv.billNo}
              </Link>
            </>
          )}
        </p>
        <p className="text-stone-600">
          {when} · {mv.byName}
        </p>
        {mv.reason && <p className="text-stone-700">“{mv.reason}”</p>}
      </div>
      <span className={`shrink-0 font-semibold tabular-nums ${mv.change < 0 ? 'text-red-700' : 'text-emerald-800'}`}>
        {mv.change > 0 ? `+${mv.change}` : mv.change}
      </span>
    </li>
  )
}
