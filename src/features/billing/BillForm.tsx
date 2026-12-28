import { useId, useState, type FormEvent } from 'react'
import {
  computeBill,
  formatPaise,
  parseRupees,
  rupeesText,
  toPaise,
  validateReceive,
  type BillTotals,
  type DraftItem,
  type PaymentMode,
} from '../../domain/billing'
import { catalogWithout } from '../../domain/serviceCatalog'
import { MAX_MEDICINES_PER_SALE, shortfalls, unitsByMedicine, type Medicine } from '../../domain/stock'
import type { Service } from '../../domain/types'
import type { UpiPayee } from '../../domain/upi'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { TextField } from '../../ui/Field'
import { AmountInput } from './AmountInput'
import { ModePicker } from './ModePicker'
import { blankLine, draftFromCatalog, draftFromMedicine, draftFromService } from './draft'
import { UpiPayButton } from './UpiQr'

interface Props {
  services: Service[]
  initialItems: DraftItem[]
  busy?: boolean
  /** Card title for the lines ("Services" for OP, "Medicines" for pharmacy). */
  title?: string
  /** Walk-in sales: no credit, so the whole total must be received now. */
  fullPaymentOnly?: boolean
  /** Word on the save button: "bill" or "sale". */
  noun?: string
  /** Offer the list of common services (OP bills), each added without a fee for the user to type. */
  catalog?: boolean
  /** The clinic's UPI details: when set, paying by UPI shows a QR with the amount. */
  upi?: UpiPayee | null
  /** Note shown in the patient's UPI app. */
  upiNote?: string
  /** The pharmacy's stock list (when stock tracking is on): medicines are picked from it, and can't be sold beyond stock. */
  medicines?: Medicine[]
  /** Lines fixed by the caller (lab tests): shown, not edited here. */
  lockedItems?: boolean
  /** Text on the save button, in place of "Save <noun>". */
  saveLabel?: string
  onSave: (totals: BillTotals, receive: { amount: number; mode: PaymentMode }) => void
}

/**
 * Bill builder: tap services to add them, adjust quantity/price, discount,
 * then record what was paid now (full, part, or nothing).
 */
