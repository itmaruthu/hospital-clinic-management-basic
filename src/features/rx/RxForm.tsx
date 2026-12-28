import { useId, useState, type FormEvent } from 'react'
import {
  ADVICE_CHIPS,
  checkRx,
  courseQty,
  DOSES,
  MAX_RX_ITEMS,
  type Prescription,
  type RxDraftItem,
  type RxItem,
  type Timing,
} from '../../domain/rx'
import type { Medicine } from '../../domain/stock'
import type { RxInput } from '../../data/rxRepo'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'

let seq = 0
const newRow = (i?: Partial<RxItem>): RxDraftItem => ({
  key: `r${++seq}`,
  name: i?.name ?? '',
  medicineId: i?.medicineId,
  dose: i?.dose ?? '',
  timing: i?.timing ?? 'after',
  days: i?.days ? String(i.days) : '',
  qty: '',
})

const addDays = (date: string, days: number) => {
  const [y, m, d] = date.split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1, d + days))
  return t.toISOString().slice(0, 10)
}

const input =
  'min-h-11 rounded-lg border border-stone-300 bg-white px-3 text-base outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100'

/** Write or change a prescription. */
export function RxForm({
  date,
  initial,
  previous,
  medicines,
  busy,
  onSave,
  onCancel,
}: {
  /** The visit's date, for "review in N days". */
  date: string
  initial: Prescription | null
  /** The patient's last prescription from an earlier visit, to repeat. */
  previous?: Prescription
  medicines: Medicine[]
  busy?: boolean
  onSave: (input: RxInput) => void
  onCancel?: () => void
}) {
  const id = useId()
  const [rows, setRows] = useState<RxDraftItem[]>(() =>
    initial ? initial.items.map((i) => ({ ...newRow(i), qty: String(i.qty) })) : [newRow()],
  )
  const [advice, setAdvice] = useState(initial?.advice ?? '')
  const [followUp, setFollowUp] = useState(initial?.followUp ?? '')
  const [submitted, setSubmitted] = useState(false)
  const { items, errors } = checkRx(rows, advice)
  const stockNames = new Map(medicines.filter((m) => m.active).map((m) => [m.name.toLowerCase(), m.id]))

  function update(key: string, change: Partial<RxDraftItem>) {
    setRows((list) => list.map((r) => (r.key === key ? { ...r, ...change } : r)))
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    setSubmitted(true)
    if (!items) return
    // Link names that match the stock list, so the pharmacy can sell from it.
    const linked = items.map((i) => {
      const mid = stockNames.get(i.name.toLowerCase())
      const { medicineId: _old, ...rest } = i
      void _old
      return mid ? { ...rest, medicineId: mid } : rest
    })
    onSave({ items: linked, advice, followUp: followUp || undefined })
  }

  const empty = rows.every((r) => !r.name.trim())

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <Card
        title="Medicines"
        action={
          previous &&
          empty && (
            <Button variant="secondary" compact onClick={() => setRows(previous.items.map((i) => newRow(i)))}>
              Repeat last ({previous.date})
            </Button>
          )
        }
      >
        <datalist id={`${id}-names`}>
          {medicines
            .filter((m) => m.active)
            .map((m) => (
              <option key={m.id} value={m.name} />
            ))}
        </datalist>
        <datalist id={`${id}-doses`}>
          {DOSES.map((d) => (
            <option key={d} value={d} />
          ))}
        </datalist>
        <ol className="space-y-4">
          {rows.map((r, n) => {
            const err = submitted ? errors.lines[r.key] : undefined
            const auto = courseQty(r.dose, Number(r.days) || 0)
            return (
              <li key={r.key} className="rounded-lg bg-stone-50 p-3 ring-1 ring-stone-200">
                <label htmlFor={`${r.key}-n`} className="mb-1 block text-sm font-medium text-stone-700">
                  Medicine {n + 1}
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id={`${r.key}-n`}
                    list={`${id}-names`}
                    value={r.name}
                    maxLength={80}
                    placeholder="Paracetamol 500 mg"
                    autoFocus={n > 0 && !r.name}
                    onChange={(e) => update(r.key, { name: e.target.value })}
                    className={`${input} min-w-0 flex-1`}
                  />
                  <button
                    type="button"
                    aria-label={`Remove medicine ${n + 1}`}
                    onClick={() => setRows((l) => (l.length > 1 ? l.filter((x) => x.key !== r.key) : [newRow()]))}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-xl text-stone-600 hover:bg-stone-100 hover:text-red-700"
                  >
                    ×
                  </button>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label={`How to take medicine ${n + 1}`}>
                  {DOSES.map((d) => (
                    <button
                      key={d}
                      type="button"
                      aria-pressed={r.dose === d}
                      onClick={() => update(r.key, { dose: d })}
                      className={`min-h-11 rounded-full px-3 text-sm font-medium tabular-nums ring-1 ${r.dose === d ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white text-stone-700 ring-stone-300 hover:bg-stone-50'}`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
                <div className="mt-2 flex flex-wrap items-end gap-2">
                  <div className="flex rounded-lg ring-1 ring-stone-300" role="group" aria-label={`When to take medicine ${n + 1}`}>
                    {(['after', 'before'] as Timing[]).map((t) => (
                      <button
                        key={t}
                        type="button"
                        aria-pressed={r.timing === t}
                        onClick={() => update(r.key, { timing: r.timing === t ? '' : t })}
                        className={`min-h-11 px-3 text-sm first:rounded-l-lg last:rounded-r-lg ${r.timing === t ? 'bg-brand-700 text-white' : 'bg-white text-stone-700'}`}
                      >
                        {t === 'after' ? 'After food' : 'Before food'}
                      </button>
                    ))}
                  </div>
                  <label className="text-sm">
                    <span className="block text-xs text-stone-600">Days</span>
                    <input
                      inputMode="numeric"
                      value={r.days}
                      onChange={(e) => update(r.key, { days: e.target.value.replace(/\D/g, '').slice(0, 3) })}
                      className={`${input} w-20 text-center`}
                      aria-label={`Days for medicine ${n + 1}`}
                    />
                  </label>
                  <label className="text-sm">
                    <span className="block text-xs text-stone-600">Quantity</span>
                    <input
                      inputMode="numeric"
                      value={r.qty}
                      placeholder={auto ? String(auto) : ''}
                      onChange={(e) => update(r.key, { qty: e.target.value.replace(/\D/g, '').slice(0, 4) })}
                      className={`${input} w-20 text-center`}
                      aria-label={`Quantity of medicine ${n + 1}`}
                    />
                  </label>
                  <label className="min-w-24 flex-1 text-sm">
                    <span className="block text-xs text-stone-600">Other dose</span>
                    <input
                      list={`${id}-doses`}
                      value={DOSES.includes(r.dose) ? '' : r.dose}
                      maxLength={30}
                      placeholder="e.g. 5 ml twice"
                      onChange={(e) => update(r.key, { dose: e.target.value })}
                      className={`${input} w-full`}
                      aria-label={`Other dose for medicine ${n + 1}`}
                    />
                  </label>
                </div>
                {err && <p className="mt-1 text-sm text-red-700">{err}</p>}
              </li>
            )
          })}
        </ol>
        {submitted && errors.items && <p className="mt-2 text-sm text-red-700">{errors.items}</p>}
        {rows.length < MAX_RX_ITEMS && (
          <Button variant="ghost" className="mt-2 -ml-2" onClick={() => setRows((l) => [...l, newRow()])}>
            + Add medicine
          </Button>
        )}
      </Card>

      <Card title="Advice and review">
        <label htmlFor={`${id}-advice`} className="mb-1 block text-sm font-medium text-stone-700">
          Advice for the patient (optional)
        </label>
        <textarea
          id={`${id}-advice`}
          value={advice}
          rows={3}
          maxLength={1000}
          placeholder="e.g. Drink plenty of water, rest for 2 days"
          onChange={(e) => setAdvice(e.target.value)}
          className="w-full rounded-lg border border-stone-300 px-3 py-2 text-base outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
        />
        <div className="mt-2 flex flex-wrap gap-1.5">
          {ADVICE_CHIPS.map((a) => (
            <button
              key={a}
              type="button"
              onClick={() => setAdvice((t) => (t.includes(a) ? t : t.trim() ? `${t.trim()}\n${a}` : a))}
              className="min-h-11 rounded-full bg-white px-3 text-sm text-stone-700 ring-1 ring-stone-300 hover:bg-stone-50"
            >
              + {a}
            </button>
          ))}
        </div>
        <div className="mt-4">
          <p className="text-sm font-medium text-stone-700">Review visit</p>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {[3, 5, 7, 15, 30].map((d) => {
              const value = addDays(date, d)
              return (
                <button
                  key={d}
                  type="button"
                  aria-pressed={followUp === value}
                  onClick={() => setFollowUp(followUp === value ? '' : value)}
                  className={`min-h-11 rounded-full px-3 text-sm ring-1 ${followUp === value ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white text-stone-700 ring-stone-300'}`}
                >
                  {d} days
                </button>
              )
            })}
            <label className="sr-only" htmlFor={`${id}-fu`}>
              Review date
            </label>
            <input
              id={`${id}-fu`}
              type="date"
              min={date}
              value={followUp}
              onChange={(e) => setFollowUp(e.target.value)}
              className={input}
            />
          </div>
        </div>
      </Card>

      <div className="flex gap-2">
        <Button type="submit" busy={busy}>
          Save prescription
        </Button>
        {onCancel && (
          <Button variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  )
}
