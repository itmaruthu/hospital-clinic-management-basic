import { useId, useState, type FormEvent } from 'react'
import { EMPTY_PURCHASE, parseUnits, validatePurchase, type Purchase, type PurchaseForm } from '../../domain/stock'
import { Button } from '../../ui/Button'
import { PurchaseFields } from './PurchaseFields'

/** Small inline form: "how many units?" (and why, for corrections). */
export function UnitsForm({
  label,
  submitLabel,
  allowZero,
  needReason,
  busy,
  purchase,
  onSubmit,
  onCancel,
}: {
  /** Ask for batch, expiry, supplier and price paid (deliveries, Plus). */
  purchase?: { today: string; suppliers: string[] }
  label: string
  submitLabel: string
  allowZero?: boolean
  needReason?: boolean
  busy?: boolean
  onSubmit: (units: number, reason: string, purchase: Purchase) => void
  onCancel: () => void
}) {
  const id = useId()
  const [units, setUnits] = useState('')
  const [reason, setReason] = useState('')
  const [errors, setErrors] = useState<{ units?: string; reason?: string }>({})
  const [buy, setBuy] = useState<PurchaseForm>(EMPTY_PURCHASE)
  const [buyErrors, setBuyErrors] = useState<Partial<Record<keyof PurchaseForm, string>>>({})

  function submit(e: FormEvent) {
    e.preventDefault()
    const n = parseUnits(units)
    const errs = {
      units: n === null || (!allowZero && n === 0) ? `Enter a whole number${allowZero ? '' : ' above 0'}` : undefined,
      reason: needReason && !reason.trim() ? 'Enter why the count is different' : undefined,
    }
    setErrors(errs)
    const checked = purchase ? validatePurchase(buy, purchase.today) : { value: {}, errors: {} }
    setBuyErrors(checked.errors)
    if (errs.units || errs.reason || n === null || !checked.value) return
    onSubmit(n, reason.trim(), checked.value)
  }

  return (
    <form onSubmit={submit} noValidate className="mt-2 space-y-2 rounded-lg bg-stone-50 p-3 ring-1 ring-stone-200">
      <div>
        <label htmlFor={`${id}-u`} className="mb-1 block text-sm font-medium text-stone-700">
          {label}
        </label>
        <input
          id={`${id}-u`}
          autoFocus
          inputMode="numeric"
          value={units}
          onChange={(e) => setUnits(e.target.value.replace(/\D/g, '').slice(0, 6))}
          aria-invalid={errors.units ? true : undefined}
          aria-describedby={errors.units ? `${id}-ue` : undefined}
          className={`min-h-11 w-32 rounded-lg border bg-white px-3 text-base tabular-nums outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100 ${errors.units ? 'border-red-400' : 'border-stone-300'}`}
        />
        {errors.units && (
          <p id={`${id}-ue`} className="mt-1 text-sm text-red-700">
            {errors.units}
          </p>
        )}
      </div>
      {needReason && (
        <div>
          <label htmlFor={`${id}-r`} className="mb-1 block text-sm font-medium text-stone-700">
            Why is it different?
          </label>
          <input
            id={`${id}-r`}
            maxLength={200}
            value={reason}
            placeholder="e.g. 2 strips expired, counted shelf"
            onChange={(e) => setReason(e.target.value)}
            aria-invalid={errors.reason ? true : undefined}
            aria-describedby={errors.reason ? `${id}-re` : undefined}
            className={`min-h-11 w-full rounded-lg border bg-white px-3 text-base outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100 ${errors.reason ? 'border-red-400' : 'border-stone-300'}`}
          />
          {errors.reason && (
            <p id={`${id}-re`} className="mt-1 text-sm text-red-700">
              {errors.reason}
            </p>
          )}
        </div>
      )}
      {purchase && (
        <PurchaseFields
          value={buy}
          errors={buyErrors}
          suppliers={purchase.suppliers}
          today={purchase.today}
          onChange={(k, v) => {
            setBuy((b) => ({ ...b, [k]: v }))
            setBuyErrors((e) => ({ ...e, [k]: undefined }))
          }}
        />
      )}
      <div className="flex gap-2">
        <Button type="submit" busy={busy}>
          {submitLabel}
        </Button>
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  )
}