export function BillForm({
  services,
  initialItems,
  busy,
  title = 'Services',
  fullPaymentOnly,
  noun = 'bill',
  catalog,
  upi,
  upiNote = '',
  medicines,
  lockedItems,
  saveLabel,
  onSave,
}: Props) {
  const pickerId = useId()
  const medPickerId = useId()
  const [items, setItems] = useState<DraftItem[]>(initialItems)
  const [discount, setDiscount] = useState('')
  const [discountReason, setDiscountReason] = useState('')
  const [received, setReceived] = useState<string | null>(null) // null = follow the total
  const [mode, setMode] = useState<PaymentMode>('cash')
  const [submitted, setSubmitted] = useState(false)

  const { totals, errors } = computeBill(items, discount, discountReason)
  const hasDiscount = (parseRupees(discount) ?? 0) > 0
  const total = totals?.total ?? 0
  const receivedText = received ?? rupeesText(total)
  const checked = validateReceive(receivedText, total)
  const receive =
    fullPaymentOnly && checked.amount !== null && checked.amount < total
      ? {
          amount: null,
          error: 'A walk-in customer pays in full. Choose a patient to give credit.',
        }
      : checked
  const dueAfter = receive.amount !== null ? total - receive.amount : null
  const short = medicines ? shortfalls(items, medicines) : new Map<string, number>()
  const tooMany = unitsByMedicine(items).size > MAX_MEDICINES_PER_SALE

  function addService(s: Service) {
    setItems((list) => {
      const existing = list.find((i) => i.serviceId === s.id)
      if (existing) return list.map((i) => (i === existing ? { ...i, qty: Math.min(99, i.qty + 1) } : i))
      return [...list, draftFromService(s)]
    })
  }

  /** From the "Add a service" list: a saved service (with the clinic's fee), a common one, or a blank line. */
  function pick(value: string) {
    const i = value.indexOf(':')
    const kind = value.slice(0, i)
    const rest = value.slice(i + 1)
    if (kind === 'saved') {
      const s = services.find((x) => x.id === rest)
      if (s) addService(s)
    } else if (kind === 'common') setItems((list) => [...list, draftFromCatalog(rest)])
    else if (kind === 'other') setItems((list) => [...list, blankLine()])
  }

  function pickMedicine(value: string) {
    if (value === 'other') return setItems((list) => [...list, blankLine()])
    const m = medicines?.find((x) => x.id === value)
    if (!m) return
    setItems((list) => {
      const existing = list.find((i) => i.medicineId === m.id)
      if (existing) return list.map((i) => (i === existing ? { ...i, qty: Math.min(9999, i.qty + 1) } : i))
      return [...list, draftFromMedicine(m)]
    })
  }

  function update(key: string, change: Partial<DraftItem>) {
    setItems((list) => list.map((i) => (i.key === key ? { ...i, ...change } : i)))
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    setSubmitted(true)
    if (!totals || errors.discountReason || receive.amount === null || short.size > 0 || tooMany) return
    onSave(totals, { amount: receive.amount, mode })
  }

  const showErr = submitted

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <Card title={title}>
        {services.length > 0 && (
          <div className="mb-3 flex flex-wrap gap-2" aria-label="Quick add: your services">
            {services.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => addService(s)}
                className="min-h-11 rounded-full bg-brand-50 px-3 text-sm font-medium text-brand-800 ring-1 ring-brand-100 hover:bg-brand-100"
              >
                + {s.name} <span className="font-normal text-brand-700">{formatPaise(toPaise(s.price))}</span>
              </button>
            ))}
          </div>
        )}

        {items.length === 0 ? (
          <p className={`text-sm ${showErr && errors.items ? 'text-red-700' : 'text-stone-600'}`}>
            {showErr && errors.items
              ? errors.items
              : services.length > 0
                ? 'Tap a service above to add it.'
                : medicines
                  ? 'Choose a medicine below.'
                  : 'Add an item below.'}
          </p>
        ) : (
          <ul className="divide-y divide-stone-100">
            {items.map((i) => {
              const inStock = i.medicineId ? medicines?.find((m) => m.id === i.medicineId)?.stock : undefined
              const shortOf = i.medicineId ? short.get(i.medicineId) : undefined
              const lineError =
                shortOf !== undefined
                  ? shortOf > 0
                    ? `Only ${shortOf} in stock. Add the new stock first if you have more.`
                    : 'Out of stock. Add the new stock first if you have more.'
                  : showErr
                    ? errors.lines[i.key]
                    : undefined
              const amount = toPaise(Number(i.price) || 0) * i.qty
              if (lockedItems)
                return (
                  <li key={i.key} className="flex items-center gap-2 py-2">
                    <p className="min-w-0 flex-1 truncate font-medium">{i.name}</p>
                    <span className="font-semibold tabular-nums">{formatPaise(amount)}</span>
                  </li>
                )
              return (
                <li key={i.key} className="py-3">
                  <div className="flex items-center gap-2">
                    {i.serviceId || i.medicineId ? (
                      <p className="min-w-0 flex-1 truncate font-medium">{i.name}</p>
                    ) : (
                      <div className="min-w-0 flex-1">
                        <label htmlFor={`${i.key}-name`} className="mb-1 block text-sm font-medium text-stone-700">
                          What is this charge for?
                        </label>
                        <input
                          id={`${i.key}-name`}
                          autoFocus={!i.name}
                          value={i.name}
                          placeholder="e.g. Dressing"
                          onChange={(e) => update(i.key, { name: e.target.value })}
                          className="min-h-11 w-full rounded-lg border border-stone-300 px-3 text-base outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                        />
                      </div>
                    )}
                    <button
                      type="button"
                      aria-label={`Remove ${i.name || 'charge'}`}
                      onClick={() => setItems((l) => l.filter((x) => x.key !== i.key))}
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-xl text-stone-600 hover:bg-stone-100 hover:text-red-700"
                    >
                      ×
                    </button>
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    {i.medicineId ? (
                      <>
                        <label htmlFor={`${i.key}-qty`} className="sr-only">
                          Units of {i.name}
                        </label>
                        <input
                          id={`${i.key}-qty`}
                          inputMode="numeric"
                          value={i.qty || ''}
                          onChange={(e) =>
                            update(i.key, {
                              qty: Number(e.target.value.replace(/\D/g, '').slice(0, 4)) || 0,
                            })
                          }
                          className="min-h-11 w-20 rounded-lg border border-stone-300 px-2 text-center text-base tabular-nums outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                        />
                      </>
                    ) : (
                      <div
                        className="flex items-center rounded-lg ring-1 ring-stone-300"
                        role="group"
                        aria-label={`Quantity of ${i.name || 'charge'}`}
                      >
                        <button
                          type="button"
                          aria-label="Decrease quantity"
                          className="h-11 w-10 text-lg"
                          onClick={() => update(i.key, { qty: Math.max(1, i.qty - 1) })}
                        >
                          −
                        </button>
                        <span className="w-6 text-center tabular-nums" aria-live="polite">
                          {i.qty}
                        </span>
                        <button
                          type="button"
                          aria-label="Increase quantity"
                          className="h-11 w-10 text-lg"
                          onClick={() => update(i.key, { qty: Math.min(99, i.qty + 1) })}
                        >
                          +
                        </button>
                      </div>
                    )}
                    <span className="text-stone-600">×</span>
                    <AmountInput
                      label={`Price of ${i.name || 'charge'}`}
                      hideLabel
                      className="w-28"
                      value={i.price}
                      placeholder="0"
                      autoFocus={i.focusPrice}
                      onValue={(v) => update(i.key, { price: v })}
                    />
                    <span className="ml-auto text-right font-semibold tabular-nums">{formatPaise(amount)}</span>
                  </div>
                  {lineError ? (
                    <p className="mt-1 text-sm text-red-700">{lineError}</p>
                  ) : (
                    inStock !== undefined && <p className="mt-1 text-xs text-stone-600">{inStock} in stock</p>
                  )}
                </li>
              )
            })}
          </ul>
        )}
        {lockedItems ? null : medicines ? (
          <div className="mt-3">
            <label htmlFor={medPickerId} className="mb-1 block text-sm font-medium text-stone-700">
              Add a medicine
            </label>
            <select
              id={medPickerId}
              value=""
              onChange={(e) => pickMedicine(e.target.value)}
              className="min-h-11 w-full rounded-lg border border-stone-300 bg-white px-3 text-base outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
            >
              <option value="">Choose a medicine…</option>
              {medicines.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} · {formatPaise(m.price)} · {m.stock > 0 ? `${m.stock} left` : 'out of stock'}
                </option>
              ))}
              <option value="other">Other item, not in stock list</option>
            </select>
            {tooMany && (
              <p role="alert" className="mt-1 text-sm text-red-700">
                One sale can have up to {MAX_MEDICINES_PER_SALE} different medicines. Save this one and start another sale for the rest.
              </p>
            )}
          </div>
        ) : catalog ? (
          <div className="mt-3">
            <label htmlFor={pickerId} className="mb-1 block text-sm font-medium text-stone-700">
              Add a service
            </label>
            <select
              id={pickerId}
              value=""
              onChange={(e) => pick(e.target.value)}
              aria-describedby={`${pickerId}-hint`}
              className="min-h-11 w-full rounded-lg border border-stone-300 bg-white px-3 text-base outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
            >
              <option value="">Choose a service…</option>
              {services.length > 0 && (
                <optgroup label="Your services">
                  {services.map((s) => (
                    <option key={s.id} value={`saved:${s.id}`}>
                      {s.name} · {formatPaise(toPaise(s.price))}
                    </option>
                  ))}
                </optgroup>
              )}
              {catalogWithout(services.map((s) => s.name)).map((g) => (
                <optgroup key={g.label} label={g.label}>
                  {g.services.map((name) => (
                    <option key={name} value={`common:${name}`}>
                      {name}
                    </option>
                  ))}
                </optgroup>
              ))}
              <optgroup label="Other">
                <option value="other:">Something else (type the name)</option>
              </optgroup>
            </select>
            <p id={`${pickerId}-hint`} className="mt-1 text-xs text-stone-600">
              Type the amount for services without a saved fee.
            </p>
          </div>
        ) : (
          <Button variant="ghost" className="mt-1 -ml-2" onClick={() => setItems((l) => [...l, blankLine()])}>
            {services.length > 0 ? '+ Other charge' : '+ Add item'}
          </Button>
        )}
      </Card>

      <Card>
        <dl className="space-y-2 text-sm">
          <div className="flex justify-between">
            <dt className="text-stone-600">Subtotal</dt>
            <dd className="tabular-nums">{formatPaise(totals?.subtotal ?? 0)}</dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="text-stone-600">Discount</dt>
            <dd>
              <AmountInput
                label="Discount"
                hideLabel
                className="w-32"
                value={discount}
                onValue={setDiscount}
                placeholder="0"
                error={errors.discount}
              />
            </dd>
          </div>
          {hasDiscount && (
            <div>
              <TextField
                label="Reason for discount"
                value={discountReason}
                maxLength={120}
                placeholder="e.g. Staff family, follow-up visit"
                hint="Shown to the owner in the day close."
                onChange={(e) => setDiscountReason(e.target.value)}
                error={showErr ? errors.discountReason : undefined}
              />
            </div>
          )}
          <div className="flex justify-between border-t border-stone-200 pt-2 text-lg font-semibold">
            <dt>Total</dt>
            <dd className="tabular-nums">{formatPaise(total)}</dd>
          </div>
        </dl>
      </Card>

      <Card title="Payment now">
        <div className="space-y-3">
          <ModePicker value={mode} onChange={setMode} />
          <div className="flex items-end gap-2">
            <AmountInput label="Amount received" className="flex-1" value={receivedText} onValue={setReceived} error={receive.error} />
            {!fullPaymentOnly && (
              <Button variant="secondary" onClick={() => setReceived('0')}>
                Pay later
              </Button>
            )}
          </div>
          {mode === 'upi' && upi && receive.amount !== null && receive.amount > 0 && (
            <UpiPayButton payee={upi} amount={receive.amount} note={upiNote} />
          )}
          {dueAfter !== null && dueAfter > 0 && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900 ring-1 ring-amber-200" role="status">
              {formatPaise(dueAfter)} will be recorded as due.
            </p>
          )}
        </div>
      </Card>

      <Button type="submit" full busy={busy}>
        {saveLabel
          ? `${saveLabel}${receive.amount ? ` · received ${formatPaise(receive.amount)}` : ' (unpaid)'}`
          : receive.amount
            ? `Save ${noun} · received ${formatPaise(receive.amount)}`
            : `Save ${noun} (unpaid)`}
      </Button>
    </form>
  )
}
